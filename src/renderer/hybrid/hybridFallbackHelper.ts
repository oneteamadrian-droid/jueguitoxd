/**
 * Canvas fallback surface, diagnostics formatting, empty snapshot defaults, and EMA frame timing
 * extracted from `HybridRenderer` so the main backend stays concise and under the 500-line ceiling.
 */
import { createEmptyCoopAndBossVisualState } from '../layers/coopAndBossLayer';
import type { FrameTimingSnapshot, RendererFallbackReason, RendererSelectionResult } from '../rendererContract';

export const HYBRID_EMPTY_ENEMY = { telegraphs: [], directionalShields: [], channels: [], tethers: [], eliteAffixes: [] };
export const HYBRID_EMPTY_CAM = { shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0, localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0 };
export const HYBRID_EMPTY_LIGHTS = { enabled: false, lowQuality: true, count: 0, maxLights: 24, lights: [] };
export const HYBRID_EMPTY_SYS = { steamClouds: [], recoveryEcho: null, waypoints: [] };
export const HYBRID_EMPTY_COOP = createEmptyCoopAndBossVisualState();
const EMA_ALPHA = 0.15;

export function hybridNowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;
}

export class HybridFrameTimer {
  private emaFrameMs = 0;
  private emaCanvasMs = 0;
  private emaWebglMs = 0;
  private samples = 0;
  public readonly snapshot: { frameMs: number; canvasMs: number; webglMs: number; samples: number } = {
    frameMs: 0,
    canvasMs: 0,
    webglMs: 0,
    samples: 0,
  };

  public record(frameMs: number, canvasMs: number, webglMs: number): void {
    const safeFrame = Number.isFinite(frameMs) && frameMs >= 0 ? frameMs : 0;
    const safeCanvas = Number.isFinite(canvasMs) && canvasMs >= 0 ? canvasMs : 0;
    const safeWebgl = Number.isFinite(webglMs) && webglMs >= 0 ? webglMs : 0;
    if (this.samples === 0) {
      this.emaFrameMs = safeFrame;
      this.emaCanvasMs = safeCanvas;
      this.emaWebglMs = safeWebgl;
    } else {
      this.emaFrameMs += (safeFrame - this.emaFrameMs) * EMA_ALPHA;
      this.emaCanvasMs += (safeCanvas - this.emaCanvasMs) * EMA_ALPHA;
      this.emaWebglMs += (safeWebgl - this.emaWebglMs) * EMA_ALPHA;
    }
    this.samples += 1;
    this.snapshot.frameMs = +this.emaFrameMs.toFixed(3);
    this.snapshot.canvasMs = +this.emaCanvasMs.toFixed(3);
    this.snapshot.webglMs = +this.emaWebglMs.toFixed(3);
    this.snapshot.samples = this.samples;
  }

  public getSnapshot(): FrameTimingSnapshot {
    return this.snapshot;
  }
}

export interface FallbackCanvasResolution {
  readonly target: HTMLCanvasElement;
  readonly replacement: HTMLCanvasElement | null;
}

/**
 * Resolves a 2D-capable canvas for fallback rendering. If `source` is already permanently bound
 * to a lost WebGL context, creates an overlay replacement sibling and hides `source`.
 */
export function resolveHybridFallbackCanvas(
  source: HTMLCanvasElement,
  viewportWidth: number,
  viewportHeight: number,
  dpr: number,
): FallbackCanvasResolution {
  try {
    if (source.getContext('2d')) return { target: source, replacement: null };
  } catch {
    /* bound to lost WebGL context */
  }
  if (typeof document !== 'undefined' && source.parentElement) {
    const replacement = document.createElement('canvas');
    replacement.className = source.className;
    replacement.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    replacement.width = Math.max(1, Math.round(viewportWidth * dpr));
    replacement.height = Math.max(1, Math.round(viewportHeight * dpr));
    source.parentElement.insertBefore(replacement, source);
    if (source.style) source.style.opacity = '0';
    return { target: replacement, replacement };
  }
  return { target: source, replacement: null };
}

export function buildHybridRuntimeDiagnostics(
  isFallbackActive: boolean,
  reason: RendererFallbackReason | null,
  detail: string | null,
): RendererSelectionResult {
  if (!isFallbackActive) {
    return { requested: 'hybrid', active: 'hybrid', fallbackReason: null };
  }
  return {
    requested: 'hybrid',
    active: 'canvas',
    fallbackReason: reason,
    ...(detail ? { fallbackDetail: detail } : {}),
  };
}

export function logHybridFallbackWarning(reason: RendererFallbackReason, detail: string): void {
  const clean = detail.trim();
  console.warn(
    clean
      ? `[renderer] Hybrid fallback to canvas: ${reason} (${clean})`
      : `[renderer] Hybrid fallback to canvas: ${reason}`,
  );
}
