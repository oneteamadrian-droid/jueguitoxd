import crypto from 'crypto';
import type { IncomingMessage } from 'http';
import { WebSocket, type WebSocketServer } from 'ws';
import {
  broadcastRoomState,
  buildPublicPlayers,
  clearMemberDisconnectTimer,
  clearRoomDisconnectTimers,
  enableSocketNoDelay,
  handleFastPing,
  isFastSnapshotEnvelope,
  rawDataToUtf8,
  relayRawSnapshotToGuests,
  removeSocketFromRoom,
  type SocketMembership,
} from './serverRelay.ts';
import { handleReconnectRoom } from './serverReconnect.ts';
import {
  generateRoomCode,
  generateSessionToken,
  sanitizeAppearancePayload,
  sanitizeInputCommand,
  sanitizeLobbyLoadoutPayload,
  sanitizePlayerName,
  sanitizeRoomCode,
  sanitizeSeed,
  type MultiplayerRoom,
  type NetRoomMode,
} from './serverSanitizers.ts';
import {
  FixedWindowRateLimiter,
  getClientIp,
  isPlainJsonObject,
  parseJsonObject,
} from './serverSecurity.ts';

export const PROTOCOL_VERSION = '1.17';
export const MAX_ROOMS = 64;
export const MAX_ROOM_PLAYERS = 4;
export const MAX_CONNECTIONS_PER_IP = 16;
/** Sustained 60 Hz continuous input headroom (independent from discrete client_action cap). */
export const MAX_INPUT_MSGS_PER_SEC = 90;
export const MAX_INPUT_BYTES = 512;
export const MAX_CLIENT_ACTIONS_PER_SEC = 25;
export const MAX_SNAPSHOT_MSGS_PER_SEC = 45;
export const MAX_SNAPSHOT_BYTES = 65_536;
export const MAX_PING_MSGS_PER_SEC = 6;
/** Grace period during which a mid-match disconnected guest keeps their slot and can reconnect via sessionToken. */
export const RECONNECT_GRACE_MS = 45_000;
const HEARTBEAT_MS = 20_000;
const ROOM_IDLE_TTL_MS = 6 * 60 * 60 * 1000;

export interface MultiplayerServerOptions {
  trustProxy: boolean;
  maxClientActionsPerSec?: number;
  maxInputMsgsPerSec?: number;
  maxConnectionsPerIp?: number;
  reconnectGraceMs?: number;
}

export interface MultiplayerServerHandle {
  rooms: Map<string, MultiplayerRoom>;
  stopCleanupTimer: () => void;
}

