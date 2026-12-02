import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import { createServer as createHttpServer } from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_PORT = Number(process.env.PORT || 3000);
/** Real listening port (differs from BASE_PORT only when the desktop app had to pick the next free one). */
let PORT = BASE_PORT;
const EMBEDDED = process.env.EMBEDDED_SERVER === '1';
/** Version of the wire protocol: host and joiners must match or the match would desync. */
const PROTOCOL_VERSION = '1.0';
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ORION_SYSTEM_INSTRUCTION = `Eres ORION, una IA táctica de combate estilo Halo (seria, leal, ligeramente sarcástica y épica) integrada en el casco del jugador dentro del roguelike "Solo un Roguelike Normal" (creado por oneteamadrian).
Reglas estrictas:
- Habla SIEMPRE en español neutro/latinoamericano natural, con respuestas breves, tácticas y enérgicas (1 a 2 frases cortas por turno para no interrumpir la acción).
- Aconseja al jugador sobre sus armas (máximo 2 equipadas), su maná (se recupera al acertar disparos o usando la espada cuerpo a cuerpo), el Pulso de Ruptura (tecla C), sinergias elementales (hielo + veneno/fuego), herreros, curanderos, santuarios y jefes cada 3 etapas.
- Reacciona cuando recibas actualizaciones de telemetría de combate (jefe activo, poca vida, cambio de bioma) con estilo de radio militar espacial.`;

interface ClientLivePayload {
  audio?: string;
  context?: string;
}

type NetRoomMode = 'lan' | 'online';

interface SafeAppearance {
  helmet: 'spartan' | 'reaper' | 'cyber' | 'knight' | 'oni';
  backGear: 'jetpack' | 'cape' | 'katana' | 'halo_ring' | 'core';
  shoulderStyle: 'heavy' | 'scarf' | 'spiked' | 'sleek';
  armorColor: string;
  visorColor: string;
}

interface RoomMember {
  clientId: string;
  ws: WebSocket;
  slot: number;
  name: string;
  ready: boolean;
  isHost: boolean;
  appearance: SafeAppearance;
}

interface MultiplayerRoom {
  roomCode: string;
  mode: NetRoomMode;
  seed: string;
  inProgress: boolean;
  createdAt: number;
  members: RoomMember[];
}

