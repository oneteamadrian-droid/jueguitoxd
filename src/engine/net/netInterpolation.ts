export interface InterpSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface TrackedRemoteEntity {
  ent: { x: number; y: number; prevX?: number; prevY?: number };
  samples: InterpSample[];
  vx: number;
  vy: number;
  explicitVelocity: boolean;
  teleportSnapped: boolean;
}

export const LAN_INTERP_DELAY_MS = 45;
export const MIN_INTERP_DELAY_MS = 40;
export const MAX_INTERP_DELAY_MS = 145;
/** Strictly bounded extrapolation ceiling (50 ms) to avoid rubber-banding or arena teleports. */
export const MAX_EXTRAPOLATION_SEC = 0.05;
const TELEPORT_DIST_SQ = 260 * 260;
const MAX_SAMPLES_PER_ENTITY = 8;
const DELAY_SLEW_PER_SEC = 0.025; // max 25 ms/sec adaptation rate

/**
 * Computes the target adaptive interpolation delay (ms) from measured RTT and jitter.
 * - LAN (low RTT, low jitter): ~42-55 ms
 * - Online (elevated RTT/jitter): smoothly scales up to ~120-145 ms
 */
export function computeAdaptiveInterpDelayMs(rttMs: number, jitterMs: number, snapshotIntervalMs = 33.3): number {
  const safeRtt = Math.max(0, Number.isFinite(rttMs) ? rttMs : 0);
  const safeJitter = Math.max(0, Number.isFinite(jitterMs) ? jitterMs : 0);
  if (safeRtt <= 18 && safeJitter <= 6) {
    return Math.round(Math.max(MIN_INTERP_DELAY_MS, Math.min(55, snapshotIntervalMs * 1.35 + safeJitter * 1.5)));
  }
  const raw = snapshotIntervalMs * 1.25 + safeJitter * 2.2 + safeRtt * 0.18;
  return Math.round(Math.max(MIN_INTERP_DELAY_MS, Math.min(MAX_INTERP_DELAY_MS, raw)));
}

/**
 * Adaptive timeline interpolator for remote entities (teammates, enemies, projectiles, pickups, pet).
 * Buffers recent timestamped snapshots and renders at `now - adaptiveDelay`, with bounded <=50ms extrapolation.
 */
export class AdaptiveInterpolator {
  public readonly tracked = new Map<string, TrackedRemoteEntity>();
  private currentDelaySec = LAN_INTERP_DELAY_MS / 1000;
  private targetDelaySec = LAN_INTERP_DELAY_MS / 1000;
  private lastStepClock = -1;

  public reset(): void {
    this.tracked.clear();
    this.currentDelaySec = LAN_INTERP_DELAY_MS / 1000;
    this.targetDelaySec = LAN_INTERP_DELAY_MS / 1000;
    this.lastStepClock = -1;
  }

  public getDelayMs(): number {
    return Math.round(this.currentDelaySec * 1000);
  }

  public getTargetDelayMs(): number {
    return Math.round(this.targetDelaySec * 1000);
  }

  public updateNetworkMetrics(rttMs: number, jitterMs: number, snapshotIntervalMs = 33.3): void {
    this.targetDelaySec = computeAdaptiveInterpDelayMs(rttMs, jitterMs, snapshotIntervalMs) / 1000;
  }