export function attachMultiplayerServer(
  mpWss: WebSocketServer,
  options: MultiplayerServerOptions,
): MultiplayerServerHandle {
  const rooms = new Map<string, MultiplayerRoom>();
  const socketMembership = new WeakMap<WebSocket, SocketMembership>();
  const connectionsPerIp = new Map<string, number>();
  const maxConnectionsPerIp = options.maxConnectionsPerIp ?? MAX_CONNECTIONS_PER_IP;
  const maxClientActionsPerSec = options.maxClientActionsPerSec ?? MAX_CLIENT_ACTIONS_PER_SEC;
  const maxInputMsgsPerSec = options.maxInputMsgsPerSec ?? MAX_INPUT_MSGS_PER_SEC;
  const reconnectGraceMs = options.reconnectGraceMs ?? RECONNECT_GRACE_MS;
  const removeFromRoom = (ws: WebSocket, preserveOnDisconnect = false) =>
    removeSocketFromRoom(ws, rooms, socketMembership, { preserveOnDisconnect, reconnectGraceMs });

  mpWss.on('connection', (clientWs: WebSocket, request: IncomingMessage) => {
    enableSocketNoDelay(request.socket);

    const ip = getClientIp(request, options.trustProxy);
    const open = connectionsPerIp.get(ip) ?? 0;
    if (open >= maxConnectionsPerIp) {
      clientWs.close(1013, 'too_many_connections');
      return;
    }
    connectionsPerIp.set(ip, open + 1);

    const clientId = crypto.randomUUID();
    socketMembership.set(clientWs, { clientId, roomCode: null });
    let alive = true;
    clientWs.on('pong', () => {
      alive = true;
    });
    const heartbeat = setInterval(() => {
      if (!alive) {
        clientWs.terminate();
        return;
      }
      alive = false;
      try {
        clientWs.ping();
      } catch {
        // ignore
      }
    }, HEARTBEAT_MS);
    heartbeat.unref();

    const inputLimiter = new FixedWindowRateLimiter(maxInputMsgsPerSec, 1000);
    const actionLimiter = new FixedWindowRateLimiter(maxClientActionsPerSec, 1000);
    const snapshotLimiter = new FixedWindowRateLimiter(MAX_SNAPSHOT_MSGS_PER_SEC, 1000);
    const pingLimiter = new FixedWindowRateLimiter(MAX_PING_MSGS_PER_SEC, 1000);

    const sendError = (message: string) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', message }));
      }
    };

    clientWs.on('message', (raw) => {
      const { text: rawStr, byteLength } = rawDataToUtf8(raw);

      // Fast-path 1: application-level ping/pong for RTT & jitter telemetry.
      if (handleFastPing(rawStr, byteLength, clientWs, pingLimiter)) {
        return;
      }

      const membership = socketMembership.get(clientWs);
      if (!membership) return;

      // Fast-path 2: zero-reparse snapshot relay from host to room guests.
      if (isFastSnapshotEnvelope(rawStr)) {
        if (byteLength > MAX_SNAPSHOT_BYTES) return;
        if (!membership.roomCode) return;
        const room = rooms.get(membership.roomCode);
        if (!room) return;
        const member = room.members.find((m) => m.ws === clientWs);
        if (!member || !member.isHost) return;
        if (!snapshotLimiter.consume('snapshot').allowed) return;
        relayRawSnapshotToGuests(room, clientWs, rawStr);
        return;
      }

      const msg = parseJsonObject(rawStr);
      if (!msg) {
        sendError('Payload inválido: se esperaba un objeto JSON.');
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'create_room') {
        removeFromRoom(clientWs);
        if (rooms.size >= MAX_ROOMS) {
          sendError('Servidor de salas lleno. Intenta de nuevo en unos momentos.');
          return;
        }
        if (typeof msg.protocol === 'string' && msg.protocol !== PROTOCOL_VERSION) {
          sendError('Tu juego es de otra versión que el servidor. Recarga la página (Ctrl+F5) o actualiza la app.');
          return;
        }
        const mode: NetRoomMode = msg.mode === 'lan' ? 'lan' : 'online';
        const roomCode = generateRoomCode(rooms);
        const seed = sanitizeSeed(msg.seed);
        const name = sanitizePlayerName(msg.playerName, 'J1');
        const appearance = sanitizeAppearancePayload(msg.appearance, 0);
        const loadout = sanitizeLobbyLoadoutPayload(msg.loadout);

        const room: MultiplayerRoom = {
          roomCode,
          mode,
          seed,
          inProgress: false,
          createdAt: Date.now(),
          members: [
            {
              clientId,
              sessionToken: generateSessionToken(),
              ws: clientWs,
              slot: 0,
              name,
              ready: true,
              isHost: true,
              connected: true,
              disconnectedAt: null,
              disconnectTimer: null,
              appearance,
              ...(loadout ? { loadout } : {}),
            },
          ],
        };
        rooms.set(roomCode, room);
        membership.roomCode = roomCode;
        broadcastRoomState(room);
        return;
      }

      if (type === 'join_room') {
        removeFromRoom(clientWs);
        if (typeof msg.protocol === 'string' && msg.protocol !== PROTOCOL_VERSION) {
          sendError('Tu juego es de otra versión que el servidor. Recarga la página (Ctrl+F5) o actualiza la app.');
          return;
        }
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const room = rooms.get(roomCode);
        if (!room) {
          sendError(`No se encontró ninguna sala con código ${roomCode || 'vacío'}.`);
          return;
        }
        if (room.inProgress) {
          sendError('La partida de esa sala ya está en curso.');
          return;
        }
        if (room.members.length >= MAX_ROOM_PLAYERS) {
          sendError(`La sala ya alcanzó el límite de ${MAX_ROOM_PLAYERS} jugadores.`);
          return;
        }

        const usedSlots = new Set(room.members.map((m) => m.slot));
        let assignedSlot = 0;
        for (let s = 0; s < MAX_ROOM_PLAYERS; s++) {
          if (!usedSlots.has(s)) {
            assignedSlot = s;
            break;
          }
        }
        const baseName = sanitizePlayerName(msg.playerName, `J${assignedSlot + 1}`);
        const taken = new Set(room.members.map((m) => m.name.toLowerCase()));
        let name = baseName;
        for (let n = 2; taken.has(name.toLowerCase()) && n < 20; n++) {
          name = `${baseName.slice(0, 13)} ${n}`;
        }
        const appearance = sanitizeAppearancePayload(msg.appearance, assignedSlot);
        const loadout = sanitizeLobbyLoadoutPayload(msg.loadout);
        room.members.push({
          clientId,
          sessionToken: generateSessionToken(),
          ws: clientWs,
          slot: assignedSlot,
          name,
          ready: true,
          isHost: false,
          connected: true,
          disconnectedAt: null,
          disconnectTimer: null,
          appearance,
          ...(loadout ? { loadout } : {}),
        });
        membership.roomCode = roomCode;
        broadcastRoomState(room);
        return;
      }

      if (type === 'reconnect_room') {
        handleReconnectRoom({
          clientWs,
          membership,
          msg,
          rooms,
          socketMembership,
          protocolVersion: PROTOCOL_VERSION,
          reconnectGraceMs,
          sendError,
        });
        return;
      }

      if (type === 'leave_room') {
        removeFromRoom(clientWs, false);
        return;
      }

      if (!membership.roomCode) return;
      const room = rooms.get(membership.roomCode);
      if (!room) return;
      const member = room.members.find((m) => m.ws === clientWs);
      if (!member) return;

      if (type === 'set_ready') {
        member.ready = Boolean(msg.ready);
        broadcastRoomState(room);
        return;
      }

      if (type === 'update_appearance') {
        member.appearance = sanitizeAppearancePayload(msg.appearance, member.slot);
        if (msg.loadout !== undefined) {
          member.loadout = sanitizeLobbyLoadoutPayload(msg.loadout);
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'start_game') {
        if (!member.isHost) {
          sendError('Solo el anfitrión puede iniciar la partida.');
          return;
        }
        if (room.inProgress) return;
        room.inProgress = true;
        const publicPlayers = buildPublicPlayers(room);
        for (const m of room.members) {
          if (m.ws && m.ws.readyState === WebSocket.OPEN) {
            m.ws.send(
              JSON.stringify({
                type: 'game_started',
                roomCode: room.roomCode,
                mode: room.mode,
                seed: room.seed,
                players: publicPlayers,
              }),
            );
          }
        }
        return;
      }

      if (type === 'input') {
        if (byteLength > MAX_INPUT_BYTES) return;
        if (!inputLimiter.consume('input').allowed) return;
        const command = sanitizeInputCommand(msg.command);
        if (!command) return;
        const host = room.members.find((m) => m.isHost);
        if (host?.ws && host.ws !== clientWs && host.ws.readyState === WebSocket.OPEN) {
          host.ws.send(
            JSON.stringify({
              type: 'remote_input',
              slot: member.slot,
              command,
            }),
          );
        }
        return;
      }

      if (type === 'client_action') {
        if (!actionLimiter.consume('client_action').allowed) {
          sendError('Demasiadas acciones por segundo.');
          return;
        }
        const action = msg.action;
        if (!isPlainJsonObject(action) || typeof action.type !== 'string') {
          sendError('Acción inválida.');
          return;
        }
        const host = room.members.find((m) => m.isHost);
        if (host?.ws && host.ws !== clientWs && host.ws.readyState === WebSocket.OPEN) {
          host.ws.send(
            JSON.stringify({
              type: 'remote_action',
              slot: member.slot,
              action,
            }),
          );
        }
        return;
      }

      if (type === 'end_game') {
        if (!member.isHost) return;
        room.inProgress = false;
        // Evict any guests who stayed disconnected when returning to the lobby.
        room.members = room.members.filter((m) => {
          if (!m.connected) {
            clearMemberDisconnectTimer(m);
            return false;
          }
          m.ready = m.isHost;
          return true;
        });
        room.members.forEach((m, i) => {
          m.slot = i;
        });
        broadcastRoomState(room);
        return;
      }

      if (type === 'room_event') {
        if (!member.isHost || !isPlainJsonObject(msg.event)) return;
        const serialized = JSON.stringify({ type: 'room_event', event: msg.event });
        for (const m of room.members) {
          if (m.ws && m.ws !== clientWs && m.ws.readyState === WebSocket.OPEN) m.ws.send(serialized);
        }
        return;
      }

      if (type === 'direct') {
        if (!member.isHost || !isPlainJsonObject(msg.payload)) return;
        const targetSlot = typeof msg.slot === 'number' ? msg.slot : -1;
        const target = room.members.find((m) => m.slot === targetSlot && m.ws && m.ws !== clientWs);
        if (target?.ws && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(JSON.stringify({ type: 'direct', payload: msg.payload }));
        }
        return;
      }

      if (type === 'state_snapshot') {
        if (byteLength > MAX_SNAPSHOT_BYTES) return;
        if (!member.isHost || !isPlainJsonObject(msg.snapshot)) return;
        if (!snapshotLimiter.consume('snapshot').allowed) return;
        const serialized = JSON.stringify({
          type: 'state_snapshot',
          snapshot: msg.snapshot,
        });
        relayRawSnapshotToGuests(room, clientWs, serialized);
      }
    });

    const cleanup = () => {
      clearInterval(heartbeat);
      const n = connectionsPerIp.get(ip) ?? 1;
      if (n <= 1) connectionsPerIp.delete(ip);
      else connectionsPerIp.set(ip, n - 1);
      removeFromRoom(clientWs, true);
    };
    let cleaned = false;
    const cleanupOnce = () => {
      if (cleaned) return;
      cleaned = true;
      cleanup();
    };
    clientWs.on('close', cleanupOnce);
    clientWs.on('error', cleanupOnce);
  });

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (now - room.createdAt > ROOM_IDLE_TTL_MS) {
        clearRoomDisconnectTimers(room);
        rooms.delete(code);
      }
    }
  }, 10 * 60 * 1000);
  cleanupTimer.unref();

  return {
    rooms,
    stopCleanupTimer: () => {
      clearInterval(cleanupTimer);
      for (const room of rooms.values()) clearRoomDisconnectTimers(room);
    },
  };
}