const MAX_ROOMS = 64;
const MAX_ROOM_PLAYERS = 6;
const MAX_CONNECTIONS_PER_IP = 16;
const MAX_INPUT_MSGS_PER_SEC = 90;
const HEARTBEAT_MS = 20_000;
const ROOM_IDLE_TTL_MS = 6 * 60 * 60 * 1000;
const VALID_HELMETS = new Set(['spartan', 'reaper', 'cyber', 'knight', 'oni']);
const VALID_BACK = new Set(['jetpack', 'cape', 'katana', 'halo_ring', 'core']);
const VALID_SHOULDERS = new Set(['heavy', 'scarf', 'spiked', 'sleek']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeSeed(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
    if (cleaned.length >= 3) return cleaned;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

function sanitizeAppearancePayload(raw: unknown, slot: number): SafeAppearance {
  const defaults: SafeAppearance[] = [
    { helmet: 'spartan', backGear: 'jetpack', shoulderStyle: 'heavy', armorColor: '#475569', visorColor: '#38bdf8' },
    { helmet: 'cyber', backGear: 'core', shoulderStyle: 'sleek', armorColor: '#1e3a4c', visorColor: '#34d399' },
    { helmet: 'reaper', backGear: 'cape', shoulderStyle: 'scarf', armorColor: '#3b2d4d', visorColor: '#fbbf24' },
    { helmet: 'oni', backGear: 'katana', shoulderStyle: 'spiked', armorColor: '#3f2438', visorColor: '#f472b6' },
    { helmet: 'knight', backGear: 'halo_ring', shoulderStyle: 'sleek', armorColor: '#4a3b1e', visorColor: '#fb923c' },
    { helmet: 'cyber', backGear: 'katana', shoulderStyle: 'scarf', armorColor: '#2e2a4a', visorColor: '#a78bfa' },
  ];
  const base = defaults[Math.max(0, Math.min(defaults.length - 1, Math.floor(slot) || 0))];
  if (!raw || typeof raw !== 'object') return { ...base };
  const obj = raw as Record<string, unknown>;
  return {
    helmet: VALID_HELMETS.has(String(obj.helmet)) ? (obj.helmet as SafeAppearance['helmet']) : base.helmet,
    backGear: VALID_BACK.has(String(obj.backGear)) ? (obj.backGear as SafeAppearance['backGear']) : base.backGear,
    shoulderStyle: VALID_SHOULDERS.has(String(obj.shoulderStyle))
      ? (obj.shoulderStyle as SafeAppearance['shoulderStyle'])
      : base.shoulderStyle,
    armorColor:
      typeof obj.armorColor === 'string' && HEX_COLOR_RE.test(obj.armorColor) ? obj.armorColor : base.armorColor,
    visorColor:
      typeof obj.visorColor === 'string' && HEX_COLOR_RE.test(obj.visorColor) ? obj.visorColor : base.visorColor,
  };
}

function clampFinite(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeInputCommand(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const out: Record<string, unknown> = {
    moveX: clampFinite(obj.moveX, -1, 1, 0),
    moveY: clampFinite(obj.moveY, -1, 1, 0),
    aimAngle: clampFinite(obj.aimAngle, -Math.PI * 4, Math.PI * 4, 0),
    hasExplicitAim: Boolean(obj.hasExplicitAim),
    primaryHeld: Boolean(obj.primaryHeld),
    primaryJustPressed: Boolean(obj.primaryJustPressed),
    secondaryHeld: Boolean(obj.secondaryHeld),
    dashPressed: Boolean(obj.dashPressed),
    meleePressed: Boolean(obj.meleePressed),
    abilityPressed: Boolean(obj.abilityPressed),
    interactPressed: Boolean(obj.interactPressed),
  };
  if (typeof obj.aimWorldX === 'number' && Number.isFinite(obj.aimWorldX)) {
    out.aimWorldX = clampFinite(obj.aimWorldX, -500, 3000, 0);
  }
  if (typeof obj.aimWorldY === 'number' && Number.isFinite(obj.aimWorldY)) {
    out.aimWorldY = clampFinite(obj.aimWorldY, -500, 3000, 0);
  }
  if (obj.weaponSwitchSlot === 0 || obj.weaponSwitchSlot === 1) {
    out.weaponSwitchSlot = obj.weaponSwitchSlot;
  }
  if (obj.cycleWeaponDelta === 1 || obj.cycleWeaponDelta === -1) {
    out.cycleWeaponDelta = obj.cycleWeaponDelta;
  }
  return out;
}

function getLocalLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal && net.address) {
        addresses.push(net.address);
      }
    }
  }
  return Array.from(new Set(addresses));
}

