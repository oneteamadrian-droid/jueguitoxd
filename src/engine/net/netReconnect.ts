/**
 * Deterministic bounded exponential backoff, reconnect scheduler, and isolated wire-JSON parsing
 * helpers for MultiplayerClient reconnection and safe onmessage dispatch.
 */

export const WS_OPEN = 1;

/** Bounded exponential backoff schedule (0.5 s -> 1 s -> 2 s -> 4 s, capped at 4 s). */
export const RECONNECT_BACKOFF_SCHEDULE_MS: readonly number[] = [500, 1000, 2000, 4000];
export const DEFAULT_RECONNECT_WINDOW_MS = 45_000;

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface ReconnectSessionInfo {
  roomCode: string;
  sessionToken: string;
  mode: 'lan' | 'online';
  seed: string;
  mySlot: number;
  isHost: boolean;
}

export interface ClientMessageDiagnostics {
  parseErrors: number;
  handlerErrors: number;
  lastHandlerError: {
    type: string;
    message: string;
    error: unknown;
    timestamp: number;
  } | null;
}

export type ParseWireResult =
  | { ok: true; msg: Record<string, unknown>; rawLength: number }
  | { ok: false; error: unknown; rawPreview: string };

/**
 * Returns the bounded exponential backoff delay (ms) for a zero-based attempt index.
 * Strictly deterministic bounded schedule.
 */
export function computeReconnectDelayMs(
  attemptIndex: number,
  schedule: readonly number[] = RECONNECT_BACKOFF_SCHEDULE_MS,
): number {
  if (schedule.length === 0) return 1000;
  const clamped = Math.max(0, Math.min(schedule.length - 1, Math.floor(attemptIndex)));
  return Math.max(10, schedule[clamped]);
}

/**
 * Isolates JSON.parse inside its own try/catch so exceptions thrown by gameplay callbacks
 * during message dispatch are NEVER swallowed or misclassified as malformed JSON.
 */
export function parseWireMessage(data: unknown): ParseWireResult {
  const rawStr = typeof data === 'string' ? data : String(data);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawStr);
  } catch (error) {
    return { ok: false, error, rawPreview: rawStr.slice(0, 120) };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: new Error('Wire frame must be a JSON object'),
      rawPreview: rawStr.slice(0, 120),
    };
  }
  return {
    ok: true,
    msg: parsed as Record<string, unknown>,
    rawLength: rawStr.length,
  };
}

export function createEmptyDiagnostics(): ClientMessageDiagnostics {
  return {
    parseErrors: 0,
    handlerErrors: 0,
    lastHandlerError: null,
  };
}

export interface ReconnectAttemptStep {
  attempt: number;
  delayMs: number;
  remainingMs: number;
  session: ReconnectSessionInfo;
}

/**
 * Stateful bounded-backoff controller for guest session reconnection.
 * Schedules deterministic backoff steps up to `windowMs` before declaring expiry.
 */
export class ReconnectScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private startedAt: number | null = null;
  private attempt = 0;
  private session: ReconnectSessionInfo | null = null;
  private readonly windowMs: number;
  private readonly backoffMs: readonly number[];

  constructor(windowMs = DEFAULT_RECONNECT_WINDOW_MS, backoffMs: readonly number[] = RECONNECT_BACKOFF_SCHEDULE_MS) {
    this.windowMs = windowMs;
    this.backoffMs = backoffMs;
  }

  public isActive(): boolean {
    return this.session !== null;
  }

  public getSession(): ReconnectSessionInfo | null {
    return this.session;
  }

  public startOrContinue(session: ReconnectSessionInfo): void {
    if (!this.session) {
      this.session = { ...session };
      this.startedAt = Date.now();
      this.attempt = 0;
    }
  }

  public scheduleNext(
    onScheduled: (step: ReconnectAttemptStep) => void,
    onRun: (session: ReconnectSessionInfo) => void,
    onExpired: () => void,
  ): void {
    if (!this.session) {
      onExpired();
      return;
    }
    this.cancelTimerOnly();
    const startedAt = this.startedAt ?? Date.now();
    this.startedAt = startedAt;
    const elapsed = Date.now() - startedAt;
    const delayMs = computeReconnectDelayMs(this.attempt, this.backoffMs);
    if (elapsed + delayMs > this.windowMs) {
      this.reset();
      onExpired();
      return;
    }

    const attemptNumber = this.attempt + 1;
    this.attempt = attemptNumber;
    const remainingMs = Math.max(0, this.windowMs - elapsed);
    const activeSession = this.session;
    onScheduled({ attempt: attemptNumber, delayMs, remainingMs, session: activeSession });

    this.timer = globalThis.setTimeout(() => {
      this.timer = null;
      if (this.session) onRun(this.session);
    }, delayMs);
  }

  private cancelTimerOnly(): void {
    if (this.timer !== null) {
      globalThis.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  public reset(): void {
    this.cancelTimerOnly();
    this.startedAt = null;
    this.attempt = 0;
    this.session = null;
  }
}
