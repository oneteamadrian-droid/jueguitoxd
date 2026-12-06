import type { Duplex } from 'stream';
import { WebSocket, type RawData } from 'ws';
import type { MultiplayerRoom } from './serverSanitizers.ts';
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
    if (m.ws !== hostWs && m.ws.readyState === WebSocket.OPEN) {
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

export function broadcastRoomState(room: MultiplayerRoom): void {
  const publicPlayers = room.members.map((m) => ({
    clientId: m.clientId,
    slot: m.slot,
    name: m.name,
    ready: m.ready,
    isHost: m.isHost,
    appearance: m.appearance,
  }));
  for (const member of room.members) {
    if (member.ws.readyState === WebSocket.OPEN) {
      member.ws.send(
        JSON.stringify({
          type: 'room_state',
          roomCode: room.roomCode,
          mode: room.mode,
          seed: room.seed,
          inProgress: room.inProgress,
          clientId: member.clientId,
          players: publicPlayers,
        }),
      );
    }
  }
}

export function removeSocketFromRoom(
  ws: WebSocket,
  rooms: Map<string, MultiplayerRoom>,
  socketMembership: WeakMap<WebSocket, SocketMembership>,
): void {
  const info = socketMembership.get(ws);
  if (!info || !info.roomCode) return;
  const room = rooms.get(info.roomCode);
  info.roomCode = null;
  if (!room) return;

  const idx = room.members.findIndex((m) => m.ws === ws);
  if (idx === -1) return;
  const removed = room.members[idx];
  room.members.splice(idx, 1);

  if (room.members.length === 0) {
    rooms.delete(room.roomCode);
    return;
  }

  if (removed.isHost && room.inProgress) {
    const closed = JSON.stringify({ type: 'room_closed', reason: 'host_left' });
    for (const m of room.members) {
      const mi = socketMembership.get(m.ws);
      if (mi) mi.roomCode = null;
      if (m.ws.readyState === WebSocket.OPEN) m.ws.send(closed);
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
    room.members[0].isHost = true;
    room.members[0].ready = true;
  }

  if (room.inProgress) {
    const host = room.members.find((m) => m.isHost);
    if (host && host.ws.readyState === WebSocket.OPEN) {
      host.ws.send(JSON.stringify({ type: 'player_left', slot: removed.slot }));
    }
  }
  broadcastRoomState(room);
}