function generateRoomCode(existing: Map<string, MultiplayerRoom>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 40; tries++) {
    let code = '';
    const bytes = crypto.randomBytes(5);
    for (let i = 0; i < 5; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  // Read-only lobby endpoints may be called from a client hosted on another origin (e.g. GitHub Pages).
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const rooms = new Map<string, MultiplayerRoom>();
  const socketMembership = new WeakMap<WebSocket, { clientId: string; roomCode: string | null }>();

  const broadcastRoomState = (room: MultiplayerRoom) => {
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
  };

  const removeFromRoom = (ws: WebSocket) => {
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

    // The match state lives in the host's browser: if the host leaves mid-run the run cannot continue.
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

    // Lobby: reassign contiguous slots and migrate host if needed
    if (!room.inProgress) {
      room.members.forEach((m, i) => {
        m.slot = i;
      });
    }
    if (removed.isHost && room.members.length > 0) {
      room.members[0].isHost = true;
      room.members[0].ready = true;
    }

    // Tell the host that a squad member dropped so it can remove their avatar.
    if (room.inProgress) {
      const host = room.members.find((m) => m.isHost);
      if (host && host.ws.readyState === WebSocket.OPEN) {
        host.ws.send(JSON.stringify({ type: 'player_left', slot: removed.slot }));
      }
    }
    broadcastRoomState(room);
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      multiplayerRooms: rooms.size,
      maxPlayersPerRoom: MAX_ROOM_PLAYERS,
      version: '1.0.0',
      protocol: PROTOCOL_VERSION,
    });
  });

  app.get('/api/network-info', (req, res) => {
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : `localhost:${PORT}`;
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    res.json({
      port: PORT,
      lanAddresses: getLocalLanAddresses(),
      originHint: `${proto}://${hostHeader}`,
    });
  });

  app.get('/api/rooms', (req, res) => {
    const modeFilter = req.query.mode === 'lan' || req.query.mode === 'online' ? req.query.mode : null;
    const list = Array.from(rooms.values())
      .filter((r) => !r.inProgress && r.members.length > 0 && (!modeFilter || r.mode === modeFilter))
      .map((r) => ({
        roomCode: r.roomCode,
        hostName: r.members.find((m) => m.isHost)?.name ?? 'Anfitrión',
        mode: r.mode,
        seed: r.seed,
        playerCount: r.members.length,
        maxPlayers: MAX_ROOM_PLAYERS,
        inProgress: r.inProgress,
      }));
    res.json({ rooms: list });
  });

  const httpServer = createHttpServer(app);

  // Real-time voice conversation WebSocket bridge using Gemini Live API (gemini-3.8-live)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

  // Real-time LAN & Online co-op multiplayer room server (up to 6 players per room)
  const mpWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url ?? '').split('?')[0];
    if (pathname === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/api/multiplayer') {
      mpWss.handleUpgrade(request, socket, head, (ws) => {
        mpWss.emit('connection', ws, request);
      });
    }
  });

  const connectionsPerIp = new Map<string, number>();

  mpWss.on('connection', (clientWs: WebSocket, request: import('http').IncomingMessage) => {
    const ip = String(request.headers['x-forwarded-for'] ?? request.socket.remoteAddress ?? 'unknown').split(',')[0].trim();
    const open = connectionsPerIp.get(ip) ?? 0;
    if (open >= MAX_CONNECTIONS_PER_IP) {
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
    let inputWindowStart = Date.now();
    let inputWindowCount = 0;

    const sendError = (message: string) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', message }));
      }
    };

    clientWs.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || '');
      const membership = socketMembership.get(clientWs);
      if (!membership) return;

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

        const room: MultiplayerRoom = {
          roomCode,
          mode,
          seed,
          inProgress: false,
          createdAt: Date.now(),
          members: [
            {
              clientId,
              ws: clientWs,
              slot: 0,
              name,
              ready: true,
              isHost: true,
              appearance,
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
        // Two heroes must never share a name on screen: "Ana" + "Ana" becomes "Ana" + "Ana 2".
        const taken = new Set(room.members.map((m) => m.name.toLowerCase()));
        let name = baseName;
        for (let n = 2; taken.has(name.toLowerCase()) && n < 20; n++) {
          name = `${baseName.slice(0, 13)} ${n}`;
        }
        const appearance = sanitizeAppearancePayload(msg.appearance, assignedSlot);
        room.members.push({
          clientId,
          ws: clientWs,
          slot: assignedSlot,
          name,
          ready: true,
          isHost: false,
          appearance,
        });
        membership.roomCode = roomCode;
        broadcastRoomState(room);
        return;
      }

      if (type === 'leave_room') {
        removeFromRoom(clientWs);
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
        broadcastRoomState(room);
        return;
      }

      if (type === 'start_game') {
        if (!member.isHost) {
          sendError('Solo el anfitrión puede iniciar la partida.');
          return;
        }
        if (room.inProgress) return; // ignore double clicks / duplicate packets
        room.inProgress = true;
        const publicPlayers = room.members.map((m) => ({
          clientId: m.clientId,
          slot: m.slot,
          name: m.name,
          ready: m.ready,
          isHost: m.isHost,
          appearance: m.appearance,
        }));
        for (const m of room.members) {
          if (m.ws.readyState === WebSocket.OPEN) {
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
        const now = Date.now();
        if (now - inputWindowStart >= 1000) {
          inputWindowStart = now;
          inputWindowCount = 0;
        }
        inputWindowCount += 1;
        if (inputWindowCount > MAX_INPUT_MSGS_PER_SEC) return;
        const command = sanitizeInputCommand(msg.command);
        if (!command) return;
        const host = room.members.find((m) => m.isHost);
        if (host && host.ws !== clientWs && host.ws.readyState === WebSocket.OPEN) {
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
        const action = msg.action;
        if (!action || typeof action !== 'object') return;
        const host = room.members.find((m) => m.isHost);
        if (host && host.ws !== clientWs && host.ws.readyState === WebSocket.OPEN) {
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
        // Host returns everyone to the lobby after a run ends.
        if (!member.isHost) return;
        room.inProgress = false;
        for (const m of room.members) m.ready = m.isHost;
        broadcastRoomState(room);
        return;
      }

      if (type === 'room_event') {
        // Reliable host -> everyone broadcast (room layout, phase changes, game over...).
        if (!member.isHost || !msg.event || typeof msg.event !== 'object') return;
        const serialized = JSON.stringify({ type: 'room_event', event: msg.event });
        for (const m of room.members) {
          if (m.ws !== clientWs && m.ws.readyState === WebSocket.OPEN) m.ws.send(serialized);
        }
        return;
      }

      if (type === 'direct') {
        // Host -> one squad member (private state such as upgrade choices and stats).
        if (!member.isHost || !msg.payload || typeof msg.payload !== 'object') return;
        const targetSlot = typeof msg.slot === 'number' ? msg.slot : -1;
        const target = room.members.find((m) => m.slot === targetSlot && m.ws !== clientWs);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(JSON.stringify({ type: 'direct', payload: msg.payload }));
        }
        return;
      }

      if (type === 'state_snapshot') {
        if (!member.isHost || !msg.snapshot || typeof msg.snapshot !== 'object') return;
        const serialized = JSON.stringify({
          type: 'state_snapshot',
          snapshot: msg.snapshot,
        });
        for (const m of room.members) {
          if (m.ws !== clientWs && m.ws.readyState === WebSocket.OPEN) {
            m.ws.send(serialized);
          }
        }
      }
    });

    const cleanup = () => {
      clearInterval(heartbeat);
      const n = connectionsPerIp.get(ip) ?? 1;
      if (n <= 1) connectionsPerIp.delete(ip);
      else connectionsPerIp.set(ip, n - 1);
      removeFromRoom(clientWs);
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

  // Drop abandoned rooms (e.g. a host that vanished without closing the socket).
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (now - room.createdAt > ROOM_IDLE_TTL_MS) rooms.delete(code);
    }
  }, 10 * 60 * 1000).unref();

  wss.on('connection', async (clientWs: WebSocket) => {
    const ai = createGeminiClient();
    if (!ai) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error:
              'La clave de API de Gemini no está configurada en el servidor. Configúrala en Settings > Secrets para activar la Radio Táctica.',
          }),
        );
        clientWs.close();
      }
      return;
    }

    let closed = false;
    let session: Awaited<ReturnType<typeof ai.live.connect>> | null = null;

    const safeSend = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Fenrir' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: ORION_SYSTEM_INSTRUCTION,
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              safeSend({ interrupted: true });
            }
            if (content.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (content.turnComplete) {
              safeSend({ turnComplete: true });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Error en la sesión de voz en tiempo real.';
            safeSend({ error: msg });
          },
          onclose: () => {
            safeSend({ closed: true });
          },
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo conectar con Gemini Live API.';
      safeSend({ error: message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      try {
        const payload = JSON.parse(raw.toString()) as ClientLivePayload;
        if (typeof payload.audio === 'string' && payload.audio.length > 0) {
          session.sendRealtimeInput({
            audio: {
              data: payload.audio,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (typeof payload.context === 'string' && payload.context.trim().length > 0) {
          session.sendRealtimeInput({
            text: payload.context.trim(),
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Already closed
      }
      session = null;
    });

    clientWs.on('error', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Already closed
      }
      session = null;
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = process.env.GAME_DIST_DIR ? path.resolve(process.env.GAME_DIST_DIR) : path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // The desktop app may find 3000 busy (e.g. a second copy): it walks up to the next free port.
  const maxAttempts = EMBEDDED ? 10 : 1;
  await new Promise<void>((resolve, reject) => {
    let attempt = 0;
    const tryListen = () => {
      const port = BASE_PORT + attempt;
      const onError = (err: NodeJS.ErrnoException) => {
        httpServer.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && attempt + 1 < maxAttempts) {
          attempt += 1;
          tryListen();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        httpServer.off('error', onError);
        PORT = port;
        console.log(`[Server] Solo un Roguelike Normal running at http://localhost:${PORT}`);
        resolve();
      };
      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(port, '0.0.0.0');
    };
    tryListen();
  });
}

export function getServerPort(): number {
  return PORT;
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
