import 'dotenv/config';
import express from 'express';
import { createServer as createHttpServer, type Server as HttpServer } from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { WebSocketServer } from 'ws';
import { MAX_ROOM_PLAYERS, PROTOCOL_VERSION, attachMultiplayerServer } from './serverMultiplayer.ts';
import { enableSocketNoDelay } from './serverRelay.ts';
import {
  collectDefaultAllowedOrigins,
  createCorsAndOriginMiddleware,
  getRequestProtocol,
  isLocalLoopbackRequest,
  isPrivateLanIpv4,
  isTrustProxyEnabled,
  jsonErrorMiddleware,
  jsonObjectGuardMiddleware,
  parseAllowedOrigins,
  registerGlobalCrashHandlers,
  rejectUpgradeSocket,
  validateRequestOrigin,
} from './serverSecurity.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BASE_PORT = Number(process.env.PORT || 3000);
/** Real listening port (differs from BASE_PORT only when the desktop app had to pick the next free one). */
let PORT = BASE_PORT;
const EMBEDDED = process.env.EMBEDDED_SERVER === '1';
const IS_PROD = process.env.NODE_ENV === 'production';

const VIRTUAL_LAN_IFACE_RE =
  /vethernet|wsl|hyper-v|docker|vbox|virtualbox|vmware|tailscale|zerotier|hamachi|radmin|npcap|virtual|loopback|\b(tap|tun|tunnel|wg|utun|virbr)\d*\b|\bbr-/i;

function isVirtualLanInterface(name: string): boolean {
  return VIRTUAL_LAN_IFACE_RE.test(name);
}

function lanPriority(ip: string): number {
  if (ip.startsWith('192.168.')) return 0;
  if (ip.startsWith('10.')) return 1;
  return 2;
}

/**
 * Returns non-internal RFC1918 private IPv4 addresses available on this machine,
 * prioritizing physical LAN interfaces (Wi-Fi/Ethernet) ahead of virtual adapters
 * (WSL, Hyper-V, Docker, VMware, VPN overlays) while keeping them as fallback.
 */
