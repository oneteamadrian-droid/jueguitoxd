import { MAX_PLAYERS } from '../core/config';
import type { CharacterAppearance, NetWorldSnapshot, PlayerInputCommand, RoomSummary } from '../core/types';
import { dispatchServerMessage, type MultiplayerClientCallbacks } from './net/netMessageDispatch';
import {
  NET_PROTOCOL_VERSION, createEmptyLobbyState, fetchNetworkInfoHttp, fetchRoomsHttp,
  loadSavedServerAddress, parseServerAddress, pingServerHttp, quantizeInputCommand,
  saveServerAddress, setLocalLanModeHttp,
  type LanNetworkInfo, type MultiplayerConnectionStatus, type MultiplayerLobbyState,
  type RemoteClientAction, type ServerEndpoints,
} from './net/netProtocol';
import {
  DEFAULT_RECONNECT_WINDOW_MS, RECONNECT_BACKOFF_SCHEDULE_MS, ReconnectScheduler, WS_OPEN,
  createEmptyDiagnostics, parseWireMessage,
  type ClientMessageDiagnostics, type ReconnectSessionInfo, type WebSocketLike,
} from './net/netReconnect';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from './net/netSnapshotCodec';
import { NetTelemetry, type NetTelemetrySnapshot } from './net/netTelemetry';

export {
  NET_PROTOCOL_VERSION, loadSavedServerAddress, parseServerAddress, saveServerAddress,
  type ClientMessageDiagnostics, type LanNetworkInfo, type MultiplayerClientCallbacks,
  type MultiplayerConnectionStatus, type MultiplayerLobbyState, type RemoteClientAction,
  type ServerEndpoints, type WebSocketLike,
};

export interface MultiplayerClientOptions {
  webSocketFactory?: (url: string) => WebSocketLike;
  reconnectWindowMs?: number;
  reconnectBackoffMs?: readonly number[];
  connectTimeoutMs?: number;
  logger?: Pick<Console, 'error' | 'warn'>;
}

const PING_INTERVAL_MS = 1000;

/**
 * WebSocket orchestrator for LAN & Online co-op rooms (/api/multiplayer).
 * Supports session-token auto-reconnection with bounded exponential backoff and
 * isolated JSON parsing so gameplay callback exceptions are never silently swallowed.
 */
export class MultiplayerClient {
  private ws: WebSocketLike | null = null;
  private endpoints: ServerEndpoints | null = null;
  private readonly callbacks: MultiplayerClientCallbacks;
  private readonly wsFactory: (url: string) => WebSocketLike;
  private readonly reconnectWindowMs: number;
  private readonly connectTimeoutMs: number;
  private readonly logger: Pick<Console, 'error' | 'warn'>;
  private readonly reconnectScheduler: ReconnectScheduler;
  private readonly encoder = new SnapshotDeltaEncoder();
  private readonly decoder = new SnapshotDeltaDecoder();
  public readonly telemetry = new NetTelemetry();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private sessionToken: string | null = null;
  private intentionalClose = false;
  private diagnostics: ClientMessageDiagnostics = createEmptyDiagnostics();
  private state: MultiplayerLobbyState = createEmptyLobbyState();

  constructor(callbacks: MultiplayerClientCallbacks = {}, options: MultiplayerClientOptions = {}) {
    this.callbacks = callbacks;
    this.wsFactory = options.webSocketFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.reconnectWindowMs = options.reconnectWindowMs ?? DEFAULT_RECONNECT_WINDOW_MS;
    this.connectTimeoutMs = options.connectTimeoutMs ?? 6000;
    this.logger = options.logger ?? console;
    this.reconnectScheduler = new ReconnectScheduler(
      this.reconnectWindowMs,
      options.reconnectBackoffMs ?? RECONNECT_BACKOFF_SCHEDULE_MS,
    );
  }

  public setServer(endpoints: ServerEndpoints | null): void {
    if (this.endpoints?.ws !== endpoints?.ws) this.disconnect();
    this.endpoints = endpoints;
  }

