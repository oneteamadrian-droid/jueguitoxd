/**
 * Renderer-only adaptive quality controller (zero DOM, zero per-frame allocations, zero simulation effect).
 * Uses a 60-frame rolling window, ignores >250ms outliers, steps down when average frame interval stays
 * >18.5ms for 2s, steps up under 60Hz vsync when interval <=17.5ms AND CPU work <10ms for 8s (at least
 * 10s after the last step down), and locks out further step-ups for the run if a step-up rebounds within 20s.
 */
import type { BloomQuality, GraphicsQualitySetting } from '../../data/visualPalette';

export type AdaptiveQualityTier = 0 | 1 | 2;

export const ADAPTIVE_QUALITY_CONFIG = {
  windowFrames: 60,
  outlierMaxMs: 250,
  stepDownIntervalMs: 18.5,
  stepDownHoldSec: 2.0,
  stepUpIntervalMs: 17.5,
  stepUpCpuMs: 10.0,
  stepUpHoldSec: 8.0,
  stepUpCooldownSec: 10.0,
  oscillationLockWindowSec: 20.0,
} as const;

export interface AdaptiveQualitySnapshot {
  readonly mode: GraphicsQualitySetting;
  readonly tier: AdaptiveQualityTier;
  readonly effectiveQuality: BloomQuality;
  readonly degradeTier: number;
  readonly avgIntervalMs: number;
  readonly avgCpuMs: number;
  readonly sampleCount: number;
  readonly stepUpLockedForRun: boolean;
}

export function adaptiveTierToBloomQuality(tier: AdaptiveQualityTier): BloomQuality {
  if (tier === 0) return 'high';
  if (tier === 1) return 'low';
  return 'off';
}

export function bloomQualityToAdaptiveTier(quality: BloomQuality): AdaptiveQualityTier {
  if (quality === 'high') return 0;
  if (quality === 'low') return 1;
  return 2;
}

/** Maps adaptive quality tier (0..2) to `atmosphereWeather` cosmetic `degradeTier` (0..4). */
export function adaptiveTierToDegradeTier(tier: AdaptiveQualityTier): number {
  if (tier === 0) return 0;
  if (tier === 1) return 1;
  return 4;
}

const EPS = 1e-9;

export class AdaptiveQualityController {
  private readonly intervalRing = new Float64Array(ADAPTIVE_QUALITY_CONFIG.windowFrames);
  private readonly cpuRing = new Float64Array(ADAPTIVE_QUALITY_CONFIG.windowFrames);
  private head = 0;
  private count = 0;
  private intervalSum = 0;
  private cpuSum = 0;

  private mode: GraphicsQualitySetting;
  private currentTier: AdaptiveQualityTier;
  private elapsedSec = 0;
  private overBudgetSec = 0;
  private underBudgetSec = 0;
  private lastStepDownElapsedSec: number | null = null;
  private lastStepUpElapsedSec: number | null = null;
  private stepUpLockedForRun = false;

  constructor(mode: GraphicsQualitySetting = 'auto', initialAutoTier: AdaptiveQualityTier = 0) {
    this.mode = mode;
    this.currentTier = mode === 'auto' ? initialAutoTier : bloomQualityToAdaptiveTier(mode);
  }

  public get setting(): GraphicsQualitySetting {
    return this.mode;
  }

  public get tier(): AdaptiveQualityTier {
    return this.currentTier;
  }

  public get effectiveQuality(): BloomQuality {
    return adaptiveTierToBloomQuality(this.currentTier);
  }

  public get degradeTier(): number {
    return adaptiveTierToDegradeTier(this.currentTier);
  }

  public get isStepUpLocked(): boolean {
    return this.stepUpLockedForRun;
  }

  public setMode(mode: GraphicsQualitySetting, initialAutoTier: AdaptiveQualityTier = 0): AdaptiveQualityTier {
    this.mode = mode;
    this.overBudgetSec = 0;
    this.underBudgetSec = 0;
    this.lastStepDownElapsedSec = null;
    this.lastStepUpElapsedSec = null;
    this.stepUpLockedForRun = false;
    this.clearWindow();
    this.currentTier = mode === 'auto' ? initialAutoTier : bloomQualityToAdaptiveTier(mode);
    return this.currentTier;
  }

