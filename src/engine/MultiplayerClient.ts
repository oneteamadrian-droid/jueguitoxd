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
  type: 'select_upgrade' | 'reroll_upgrades' | 'skip_pact' | 'replace_weapon' | 'decline_weapon' | 'interact';
  upgradeId?: string;
  slotIndex?: 0 | 1;
}

export interface MultiplayerClientCallbacks {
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
      const res = await fetch(`/api/rooms${qs}`, { cache: 'no-store' });
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public async fetchNetworkInfo(): Promise<NetworkInfo | null> {
    try {
      const res = await fetch('/api/network-info', { cache: 'no-store' });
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
      const url = `${protocol}//${window.location.host}/api/multiplayer`;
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
          this.patchState({
            status: 'disconnected',
            roomCode: null,
            mode: null,
            isHost: false,
            inProgress: false,
            players: [],
          });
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
      if (slot >= 0 && slot <= 3 && command) {
        this.callbacks.onRemoteInput?.(slot, command);
      }
      return;
    }

    if (type === 'remote_action') {
      const slot = typeof msg.slot === 'number' ? msg.slot : -1;
      const action = msg.action as RemoteClientAction | undefined;
      if (slot >= 0 && slot <= 3 && action) {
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

    if (type === 'error') {
      const message = typeof msg.message === 'string' ? msg.message : 'Error en la sala multijugador.';
      this.patchState({ error: message });
      this.callbacks.onError?.(message);
    }
  }
}
