import { evaluateHitstopTrigger, FEEL, type HitstopScale } from '../data/feel';

export interface HitstopTriggerOptions {
  /** In co-op, never pause simulation or network ticks; freeze only local presentation timers. */
  readonly isCoop?: boolean;
  /** Optional struck entity ID whose local pose/anim freezes alongside the local player. */
  readonly targetEntityId?: number | null;
}

export interface GameLoopConfig {
  /** Fixed simulation step in seconds (default: 1/60s = 60Hz). */
  fixedDt: number;
  /** Maximum accepted real frame delta to prevent tunneling / spiral of death. */
  maxFrameDt: number;
  /** Hard cap on simulation substeps executed per animation frame. */
  maxSubSteps: number;
}

export interface GameLoopCallbacks {
  /** Called zero or more times per frame with exact fixedDt (paused during hitstop). */
  onFixedUpdate: (fixedDt: number) => void;
  /** Called once per frame with clamped real dt (runs even during hitstop for VFX/shake). */
  onVisualUpdate?: (realDt: number) => void;
  /** Called once per frame with interpolation factor alpha in [0, 1]. */
  onRender: (alpha: number, realDt: number) => void;
}

export const DEFAULT_LOOP_CONFIG: GameLoopConfig = {
  fixedDt: 1 / 60,
  maxFrameDt: 0.05,
  maxSubSteps: 5,
};

/**
 * Deterministic fixed-timestep game loop with accumulator, spiral-of-death guard,
 * simulation-level hitstop freeze, smooth slow-motion time scaling, and render interpolation alpha.
 */
export class GameLoop {
  private readonly config: GameLoopConfig;
  private readonly callbacks: GameLoopCallbacks;

  private rafId: number | null = null;
  private running = false;
  private lastTimestampMs = 0;
  private accumulator = 0;
  private hitstopRemaining = 0;
  private hitstopIcdRemaining = 0;
  private localHitstopRemaining = 0;
  private localHitstopTargetId: number | null = null;
  private hitstopScale: HitstopScale = 1;
  private slowMoScale = 1;
  private slowMoElapsed = 0;
  private slowMoDuration = 0;
  private totalSimTime = 0;
  private totalTicks = 0;

  constructor(callbacks: GameLoopCallbacks, config?: Partial<GameLoopConfig>) {
    this.callbacks = callbacks;
    this.config = {
      ...DEFAULT_LOOP_CONFIG,
      ...config,
    };
  }

  public get fixedDt(): number {
    return this.config.fixedDt;
  }

  public get isRunning(): boolean {
    return this.running;
  }

  public get simTime(): number {
    return this.totalSimTime;
  }

  public get tickCount(): number {
    return this.totalTicks;
  }

  public get hitstopTime(): number {
    return this.hitstopRemaining;
  }

  public get localHitstopTime(): number {
    return this.localHitstopRemaining;
  }

  public get hitstopTargetId(): number | null {
    return this.localHitstopTargetId;
  }

  public setHitstopScale(scale: HitstopScale): void {
    this.hitstopScale = scale === 0 || scale === 0.5 ? scale : 1;
    if (this.hitstopScale <= 0) {
      this.hitstopRemaining = 0;
      this.localHitstopRemaining = 0;
      this.localHitstopTargetId = null;
    }
  }

  /** Current simulation time scale in (0, 1]; smoothly eases back to 1.0 during the slow-mo tail. */
  public get timeScale(): number {
    if (this.slowMoDuration <= 0 || this.slowMoElapsed >= this.slowMoDuration) {
      return 1;
    }
    const progress = Math.max(0, Math.min(1, this.slowMoElapsed / this.slowMoDuration));
    const rampStart = 1 - FEEL.slowMo.returnRampRatio;
    if (progress <= rampStart) {
      return this.slowMoScale;
    }
    const t = (progress - rampStart) / Math.max(0.001, 1 - rampStart);
    const eased = t * t * (3 - 2 * t);
    return this.slowMoScale + (1 - this.slowMoScale) * eased;
  }

