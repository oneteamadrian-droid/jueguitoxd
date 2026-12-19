import { CanvasSource, Container, Rectangle, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { FEEL } from '../../data/feel';
import type { BloomQuality } from '../../data/visualPalette';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { CanvasRenderer } from '../CanvasRenderer';
import { createEmptyCoopAndBossVisualState } from '../layers/coopAndBossLayer';
import {
  isWebGLAvailable,
  registerRendererBackend,
  type HybridFrameTimingSnapshot,
  type IGameRenderer,
} from '../rendererContract';
import {
  createHybridPostFx,
  resolveDefaultBloomQuality,
  type HybridPostFxPipeline,
} from './postFxFilters';

export type HybridRuntimeFallbackReason = 'webgl_context_lost' | 'pixi_init_failed';
export interface HybridRendererOptions {
  readonly fallbackFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly webglRendererFactory?: () => WebGLRenderer;
  readonly offscreenCanvasFactory?: () => HTMLCanvasElement;
  readonly innerFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly bloomThreshold?: number;
  readonly bloomQuality?: BloomQuality;
}
const TIMING_EMA_ALPHA = 0.1;
function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;
}
const EMPTY_ENEMY = { telegraphs: [], directionalShields: [], channels: [], tethers: [], eliteAffixes: [] };
const EMPTY_CAM = { shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0, localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0 };
const EMPTY_LIGHTS = { enabled: false, lowQuality: true, count: 0, maxLights: 24, lights: [] };
const EMPTY_SYS = { steamClouds: [], recoveryEcho: null, waypoints: [] };
const EMPTY_COOP = createEmptyCoopAndBossVisualState();

/** Hybrid backend: offscreen `CanvasRenderer` presented by PixiJS v8 with bloom, chromatic aberration & vignette. */
export class HybridRenderer implements IGameRenderer {
  public readonly backend = 'hybrid' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  private readonly options: HybridRendererOptions;
  private readonly stage = new Container();
  private readonly baseSprite = new Sprite();
  private readonly bloomSprite = new Sprite();
  private readonly stageFilterArea = new Rectangle(0, 0, 1280, 720);
  private readonly webglRenderOptions = { container: this.stage, clear: true, clearColor: 0x07080d };
  private readonly postFx: HybridPostFxPipeline;
  private canvas: HTMLCanvasElement | null = null;
  private replacementCanvas: HTMLCanvasElement | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private canvasSource: CanvasSource | null = null;
  private screenTexture: Texture | null = null;
  private inner: IGameRenderer | null = null;
  private webglRenderer: WebGLRenderer | null = null;
  private fallbackRenderer: IGameRenderer | null = null;
  private fallbackReason: HybridRuntimeFallbackReason | null = null;
  private bloomQuality: BloomQuality;
  private mounted = false;
  private webglReady = false;
  private disposed = false;
  private dpr = 1;
  private syncedInnerDpr = 1;
  private initEpoch = 0;
  private orientationRafId: number | null = null;
  private emaCanvasDrawMs = 0;
  private emaGpuUploadAndPostFxMs = 0;
  private emaTotalFrameMs = 0;
  private frameTimingSamples = 0;
  private lastCameraTrauma = 0;
  private lastHitstopSec = 0;
  private shockwaveTraumaCooldownSec = 0;
  private lastHeroNormX = 0.5;
  private lastHeroNormY = 0.5;

