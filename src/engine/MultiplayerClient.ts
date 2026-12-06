import { MAX_PLAYERS } from '../core/config';
import type {
  CharacterAppearance,
  LobbyPlayerInfo,
  NetWorldSnapshot,
  NetworkInfo,
  PlayerInputCommand,
  RoomSummary,
} from '../core/types';
import {
  NET_PROTOCOL_VERSION,
  createEmptyLobbyState,
  fetchNetworkInfoHttp,
  fetchRoomsHttp,
  loadSavedServerAddress,
  parseServerAddress,
  pingServerHttp,
  quantizeInputCommand,
  saveServerAddress,
  type CompactWireSnapshot,
  type MultiplayerConnectionStatus,
  type MultiplayerLobbyState,
  type RemoteClientAction,
  type ServerEndpoints,
} from './net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from './net/netSnapshotCodec';
import { NetTelemetry, type NetTelemetrySnapshot } from './net/netTelemetry';

export {
  NET_PROTOCOL_VERSION,
  loadSavedServerAddress,
  parseServerAddress,
  saveServerAddress,
  type MultiplayerConnectionStatus,
  type MultiplayerLobbyState,
  type RemoteClientAction,
  type ServerEndpoints,
};

export interface MultiplayerClientCallbacks {
  onRoomEvent?: (event: Record<string, unknown>) => void;
  onDirect?: (payload: Record<string, unknown>) => void;
  onRoomClosed?: (reason: string) => void;
  onPlayerLeft?: (slot: number) => void;
  onDisconnected?: () => void;
  onLobbyChange?: (state: MultiplayerLobbyState) => void;
  onGameStarted?: (payload: {
    seed: string;
    players: LobbyPlayerInfo[];
    mySlot: number;
    isHost: boolean;
    roomCode: string;
    mode: 'lan' | 'online';
  }) => void;
  onRemoteInput?: (slot: number, command: PlayerInputCommand) => void;
  onRemoteAction?: (slot: number, action: RemoteClientAction) => void;
  onSnapshot?: (snapshot: NetWorldSnapshot) => void;
  onError?: (message: string) => void;
}

const PING_INTERVAL_MS = 1000;

