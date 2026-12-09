import { WebSocket } from 'ws';
import {
  broadcastRoomState,
  buildPublicPlayers,
  clearMemberDisconnectTimer,
  evictExpiredMember,
  removeSocketFromRoom,
  type SocketMembership,
} from './serverRelay.ts';
import {
  sanitizeRoomCode,
  sanitizeSessionToken,
  sessionTokensMatch,
  type MultiplayerRoom,
} from './serverSanitizers.ts';

export interface ReconnectHandlerContext {
  clientWs: WebSocket;
  membership: SocketMembership;
  msg: Record<string, unknown>;
  rooms: Map<string, MultiplayerRoom>;
  socketMembership: WeakMap<WebSocket, SocketMembership>;
  protocolVersion: string;
  reconnectGraceMs: number;
  sendError: (message: string) => void;
}

function sendReject(clientWs: WebSocket, reason: string, message: string): void {
  if (clientWs.readyState === WebSocket.OPEN) {
    clientWs.send(JSON.stringify({ type: 'reconnect_rejected', reason, message }));
    clientWs.send(JSON.stringify({ type: 'error', message }));
  }
}

/**
 * Handles `reconnect_room` for a guest returning with `(roomCode, sessionToken)`
 * within the server's reserved grace window, even when `room.inProgress` is true.
 */
export function handleReconnectRoom(ctx: ReconnectHandlerContext): void {
  const { clientWs, membership, msg, rooms, socketMembership, protocolVersion, reconnectGraceMs } = ctx;

  if (typeof msg.protocol === 'string' && msg.protocol !== protocolVersion) {
    sendReject(
      clientWs,
      'protocol_mismatch',
      'Tu juego es de otra versión que el servidor. Recarga la página (Ctrl+F5) o actualiza la app.',
    );
    return;
  }

  const roomCode = sanitizeRoomCode(msg.roomCode);
  const sessionToken = sanitizeSessionToken(msg.sessionToken);
  if (!roomCode || !sessionToken) {
    sendReject(clientWs, 'invalid_token', 'Código de sala o token de sesión inválido.');
    return;
  }

  const room = rooms.get(roomCode);
  if (!room) {
    sendReject(clientWs, 'room_not_found', `La sala ${roomCode} ya no existe o se cerró.`);
    return;
  }

  const member = room.members.find((m) => sessionTokensMatch(m.sessionToken, sessionToken));
  if (!member) {
    sendReject(clientWs, 'invalid_token', 'Token de sesión inválido o ya expirado.');
    return;
  }

  if (member.isHost) {
    sendReject(clientWs, 'host_cannot_reconnect', 'El anfitrión no puede reconectarse a una sala ya cerrada.');
    return;
  }

  if (!member.connected && member.disconnectedAt !== null && Date.now() - member.disconnectedAt > reconnectGraceMs) {
    evictExpiredMember(room, member, rooms);
    sendReject(clientWs, 'window_expired', 'La ventana de reconexión expiró y tu plaza fue liberada.');
    return;
  }

  // Ensure the new socket isn't attached to some other room first.
  if (membership.roomCode && membership.roomCode !== room.roomCode) {
    removeSocketFromRoom(clientWs, rooms, socketMembership, { preserveOnDisconnect: false });
  }

  clearMemberDisconnectTimer(member);

  // If the previous socket is still lingering (half-open TCP), detach it cleanly before replacing.
  if (member.ws && member.ws !== clientWs) {
    const previousWs = member.ws;
    const prevInfo = socketMembership.get(previousWs);
    if (prevInfo) prevInfo.roomCode = null;
    try {
      previousWs.close(4001, 'replaced_by_reconnect');
    } catch {
      // Ignore already-closing socket
    }
  }

  member.ws = clientWs;
  member.connected = true;
  member.disconnectedAt = null;
  membership.roomCode = room.roomCode;
  membership.clientId = member.clientId;

  broadcastRoomState(room);

  if (clientWs.readyState === WebSocket.OPEN) {
    clientWs.send(
      JSON.stringify({
        type: 'reconnected',
        roomCode: room.roomCode,
        mode: room.mode,
        seed: room.seed,
        inProgress: room.inProgress,
        slot: member.slot,
        clientId: member.clientId,
        sessionToken: member.sessionToken,
        players: buildPublicPlayers(room),
      }),
    );
  }

  const host = room.members.find((m) => m.isHost);
  if (host?.ws && host.ws !== clientWs && host.ws.readyState === WebSocket.OPEN) {
    host.ws.send(JSON.stringify({ type: 'player_reconnected', slot: member.slot }));
  }
}