  /** Pushes a new authoritative sample for a remote entity. */
  public pushSample(
    seen: Set<string>,
    key: string,
    ent: TrackedRemoteEntity['ent'],
    x: number,
    y: number,
    now: number,
    options?: { vx?: number; vy?: number; estimateVelocity?: boolean },
  ): void {
    seen.add(key);
    const hasExplicitVel = options?.vx !== undefined && options?.vy !== undefined;
    const rec = this.tracked.get(key);
    if (!rec || rec.ent !== ent) {
      ent.x = x;
      ent.y = y;
      ent.prevX = x;
      ent.prevY = y;
      const vx = options?.vx ?? 0;
      const vy = options?.vy ?? 0;
      this.tracked.set(key, {
        ent,
        samples: [{ t: now, x, y, vx, vy }],
        vx,
        vy,
        explicitVelocity: hasExplicitVel,
        teleportSnapped: false,
      });
      return;
    }

    const prev = rec.samples[rec.samples.length - 1];
    const dx = x - prev.x;
    const dy = y - prev.y;

    // Large jump (blink, revive, room warp): flush history and snap on next step.
    if (dx * dx + dy * dy > TELEPORT_DIST_SQ) {
      const vx = options?.vx ?? 0;
      const vy = options?.vy ?? 0;
      rec.samples = [{ t: now, x, y, vx, vy }];
      rec.vx = vx;
      rec.vy = vy;
      rec.explicitVelocity = hasExplicitVel;
      rec.teleportSnapped = true;
      return;
    }

    let vx = options?.vx ?? 0;
    let vy = options?.vy ?? 0;
    if (!hasExplicitVel && options?.estimateVelocity !== false) {
      const dt = Math.max(0.016, Math.min(0.25, now - prev.t));
      vx = rec.vx * 0.45 + (dx / dt) * 0.55;
      vy = rec.vy * 0.45 + (dy / dt) * 0.55;
    }
    rec.vx = vx;
    rec.vy = vy;
    rec.explicitVelocity = hasExplicitVel;

    // Replace duplicate timestamp or append new sample.
    if (Math.abs(now - prev.t) < 0.0005) {
      prev.x = x;
      prev.y = y;
      prev.vx = vx;
      prev.vy = vy;
    } else {
      rec.samples.push({ t: now, x, y, vx, vy });
      if (rec.samples.length > MAX_SAMPLES_PER_ENTITY) {
        rec.samples.splice(0, rec.samples.length - MAX_SAMPLES_PER_ENTITY);
      }
    }
  }

  /** Purges entities absent from the latest snapshot. */
  public pruneUnseen(seen: Set<string>): void {
    for (const key of this.tracked.keys()) {
      if (!seen.has(key)) this.tracked.delete(key);
    }
  }

  /** Evaluates interpolated (or strictly bounded <=50ms extrapolated) poses for all remote entities. */
  public step(now: number): void {
    if (this.lastStepClock >= 0 && now > this.lastStepClock) {
      const dt = Math.min(0.1, now - this.lastStepClock);
      const maxDelta = DELAY_SLEW_PER_SEC * dt;
      const diff = this.targetDelaySec - this.currentDelaySec;
      if (Math.abs(diff) <= maxDelta) {
        this.currentDelaySec = this.targetDelaySec;
      } else {
        this.currentDelaySec += Math.sign(diff) * maxDelta;
      }
    }
    this.lastStepClock = now;

    const renderTime = now - this.currentDelaySec;

    for (const rec of this.tracked.values()) {
      const e = rec.ent;
      const samples = rec.samples;
      if (samples.length === 0) continue;

      if (rec.teleportSnapped) {
        const latest = samples[samples.length - 1];
        e.x = latest.x;
        e.y = latest.y;
        e.prevX = latest.x;
        e.prevY = latest.y;
        rec.teleportSnapped = false;
        continue;
      }

      e.prevX = e.x;
      e.prevY = e.y;

      const latest = samples[samples.length - 1];

      // Fast-moving projectiles with explicit host velocity extrapolate directly from latest snapshot (<=50ms).
      if (rec.explicitVelocity) {
        const age = Math.max(0, Math.min(MAX_EXTRAPOLATION_SEC, now - latest.t));
        const tx = latest.x + latest.vx * age;
        const ty = latest.y + latest.vy * age;
        const dx = tx - e.x;
        const dy = ty - e.y;
        if (dx * dx + dy * dy > TELEPORT_DIST_SQ) {
          e.x = tx;
          e.y = ty;
          e.prevX = tx;
          e.prevY = ty;
        } else {
          e.x += dx * 0.6;
          e.y += dy * 0.6;
        }
        continue;
      }

      // Case 1: renderTime is bracketed between two buffered snapshots -> exact linear interpolation.
      if (samples.length >= 2 && renderTime <= latest.t) {
        let idx = samples.length - 2;
        while (idx > 0 && samples[idx].t > renderTime) {
          idx -= 1;
        }
        const a = samples[idx];
        const b = samples[idx + 1];
        const span = Math.max(0.001, b.t - a.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - a.t) / span));
        e.x = a.x + (b.x - a.x) * alpha;
        e.y = a.y + (b.y - a.y) * alpha;
        continue;
      }

      // Case 2: renderTime is ahead of latest sample -> bounded extrapolation (<= 50 ms).
      const lead = Math.max(0, Math.min(MAX_EXTRAPOLATION_SEC, renderTime - latest.t));
      const px = latest.x + latest.vx * lead;
      const py = latest.y + latest.vy * lead;
      e.x = px;
      e.y = py;
    }
  }
}