/**
 * Thin WebSocket orchestrator for LAN & Online co-op rooms (/api/multiplayer).
 * Delegates wire compaction, telemetry, HTTP discovery, prediction, and interpolation to `src/engine/net/`.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private endpoints: ServerEndpoints | null = null;
  private callbacks: MultiplayerClientCallbacks;
  private readonly encoder = new SnapshotDeltaEncoder();
  private readonly decoder = new SnapshotDeltaDecoder();
  public readonly telemetry = new NetTelemetry();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private state: MultiplayerLobbyState = createEmptyLobbyState();

  constructor(callbacks: MultiplayerClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public setServer(endpoints: ServerEndpoints | null): void {
    if (this.endpoints?.ws !== endpoints?.ws) this.disconnect();
    this.endpoints = endpoints;
  }

  public getServer(): ServerEndpoints | null {
    return this.endpoints;
  }

  public getTelemetry(): NetTelemetrySnapshot {
    return this.telemetry.getSnapshot();
  }

  private httpBase(): string {
    return this.endpoints ? this.endpoints.http : '';
  }

  public pingServer(): Promise<{ ok: boolean; maxPlayers: number }> {
    return pingServerHttp(this.httpBase(), MAX_PLAYERS);
  }

  public fetchRooms(mode?: 'lan' | 'online'): Promise<RoomSummary[]> {
    return fetchRoomsHttp<RoomSummary>(this.httpBase(), mode);
  }

  public fetchNetworkInfo(): Promise<NetworkInfo | null> {
    return fetchNetworkInfoHttp<NetworkInfo>(this.httpBase());
  }

  public getState(): MultiplayerLobbyState {
    return { ...this.state, players: this.state.players.map((p) => ({ ...p, appearance: { ...p.appearance } })) };
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    const sendProbe = () => {
      if (this.isConnected()) this.send(this.telemetry.createPing());
    };
    sendProbe();
    this.pingTimer = setInterval(sendProbe, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private ensureSocket(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined') {
        reject(new Error('Entorno sin navegador'));
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = this.endpoints ? this.endpoints.ws : `${protocol}//${window.location.host}/api/multiplayer`;
      this.patchState({ status: 'connecting', error: null });

      const ws = new WebSocket(url);
      this.ws = ws;
      const timeout = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          const msg = 'No se pudo conectar al servidor multijugador.';
          this.patchState({ status: 'disconnected', error: msg });
          reject(new Error(msg));
        }
      }, 6000);

      ws.onopen = () => {
        window.clearTimeout(timeout);
        this.telemetry.reset();
        this.startPingLoop();
        this.patchState({ status: 'connected', error: null });
        resolve();
      };
      ws.onmessage = (event) => {
        try {
          const rawStr = String(event.data);
          this.handleServerMessage(JSON.parse(rawStr) as Record<string, unknown>, rawStr.length);
        } catch {
          // Ignore malformed JSON frames
        }
      };
      ws.onerror = () => {
        window.clearTimeout(timeout);
        const msg = 'Error de conexión con la sala multijugador.';
        this.patchState({ error: msg });
        this.callbacks.onError?.(msg);
      };
      ws.onclose = () => {
        window.clearTimeout(timeout);
        this.stopPingLoop();
        if (this.ws === ws) {
          this.ws = null;
          const wasInRoom = this.state.roomCode !== null;
          this.encoder.reset();
          this.decoder.reset();
          this.telemetry.reset();
          this.patchState({ status: 'disconnected', roomCode: null, mode: null, isHost: false, inProgress: false, players: [] });
          if (wasInRoom) this.callbacks.onDisconnected?.();
        }
      };
    });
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
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.send({ type: 'leave_room' });
    this.disconnect();
  }

  public disconnect(): void {
    this.stopPingLoop();
    this.encoder.reset();
    this.decoder.reset();
    this.telemetry.reset();
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    this.patchState(createEmptyLobbyState());
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }

  private patchState(partial: Partial<MultiplayerLobbyState>): void {
    this.state = { ...this.state, ...partial };
    this.callbacks.onLobbyChange?.(this.getState());
  }

  private handleServerMessage(msg: Record<string, unknown>, rawLength: number): void {
    const type = String(msg.type || '');
    if (type === 'state_snapshot') {
      const rawSnap = msg.snapshot as CompactWireSnapshot | NetWorldSnapshot | undefined;
      if (rawSnap) {
        this.telemetry.recordSnapshot(rawLength);
        this.callbacks.onSnapshot?.(this.decoder.decode(rawSnap));
      }
      return;
    }
    if (type === 'remote_input') {
      const slot = typeof msg.slot === 'number' ? msg.slot : -1;
      const command = msg.command as PlayerInputCommand | undefined;
      if (slot >= 0 && slot < MAX_PLAYERS && command) this.callbacks.onRemoteInput?.(slot, command);
      return;
    }
    if (type === 'pong') {
      if (typeof msg.id === 'number') this.telemetry.recordPong(msg.id);
      return;
    }
    if (type === 'remote_action') {
      const slot = typeof msg.slot === 'number' ? msg.slot : -1;
      const action = msg.action as RemoteClientAction | undefined;
      if (slot >= 0 && slot < MAX_PLAYERS && action) this.callbacks.onRemoteAction?.(slot, action);
      return;
    }
    if (type === 'room_event') {
      const event = msg.event as Record<string, unknown> | undefined;
      if (event && typeof event === 'object') {
        if (event.kind === 'room' || event.kind === 'run_start') this.decoder.reset();
        this.callbacks.onRoomEvent?.(event);
      }
      return;
    }
    if (type === 'direct') {
      const payload = msg.payload as Record<string, unknown> | undefined;
      if (payload && typeof payload === 'object') this.callbacks.onDirect?.(payload);
      return;
    }
    if (type === 'room_state') {
      const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : [];
      const clientId = typeof msg.clientId === 'string' ? msg.clientId : this.state.clientId;
      const me = players.find((p) => p.clientId === clientId);
      this.patchState({
        roomCode: typeof msg.roomCode === 'string' ? msg.roomCode : null,
        mode: msg.mode === 'lan' || msg.mode === 'online' ? msg.mode : null,
        seed: typeof msg.seed === 'string' ? msg.seed : this.state.seed,
        clientId,
        mySlot: me ? me.slot : 0,
        isHost: Boolean(me?.isHost),
        inProgress: Boolean(msg.inProgress),
        players,
        error: null,
      });
      return;
    }
    if (type === 'game_started') {
      this.encoder.reset();
      this.decoder.reset();
      const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : this.state.players;
      const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode : (this.state.roomCode ?? '');
      const seed = typeof msg.seed === 'string' ? msg.seed : this.state.seed;
      const mode: 'lan' | 'online' = msg.mode === 'lan' ? 'lan' : 'online';
      const me = players.find((p) => p.clientId === this.state.clientId);
      const mySlot = me ? me.slot : this.state.mySlot;
      const isHost = Boolean(me?.isHost);
      this.patchState({ roomCode, mode, seed, mySlot, isHost, inProgress: true, players, error: null });
      this.callbacks.onGameStarted?.({ seed, players, mySlot, isHost, roomCode, mode });
      return;
    }
    if (type === 'player_left') {
      if (typeof msg.slot === 'number') this.callbacks.onPlayerLeft?.(msg.slot);
      return;
    }
    if (type === 'room_closed') {
      this.encoder.reset();
      this.decoder.reset();
      this.patchState({ roomCode: null, mode: null, isHost: false, inProgress: false, players: [] });
      this.callbacks.onRoomClosed?.(typeof msg.reason === 'string' ? msg.reason : 'closed');
      return;
    }
    if (type === 'error') {
      const message = typeof msg.message === 'string' ? msg.message : 'Error en la sala multijugador.';
      this.patchState({ error: message });
      this.callbacks.onError?.(message);
    }
  }
}
