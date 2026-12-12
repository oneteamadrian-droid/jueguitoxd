import type { Duplex } from 'stream';
import { WebSocket, type RawData } from 'ws';
import type { MultiplayerRoom, RoomMember } from './serverSanitizers.ts';
import { FixedWindowRateLimiter, parseJsonObject } from './serverSecurity.ts';

const SNAPSHOT_PREFIX = '{"type":"state_snapshot","snapshot":{';
const PING_PREFIX = '{"type":"ping"';

/** Enables TCP_NODELAY on any underlying TCP socket to eliminate Nagle batching stalls. */
export function enableSocketNoDelay(socket: Duplex | null | undefined): void {
  if (!socket) return;
  const tcp = socket as Duplex & { setNoDelay?: (noDelay?: boolean) => void };
  if (typeof tcp.setNoDelay === 'function') {
    try {
      tcp.setNoDelay(true);
    } catch {
      // Ignore if socket already destroyed
    }
  }
}

export function rawDataToUtf8(raw: RawData): { text: string; byteLength: number } {
  if (typeof raw === 'string') {
    return { text: raw, byteLength: Buffer.byteLength(raw) };
  }
  if (Buffer.isBuffer(raw)) {
    return { text: raw.toString('utf8'), byteLength: raw.length };
  }
  if (Array.isArray(raw)) {
    const joined = Buffer.concat(raw);
    return { text: joined.toString('utf8'), byteLength: joined.length };
  }
  const buf = Buffer.from(raw);
  return { text: buf.toString('utf8'), byteLength: buf.length };
}

/**
 * Fast envelope check for host-emitted `state_snapshot` frames so the relay can forward
 * the exact UTF-8 payload to room guests without deep JSON.parse + JSON.stringify overhead.
 */
export function isFastSnapshotEnvelope(rawStr: string): boolean {
  return rawStr.length > SNAPSHOT_PREFIX.length + 2 && rawStr.startsWith(SNAPSHOT_PREFIX) && rawStr.endsWith('}}');
}

export function isFastPingPrefix(rawStr: string): boolean {
  return rawStr.startsWith(PING_PREFIX);
}

/** Broadcasts a host's raw snapshot frame directly to every open guest socket in the room. */
export function relayRawSnapshotToGuests(room: MultiplayerRoom, hostWs: WebSocket, rawStr: string): void {
  for (let i = 0; i < room.members.length; i++) {
    const m = room.members[i];
    if (m.ws && m.ws !== hostWs && m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(rawStr);
    }
  }
}

/** Handles lightweight application-level ping/pong for client RTT & jitter telemetry. */
export function handleFastPing(
  rawStr: string,
  byteLength: number,
  clientWs: WebSocket,
  pingLimiter: FixedWindowRateLimiter,
): boolean {
  if (!isFastPingPrefix(rawStr)) return false;
  if (byteLength > 128 || !pingLimiter.consume('ping').allowed) return true;
  const msg = parseJsonObject(rawStr);
  if (!msg || msg.type !== 'ping') return false;
  const id = typeof msg.id === 'number' && Number.isFinite(msg.id) ? Math.floor(msg.id) : 0;
  const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? Math.floor(msg.t) : 0;
  if (clientWs.readyState === WebSocket.OPEN) {
    clientWs.send(JSON.stringify({ type: 'pong', id, t }));
  }
  return true;
}

export interface SocketMembership {
  clientId: string;
  roomCode: string | null;
}

export function clearMemberDisconnectTimer(member: RoomMember): void {
  if (member.disconnectTimer !== null) {
    clearTimeout(member.disconnectTimer);
    member.disconnectTimer = null;
  }
}

export function clearRoomDisconnectTimers(room: MultiplayerRoom): void {
  for (const member of room.members) {
    clearMemberDisconnectTimer(member);
  }
}

export function buildPublicPlayers(room: MultiplayerRoom) {
  return room.members.map((m) => ({
    clientId: m.clientId,
    slot: m.slot,
    name: m.name,
    ready: m.ready,
    isHost: m.isHost,
    connected: m.connected,
    appearance: m.appearance,
    ...(m.loadout ? { loadout: m.loadout } : {}),
  }));
}