  /** Resets per-run oscillation latch and sustain timers without overriding an explicit user setting. */
  public resetRun(): void {
    this.overBudgetSec = 0;
    this.underBudgetSec = 0;
    this.lastStepDownElapsedSec = null;
    this.lastStepUpElapsedSec = null;
    this.stepUpLockedForRun = false;
    this.clearWindow();
  }

  /**
   * Records one frame's wall-clock interval and CPU work (2D + WebGL) in ms.
   * Returns `true` when the active quality tier changed.
   */
  public recordFrame(frameIntervalMs: number, cpuWorkMs: number): boolean {
    if (!Number.isFinite(frameIntervalMs) || frameIntervalMs <= 0 || frameIntervalMs > ADAPTIVE_QUALITY_CONFIG.outlierMaxMs) {
      return false;
    }
    const safeCpu = Number.isFinite(cpuWorkMs) && cpuWorkMs >= 0 ? cpuWorkMs : 0;
    const cap = ADAPTIVE_QUALITY_CONFIG.windowFrames;

    if (this.count === cap) {
      this.intervalSum -= this.intervalRing[this.head];
      this.cpuSum -= this.cpuRing[this.head];
    } else {
      this.count += 1;
    }
    this.intervalRing[this.head] = frameIntervalMs;
    this.cpuRing[this.head] = safeCpu;
    this.intervalSum += frameIntervalMs;
    this.cpuSum += safeCpu;
    this.head = (this.head + 1) % cap;

    const dtSec = frameIntervalMs * 0.001;
    this.elapsedSec += dtSec;

    if (this.mode !== 'auto') return false;

    const avgIntervalMs = this.intervalSum / this.count;
    const avgCpuMs = this.cpuSum / this.count;

    if (avgIntervalMs > ADAPTIVE_QUALITY_CONFIG.stepDownIntervalMs) {
      this.underBudgetSec = 0;
      if (this.currentTier < 2) {
        this.overBudgetSec += dtSec;
        if (this.overBudgetSec + EPS >= ADAPTIVE_QUALITY_CONFIG.stepDownHoldSec) {
          if (
            this.lastStepUpElapsedSec !== null &&
            this.elapsedSec - this.lastStepUpElapsedSec <= ADAPTIVE_QUALITY_CONFIG.oscillationLockWindowSec + EPS
          ) {
            this.stepUpLockedForRun = true;
          }
          this.currentTier = (this.currentTier + 1) as AdaptiveQualityTier;
          this.lastStepDownElapsedSec = this.elapsedSec;
          this.overBudgetSec = 0;
          this.underBudgetSec = 0;
          this.clearWindow();
          return true;
        }
      }
      return false;
    }

    this.overBudgetSec = 0;

    if (
      this.currentTier > 0 &&
      !this.stepUpLockedForRun &&
      avgIntervalMs <= ADAPTIVE_QUALITY_CONFIG.stepUpIntervalMs &&
      avgCpuMs < ADAPTIVE_QUALITY_CONFIG.stepUpCpuMs
    ) {
      this.underBudgetSec += dtSec;
      const cooldownOk =
        this.lastStepDownElapsedSec === null ||
        this.elapsedSec - this.lastStepDownElapsedSec + EPS >= ADAPTIVE_QUALITY_CONFIG.stepUpCooldownSec;
      if (cooldownOk && this.underBudgetSec + EPS >= ADAPTIVE_QUALITY_CONFIG.stepUpHoldSec) {
        this.currentTier = (this.currentTier - 1) as AdaptiveQualityTier;
        this.lastStepUpElapsedSec = this.elapsedSec;
        this.overBudgetSec = 0;
        this.underBudgetSec = 0;
        this.clearWindow();
        return true;
      }
      return false;
    }

    this.underBudgetSec = 0;
    return false;
  }

  public getSnapshot(): AdaptiveQualitySnapshot {
    const avgIntervalMs = this.count > 0 ? this.intervalSum / this.count : 0;
    const avgCpuMs = this.count > 0 ? this.cpuSum / this.count : 0;
    return {
      mode: this.mode,
      tier: this.currentTier,
      effectiveQuality: this.effectiveQuality,
      degradeTier: this.degradeTier,
      avgIntervalMs: +avgIntervalMs.toFixed(3),
      avgCpuMs: +avgCpuMs.toFixed(3),
      sampleCount: this.count,
      stepUpLockedForRun: this.stepUpLockedForRun,
    };
  }

  private clearWindow(): void {
    this.head = 0;
    this.count = 0;
    this.intervalSum = 0;
    this.cpuSum = 0;
  }
}
