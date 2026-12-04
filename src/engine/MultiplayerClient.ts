import { MAX_PLAYERS } from '../core/config';
import type {
  CharacterAppearance,
  LobbyPlayerInfo,
  NetWorldSnapshot,
  NetworkInfo,
  PlayerInputCommand,
  RoomSummary,
} from '../core/types';

export type MultiplayerConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface MultiplayerLobbyState {
  status: MultiplayerConnectionStatus;
  roomCode: string | null;
  mode: 'lan' | 'online' | null;
  seed: string;
  clientId: string | null;
  mySlot: number;
  isHost: boolean;
  inProgress: boolean;
  players: LobbyPlayerInfo[];
  error: string | null;
}

export interface RemoteClientAction {
  type:
    | 'select_upgrade'
    | 'reroll_upgrades'
    | 'skip_pact'
    | 'replace_weapon'
    | 'decline_weapon'
    | 'interact'
    | 'vote_door';
  upgradeId?: string;
  slotIndex?: 0 | 1;
  doorId?: string;
}

const SERVER_URL_KEY = 'jueguitoxd.serverUrl';
/** Must match PROTOCOL_VERSION in server.ts. */
export const NET_PROTOCOL_VERSION = '1.0';

export interface ServerEndpoints {
  /** e.g. http://192.168.1.20:3000 (no trailing slash) */
  http: string;
  /** e.g. ws://192.168.1.20:3000/api/multiplayer */
  ws: string;
  /** Normalized text shown to the player */
  display: string;
}

/**
 * Turns whatever a person typed ("192.168.1.20", "192.168.1.20:3000", "mi-juego.onrender.com",
 * "https://mi-juego.onrender.com") into HTTP + WebSocket endpoints. Returns null if it is not usable.
 */
export function parseServerAddress(raw: string): ServerEndpoints | null {
  let text = raw.trim();
  if (!text) return null;
  text = text.replace(/\s+/g, '');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const looksLocal = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(text) || /^\d+\.\d+\.\d+\.\d+/.test(text);
    text = `${looksLocal ? 'http' : 'https'}://${text}`;
  }
  try {
    const url = new URL(text);
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname) return null;
    if (url.hostname !== 'localhost' && !url.hostname.includes('.')) return null;
    const hasPort = Boolean(url.port);
    const needsDefaultPort = url.protocol === 'http:' && !hasPort && /^(\d+\.){3}\d+$/.test(url.hostname);
    const host = needsDefaultPort ? `${url.hostname}:3000` : url.host;
    const http = `${url.protocol}//${host}`;
    const ws = `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${host}/api/multiplayer`;
    return { http, ws, display: host };
  } catch {
    return null;
  }
}