export function broadcastRoomState(room: MultiplayerRoom): void {
  const publicPlayers = buildPublicPlayers(room);
  for (const member of room.members) {
    if (member.ws && member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(
        JSON.stringify({
          type: 'room_state',
          roomCode: room.roomCode,
          mode: room.mode,
          seed: room.seed,
          inProgress: room.inProgress,
          clientId: member.clientId,
          sessionToken: member.sessionToken,
          players: publicPlayers,
        }),
      );
    }
  }
}

export function evictExpiredMember(
  room: MultiplayerRoom,
  member: RoomMember,
  rooms: Map<string, MultiplayerRoom>,
): void {
  clearMemberDisconnectTimer(member);
  if (rooms.get(room.roomCode) !== room) return;
  if (member.connected || member.ws !== null) return;
  const idx = room.members.indexOf(member);
  if (idx === -1) return;
  room.members.splice(idx, 1);

  if (room.members.length === 0) {
    rooms.delete(room.roomCode);
    return;
  }

  if (room.inProgress) {
    const host = room.members.find((m) => m.isHost);
    if (host?.ws && host.ws.readyState === WebSocket.OPEN) {
      host.ws.send(JSON.stringify({ type: 'player_left', slot: member.slot }));
    }
  }
  broadcastRoomState(room);
}

export interface RemoveSocketOptions {
  preserveOnDisconnect?: boolean;
  reconnectGraceMs?: number;
}

export function removeSocketFromRoom(
  ws: WebSocket,
  rooms: Map<string, MultiplayerRoom>,
  socketMembership: WeakMap<WebSocket, SocketMembership>,
  options: RemoveSocketOptions = {},
): void {
  const info = socketMembership.get(ws);
  if (!info || !info.roomCode) return;
  const room = rooms.get(info.roomCode);
  info.roomCode = null;
  if (!room) return;

  const idx = room.members.findIndex((m) => m.ws === ws);
  if (idx === -1) return;
  const removed = room.members[idx];

  // Mid-match unexpected guest disconnect: reserve slot during grace window instead of immediate eviction.
  if (options.preserveOnDisconnect && room.inProgress && !removed.isHost) {
    const graceMs = Math.max(0, options.reconnectGraceMs ?? 45_000);
    clearMemberDisconnectTimer(removed);
    removed.ws = null;
    removed.connected = false;
    removed.disconnectedAt = Date.now();
    if (graceMs > 0) {
      const timer = setTimeout(() => {
        evictExpiredMember(room, removed, rooms);
      }, graceMs);
      timer.unref();
      removed.disconnectTimer = timer;
      const host = room.members.find((m) => m.isHost);
      if (host?.ws && host.ws.readyState === WebSocket.OPEN) {
        host.ws.send(JSON.stringify({ type: 'player_disconnected', slot: removed.slot, graceMs }));
      }
      broadcastRoomState(room);
      return;
    }
  }

  clearMemberDisconnectTimer(removed);
  room.members.splice(idx, 1);

  if (room.members.length === 0) {
    clearRoomDisconnectTimers(room);
    rooms.delete(room.roomCode);
    return;
  }

  if (removed.isHost && room.inProgress) {
    clearRoomDisconnectTimers(room);
    const closed = JSON.stringify({ type: 'room_closed', reason: 'host_left' });
    for (const m of room.members) {
      if (m.ws) {
        const mi = socketMembership.get(m.ws);
        if (mi) mi.roomCode = null;
        if (m.ws.readyState === WebSocket.OPEN) m.ws.send(closed);
      }
    }
    rooms.delete(room.roomCode);
    return;
  }

  if (!room.inProgress) {
    room.members.forEach((m, i) => {
      m.slot = i;
    });
  }
  if (removed.isHost && room.members.length > 0) {
    const nextHost = room.members.find((m) => m.connected) ?? room.members[0];
    nextHost.isHost = true;
    nextHost.ready = true;
  }

  if (room.inProgress) {
    const host = room.members.find((m) => m.isHost);
    if (host?.ws && host.ws.readyState === WebSocket.OPEN) {
      host.ws.send(JSON.stringify({ type: 'player_left', slot: removed.slot }));
    }
  }
  broadcastRoomState(room);
}
