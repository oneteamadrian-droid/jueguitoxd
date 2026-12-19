import { CanvasSource, Container, Rectangle, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { FEEL } from '../../data/feel';
import type { BloomQuality } from '../../data/visualPalette';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { worldToScreenWithCamera } from '../../systems/atmosphereAndCamera';
import { CanvasRenderer } from '../CanvasRenderer';
import { createEmptyCoopAndBossVisualState } from '../layers/coopAndBossLayer';
import {
  isWebGLAvailable,
  registerRendererBackend,
  type FrameTimingSnapshot,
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
}
const EMPTY_ENEMY = { telegraphs: [], directionalShields: [], channels: [], tethers: [], eliteAffixes: [] };
const EMPTY_CAM = { shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0, localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0 };
const EMPTY_LIGHTS = { enabled: false, lowQuality: true, count: 0, maxLights: 24, lights: [] };
const EMPTY_SYS = { steamClouds: [], recoveryEcho: null, waypoints: [] };
const EMPTY_COOP = createEmptyCoopAndBossVisualState();
const EMA_ALPHA = 0.15;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;
}

/** Hybrid backend: offscreen `CanvasRenderer` presented by PixiJS v8 with selective bloom, shockwaves & cinematic grading. */
export class HybridRenderer implements IGameRenderer {
  public readonly backend = 'hybrid' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  private readonly options: HybridRendererOptions;
  private readonly stage = new Container();
  private readonly baseSprite = new Sprite();
  private readonly bloomSprite = new Sprite();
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
  private bloomQuality: BloomQuality = resolveDefaultBloomQuality();
  private mounted = false;
  private webglReady = false;
  private disposed = false;
  private dpr = 1;
  private initEpoch = 0;
  private orientationRafId: number | null = null;
  private elapsedTimeSec = 0;
  private lastHeroNormX = 0.5;
  private lastHeroNormY = 0.5;
  private lastResizedW = 0;
  private lastResizedH = 0;
  private lastResizedDpr = 0;
  private emaFrameMs = 0;
  private emaCanvasMs = 0;
  private emaWebglMs = 0;
  private timingSamples = 0;
  private readonly timingSnapshot = { frameMs: 0, canvasMs: 0, webglMs: 0, samples: 0 };