export function loadSavedServerAddress(): string {
  try {
    return window.localStorage.getItem(SERVER_URL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveServerAddress(value: string): void {
  try {
    window.localStorage.setItem(SERVER_URL_KEY, value);
  } catch {
    // storage unavailable (private mode): the address just will not be remembered
  }
}

export interface MultiplayerClientCallbacks {
  onRoomEvent?: (event: Record<string, unknown>) => void;
  onDirect?: (payload: Record<string, unknown>) => void;
  onRoomClosed?: (reason: string) => void;
  onPlayerLeft?: (slot: number) => void;
  onDisconnected?: () => void;
  onLobbyChange?: (state: MultiplayerLobbyState) => void;
  onGameStarted?: (payload: { seed: string; players: LobbyPlayerInfo[]; mySlot: number; isHost: boolean; roomCode: string; mode: 'lan' | 'online' }) => void;
  onRemoteInput?: (slot: number, command: PlayerInputCommand) => void;
  onRemoteAction?: (slot: number, action: RemoteClientAction) => void;
  onSnapshot?: (snapshot: NetWorldSnapshot) => void;
  onError?: (message: string) => void;
}

/**
 * Real WebSocket client for LAN & Online co-op rooms (/api/multiplayer).
 * Connects to the Express/ws server running on the same origin/port 3000.
 */
export class MultiplayerClient {
  private ws: WebSocket | null = null;
  /** null = same origin as the page (the game is being served by our own server.ts). */
  private endpoints: ServerEndpoints | null = null;
  private callbacks: MultiplayerClientCallbacks;
  private state: MultiplayerLobbyState = {
    status: 'disconnected',
    roomCode: null,
    mode: null,
    seed: '',
    clientId: null,
    mySlot: 0,
    isHost: false,
    inProgress: false,
    players: [],
    error: null,
  };

  constructor(callbacks: MultiplayerClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  /** Points the client at a specific server (LAN PC address or an online host). null = same origin. */
  public setServer(endpoints: ServerEndpoints | null): void {
    if (this.endpoints?.ws !== endpoints?.ws) {
      this.disconnect();
    }
    this.endpoints = endpoints;
  }

  public getServer(): ServerEndpoints | null {
    return this.endpoints;
  }

  private httpBase(): string {
    return this.endpoints ? this.endpoints.http : '';
  }

  /** True when the server answers /api/health (used to validate a typed address). */
  public async pingServer(): Promise<{ ok: boolean; maxPlayers: number }> {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${this.httpBase()}/api/health`, { cache: 'no-store', signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return { ok: false, maxPlayers: 0 };
      const data = (await res.json()) as { ok?: boolean; maxPlayersPerRoom?: number };
      return { ok: Boolean(data.ok), maxPlayers: data.maxPlayersPerRoom ?? 4 };
    } catch {
      return { ok: false, maxPlayers: 0 };
    }
  }

  public getState(): MultiplayerLobbyState {
    return {
      ...this.state,
      players: this.state.players.map((p) => ({ ...p, appearance: { ...p.appearance } })),
    };
  }

  public isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public async fetchRooms(mode?: 'lan' | 'online'): Promise<RoomSummary[]> {
    try {
      const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
      const res = await fetch(`${this.httpBase()}/api/rooms${qs}`, { cache: 'no-store' });
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public async fetchNetworkInfo(): Promise<NetworkInfo | null> {
    try {
      const res = await fetch(`${this.httpBase()}/api/network-info`, { cache: 'no-store' });
      if (!res.ok) return null;
      return (await res.json()) as NetworkInfo;
    } catch {
      return null;
    }
  }

  private ensureSocket(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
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
        this.patchState({ status: 'connected', error: null });
        resolve();
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          this.handleServerMessage(msg);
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
        if (this.ws === ws) {
          this.ws = null;
          const wasInRoom = this.state.roomCode !== null;
          this.patchState({
            status: 'disconnected',
            roomCode: null,
            mode: null,
            isHost: false,
            inProgress: false,
            players: [],
          });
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
    this.send({
      type: 'create_room',
      protocol: NET_PROTOCOL_VERSION,
      mode: params.mode,
      playerName: params.playerName,
      seed: params.seed,
      appearance: params.appearance,
    });
  }

  public async joinRoom(params: {
    roomCode: string;
    playerName: string;
    appearance: CharacterAppearance;
  }): Promise<void> {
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
    if (!this.isConnected() || !this.state.roomCode) return;
    this.send({ type: 'input', command });
  }

  public sendAction(action: RemoteClientAction): void {
    if (!this.isConnected() || !this.state.roomCode) return;
    this.send({ type: 'client_action', action });
  }

  public sendSnapshot(snapshot: NetWorldSnapshot): void {
    if (!this.isConnected() || !this.state.roomCode || !this.state.isHost) return;
    this.send({ type: 'state_snapshot', snapshot });
  }

  public sendRoomEvent(event: Record<string, unknown>): void {
    if (!this.isConnected() || !this.state.roomCode || !this.state.isHost) return;
    this.send({ type: 'room_event', event });
  }

  public sendDirect(slot: number, payload: Record<string, unknown>): void {
    if (!this.isConnected() || !this.state.roomCode || !this.state.isHost) return;
    this.send({ type: 'direct', slot, payload });
  }

  /** Host only: finish the run and bring everyone back to the lobby. */
  public endGame(): void {
    if (!this.state.isHost) return;
    this.send({ type: 'end_game' });
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'leave_room' });
    }
    this.disconnect();
  }

  public disconnect(): void {
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    this.patchState({
      status: 'disconnected',
      roomCode: null,
      mode: null,
      clientId: null,
      mySlot: 0,
      isHost: false,
      inProgress: false,
      players: [],
      error: null,
    });
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private patchState(partial: Partial<MultiplayerLobbyState>): void {
    this.state = { ...this.state, ...partial };
    this.callbacks.onLobbyChange?.(this.getState());
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type || '');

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
      const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : this.state.players;
      const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode : (this.state.roomCode ?? '');
      const seed = typeof msg.seed === 'string' ? msg.seed : this.state.seed;
      const mode: 'lan' | 'online' = msg.mode === 'lan' ? 'lan' : 'online';
      const me = players.find((p) => p.clientId === this.state.clientId);
      const mySlot = me ? me.slot : this.state.mySlot;
      const isHost = Boolean(me?.isHost);
      this.patchState({
        roomCode,
        mode,
        seed,
        mySlot,
        isHost,
        inProgress: true,
        players,
        error: null,
      });
      this.callbacks.onGameStarted?.({ seed, players, mySlot, isHost, roomCode, mode });
      return;
    }

    if (type === 'remote_input') {
      const slot = typeof msg.slot === 'number' ? msg.slot : -1;
      const command = msg.command as PlayerInputCommand | undefined;
      if (slot >= 0 && slot < MAX_PLAYERS && command) {
        this.callbacks.onRemoteInput?.(slot, command);
      }
      return;
    }

    if (type === 'remote_action') {
      const slot = typeof msg.slot === 'number' ? msg.slot : -1;
      const action = msg.action as RemoteClientAction | undefined;
      if (slot >= 0 && slot < MAX_PLAYERS && action) {
        this.callbacks.onRemoteAction?.(slot, action);
      }
      return;
    }

    if (type === 'state_snapshot') {
      const snapshot = msg.snapshot as NetWorldSnapshot | undefined;
      if (snapshot) {
        this.callbacks.onSnapshot?.(snapshot);
      }
      return;
    }

    if (type === 'room_event') {
      const event = msg.event as Record<string, unknown> | undefined;
      if (event && typeof event === 'object') this.callbacks.onRoomEvent?.(event);
      return;
    }

    if (type === 'direct') {
      const payload = msg.payload as Record<string, unknown> | undefined;
      if (payload && typeof payload === 'object') this.callbacks.onDirect?.(payload);
      return;
    }

    if (type === 'player_left') {
      if (typeof msg.slot === 'number') this.callbacks.onPlayerLeft?.(msg.slot);
      return;
    }

    if (type === 'room_closed') {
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