export function getLocalLanAddresses(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces(),
): string[] {
  const rankByAddress = new Map<string, number>();
  for (const [ifaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const virtualRank = isVirtualLanInterface(ifaceName) ? 1 : 0;
    for (const net of entries) {
      const family = String(net.family);
      if ((family === 'IPv4' || family === '4') && !net.internal && net.address && isPrivateLanIpv4(net.address)) {
        const prev = rankByAddress.get(net.address);
        if (prev === undefined || virtualRank < prev) {
          rankByAddress.set(net.address, virtualRank);
        }
      }
    }
  }
  return Array.from(rankByAddress.entries())
    .sort(([a, rankA], [b, rankB]) => rankA - rankB || lanPriority(a) - lanPriority(b) || a.localeCompare(b))
    .map(([ip]) => ip);
}

export interface LanHostStatus {
  embedded: boolean;
  bindHost: string;
  lanEnabled: boolean;
  canToggleLan: boolean;
  port: number;
  lanAddresses: string[];
}

export interface ServerOptions {
  port?: number;
  host?: string;
  isProd?: boolean;
  embedded?: boolean;
  lanHostEnabled?: boolean;
  allowLanToggle?: boolean;
  trustProxy?: boolean;
  allowedOrigins?: string;
  skipVite?: boolean;
  maxClientActionsPerSec?: number;
  maxInputMsgsPerSec?: number;
  maxConnectionsPerIp?: number;
  reconnectGraceMs?: number;
  networkInterfacesProvider?: () => NodeJS.Dict<os.NetworkInterfaceInfo[]>;
}

export interface AppServerInstance {
  app: express.Express;
  httpServer: HttpServer;
  listen: () => Promise<number>;
  close: () => Promise<void>;
  getPort: () => number;
  getBindHost: () => string;
  getLanHostStatus: () => LanHostStatus;
  setLanHostEnabled: (enabled: boolean) => Promise<LanHostStatus>;
}

export async function createAppServer(options: ServerOptions = {}): Promise<AppServerInstance> {
  const isProd = options.isProd ?? IS_PROD;
  const embedded = options.embedded ?? EMBEDDED;
  const canToggleLan = options.allowLanToggle ?? embedded;
  const trustProxy = options.trustProxy ?? isTrustProxyEnabled();
  const allowedOrigins =
    options.allowedOrigins !== undefined
      ? parseAllowedOrigins(options.allowedOrigins)
      : collectDefaultAllowedOrigins(process.env);
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const getInterfaces = options.networkInterfacesProvider ?? (() => os.networkInterfaces());

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(express.json({ limit: '256kb' }));
  app.use(jsonErrorMiddleware);
  app.use(jsonObjectGuardMiddleware);

  app.use('/api', createCorsAndOriginMiddleware({ allowedOrigins, isProd, embedded }));

  const httpServer = createHttpServer(app);
  httpServer.on('connection', (socket) => {
    enableSocketNoDelay(socket);
  });
  const mpWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024, perMessageDeflate: false });

  const mpHandle = attachMultiplayerServer(mpWss, {
    trustProxy,
    maxClientActionsPerSec: options.maxClientActionsPerSec,
    maxInputMsgsPerSec: options.maxInputMsgsPerSec,
    maxConnectionsPerIp: options.maxConnectionsPerIp,
    reconnectGraceMs: options.reconnectGraceMs,
  });

  const initialLanEnabled = options.lanHostEnabled ?? process.env.LAN_HOST_ENABLED === '1';
  let boundPort = options.port ?? BASE_PORT;
  let currentBindHost =
    options.host ?? (embedded ? (initialLanEnabled ? '0.0.0.0' : '127.0.0.1') : process.env.HOST || '0.0.0.0');
  const maxAttempts = options.port !== undefined ? 1 : embedded ? 10 : 1;

  const getLanHostStatus = (): LanHostStatus => ({
    embedded,
    bindHost: currentBindHost,
    lanEnabled: currentBindHost === '0.0.0.0' || isPrivateLanIpv4(currentBindHost),
    canToggleLan,
    port: boundPort,
    lanAddresses: getLocalLanAddresses(getInterfaces()),
  });

  const listenOnHost = async (
    targetPort: number,
    targetHost: string,
    attempts: number,
    samePortRetries = 0,
  ): Promise<number> => {
    await new Promise<void>((resolve, reject) => {
      let attempt = 0;
      let samePortRetry = 0;
      const tryListen = () => {
        const port = targetPort === 0 ? 0 : targetPort + attempt;
        const onError = (err: NodeJS.ErrnoException) => {
          httpServer.off('listening', onListening);
          if (err.code === 'EADDRINUSE' && attempt === 0 && targetPort > 0 && samePortRetry < samePortRetries) {
            samePortRetry += 1;
            setTimeout(tryListen, 45);
          } else if (err.code === 'EADDRINUSE' && attempt + 1 < attempts) {
            attempt += 1;
            tryListen();
          } else {
            reject(err);
          }
        };
        const onListening = () => {
          httpServer.off('error', onError);
          const addr = httpServer.address();
          boundPort = typeof addr === 'object' && addr ? addr.port : port;
          currentBindHost = targetHost;
          PORT = boundPort;
          if (options.port === undefined) {
            console.log(`[Server] Atem: Echoes running at http://${currentBindHost}:${PORT}`);
          }
          resolve();
        };
        httpServer.once('error', onError);
        httpServer.once('listening', onListening);
        httpServer.listen(port, targetHost);
      };
      tryListen();
    });
    return boundPort;
  };

  let rebindQueue: Promise<LanHostStatus> = Promise.resolve(getLanHostStatus());

  const setLanHostEnabled = (enabled: boolean): Promise<LanHostStatus> => {
    rebindQueue = rebindQueue.then(async () => {
      const targetHost = enabled ? '0.0.0.0' : '127.0.0.1';
      if (currentBindHost === targetHost && httpServer.listening) {
        return getLanHostStatus();
      }
      const prevHost = currentBindHost;
      const preferredPort = boundPort;
      if (httpServer.listening) {
        await new Promise<void>((resolve) => {
          httpServer.close(() => resolve());
          httpServer.closeAllConnections?.();
        });
      }
      try {
        await listenOnHost(preferredPort, targetHost, embedded ? 10 : 1, 2);
      } catch (err) {
        if (!httpServer.listening) {
          await listenOnHost(preferredPort, prevHost, embedded ? 10 : 1, 2).catch(() => undefined);
        }
        throw err;
      }
      return getLanHostStatus();
    });
    return rebindQueue;
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      multiplayerRooms: mpHandle.rooms.size,
      maxPlayersPerRoom: MAX_ROOM_PLAYERS,
      version: '1.0.0',
      protocol: PROTOCOL_VERSION,
      lanEnabled: currentBindHost === '0.0.0.0' || isPrivateLanIpv4(currentBindHost),
    });
  });

  app.get('/api/network-info', (req, res) => {
    if (!isLocalLoopbackRequest(req, trustProxy)) {
      res.status(403).json({ error: 'Acceso a información de red restringido al anfitrión local.' });
      return;
    }
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : `127.0.0.1:${boundPort}`;
    const proto = getRequestProtocol(req, trustProxy);
    const status = getLanHostStatus();
    res.json({
      port: status.port,
      lanAddresses: status.lanAddresses,
      originHint: `${proto}://${hostHeader}`,
      bindHost: status.bindHost,
      lanEnabled: status.lanEnabled,
      canToggleLan: status.canToggleLan,
    });
  });

  app.post('/api/lan-mode', (req, res) => {
    if (!isLocalLoopbackRequest(req, trustProxy)) {
      res.status(403).json({ error: 'Solo el anfitrión local puede cambiar el modo LAN.' });
      return;
    }
    if (!canToggleLan) {
      res.status(403).json({ error: 'El cambio de modo LAN solo está disponible en el servidor local.' });
      return;
    }
    const enabled = Boolean((req.body as { enabled?: unknown }).enabled);
    const targetHost = enabled ? '0.0.0.0' : '127.0.0.1';
    const current = getLanHostStatus();
    if (current.bindHost === targetHost) {
      res.json({ ok: true, ...current });
      return;
    }
    // Flush response on a non-keepalive connection first so rebinding httpServer never aborts this HTTP response.
    res.setHeader('Connection', 'close');
    res.once('finish', () => {
      void setLanHostEnabled(enabled).catch((err) => {
        console.error('[Server] Error al cambiar modo LAN:', err);
      });
    });
    res.json({
      ok: true,
      ...current,
      bindHost: targetHost,
      lanEnabled: enabled,
    });
  });

  app.get('/api/rooms', (req, res) => {
    const modeFilter = req.query.mode === 'lan' || req.query.mode === 'online' ? req.query.mode : null;
    const list = Array.from(mpHandle.rooms.values())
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

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url ?? '').split('?')[0];
    const wsProtocol = String(request.headers['sec-websocket-protocol'] ?? '');
    if (!isProd && !disableHmr && !options.skipVite && (wsProtocol.includes('vite-hmr') || wsProtocol.includes('vite-ping'))) {
      return;
    }

    if (pathname === '/api/multiplayer') {
      const originCheck = validateRequestOrigin(request, {
        allowedOrigins,
        isProd,
        embedded,
        requireOrigin: false,
      });
      if (!originCheck.allowed) {
        rejectUpgradeSocket(socket, 403, 'Forbidden');
        return;
      }
      enableSocketNoDelay(socket);
      mpWss.handleUpgrade(request, socket, head, (ws) => {
        mpWss.emit('connection', ws, request);
      });
      return;
    }

    rejectUpgradeSocket(socket, 404, 'Not Found');
  });

  let viteClose: (() => Promise<void>) | null = null;
  if (!options.skipVite) {
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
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
      viteClose = () => vite.close();
    } else {
      const distDir = process.env.GAME_DIST_DIR
        ? path.resolve(process.env.GAME_DIST_DIR)
        : path.resolve(__dirname, 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const listen = async (): Promise<number> => {
    return listenOnHost(options.port ?? BASE_PORT, currentBindHost, maxAttempts);
  };

  const close = async (): Promise<void> => {
    mpHandle.stopCleanupTimer();
    for (const client of mpWss.clients) client.terminate();
    await new Promise<void>((resolve) => mpWss.close(() => resolve()));
    if (viteClose) await viteClose();
    if (httpServer.listening) {
      await new Promise<void>((resolve) => {
        httpServer.close(() => resolve());
        httpServer.closeAllConnections?.();
      });
    }
  };

  return {
    app,
    httpServer,
    listen,
    close,
    getPort: () => boundPort,
    getBindHost: () => currentBindHost,
    getLanHostStatus,
    setLanHostEnabled,
  };
}

let activeServerInstance: AppServerInstance | null = null;

export async function startServer(options: ServerOptions = {}): Promise<AppServerInstance> {
  registerGlobalCrashHandlers();
  const instance = await createAppServer(options);
  await instance.listen();
  activeServerInstance = instance;
  return instance;
}

export function getServerPort(): number {
  return activeServerInstance ? activeServerInstance.getPort() : PORT;
}

export function getLanHostStatus(): LanHostStatus {
  if (activeServerInstance) {
    return activeServerInstance.getLanHostStatus();
  }
  return {
    embedded: EMBEDDED,
    bindHost: '127.0.0.1',
    lanEnabled: false,
    canToggleLan: EMBEDDED,
    port: PORT,
    lanAddresses: getLocalLanAddresses(),
  };
}

export async function setLanHostEnabled(enabled: boolean): Promise<LanHostStatus> {
  if (!activeServerInstance) {
    throw new Error('El servidor integrado todavía no está activo.');
  }
  return activeServerInstance.setLanHostEnabled(enabled);
}

export async function shutdownEmbeddedServer(): Promise<void> {
  if (activeServerInstance) {
    const inst = activeServerInstance;
    activeServerInstance = null;
    await inst.close();
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (EMBEDDED || isDirectRun) {
  startServer().catch((err) => {
    console.error('[Server] Fatal startup error:', err);
    process.exit(1);
  });
}