  public getServer(): ServerEndpoints | null {
    return this.endpoints;
  }

  public getSessionToken(): string | null {
    return this.sessionToken;
  }

  public getDiagnostics(): ClientMessageDiagnostics {
    return {
      parseErrors: this.diagnostics.parseErrors,
      handlerErrors: this.diagnostics.handlerErrors,
      lastHandlerError: this.diagnostics.lastHandlerError ? { ...this.diagnostics.lastHandlerError } : null,
    };
  }

  public resetSnapshotEncoder(): void {
    this.encoder.reset();
  }

  public getTelemetry(): NetTelemetrySnapshot {
    return this.telemetry.getSnapshot();
  }

  private httpBase(): string {
    return this.endpoints ? this.endpoints.http : '';
  }

  private resolveWsUrl(): string {
    if (this.endpoints) return this.endpoints.ws;
    if (typeof window === 'undefined') {
      throw new Error('Entorno sin navegador ni dirección de servidor configurada.');
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/api/multiplayer`;
  }

  public pingServer(): Promise<{ ok: boolean; maxPlayers: number }> {
    return pingServerHttp(this.httpBase(), MAX_PLAYERS);
  }

  public fetchRooms(mode?: 'lan' | 'online'): Promise<RoomSummary[]> {
    return fetchRoomsHttp<RoomSummary>(this.httpBase(), mode);
  }

  public fetchNetworkInfo(): Promise<LanNetworkInfo | null> {
    return fetchNetworkInfoHttp<LanNetworkInfo>(this.httpBase());
  }

  public setLocalLanMode(enabled: boolean): Promise<LanNetworkInfo | null> {
    return setLocalLanModeHttp(this.httpBase(), enabled);
  }

  public getState(): MultiplayerLobbyState {
    return { ...this.state, players: this.state.players.map((p) => ({ ...p, appearance: { ...p.appearance } })) };
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WS_OPEN;
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendProbe = () => {
      if (this.isConnected()) this.send(this.telemetry.createPing());
    };
    sendProbe();
    this.pingTimer = globalThis.setInterval(sendProbe, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      globalThis.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private attachMessageHandler(ws: WebSocketLike): void {
    ws.onmessage = (event) => {
      const parsed = parseWireMessage(event.data);
      if (!parsed.ok) {
        this.diagnostics.parseErrors += 1;
        return;
      }
      const msgType = typeof parsed.msg.type === 'string' ? parsed.msg.type : 'unknown';
      try {
        dispatchServerMessage(
          {
            encoder: this.encoder,
            decoder: this.decoder,
            telemetry: this.telemetry,
            callbacks: this.callbacks,
            reconnectWindowMs: this.reconnectWindowMs,
            getState: () => this.state,
            patchState: (partial) => this.patchState(partial),
            setSessionToken: (token) => {
              this.sessionToken = token;
            },
            onReconnectAccepted: () => this.reconnectScheduler.reset(),
            onReconnectRejected: (reason) => {
              this.intentionalClose = true;
              this.closeCurrentSocket();
              this.stopPingLoop();
              this.finalizeDisconnect(reason);
            },
            onRoomClosedCleanup: () => {
              this.intentionalClose = true;
              this.reconnectScheduler.reset();
              this.sessionToken = null;
            },
          },
          parsed.msg,
          parsed.rawLength,
        );
      } catch (err) {
        this.diagnostics.handlerErrors += 1;
        this.diagnostics.lastHandlerError = {
          type: msgType,
          message: err instanceof Error ? err.message : String(err),
          error: err,
          timestamp: Date.now(),
        };
        this.logger.error(`[MultiplayerClient] Unhandled error in "${msgType}" message handler:`, err);
        this.callbacks.onHandlerError?.(msgType, err);
      }
    };
  }

  private closeCurrentSocket(): void {
    if (!this.ws) return;
    const prev = this.ws;
    this.ws = null;
    try {
      prev.close();
    } catch {
      // ignore
    }
  }

  private ensureSocket(): Promise<void> {
    if (this.ws && this.ws.readyState === WS_OPEN) return Promise.resolve();
    this.reconnectScheduler.reset();
    this.intentionalClose = false;
    this.closeCurrentSocket();

    return new Promise((resolve, reject) => {
      let url: string;
      try {
        url = this.resolveWsUrl();
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      this.patchState({ status: 'connecting', error: null });

      const ws = this.wsFactory(url);
      this.ws = ws;
      let opened = false;
      const timeout = globalThis.setTimeout(() => {
        if (!opened && ws.readyState !== WS_OPEN) {
          ws.close();
          const msg = 'No se pudo conectar al servidor multijugador.';
          this.patchState({ status: 'disconnected', error: msg });
          reject(new Error(msg));
        }
      }, this.connectTimeoutMs);

      ws.onopen = () => {
        opened = true;
        globalThis.clearTimeout(timeout);
        this.telemetry.reset();
        this.startPingLoop();
        this.patchState({ status: 'connected', error: null, reconnectAttempt: 0, reconnectRemainingMs: 0 });
        resolve();
      };
      this.attachMessageHandler(ws);
      ws.onerror = () => {
        globalThis.clearTimeout(timeout);
        if (!opened) {
          const msg = 'Error de conexión con la sala multijugador.';
          this.patchState({ error: msg });
          this.callbacks.onError?.(msg);
          reject(new Error(msg));
        }
      };
      ws.onclose = () => {
        globalThis.clearTimeout(timeout);
        this.handleSocketClosed(ws);
      };
    });
  }

  private handleSocketClosed(ws: WebSocketLike): void {
    if (this.ws !== ws) return;
    this.ws = null;
    this.stopPingLoop();
    if (this.intentionalClose) return;

    const canAutoReconnect =
      this.reconnectScheduler.isActive() ||
      (this.state.inProgress && !this.state.isHost && Boolean(this.state.roomCode) && Boolean(this.sessionToken));

    if (!canAutoReconnect) {
      this.finalizeDisconnect();
      return;
    }

    if (!this.reconnectScheduler.isActive() && this.state.roomCode && this.sessionToken) {
      this.reconnectScheduler.startOrContinue({
        roomCode: this.state.roomCode,
        sessionToken: this.sessionToken,
        mode: this.state.mode ?? 'lan',
        seed: this.state.seed,
        mySlot: this.state.mySlot,
        isHost: false,
      });
    }

    this.reconnectScheduler.scheduleNext(
      ({ attempt, delayMs, remainingMs }) => {
        this.patchState({ status: 'reconnecting', reconnectAttempt: attempt, reconnectRemainingMs: remainingMs, error: null });
        this.callbacks.onReconnecting?.({ attempt, delayMs, remainingMs });
      },
      (session) => this.attemptReconnectSocket(session),
      () => this.finalizeDisconnect('window_expired'),
    );
  }

  private attemptReconnectSocket(session: ReconnectSessionInfo): void {
    if (this.intentionalClose || !this.reconnectScheduler.isActive()) return;
    let url: string;
    try {
      url = this.resolveWsUrl();
    } catch {
      this.finalizeDisconnect('invalid_url');
      return;
    }

    const ws = this.wsFactory(url);
    this.ws = ws;
    let closedHandled = false;
    const onAttemptClosed = () => {
      if (closedHandled) return;
      closedHandled = true;
      globalThis.clearTimeout(timeout);
      this.handleSocketClosed(ws);
    };
    const timeout = globalThis.setTimeout(() => {
      if (ws.readyState !== WS_OPEN) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        onAttemptClosed();
      }
    }, Math.min(this.connectTimeoutMs, 4000));

    ws.onopen = () => {
      globalThis.clearTimeout(timeout);
      this.telemetry.reset();
      this.startPingLoop();
      this.send({
        type: 'reconnect_room',
        protocol: NET_PROTOCOL_VERSION,
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
      });
    };
    this.attachMessageHandler(ws);
    ws.onerror = () => undefined;
    ws.onclose = onAttemptClosed;
  }

  private finalizeDisconnect(reason?: string): void {
    const wasInRoom = this.state.roomCode !== null || this.reconnectScheduler.isActive();
    this.reconnectScheduler.reset();
    this.sessionToken = null;
    this.encoder.reset();
    this.decoder.reset();
    this.telemetry.reset();
    this.patchState({
      status: 'disconnected',
      roomCode: null,
      mode: null,
      isHost: false,
      inProgress: false,
      players: [],
      reconnectAttempt: 0,
      reconnectRemainingMs: 0,
    });
    if (wasInRoom) this.callbacks.onDisconnected?.(reason);
  }

  public async createRoom(params: {
    mode: 'lan' | 'online';
    playerName: string;
    seed: string;
    appearance: CharacterAppearance;
  }): Promise<void> {
    await this.ensureSocket();
    this.send({ type: 'create_room', protocol: NET_PROTOCOL_VERSION, ...params });
  }

  public async joinRoom(params: { roomCode: string; playerName: string; appearance: CharacterAppearance }): Promise<void> {
    await this.ensureSocket();
    this.send({
      type: 'join_room',
      protocol: NET_PROTOCOL_VERSION,
      roomCode: params.roomCode.trim().toUpperCase(),
      playerName: params.playerName,
      appearance: params.appearance,
    });
  }

  public async reconnectRoom(params: { roomCode: string; sessionToken: string }): Promise<void> {
    this.sessionToken = params.sessionToken;
    await this.ensureSocket();
    this.send({
      type: 'reconnect_room',
      protocol: NET_PROTOCOL_VERSION,
      roomCode: params.roomCode.trim().toUpperCase(),
      sessionToken: params.sessionToken,
    });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  public updateAppearance(appearance: CharacterAppearance): void {
    this.send({ type: 'update_appearance', appearance });
  }

  public startGame(): void {
    this.send({ type: 'start_game' });
  }

  public sendInput(command: PlayerInputCommand): void {
    if (this.isConnected() && this.state.roomCode) {
      this.send({ type: 'input', command: quantizeInputCommand(command) });
    }
  }

  public sendAction(action: RemoteClientAction): void {
    if (this.isConnected() && this.state.roomCode) this.send({ type: 'client_action', action });
  }

  public sendSnapshot(snapshot: NetWorldSnapshot): void {
    if (!this.isConnected() || !this.state.roomCode || !this.state.isHost) return;
    const wire = JSON.stringify({ type: 'state_snapshot', snapshot: this.encoder.encode(snapshot) });
    this.telemetry.recordSnapshot(wire.length);
    this.ws?.send(wire);
  }

  public sendRoomEvent(event: Record<string, unknown>): void {
    if (!this.isConnected() || !this.state.roomCode || !this.state.isHost) return;
    if (event.kind === 'room' || event.kind === 'run_start') this.encoder.reset();
    this.send({ type: 'room_event', event });
  }

  public sendDirect(slot: number, payload: Record<string, unknown>): void {
    if (this.isConnected() && this.state.roomCode && this.state.isHost) this.send({ type: 'direct', slot, payload });
  }

  public endGame(): void {
    if (this.state.isHost) this.send({ type: 'end_game' });
  }

  public leaveRoom(): void {
    this.intentionalClose = true;
    this.reconnectScheduler.reset();
    if (this.ws && this.ws.readyState === WS_OPEN) this.send({ type: 'leave_room' });
    this.disconnect();
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.reconnectScheduler.reset();
    this.stopPingLoop();
    this.sessionToken = null;
    this.encoder.reset();
    this.decoder.reset();
    this.telemetry.reset();
    this.closeCurrentSocket();
    this.patchState(createEmptyLobbyState());
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WS_OPEN) this.ws.send(JSON.stringify(payload));
  }

  private patchState(partial: Partial<MultiplayerLobbyState>): void {
    this.state = { ...this.state, ...partial };
    this.callbacks.onLobbyChange?.(this.getState());
  }
}