  constructor(canvas?: HTMLCanvasElement, options: HybridRendererOptions = {}) {
    this.options = options;
    this.bloomQuality = options.bloomQuality ?? resolveDefaultBloomQuality();
    this.stage.label = 'hybrid_root_stage';
    this.stage.addChild(this.baseSprite, this.bloomSprite);
    this.postFx = createHybridPostFx(this.stage, this.bloomSprite, {
      quality: this.bloomQuality,
      bloomThreshold: options.bloomThreshold,
    });
    if (canvas) this.mount(canvas);
  }
  public get isFallbackActive(): boolean { return this.fallbackRenderer !== null; }
  public get activeFallbackReason(): HybridRuntimeFallbackReason | null { return this.fallbackReason; }
  public get isWebGLReady(): boolean { return this.webglReady && this.fallbackRenderer === null; }
  public getBloomQuality(): BloomQuality { return this.bloomQuality; }
  public getFrameTimingSnapshot(): HybridFrameTimingSnapshot {
    return {
      canvasDrawMs: this.emaCanvasDrawMs,
      gpuUploadAndPostFxMs: this.emaGpuUploadAndPostFxMs,
      totalFrameMs: this.emaTotalFrameMs,
      samples: this.frameTimingSamples,
    };
  }
  private get delegate(): IGameRenderer | null { return this.fallbackRenderer ?? this.inner; }
  private recordFrameTiming(canvasMs: number, gpuMs: number, totalMs: number): void {
    const c = Number.isFinite(canvasMs) && canvasMs > 0 ? canvasMs : 0;
    const g = Number.isFinite(gpuMs) && gpuMs > 0 ? gpuMs : 0;
    const t = Number.isFinite(totalMs) && totalMs > 0 ? totalMs : c + g;
    if (this.frameTimingSamples === 0) {
      this.emaCanvasDrawMs = c;
      this.emaGpuUploadAndPostFxMs = g;
      this.emaTotalFrameMs = t;
    } else {
      const k = TIMING_EMA_ALPHA;
      this.emaCanvasDrawMs += (c - this.emaCanvasDrawMs) * k;
      this.emaGpuUploadAndPostFxMs += (g - this.emaGpuUploadAndPostFxMs) * k;
      this.emaTotalFrameMs += (t - this.emaTotalFrameMs) * k;
    }
    this.frameTimingSamples += 1;
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) this.dispose();
    if (!this.options.webglRendererFactory && !isWebGLAvailable()) throw new Error('WebGL unavailable for HybridRenderer');
    this.disposed = false; this.canvas = canvas; this.mounted = true;
    this.fallbackRenderer = null; this.fallbackReason = null; this.webglReady = false;
    this.emaCanvasDrawMs = 0; this.emaGpuUploadAndPostFxMs = 0; this.emaTotalFrameMs = 0; this.frameTimingSamples = 0;
    this.updateViewportMetrics();
    const offscreen = this.options.offscreenCanvasFactory ? this.options.offscreenCanvasFactory() : document.createElement('canvas');
    this.offscreenCanvas = offscreen;
    const inner = this.options.innerFactory ? this.options.innerFactory(offscreen) : new CanvasRenderer(offscreen);
    inner.mount(offscreen); inner.resize(this.viewportWidth, this.viewportHeight); this.inner = inner;
    this.syncedInnerDpr = this.dpr;
    this.canvasSource = new CanvasSource({ resource: offscreen, resolution: this.dpr, autoDensity: false });
    this.screenTexture = new Texture({ source: this.canvasSource });
    this.baseSprite.texture = this.screenTexture; this.bloomSprite.texture = this.screenTexture;
    this.syncStageGeometry(); this.applyCanvasStyle();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.addEventListener('resize', this.handleResize);
    }
    canvas.addEventListener?.('webglcontextlost', this.handleWebGLContextLost, false);
    this.initWebGLRenderer(canvas);
  }
  private initWebGLRenderer(canvas: HTMLCanvasElement): void {
    const epoch = ++this.initEpoch;
    const renderer = this.options.webglRendererFactory ? this.options.webglRendererFactory() : new WebGLRenderer();
    this.webglRenderer = renderer;
    const init = renderer.init({
      canvas, width: this.viewportWidth, height: this.viewportHeight, resolution: this.dpr,
      autoDensity: false, antialias: false, backgroundColor: 0x07080d, powerPreference: 'high-performance',
    });
    void Promise.resolve(init)
      .then(() => {
        if (this.disposed || this.initEpoch !== epoch || this.fallbackRenderer !== null) { this.safeDestroyWebGL(renderer); return; }
        this.webglReady = true; renderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
        this.syncStageGeometry(); this.applyCanvasStyle();
      })
      .catch(() => { if (!this.disposed && this.initEpoch === epoch) this.activateCanvasFallback('pixi_init_failed'); });
  }

  private readonly handleResize = (): void => this.resize();
  private readonly handleOrientationChange = (): void => {
    this.resize();
    if (typeof window === 'undefined') return;
    if (this.orientationRafId !== null) window.cancelAnimationFrame(this.orientationRafId);
    this.orientationRafId = window.requestAnimationFrame(() => { this.orientationRafId = null; this.resize(); });
  };
  private readonly handleWebGLContextLost = (e: Event): void => { e.preventDefault?.(); this.activateCanvasFallback('webgl_context_lost'); };

  private resolveFallbackCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
    try { if (source.getContext('2d')) return source; } catch { /* bound to lost WebGL context */ }
    if (typeof document !== 'undefined' && source.parentElement) {
      const replacement = document.createElement('canvas');
      replacement.className = source.className;
      replacement.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
      replacement.width = Math.max(1, Math.round(this.viewportWidth * this.dpr));
      replacement.height = Math.max(1, Math.round(this.viewportHeight * this.dpr));
      source.parentElement.insertBefore(replacement, source);
      if (source.style) source.style.opacity = '0';
      this.replacementCanvas = replacement;
      return replacement;
    }
    return source;
  }

  private activateCanvasFallback(reason: HybridRuntimeFallbackReason): boolean {
    if (this.fallbackRenderer || !this.canvas) return this.fallbackRenderer !== null;
    this.initEpoch += 1; this.webglReady = false; this.fallbackReason = reason;
    this.destroyTextureAndWebGL(); this.inner?.dispose(); this.inner = null; this.offscreenCanvas = null;
    try {
      const target = this.resolveFallbackCanvas(this.canvas);
      const factory = this.options.fallbackFactory ?? ((c: HTMLCanvasElement): IGameRenderer => new CanvasRenderer(c));
      const fallback: IGameRenderer = factory(target);
      fallback.mount(target); fallback.resize(this.viewportWidth, this.viewportHeight);
      fallback.setBloomQuality?.(this.bloomQuality);
      this.fallbackRenderer = fallback; return true;
    } catch { this.fallbackRenderer = null; return false; }
  }
  private updateViewportMetrics(width?: number, height?: number): void {
    const hasWindow = typeof window !== 'undefined';
    if (typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0 && Number.isFinite(width + height)) {
      this.viewportWidth = Math.max(1, Math.round(width)); this.viewportHeight = Math.max(1, Math.round(height));
    } else if (this.canvas) {
      const p = this.canvas.parentElement; const vv = hasWindow ? window.visualViewport : null;
      const fw = hasWindow ? window.innerWidth : this.viewportWidth; const fh = hasWindow ? window.innerHeight : this.viewportHeight;
      this.viewportWidth = Math.max(1, Math.round(p?.clientWidth || (vv ? Math.round(vv.width) : fw) || fw));
      this.viewportHeight = Math.max(1, Math.round(p?.clientHeight || (vv ? Math.round(vv.height) : fh) || fh));
    }
    this.dpr = hasWindow ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  }
  private syncStageGeometry(): void {
    this.baseSprite.position.set(0, 0);
    this.bloomSprite.position.set(0, 0);
    this.baseSprite.width = this.viewportWidth; this.baseSprite.height = this.viewportHeight;
    this.bloomSprite.width = this.viewportWidth; this.bloomSprite.height = this.viewportHeight;
    this.stageFilterArea.width = this.viewportWidth;
    this.stageFilterArea.height = this.viewportHeight;
    this.stage.filterArea = this.stageFilterArea;
  }
  private applyCanvasStyle(): void {
    if (this.canvas?.style) { this.canvas.style.width = `${this.viewportWidth}px`; this.canvas.style.height = `${this.viewportHeight}px`; }
  }
  private safeDestroyWebGL(renderer: WebGLRenderer): void {
    try { renderer.destroy({ removeView: false }); } catch { /* context already lost */ }
  }
  private destroyTextureAndWebGL(): void {
    this.baseSprite.texture = Texture.EMPTY; this.bloomSprite.texture = Texture.EMPTY;
    this.screenTexture?.destroy(false); this.screenTexture = null;
    this.canvasSource?.destroy(); this.canvasSource = null;
    if (this.webglRenderer) { this.safeDestroyWebGL(this.webglRenderer); this.webglRenderer = null; }
  }
  public resize(width?: number, height?: number): void {
    this.updateViewportMetrics(width, height);
    if (this.fallbackRenderer) { this.fallbackRenderer.resize(this.viewportWidth, this.viewportHeight); return; }
    this.applyCanvasStyle();
    this.inner?.resize(this.viewportWidth, this.viewportHeight);
    this.syncedInnerDpr = this.dpr;
    this.canvasSource?.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    this.screenTexture?.update();
    this.syncStageGeometry();
    if (this.webglRenderer && this.webglReady) this.webglRenderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
  }
  public render(world: World, camera: Camera, pointer: PointerState, phase: GamePhase, alpha: number, realDt: number): void {
    const t0 = nowMs();
    if (this.fallbackRenderer) {
      this.fallbackRenderer.render(world, camera, pointer, phase, alpha, realDt);
      const t1 = nowMs();
      this.recordFrameTiming(t1 - t0, 0, t1 - t0);
      return;
    }
    const inner = this.inner;
    if (!inner) return;
    if (
      inner.viewportWidth !== this.viewportWidth ||
      inner.viewportHeight !== this.viewportHeight ||
      this.syncedInnerDpr !== this.dpr
    ) {
      inner.resize(this.viewportWidth, this.viewportHeight);
      this.syncedInnerDpr = this.dpr;
      this.canvasSource?.resize(this.viewportWidth, this.viewportHeight, this.dpr);
      this.screenTexture?.update();
      this.syncStageGeometry();
    }
    inner.render(world, camera, pointer, phase, alpha, realDt);
    const t1 = nowMs();
    if (!this.webglRenderer || !this.webglReady || !this.canvasSource) {
      this.recordFrameTiming(t1 - t0, 0, t1 - t0);
      return;
    }
    const me = world.getLocalPlayer();
    if (camera && typeof me.x === 'number' && typeof me.y === 'number' && Number.isFinite(me.x + me.y) && Number.isFinite(camera.x + camera.y)) {
      const zoom = Math.max(0.5, Number.isFinite(camera.zoom) ? camera.zoom : 1);
      const sx = (me.x - camera.x) * zoom / Math.max(1, this.viewportWidth) + 0.5;
      const sy = (me.y - camera.y) * zoom / Math.max(1, this.viewportHeight) + 0.5;
      if (Number.isFinite(sx) && Number.isFinite(sy)) {
        this.lastHeroNormX = Math.max(0, Math.min(1, sx));
        this.lastHeroNormY = Math.max(0, Math.min(1, sy));
      }
    }
    const camFb = this.getCameraFeedbackState();
    this.shockwaveTraumaCooldownSec = Math.max(0, this.shockwaveTraumaCooldownSec - realDt);
    const traumaSpike = camFb.trauma - this.lastCameraTrauma >= 0.22 && camFb.trauma >= 0.35;
    const hitstopSpike = camFb.localHitstopSec > 0.03 && this.lastHitstopSec <= 0.005;
    if ((traumaSpike || hitstopSpike) && this.shockwaveTraumaCooldownSec <= 0) {
      this.postFx.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, 0.65);
      this.shockwaveTraumaCooldownSec = 0.14;
    }
    this.lastCameraTrauma = camFb.trauma;
    this.lastHitstopSec = camFb.localHitstopSec;
    this.postFx.stepPostFx(realDt);
    this.postFx.setChromaticIntensity(me.hitFlashTimer > 0 ? Math.min(1, me.hitFlashTimer / FEEL.hitFlash.playerSec) : 0);
    this.canvasSource.update();
    this.webglRenderer.render(this.webglRenderOptions);
    const t2 = nowMs();
    this.recordFrameTiming(t1 - t0, t2 - t1, t2 - t0);
  }

  public getViewportMetrics() { return this.fallbackRenderer?.getViewportMetrics() ?? { width: this.viewportWidth, height: this.viewportHeight, dpr: this.dpr }; }
  public notifyFantasyTier(e: Parameters<NonNullable<IGameRenderer['notifyFantasyTier']>>[0]) { this.delegate?.notifyFantasyTier?.(e); }
  public notifyCatalyst(e: Parameters<NonNullable<IGameRenderer['notifyCatalyst']>>[0]) { this.delegate?.notifyCatalyst?.(e); }
  public notifyPeakMoment(e: Parameters<NonNullable<IGameRenderer['notifyPeakMoment']>>[0]) {
    this.delegate?.notifyPeakMoment?.(e);
    this.postFx.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, 1.25);
  }
  public getActivePeakMomentState() { return this.delegate?.getActivePeakMomentState?.() ?? null; }
  public getActiveDeployableLinks() { return this.delegate?.getActiveDeployableLinks?.() ?? []; }
  public getRecentSynergyEvents() { return this.delegate?.getRecentSynergyEvents?.() ?? []; }
  public getEnemyVisualState() { return this.delegate?.getEnemyVisualState?.() ?? EMPTY_ENEMY; }
  public getCameraFeedbackState() { return this.delegate?.getCameraFeedbackState?.() ?? EMPTY_CAM; }
  public getDynamicLightsSnapshot() { return this.delegate?.getDynamicLightsSnapshot?.() ?? EMPTY_LIGHTS; }
  public getWorldRegionVisualState() { return this.delegate?.getWorldRegionVisualState?.() ?? null; }
  public getFactionWorldVisualState() { return this.delegate?.getFactionWorldVisualState?.() ?? null; }
  public getSystemicWorldVisualState() { return this.delegate?.getSystemicWorldVisualState?.() ?? EMPTY_SYS; }
  public getCoopAndBossVisualState() { return this.delegate?.getCoopAndBossVisualState?.() ?? EMPTY_COOP; }
  public getSubBiomeAmbienceState() { return this.delegate?.getSubBiomeAmbienceState?.() ?? null; }
  public getCrucibleEndgameVisualState() { return this.delegate?.getCrucibleEndgameVisualState?.() ?? null; }
  public getAtmosphereAndCameraState() { return this.delegate?.getAtmosphereAndCameraState?.() ?? null; }
  public getVoltaicTerrainVisualState() { return this.delegate?.getVoltaicTerrainVisualState?.() ?? null; }
  public setLowQualityLighting(enabled: boolean) { this.delegate?.setLowQualityLighting?.(enabled); }
  public setBloomQuality(quality: BloomQuality) { this.bloomQuality = quality; this.postFx.setQuality(quality); this.fallbackRenderer?.setBloomQuality?.(quality); }
  public notifyParryPulse(durationSec?: number) {
    this.delegate?.notifyParryPulse?.(durationSec);
    this.postFx.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, 1.0);
  }
  public setLocalHitstopState(remainingSec: number, targetEntityId: number | null) { this.delegate?.setLocalHitstopState?.(remainingSec, targetEntityId); }
  public clearRoomCaches() { this.delegate?.clearRoomCaches(); }

  public dispose(): void {
    this.disposed = true; this.initEpoch += 1;
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
      window.removeEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', this.handleResize);
      if (this.orientationRafId !== null) window.cancelAnimationFrame(this.orientationRafId);
      this.orientationRafId = null;
    }
    this.canvas?.removeEventListener?.('webglcontextlost', this.handleWebGLContextLost, false);
    this.postFx.dispose(); this.destroyTextureAndWebGL();
    this.inner?.dispose(); this.inner = null; this.fallbackRenderer?.dispose(); this.fallbackRenderer = null;
    if (this.replacementCanvas) {
      this.replacementCanvas.remove(); if (this.canvas?.style) this.canvas.style.opacity = ''; this.replacementCanvas = null;
    }
    this.offscreenCanvas = null; this.webglReady = false; this.mounted = false; this.canvas = null;
  }
}

/** Registers the Hybrid backend (`CanvasRenderer` offscreen + PixiJS v8 post-FX) under `'hybrid'`. */
export function registerHybridRendererBackend(): void { registerRendererBackend('hybrid', (canvas) => new HybridRenderer(canvas)); }
registerHybridRendererBackend();