  constructor(canvas?: HTMLCanvasElement, options: HybridRendererOptions = {}) {
    this.options = options;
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
  private get delegate(): IGameRenderer | null { return this.fallbackRenderer ?? this.inner; }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) this.dispose();
    if (!this.options.webglRendererFactory && !isWebGLAvailable()) throw new Error('WebGL unavailable for HybridRenderer');
    this.disposed = false; this.canvas = canvas; this.mounted = true;
    this.fallbackRenderer = null; this.fallbackReason = null; this.webglReady = false;
    this.updateViewportMetrics();
    const offscreen = this.options.offscreenCanvasFactory ? this.options.offscreenCanvasFactory() : document.createElement('canvas');
    this.offscreenCanvas = offscreen;
    const inner = this.options.innerFactory ? this.options.innerFactory(offscreen) : new CanvasRenderer(offscreen);
    inner.mount(offscreen); inner.resize(this.viewportWidth, this.viewportHeight); this.inner = inner;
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
        this.webglReady = true; this.applyCanvasStyle(); renderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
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
    this.dpr = hasWindow ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) : 1;
  }
  private syncStageGeometry(): void {
    this.baseSprite.width = this.viewportWidth; this.baseSprite.height = this.viewportHeight;
    this.bloomSprite.width = this.viewportWidth; this.bloomSprite.height = this.viewportHeight;
    this.stage.filterArea = new Rectangle(0, 0, this.viewportWidth, this.viewportHeight);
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
    if (
      this.lastResizedW === this.viewportWidth &&
      this.lastResizedH === this.viewportHeight &&
      this.lastResizedDpr === this.dpr
    ) {
      return;
    }
    this.lastResizedW = this.viewportWidth;
    this.lastResizedH = this.viewportHeight;
    this.lastResizedDpr = this.dpr;
    this.applyCanvasStyle();
    this.inner?.resize(this.viewportWidth, this.viewportHeight);
    this.canvasSource?.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    this.syncStageGeometry();
    if (this.webglRenderer && this.webglReady) this.webglRenderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
  }
  private recordTiming(frameMs: number, canvasMs: number, webglMs: number): void {
    const safeFrame = Number.isFinite(frameMs) && frameMs >= 0 ? frameMs : 0;
    const safeCanvas = Number.isFinite(canvasMs) && canvasMs >= 0 ? canvasMs : 0;
    const safeWebgl = Number.isFinite(webglMs) && webglMs >= 0 ? webglMs : 0;
    if (this.timingSamples === 0) {
      this.emaFrameMs = safeFrame;
      this.emaCanvasMs = safeCanvas;
      this.emaWebglMs = safeWebgl;
    } else {
      this.emaFrameMs += (safeFrame - this.emaFrameMs) * EMA_ALPHA;
      this.emaCanvasMs += (safeCanvas - this.emaCanvasMs) * EMA_ALPHA;
      this.emaWebglMs += (safeWebgl - this.emaWebglMs) * EMA_ALPHA;
    }
    this.timingSamples += 1;
    this.timingSnapshot.frameMs = +this.emaFrameMs.toFixed(3);
    this.timingSnapshot.canvasMs = +this.emaCanvasMs.toFixed(3);
    this.timingSnapshot.webglMs = +this.emaWebglMs.toFixed(3);
    this.timingSnapshot.samples = this.timingSamples;
  }
  public render(world: World, camera: Camera, pointer: PointerState, phase: GamePhase, alpha: number, realDt: number): void {
    const dtSec = Number.isFinite(realDt) && realDt > 0 ? Math.min(0.1, realDt) : 0;
    this.elapsedTimeSec += dtSec;
    if (this.fallbackRenderer) {
      const t0 = nowMs();
      this.fallbackRenderer.render(world, camera, pointer, phase, alpha, realDt);
      this.recordTiming(dtSec * 1000, nowMs() - t0, 0);
      return;
    }
    const inner = this.inner;
    if (!inner) return;
    if (inner.viewportWidth !== this.viewportWidth || inner.viewportHeight !== this.viewportHeight) inner.resize(this.viewportWidth, this.viewportHeight);
    const canvasStart = nowMs();
    inner.render(world, camera, pointer, phase, alpha, realDt);
    const canvasMs = nowMs() - canvasStart;
    const me = world.getLocalPlayer();
    const screenHero = worldToScreenWithCamera(me.x, me.y, this.viewportWidth, this.viewportHeight, camera.getAimProjection());
    this.lastHeroNormX = Math.max(0.05, Math.min(0.95, screenHero.x / Math.max(1, this.viewportWidth)));
    this.lastHeroNormY = Math.max(0.05, Math.min(0.95, screenHero.y / Math.max(1, this.viewportHeight)));
    const hitFlash01 = me.hitFlashTimer > 0 ? Math.min(1, me.hitFlashTimer / FEEL.hitFlash.playerSec) : 0;
    const lowHpRatio = me.hp > 0 && me.hp <= 2 ? (me.hp === 1 ? 1 : 0.6) : 0;
    const degradeTier = inner.getAtmosphereAndCameraState?.()?.degradeTier ?? 0;
    this.postFx.updateFrame({
      dtSec,
      timeSec: this.elapsedTimeSec,
      biomeId: world.room.biomeId,
      hitFlash01,
      lowHpRatio,
      degradeTier,
      aspectRatio: this.viewportWidth / Math.max(1, this.viewportHeight),
    });
    let webglMs = 0;
    if (this.webglRenderer && this.webglReady && this.canvasSource) {
      const glStart = nowMs();
      this.canvasSource.update();
      this.webglRenderer.render({ container: this.stage, clear: true, clearColor: 0x07080d });
      webglMs = nowMs() - glStart;
    }
    this.recordTiming(dtSec * 1000, canvasMs, webglMs);
  }

  public getViewportMetrics() { return this.fallbackRenderer?.getViewportMetrics() ?? { width: this.viewportWidth, height: this.viewportHeight, dpr: this.dpr }; }
  public notifyFantasyTier(e: Parameters<NonNullable<IGameRenderer['notifyFantasyTier']>>[0]) { this.delegate?.notifyFantasyTier?.(e); }
  public notifyCatalyst(e: Parameters<NonNullable<IGameRenderer['notifyCatalyst']>>[0]) { this.delegate?.notifyCatalyst?.(e); }
  public notifyPeakMoment(e: Parameters<NonNullable<IGameRenderer['notifyPeakMoment']>>[0]) { this.delegate?.notifyPeakMoment?.(e); }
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
    this.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, 0.95);
  }
  public triggerShockwave(normX = 0.5, normY = 0.5, intensity = 1): void {
    if (this.bloomQuality === 'off' || this.fallbackRenderer) return;
    this.postFx.triggerShockwave(normX, normY, intensity);
  }
  public getFrameTimingSnapshot(): FrameTimingSnapshot { return this.timingSnapshot; }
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
    this.lastResizedW = 0; this.lastResizedH = 0; this.lastResizedDpr = 0;
  }
}

/** Registers the Hybrid backend (`CanvasRenderer` offscreen + PixiJS v8 post-FX) under `'hybrid'`. */
export function registerHybridRendererBackend(): void { registerRendererBackend('hybrid', (canvas) => new HybridRenderer(canvas)); }
registerHybridRendererBackend();
