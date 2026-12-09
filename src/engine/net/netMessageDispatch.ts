import { MAX_PLAYERS } from '../../core/config';
import type { LobbyPlayerInfo, NetWorldSnapshot, PlayerInputCommand } from '../../core/types';
import type { CompactWireSnapshot, MultiplayerLobbyState, RemoteClientAction } from './netProtocol';
import type { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from './netSnapshotCodec';
import type { NetTelemetry } from './netTelemetry';

export interface MultiplayerClientCallbacks {
  onRoomEvent?: (event: Record<string, unknown>) => void;
  onDirect?: (payload: Record<string, unknown>) => void;
  onRoomClosed?: (reason: string) => void;
  onPlayerLeft?: (slot: number) => void;
  onPlayerDisconnected?: (slot: number, graceMs: number) => void;
  onPlayerReconnected?: (slot: number) => void;
  onReconnecting?: (info: { attempt: number; delayMs: number; remainingMs: number }) => void;
  onReconnected?: (payload: {
    roomCode: string;
    mode: 'lan' | 'online';
    seed: string;
    slot: number;
    players: LobbyPlayerInfo[];
    inProgress: boolean;
  }) => void;
  onDisconnected?: (reason?: string) => void;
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
  onHandlerError?: (msgType: string, error: unknown) => void;
}

export interface MessageDispatchContext {
  readonly encoder: SnapshotDeltaEncoder;
  readonly decoder: SnapshotDeltaDecoder;
  readonly telemetry: NetTelemetry;
  readonly callbacks: MultiplayerClientCallbacks;
  readonly reconnectWindowMs: number;
  readonly getState: () => MultiplayerLobbyState;
  readonly patchState: (partial: Partial<MultiplayerLobbyState>) => void;
  readonly setSessionToken: (token: string | null) => void;
  readonly onReconnectAccepted: () => void;
  readonly onReconnectRejected: (reason: string) => void;
  readonly onRoomClosedCleanup: () => void;
}

export function dispatchServerMessage(
  ctx: MessageDispatchContext,
  msg: Record<string, unknown>,
  rawLength: number,
): void {
  const type = String(msg.type || '');
  const state = ctx.getState();

  if (type === 'state_snapshot') {
    const rawSnap = msg.snapshot as CompactWireSnapshot | NetWorldSnapshot | undefined;
    if (rawSnap) {
      ctx.telemetry.recordSnapshot(rawLength);
      ctx.callbacks.onSnapshot?.(ctx.decoder.decode(rawSnap));
    }
    return;
  }
  if (type === 'remote_input') {
    const slot = typeof msg.slot === 'number' ? msg.slot : -1;
    const command = msg.command as PlayerInputCommand | undefined;
    if (slot >= 0 && slot < MAX_PLAYERS && command) ctx.callbacks.onRemoteInput?.(slot, command);
    return;
  }
  if (type === 'pong') {
    if (typeof msg.id === 'number') ctx.telemetry.recordPong(msg.id);
    return;
  }
  if (type === 'remote_action') {
    const slot = typeof msg.slot === 'number' ? msg.slot : -1;
    const action = msg.action as RemoteClientAction | undefined;
    if (slot >= 0 && slot < MAX_PLAYERS && action) ctx.callbacks.onRemoteAction?.(slot, action);
    return;
  }
  if (type === 'room_event') {
    const event = msg.event as Record<string, unknown> | undefined;
    if (event && typeof event === 'object') {
      if (event.kind === 'room' || event.kind === 'run_start') ctx.decoder.reset();
      ctx.callbacks.onRoomEvent?.(event);
    }
    return;
  }
  if (type === 'direct') {
    const payload = msg.payload as Record<string, unknown> | undefined;
    if (payload && typeof payload === 'object') {
      if (payload.kind === 'room_sync') ctx.decoder.reset();
      ctx.callbacks.onDirect?.(payload);
    }
    return;
  }
  if (type === 'room_state') {
    const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : [];
    const clientId = typeof msg.clientId === 'string' ? msg.clientId : state.clientId;
    if (typeof msg.sessionToken === 'string' && msg.sessionToken.length > 0) {
      ctx.setSessionToken(msg.sessionToken);
    }
    const me = players.find((p) => p.clientId === clientId);
    ctx.patchState({
      roomCode: typeof msg.roomCode === 'string' ? msg.roomCode : null,
      mode: msg.mode === 'lan' || msg.mode === 'online' ? msg.mode : null,
      seed: typeof msg.seed === 'string' ? msg.seed : state.seed,
      clientId,
      mySlot: me ? me.slot : state.mySlot,
      isHost: Boolean(me?.isHost),
      inProgress: Boolean(msg.inProgress),
      players,
      error: null,
    });
    return;
  }
  if (type === 'reconnected') {
    ctx.onReconnectAccepted();
    ctx.encoder.reset();
    ctx.decoder.reset();
    const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : state.players;
    const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode : (state.roomCode ?? '');
    const seed = typeof msg.seed === 'string' ? msg.seed : state.seed;
    const mode: 'lan' | 'online' = msg.mode === 'lan' ? 'lan' : 'online';
    const clientId = typeof msg.clientId === 'string' ? msg.clientId : state.clientId;
    const slot = typeof msg.slot === 'number' ? msg.slot : state.mySlot;
    const inProgress = Boolean(msg.inProgress);
    if (typeof msg.sessionToken === 'string' && msg.sessionToken.length > 0) {
      ctx.setSessionToken(msg.sessionToken);
    }
    ctx.patchState({
      status: 'connected',
      roomCode,
      mode,
      seed,
      clientId,
      mySlot: slot,
      isHost: false,
      inProgress,
      players,
      error: null,
      reconnectAttempt: 0,
      reconnectRemainingMs: 0,
    });
    ctx.callbacks.onReconnected?.({ roomCode, mode, seed, slot, players, inProgress });
    return;
  }
  if (type === 'reconnect_rejected') {
    ctx.onReconnectRejected(typeof msg.reason === 'string' ? msg.reason : 'rejected');
    return;
  }
  if (type === 'game_started') {
    ctx.encoder.reset();
    ctx.decoder.reset();
    const players = Array.isArray(msg.players) ? (msg.players as LobbyPlayerInfo[]) : state.players;
    const roomCode = typeof msg.roomCode === 'string' ? msg.roomCode : (state.roomCode ?? '');
    const seed = typeof msg.seed === 'string' ? msg.seed : state.seed;
    const mode: 'lan' | 'online' = msg.mode === 'lan' ? 'lan' : 'online';
    const me = players.find((p) => p.clientId === state.clientId);
    const mySlot = me ? me.slot : state.mySlot;
    const isHost = Boolean(me?.isHost);
    ctx.patchState({ roomCode, mode, seed, mySlot, isHost, inProgress: true, players, error: null });
    ctx.callbacks.onGameStarted?.({ seed, players, mySlot, isHost, roomCode, mode });
    return;
  }
  if (type === 'player_disconnected') {
    if (typeof msg.slot === 'number') {
      const graceMs = typeof msg.graceMs === 'number' ? msg.graceMs : ctx.reconnectWindowMs;
      ctx.callbacks.onPlayerDisconnected?.(msg.slot, graceMs);
    }
    return;
  }
  if (type === 'player_reconnected') {
    if (typeof msg.slot === 'number') ctx.callbacks.onPlayerReconnected?.(msg.slot);
    return;
  }
  if (type === 'player_left') {
    if (typeof msg.slot === 'number') ctx.callbacks.onPlayerLeft?.(msg.slot);
    return;
  }
  if (type === 'room_closed') {
    ctx.onRoomClosedCleanup();
    ctx.encoder.reset();
    ctx.decoder.reset();
    ctx.patchState({ roomCode: null, mode: null, isHost: false, inProgress: false, players: [] });
    ctx.callbacks.onRoomClosed?.(typeof msg.reason === 'string' ? msg.reason : 'closed');
    return;
  }
  if (type === 'error') {
    const message = typeof msg.message === 'string' ? msg.message : 'Error en la sala multijugador.';
    ctx.patchState({ error: message });
    ctx.callbacks.onError?.(message);
  }
}
