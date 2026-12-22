/**
 * Positional stereo panning and rate-limited physical combat Foley (`combatFoleyAndSpatial.ts`).
 * - Pure `computeStereoPan` clamped to `[-0.85, +0.85]` with safe NaN/zero handling.
 * - Zero-alloc fixed ring buffer (`cap = 32`) bridging renderer debris observations to audio drains.
 * - Per-category `45ms` rate limiter preventing metallic clink / spark spam during frantic fights.
 * - Round-robin `StereoPannerNode` pool per target bus (zero per-shot node churn).
 */
import {
  playFilteredSfx,
  playNoiseBurst,
  playTone,
  type AudioBusContext,
} from '../engine/audio/audioUtils';

export const STEREO_PAN_LIMIT = 0.85;
export const FOLEY_MIN_INTERVAL_MS = 45;
const FOLEY_QUEUE_CAP = 32;
const PANNER_POOL_SIZE = 8;

export function computeStereoPan(
  worldX: number,
  cameraCenterX: number,
  viewportWidth: number,
): number {
  if (
    !Number.isFinite(worldX) ||
    !Number.isFinite(cameraCenterX) ||
    !Number.isFinite(viewportWidth) ||
    viewportWidth <= 0
  ) {
    return 0;
  }
  const normalized = (worldX - cameraCenterX) / (viewportWidth * 0.5);
  return Math.max(-STEREO_PAN_LIMIT, Math.min(STEREO_PAN_LIMIT, normalized));
}

export type FoleyCategory = 'casing' | 'wall_hit' | 'parry' | 'telegraph_tick';
export type FoleyCueKind = 'casing' | 'wall_hit';

export class FoleyRateLimiter {
  private readonly minIntervalMs: number;
  private readonly lastTriggerMs = new Map<FoleyCategory, number>();

  constructor(minIntervalMs: number = FOLEY_MIN_INTERVAL_MS) {
    this.minIntervalMs = Math.max(0, minIntervalMs);
  }

  public tryAcquire(category: FoleyCategory, nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) return false;
    const prev = this.lastTriggerMs.get(category);
    if (prev !== undefined && nowMs - prev < this.minIntervalMs) return false;
    this.lastTriggerMs.set(category, nowMs);
    return true;
  }

  public reset(): void {
    this.lastTriggerMs.clear();
  }
}

// Fixed zero-alloc ring buffer (0 = casing, 1 = wall_hit)
const queueKinds = new Uint8Array(FOLEY_QUEUE_CAP);
const queueWorldX = new Float32Array(FOLEY_QUEUE_CAP);
const queueVariant = new Uint8Array(FOLEY_QUEUE_CAP);
let queueHead = 0;
let queueCount = 0;

/** Enqueues a renderer-observed physical Foley event into the fixed ring buffer (overwrites oldest). */
export function enqueueFoleyCue(kind: FoleyCueKind, worldX: number, variant: number): void {
  if (!Number.isFinite(worldX)) return;
  const writeIdx = (queueHead + queueCount) % FOLEY_QUEUE_CAP;
  if (queueCount === FOLEY_QUEUE_CAP) {
    queueHead = (queueHead + 1) % FOLEY_QUEUE_CAP;
  } else {
    queueCount += 1;
  }
  queueKinds[writeIdx] = kind === 'casing' ? 0 : 1;
  queueWorldX[writeIdx] = worldX;
  queueVariant[writeIdx] = Math.max(0, Math.min(255, Math.trunc(variant)));
}

/** Drains all queued physical Foley cues in FIFO order and invokes `visit` for each. */
export function drainFoleyCues(
  visit: (kind: FoleyCueKind, worldX: number, variant: number) => void,
): number {
  const drained = queueCount;
  for (let i = 0; i < drained; i++) {
    const idx = (queueHead + i) % FOLEY_QUEUE_CAP;
    const kind: FoleyCueKind = queueKinds[idx] === 0 ? 'casing' : 'wall_hit';
    visit(kind, queueWorldX[idx], queueVariant[idx]);
  }
  queueHead = 0;
  queueCount = 0;
  return drained;
}

interface PannerBucket {
  readonly nodes: StereoPannerNode[];
  cursor: number;
}

/** Fixed round-robin pool of `StereoPannerNode`s per target bus to avoid per-shot node churn. */
export class StereoPannerPool {
  private ctx: AudioContext | null = null;
  private readonly buckets = new Map<AudioNode, PannerBucket>();

