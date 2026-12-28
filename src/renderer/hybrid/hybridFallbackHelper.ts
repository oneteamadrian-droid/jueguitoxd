/**
 * Canvas fallback surface, diagnostics formatting, empty snapshot defaults, and EMA frame timing
 * extracted from `HybridRenderer` so the main backend stays concise and under the 500-line ceiling.
 */
import { Texture, type Container, type Sprite, type TextureSource, type WebGLRenderer } from 'pixi.js';
import type { BloomQuality } from '../../data/visualPalette';
import { createEmptyCoopAndBossVisualState } from '../layers/coopAndBossLayer';
import type { FrameTimingSnapshot, IGameRenderer, RendererBackendId, RendererFallbackReason, RendererSelectionResult } from '../rendererContract';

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
  backend: RendererBackendId = 'hybrid',
): RendererSelectionResult {
  if (!isFallbackActive) {
    return { requested: backend, active: backend, fallbackReason: null };
  }
  return {
    requested: backend,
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

export function resolveHybridViewportMetrics(
  canvas: HTMLCanvasElement | null,
  currentWidth: number,
  currentHeight: number,
  width?: number,
  height?: number,
): { width: number; height: number; dpr: number } {
  const hasWindow = typeof window !== 'undefined';
  let nextW = currentWidth;
  let nextH = currentHeight;
  if (typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0 && Number.isFinite(width + height)) {
    nextW = Math.max(1, Math.round(width));
    nextH = Math.max(1, Math.round(height));
  } else if (canvas) {
    const p = canvas.parentElement;
    const vv = hasWindow ? window.visualViewport : null;
    const fw = hasWindow ? window.innerWidth : currentWidth;
    const fh = hasWindow ? window.innerHeight : currentHeight;
    nextW = Math.max(1, Math.round(p?.clientWidth || (vv ? Math.round(vv.width) : fw) || fw));
    nextH = Math.max(1, Math.round(p?.clientHeight || (vv ? Math.round(vv.height) : fh) || fh));
  }
  const dpr = hasWindow ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) : 1;
  return { width: nextW, height: nextH, dpr };
}

export interface HybridStageTeardownTarget {
  readonly baseSprite: Pick<Sprite, 'filters' | 'texture'>;
  readonly glow: Pick<Container, 'filters'>;
  readonly bloomCoreSprite: Pick<Sprite, 'filters' | 'texture'>;
  readonly bloomWideSprite: Pick<Sprite, 'filters' | 'texture'>;
  readonly stage: Pick<Container, 'filters'>;
  readonly deferredLighting: { setNormalSource(source: TextureSource): void; setCombatMask(source: TextureSource): void };
  readonly glowGuard: { setCombatMask(source: TextureSource): void };
  readonly screenTexture: { destroy(destroySource?: boolean): void } | null;
  readonly canvasSource: { destroy(): void } | null;
  readonly channels: { release(): void };
  readonly webglRenderer: WebGLRenderer | null;
}

/**
 * Deterministic WebGL/Pixi teardown shared by `dispose()` and canvas fallback:
 * 1) Detaches all sprite/container filters, 2) Rebinds deferred & glowGuard texture resources to immutable
 * Pixi built-in sources, 3) Resets sprite textures to `Texture.EMPTY`, 4) Destroys sources and WebGLRenderer.
 */
export function teardownHybridStageResources(target: HybridStageTeardownTarget): void {
  target.baseSprite.filters = [];
  target.glow.filters = [];
  target.bloomCoreSprite.filters = [];
  target.bloomWideSprite.filters = [];
  target.stage.filters = [];
  target.deferredLighting.setNormalSource(Texture.WHITE.source);
  target.deferredLighting.setCombatMask(Texture.EMPTY.source);
  target.glowGuard.setCombatMask(Texture.EMPTY.source);
  target.baseSprite.texture = Texture.EMPTY;
  target.bloomCoreSprite.texture = Texture.EMPTY;
  target.bloomWideSprite.texture = Texture.EMPTY;
  target.screenTexture?.destroy(false);
  target.canvasSource?.destroy();
  target.channels.release();
  if (target.webglRenderer) {
    try { target.webglRenderer.destroy({ removeView: false }); } catch { /* context already lost */ }
  }
}

export function bindHybridLifecycleListeners(
  canvas: HTMLCanvasElement,
  handlers: {
    onResize: () => void;
    onOrientation: () => void;
    onContextLost: (e: Event) => void;
    onContextRestored: () => void;
  },
): () => void {
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handlers.onResize);
    window.addEventListener('orientationchange', handlers.onOrientation);
    window.visualViewport?.addEventListener('resize', handlers.onResize);
  }
  canvas.addEventListener?.('webglcontextlost', handlers.onContextLost, false);
  canvas.addEventListener?.('webglcontextrestored', handlers.onContextRestored, false);
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handlers.onResize);
      window.removeEventListener('orientationchange', handlers.onOrientation);
      window.visualViewport?.removeEventListener('resize', handlers.onResize);
    }
    canvas.removeEventListener?.('webglcontextlost', handlers.onContextLost, false);
    canvas.removeEventListener?.('webglcontextrestored', handlers.onContextRestored, false);
  };
}

export function mountHybridCanvasFallback(params: {
  canvas: HTMLCanvasElement;
  viewportWidth: number;
  viewportHeight: number;
  dpr: number;
  bloomQuality: BloomQuality;
  lowQualityLighting: boolean;
  factory: (canvas: HTMLCanvasElement) => IGameRenderer;
}): { fallback: IGameRenderer; replacement: HTMLCanvasElement | null } | null {
  try {
    const resolved = resolveHybridFallbackCanvas(params.canvas, params.viewportWidth, params.viewportHeight, params.dpr);
    const fallback = params.factory(resolved.target);
    fallback.mount(resolved.target);
    fallback.resize(params.viewportWidth, params.viewportHeight);
    fallback.setDeferredLightingActive?.(false);
    fallback.setExternalDegradeTier?.(null);
    fallback.setBloomQuality?.(params.bloomQuality);
    fallback.setLowQualityLighting?.(params.lowQualityLighting);
    return { fallback, replacement: resolved.replacement };
  } catch {
    return null;
  }
}
