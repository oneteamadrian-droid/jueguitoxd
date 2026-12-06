import type { NextFunction, Request, Response } from 'express';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';

export interface OriginCheckResult {
  allowed: boolean;
  origin: string | null;
  reason?: 'missing_origin' | 'invalid_origin' | 'invalid_scheme' | 'origin_not_allowed';
}

export interface OriginCheckOptions {
  allowedOrigins: Set<string>;
  isProd: boolean;
  embedded?: boolean;
  requireOrigin?: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1, windowMs);
  }

  public consume(key: string, now = Date.now()): RateLimitResult {
    if (this.buckets.size > 2000) {
      this.prune(now);
    }
    const current = this.buckets.get(key);
    if (!current || now >= current.resetAt) {
      const resetAt = now + this.windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        resetAt,
      };
    }

    if (current.count >= this.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: current.resetAt,
      };
    }

    current.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - current.count),
      resetAt: current.resetAt,
    };
  }

  public prune(now = Date.now()): void {
    for (const [key, entry] of this.buckets) {
      if (now >= entry.resetAt) {
        this.buckets.delete(key);
      }
    }
  }
}

export function isPlainJsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isPlainJsonObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function isTrustProxyEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRUST_PROXY === 'true';
}

export function normalizeIp(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return 'unknown';
  const trimmed = raw.trim();
  if (!trimmed) return 'unknown';
  if (trimmed.startsWith('::ffff:')) {
    const ipv4 = trimmed.slice(7).trim();
    return ipv4 || 'unknown';
  }
  return trimmed;
}

export function getClientIp(req: IncomingMessage, trustProxy = isTrustProxyEnabled()): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const rawHeader = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (typeof rawHeader === 'string' && rawHeader.trim().length > 0) {
      const firstHop = rawHeader.split(',')[0]?.trim();
      const normalized = normalizeIp(firstHop);
      if (normalized !== 'unknown') return normalized;
    }
  }
  return normalizeIp(req.socket?.remoteAddress);
}

export function getRequestProtocol(req: IncomingMessage, trustProxy = isTrustProxyEnabled()): 'http' | 'https' {
  if (trustProxy && req.headers['x-forwarded-proto'] === 'https') {
    return 'https';
  }
  const sock = req.socket as { encrypted?: boolean } | undefined;
  return sock?.encrypted ? 'https' : 'http';
}

export function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const result = new Set<string>();
  if (!raw || typeof raw !== 'string') return result;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        result.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return result;
}

function isDevLocalhostOrigin(url: URL): boolean {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

export function validateRequestOrigin(req: IncomingMessage, opts: OriginCheckOptions): OriginCheckResult {
  const rawOrigin = req.headers.origin;
  if (Array.isArray(rawOrigin)) {
    return { allowed: false, origin: null, reason: 'invalid_origin' };
  }
  if (typeof rawOrigin !== 'string' || rawOrigin.trim().length === 0) {
    if (opts.requireOrigin) {
      return { allowed: false, origin: null, reason: 'missing_origin' };
    }
    return { allowed: true, origin: null };
  }

  const trimmed = rawOrigin.trim();
  if (trimmed.toLowerCase() === 'null') {
    return { allowed: false, origin: null, reason: 'invalid_origin' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { allowed: false, origin: null, reason: 'invalid_origin' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { allowed: false, origin: null, reason: 'invalid_scheme' };
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  if (opts.allowedOrigins.size > 0 && opts.allowedOrigins.has(normalizedOrigin)) {
    return { allowed: true, origin: parsed.origin };
  }

  const hostHeader = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (hostHeader && parsed.host.toLowerCase() === hostHeader) {
    return { allowed: true, origin: parsed.origin };
  }

  if (opts.allowedOrigins.size === 0 && (!opts.isProd || Boolean(opts.embedded)) && isDevLocalhostOrigin(parsed)) {
    return { allowed: true, origin: parsed.origin };
  }

  return { allowed: false, origin: parsed.origin, reason: 'origin_not_allowed' };
}

export function rejectUpgradeSocket(socket: Duplex, statusCode: number, statusText: string, body?: string): void {
  const payload = body ?? statusText;
  socket.on('error', () => {
    // Ignore socket write/reset errors during rejection
  });
  try {
    if (socket.writable) {
      socket.write(
        `HTTP/1.1 ${statusCode} ${statusText}\r\n` +
          'Connection: close\r\n' +
          'Content-Type: text/plain; charset=utf-8\r\n' +
          `Content-Length: ${Buffer.byteLength(payload)}\r\n` +
          '\r\n' +
          payload,
      );
    }
  } catch {
    // Ignore errors on closed sockets
  }
  socket.destroy();
}

export function createCorsAndOriginMiddleware(opts: Omit<OriginCheckOptions, 'requireOrigin'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Vary', 'Origin');
    const check = validateRequestOrigin(req, { ...opts, requireOrigin: false });
    if (!check.allowed) {
      res.status(403).json({ error: 'Origen no permitido.' });
      return;
    }

    if (check.origin) {
      res.setHeader('Access-Control-Allow-Origin', check.origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  };
}

interface ExpressJsonError extends Error {
  type?: string;
  status?: number;
  statusCode?: number;
}

export function jsonErrorMiddleware(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (!err) {
    next();
    return;
  }
  const typed = err as ExpressJsonError;
  if (typed.type === 'entity.too.large') {
    res.status(413).json({ error: 'Payload JSON demasiado grande.' });
    return;
  }
  if (typed instanceof SyntaxError || typed.type === 'entity.parse.failed' || typed.status === 400 || typed.statusCode === 400) {
    res.status(400).json({ error: 'Payload JSON inválido: se esperaba un objeto JSON.' });
    return;
  }
  res.status(500).json({ error: 'Error interno al procesar la solicitud.' });
}

export function jsonObjectGuardMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  if (req.body === undefined) {
    const contentLength = Number(req.headers['content-length'] ?? '0');
    if (contentLength > 0 || req.headers['transfer-encoding']) {
      res.status(400).json({ error: 'Se esperaba un objeto JSON.' });
      return;
    }
    next();
    return;
  }
  if (!isPlainJsonObject(req.body)) {
    res.status(400).json({ error: 'Payload inválido: se esperaba un objeto JSON.' });
    return;
  }
  next();
}

let activeCrashCleanup: (() => void) | null = null;

export function formatUnhandledError(err: unknown): string {
  if (err instanceof Error) {
    return err.stack || `${err.name}: ${err.message}`;
  }
  try {
    return typeof err === 'string' ? err : JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function registerGlobalCrashHandlers(logger: Pick<Console, 'error'> = console): () => void {
  if (activeCrashCleanup) {
    return activeCrashCleanup;
  }

  const onUncaughtException = (err: Error, origin: NodeJS.UncaughtExceptionOrigin) => {
    logger.error(`[Server] Uncaught exception (${origin}):`, formatUnhandledError(err));
  };

  const onUnhandledRejection = (reason: unknown) => {
    logger.error('[Server] Unhandled promise rejection:', formatUnhandledError(reason));
  };

  process.on('uncaughtException', onUncaughtException);
  process.on('unhandledRejection', onUnhandledRejection);

  const cleanup = () => {
    process.off('uncaughtException', onUncaughtException);
    process.off('unhandledRejection', onUnhandledRejection);
    if (activeCrashCleanup === cleanup) {
      activeCrashCleanup = null;
    }
  };
  activeCrashCleanup = cleanup;
  return cleanup;
}
