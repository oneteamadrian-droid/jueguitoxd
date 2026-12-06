import 'dotenv/config';
import express from 'express';
import { createServer as createHttpServer, type Server as HttpServer } from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { WebSocketServer } from 'ws';
import { MAX_LIVE_CONNS_PER_IP, attachLiveVoiceServer } from './serverLive.ts';
import { MAX_ROOM_PLAYERS, PROTOCOL_VERSION, attachMultiplayerServer } from './serverMultiplayer.ts';
import { enableSocketNoDelay } from './serverRelay.ts';
import {
  FixedWindowRateLimiter,
  createCorsAndOriginMiddleware,
  getClientIp,
  getRequestProtocol,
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

export interface ServerOptions {
  port?: number;
  host?: string;
  isProd?: boolean;
  embedded?: boolean;
  trustProxy?: boolean;
  allowedOrigins?: string;
  skipVite?: boolean;
  liveRateLimit?: { maxRequests: number; windowMs: number };
  maxLiveConnsPerIp?: number;
  maxClientActionsPerSec?: number;
  maxInputMsgsPerSec?: number;
  maxConnectionsPerIp?: number;
}

export interface AppServerInstance {
  app: express.Express;
  httpServer: HttpServer;
  listen: () => Promise<number>;
  close: () => Promise<void>;
  getPort: () => number;
}

export async function createAppServer(options: ServerOptions = {}): Promise<AppServerInstance> {
  const isProd = options.isProd ?? IS_PROD;
  const embedded = options.embedded ?? EMBEDDED;
  const trustProxy = options.trustProxy ?? isTrustProxyEnabled();
  const allowedOrigins = parseAllowedOrigins(options.allowedOrigins ?? process.env.ALLOWED_ORIGINS);
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const liveLimitCfg = options.liveRateLimit ?? { maxRequests: 15, windowMs: 60_000 };
  const liveRateLimiter = new FixedWindowRateLimiter(liveLimitCfg.maxRequests, liveLimitCfg.windowMs);
  const maxLiveConnsPerIp = options.maxLiveConnsPerIp ?? MAX_LIVE_CONNS_PER_IP;
  const liveConnectionsPerIp = new Map<string, number>();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(express.json({ limit: '256kb' }));
  app.use(jsonErrorMiddleware);
  app.use(jsonObjectGuardMiddleware);

  app.use('/api', createCorsAndOriginMiddleware({ allowedOrigins, isProd, embedded }));

  app.all('/api/live', (req, res) => {
    const originCheck = validateRequestOrigin(req, {
      allowedOrigins,
      isProd,
      embedded,
      requireOrigin: true,
    });
    if (!originCheck.allowed) {
      res.status(403).json({ error: 'Origen requerido o no permitido para /api/live.' });
      return;
    }
    const ip = getClientIp(req, trustProxy);
    if (!liveRateLimiter.consume(ip).allowed) {
      res.status(429).json({ error: 'Demasiadas solicitudes a /api/live. Intenta más tarde.' });
      return;
    }
    res.status(426).json({ error: 'Se requiere conexión WebSocket en /api/live.' });
  });

  const httpServer = createHttpServer(app);
  httpServer.on('connection', (socket) => {
    enableSocketNoDelay(socket);
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const mpWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024, perMessageDeflate: false });

  const mpHandle = attachMultiplayerServer(mpWss, {
    trustProxy,
    maxClientActionsPerSec: options.maxClientActionsPerSec,
    maxInputMsgsPerSec: options.maxInputMsgsPerSec,
    maxConnectionsPerIp: options.maxConnectionsPerIp,
  });

  attachLiveVoiceServer(wss, {
    trustProxy,
    liveConnectionsPerIp,
    maxConnsPerIp: maxLiveConnsPerIp,
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      multiplayerRooms: mpHandle.rooms.size,
      maxPlayersPerRoom: MAX_ROOM_PLAYERS,
      version: '1.0.0',
      protocol: PROTOCOL_VERSION,
    });
  });

  app.get('/api/network-info', (req, res) => {
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : `localhost:${PORT}`;
    const proto = getRequestProtocol(req, trustProxy);
    res.json({
      port: PORT,
      lanAddresses: getLocalLanAddresses(),
      originHint: `${proto}://${hostHeader}`,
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

    if (pathname === '/api/live') {
      const originCheck = validateRequestOrigin(request, {
        allowedOrigins,
        isProd,
        embedded,
        requireOrigin: true,
      });
      if (!originCheck.allowed) {
        rejectUpgradeSocket(socket, 403, 'Forbidden');
        return;
      }
      const ip = getClientIp(request, trustProxy);
      if (!liveRateLimiter.consume(ip).allowed || (liveConnectionsPerIp.get(ip) ?? 0) >= maxLiveConnsPerIp) {
        rejectUpgradeSocket(socket, 429, 'Too Many Requests');
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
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

  let boundPort = options.port ?? BASE_PORT;
  const listenHost = options.host ?? '0.0.0.0';
  const maxAttempts = options.port !== undefined ? 1 : embedded ? 10 : 1;

  const listen = async (): Promise<number> => {
    await new Promise<void>((resolve, reject) => {
      let attempt = 0;
      const base = options.port ?? BASE_PORT;
      const tryListen = () => {
        const port = base + attempt;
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
          const addr = httpServer.address();
          boundPort = typeof addr === 'object' && addr ? addr.port : port;
          PORT = boundPort;
          if (options.port === undefined) {
            console.log(`[Server] Solo un Roguelike Normal running at http://localhost:${PORT}`);
          }
          resolve();
        };
        httpServer.once('error', onError);
        httpServer.once('listening', onListening);
        httpServer.listen(port, listenHost);
      };
      tryListen();
    });
    return boundPort;
  };

  const close = async (): Promise<void> => {
    mpHandle.stopCleanupTimer();
    for (const client of wss.clients) client.terminate();
    for (const client of mpWss.clients) client.terminate();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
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
  };
}

export async function startServer(options: ServerOptions = {}): Promise<AppServerInstance> {
  registerGlobalCrashHandlers();
  const instance = await createAppServer(options);
  await instance.listen();
  return instance;
}

export function getServerPort(): number {
  return PORT;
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
