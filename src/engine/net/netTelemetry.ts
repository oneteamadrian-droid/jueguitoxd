import type { HudNetTelemetry } from '../../core/hudTypes';

export interface NetTelemetrySnapshot extends HudNetTelemetry {
  rawRttMs: number;
  samples: number;
  snapshotHz: number;
  avgSnapshotBytes: number;
  lastSnapshotBytes: number;
}

const MAX_REASONABLE_RTT_MS = 2000;
const RTT_ALPHA = 0.25;
const JITTER_ALPHA = 0.2;

/**
 * Lightweight application-level ping/pong RTT, jitter, and snapshot-rate estimator.
 * Never triggers React state directly; GameController reads a quantized summary at HUD throttle (~10 Hz).
 */
export class NetTelemetry {
  private nextPingId = 1;
  private pendingPings = new Map<number, number>();
  private rttMs = 0;
  private rawRttMs = 0;
  private prevSampleRttMs = -1;
  private jitterMs = 0;
  private samples = 0;
  private snapshotWindowStartMs = 0;
  private snapshotWindowCount = 0;
  private snapshotHz = 0;
  private lastSnapshotBytes = 0;
  private avgSnapshotBytes = 0;
  private interpDelayMs = 48;

  public reset(): void {
    this.pendingPings.clear();
    this.rttMs = 0;
    this.rawRttMs = 0;
    this.prevSampleRttMs = -1;
    this.jitterMs = 0;
    this.samples = 0;
    this.snapshotWindowStartMs = 0;
    this.snapshotWindowCount = 0;
    this.snapshotHz = 0;
    this.lastSnapshotBytes = 0;
    this.avgSnapshotBytes = 0;
    this.interpDelayMs = 48;
  }

  /** Creates a compact ping packet and records its local send timestamp. */
  public createPing(nowMs = nowMonotonicMs()): { type: 'ping'; id: number; t: number } {
    const id = this.nextPingId++;
    this.pendingPings.set(id, nowMs);
    // Prune timed-out pings so the map never grows on packet loss.
    if (this.pendingPings.size > 12) {
      for (const [oldId, sentAt] of this.pendingPings) {
        if (nowMs - sentAt > 5000 || this.pendingPings.size > 12) {
          this.pendingPings.delete(oldId);
        }
      }
    }
    return { type: 'ping', id, t: Math.round(nowMs) };
  }

  /** Records a matching pong reply and updates EMA RTT and RFC-3550-style jitter. */
  public recordPong(id: number, nowMs = nowMonotonicMs()): number | null {
    const sentAt = this.pendingPings.get(id);
    if (sentAt === undefined) return null;
    this.pendingPings.delete(id);
    const sample = Math.max(0, Math.min(MAX_REASONABLE_RTT_MS, nowMs - sentAt));
    this.recordRttSample(sample);
    return sample;
  }

  /** Directly injects an RTT sample (useful for unit tests and external diagnostics). */
  public recordRttSample(sampleMs: number): void {
    const clamped = Math.max(0, Math.min(MAX_REASONABLE_RTT_MS, sampleMs));
    this.rawRttMs = clamped;
    if (this.samples === 0) {
      this.rttMs = clamped;
      this.jitterMs = 0;
    } else {
      const delta = Math.abs(clamped - this.prevSampleRttMs);
      this.jitterMs = this.jitterMs + (delta - this.jitterMs) * JITTER_ALPHA;
      this.rttMs = this.rttMs + (clamped - this.rttMs) * RTT_ALPHA;
    }
    this.prevSampleRttMs = clamped;
    this.samples += 1;
  }

  /** Tracks incoming/outgoing snapshot cadence and average wire byte size. */
  public recordSnapshot(bytes: number, nowMs = nowMonotonicMs()): void {
    const safeBytes = Math.max(0, Math.round(bytes));
    this.lastSnapshotBytes = safeBytes;
    this.avgSnapshotBytes =
      this.avgSnapshotBytes === 0
        ? safeBytes
        : this.avgSnapshotBytes * 0.8 + safeBytes * 0.2;

    if (this.snapshotWindowStartMs === 0) {
      this.snapshotWindowStartMs = nowMs;
      this.snapshotWindowCount = 1;
      return;
    }
    this.snapshotWindowCount += 1;
    const elapsed = nowMs - this.snapshotWindowStartMs;
    if (elapsed >= 1000) {
      this.snapshotHz = Math.round((this.snapshotWindowCount * 1000) / elapsed);
      this.snapshotWindowStartMs = nowMs;
      this.snapshotWindowCount = 0;
    }
  }

  public setInterpDelayMs(delayMs: number): void {
    this.interpDelayMs = Math.max(0, Math.round(delayMs));
  }

  public getQuality(): HudNetTelemetry['quality'] {
    if (this.samples === 0) return 'lan';
    if (this.rttMs <= 25 && this.jitterMs <= 8) return 'lan';
    if (this.rttMs <= 70 && this.jitterMs <= 22) return 'good';
    if (this.rttMs <= 135 && this.jitterMs <= 45) return 'fair';
    return 'poor';
  }

  public getSnapshot(): NetTelemetrySnapshot {
    return {
      rttMs: Math.round(this.rttMs),
      rawRttMs: Math.round(this.rawRttMs),
      jitterMs: Math.round(this.jitterMs),
      interpDelayMs: this.interpDelayMs,
      quality: this.getQuality(),
      samples: this.samples,
      snapshotHz: this.snapshotHz,
      avgSnapshotBytes: Math.round(this.avgSnapshotBytes),
      lastSnapshotBytes: this.lastSnapshotBytes,
    };
  }

  public toHudSummary(): HudNetTelemetry {
    return {
      rttMs: Math.round(this.rttMs),
      jitterMs: Math.round(this.jitterMs),
      interpDelayMs: this.interpDelayMs,
      quality: this.getQuality(),
    };
  }
}

export function nowMonotonicMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}