  public attach(ctx: AudioContext): void {
    if (this.ctx === ctx) return;
    this.dispose();
    this.ctx = ctx;
  }

  public acquire(target: AudioNode, pan: number): AudioNode {
    const ctx = this.ctx;
    if (!ctx || typeof ctx.createStereoPanner !== 'function') return target;
    let bucket = this.buckets.get(target);
    if (!bucket) {
      const nodes: StereoPannerNode[] = [];
      for (let i = 0; i < PANNER_POOL_SIZE; i++) {
        const node = ctx.createStereoPanner();
        node.connect(target);
        nodes.push(node);
      }
      bucket = { nodes, cursor: 0 };
      this.buckets.set(target, bucket);
    }
    const p = bucket.nodes[bucket.cursor];
    bucket.cursor = (bucket.cursor + 1) % bucket.nodes.length;
    const clamped = Number.isFinite(pan)
      ? Math.max(-STEREO_PAN_LIMIT, Math.min(STEREO_PAN_LIMIT, pan))
      : 0;
    try {
      p.pan.setValueAtTime(clamped, ctx.currentTime);
    } catch {
      p.pan.value = clamped;
    }
    return p;
  }

  public dispose(): void {
    for (const bucket of this.buckets.values()) {
      for (let i = 0; i < bucket.nodes.length; i++) {
        try { bucket.nodes[i].disconnect(); } catch { /* ignore */ }
      }
    }
    this.buckets.clear();
    this.ctx = null;
  }
}

/** Metallic shell-casing bounce clink pitched and attenuated by bounce index. */
export function playShellCasingClinkSfx(bus: AudioBusContext, bounceIdx: number): void {
  const b = Math.max(0, Math.min(4, Math.trunc(bounceIdx)));
  const k = Math.pow(0.7, b);
  const p = 1 - 0.08 * b;
  playFilteredSfx(bus, 3200 * p, 0.05, 'triangle', 0.035 * k, 7000, 2900 * p, 'highpass', 4);
  playTone(bus, 5150 * p, 0.035, 'sine', 0.02 * k);
}

/** Crisp wall-impact ricochet spark snap. */
export function playWallRicochetSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.03, 0.05, 4200, 'bandpass', 3.2);
  playFilteredSfx(bus, 1900, 0.06, 'square', 0.022, 5200, 2600, 'highpass', 2);
}

/** Heavy metallic parry ring (inharmonic partials) + sub-bass anchor thump. */
export function playHeavyParryRingSfx(bus: AudioBusContext): void {
  playTone(bus, 1046.5, 0.45, 'sine', 0.06, undefined, true);
  playTone(bus, 2888, 0.32, 'sine', 0.035);
  playTone(bus, 5651, 0.2, 'sine', 0.02);
  playTone(bus, 52, 0.18, 'sine', 0.09, 30);
}

/** High-clarity metallic enemy telegraph lock-on tick (unfiltered on danger/sfx bus). */
export function playTelegraphLockTickSfx(bus: AudioBusContext): void {
  playTone(bus, 3520, 0.022, 'square', 0.03);
  playTone(bus, 1760, 0.03, 'sine', 0.025);
}

const CHAIN_CHIME_PENTATONIC: readonly number[] = [
  1.0, 1.1225, 1.2599, 1.4983, 1.6818, 2.0, 2.2449,
];

/** Escalating pentatonic/harmonic metallic chime (`step` clamped `0..6`) routed on `sfxBus`. */
export function playComboChainChimeSfx(
  bus: AudioBusContext,
  kind: 'kill' | 'parry',
  pitchStep: number,
): void {
  const safe = Number.isFinite(pitchStep) ? Math.trunc(pitchStep) : 0;
  const clamped = safe < 0 ? 0 : safe > 6 ? 6 : safe;
  const mult = CHAIN_CHIME_PENTATONIC[clamped] ?? 1.0;
  if (kind === 'parry') {
    const base = 659.25 * mult;
    playTone(bus, base, 0.19, 'triangle', 0.095, base * 1.015, true);
    playTone(bus, base * 1.498, 0.16, 'sine', 0.065, base * 1.5, true);
    playTone(bus, base * 2.0, 0.12, 'sine', 0.04);
  } else {
    const base = 523.25 * mult;
    playTone(bus, base, 0.14, 'triangle', 0.075, base * 1.02, true);
    playTone(bus, base * 2.0, 0.11, 'sine', 0.045, base * 2.03);
  }
}