  /**
   * Triggers differentiated impact hit stop respecting global 180ms ICD and user intensity.
   * In co-op, simulation/network ticks never stall—only local presentation freeze timers engage.
   */
  public triggerHitstop(durationSec: number, options?: HitstopTriggerOptions): boolean {
    const elapsed = this.hitstopIcdRemaining > 0 ? 0 : FEEL.hitstop.globalIcdSec;
    const evalResult = evaluateHitstopTrigger(
      durationSec,
      this.hitstopScale,
      elapsed,
      Boolean(options?.isCoop),
    );
    if (!evalResult.accepted) return false;
    this.hitstopIcdRemaining = FEEL.hitstop.globalIcdSec;
    this.localHitstopRemaining = Math.max(this.localHitstopRemaining, evalResult.durationSec);
    if (options?.targetEntityId !== undefined) {
      this.localHitstopTargetId = options.targetEntityId;
    }
    if (evalResult.freezeSim) {
      this.hitstopRemaining = Math.max(this.hitstopRemaining, evalResult.durationSec);
    }
    return true;
  }

  /**
   * Briefly slows simulation accumulation while keeping fixedDt strictly invariant,
   * returning smoothly to 1.0. Callers must restrict this to solo mode so co-op never desyncs.
   */
  public triggerSlowMo(scale: number, durationSec: number): void {
    if (!Number.isFinite(scale) || !Number.isFinite(durationSec) || durationSec <= 0) return;
    const targetScale = Math.max(FEEL.slowMo.minScale, Math.min(1, scale));
    if (targetScale >= 1) return;

    const remaining = Math.max(0, this.slowMoDuration - this.slowMoElapsed);
    this.slowMoScale = remaining > 0 ? Math.min(this.slowMoScale, targetScale) : targetScale;
    this.slowMoDuration = Math.max(remaining, durationSec);
    this.slowMoElapsed = 0;
  }

  public resetAccumulator(): void {
    this.accumulator = 0;
    this.hitstopRemaining = 0;
    this.hitstopIcdRemaining = 0;
    this.localHitstopRemaining = 0;
    this.localHitstopTargetId = null;
    this.slowMoScale = 1;
    this.slowMoElapsed = 0;
    this.slowMoDuration = 0;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestampMs = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * Executes one full frame step given a raw elapsed delta in seconds.
   * Exposed publicly so unit tests can verify fixed-timestep determinism without rAF.
   */
  public stepFrame(rawDtSeconds: number): { stepsExecuted: number; alpha: number; clampedDt: number } {
    const safeRaw = Number.isFinite(rawDtSeconds) && rawDtSeconds > 0 ? rawDtSeconds : 0;
    const clampedDt = Math.min(safeRaw, this.config.maxFrameDt);

    if (this.hitstopIcdRemaining > 0) {
      this.hitstopIcdRemaining = Math.max(0, this.hitstopIcdRemaining - clampedDt);
    }
    if (this.localHitstopRemaining > 0) {
      this.localHitstopRemaining = Math.max(0, this.localHitstopRemaining - clampedDt);
      if (this.localHitstopRemaining <= 0) {
        this.localHitstopTargetId = null;
      }
    }

    if (this.callbacks.onVisualUpdate) {
      this.callbacks.onVisualUpdate(clampedDt);
    }

    let stepsExecuted = 0;

    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - clampedDt);
    } else {
      const currentScale = this.timeScale;
      this.accumulator += clampedDt * currentScale;
      while (this.accumulator >= this.config.fixedDt && stepsExecuted < this.config.maxSubSteps) {
        this.callbacks.onFixedUpdate(this.config.fixedDt);
        this.accumulator -= this.config.fixedDt;
        this.totalSimTime += this.config.fixedDt;
        this.totalTicks += 1;
        stepsExecuted += 1;
      }

      // Discard excess accumulated time if maxSubSteps was hit to avoid spiral of death.
      if (stepsExecuted >= this.config.maxSubSteps && this.accumulator > this.config.fixedDt) {
        this.accumulator = this.config.fixedDt * 0.5;
      }

      if (this.slowMoDuration > 0) {
        this.slowMoElapsed += clampedDt;
        if (this.slowMoElapsed >= this.slowMoDuration) {
          this.slowMoScale = 1;
          this.slowMoElapsed = 0;
          this.slowMoDuration = 0;
        }
      }
    }

    const alpha = Math.max(0, Math.min(1, this.accumulator / this.config.fixedDt));
    this.callbacks.onRender(alpha, clampedDt);

    return { stepsExecuted, alpha, clampedDt };
  }

  private readonly frame = (nowMs: number): void => {
    if (!this.running) return;
    const rawDt = (nowMs - this.lastTimestampMs) / 1000;
    this.lastTimestampMs = nowMs;

    this.stepFrame(rawDt);

    if (this.running) {
      this.rafId = requestAnimationFrame(this.frame);
    }
  };
}
