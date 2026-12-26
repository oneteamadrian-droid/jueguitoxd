import { CanvasSource, Container, Rectangle, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { FEEL } from '../../data/feel';
import type { BloomQuality } from '../../data/visualPalette';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { worldToScreenWithCamera } from '../../systems/atmosphereAndCamera';
import { CanvasRenderer } from '../CanvasRenderer';
import {
  isWebGLAvailable,
  registerRendererBackend,
  type FrameTimingSnapshot,
  type IGameRenderer,
  type RendererSelectionResult,
} from '../rendererContract';
import {
  buildHybridRuntimeDiagnostics,
  HYBRID_EMPTY_CAM,
  HYBRID_EMPTY_COOP,
  HYBRID_EMPTY_ENEMY,
  HYBRID_EMPTY_LIGHTS,
  HYBRID_EMPTY_SYS,
  HybridFrameTimer,
  hybridNowMs,
  logHybridFallbackWarning,
  resolveHybridFallbackCanvas,
} from './hybridFallbackHelper';
import { createDeferredLightingFilter, type DeferredLightingFilterHandle } from './deferredLightingFilter';
import {
  clearRoomEmissiveBakeCache,
  createEmissiveBufferState,
  disposeEmissiveBufferState,
  ensureEmissiveBufferSurface,
  renderEmissiveBufferFrame,
} from './emissiveBufferPass';
import { createGpuLivingWorldLayer, type GpuLivingWorldLayerHandle } from './gpuLivingWorldLayer';
import { createParallaxAbyssLayer, type ParallaxAbyssLayerHandle } from './parallaxAbyssLayer';
import { createHybridPostFx, resolveDefaultBloomQuality, type HybridPostFxPipeline } from './postFxFilters';
import {
  clearRoomNormalMapBakeCache,
  createNormalBufferState,
  disposeNormalBufferState,
  ensureNormalBufferSurface,
  renderNormalBufferFrame,
} from './roomNormalMapBake';

import { WebGLHealth, type WebGLFailure } from './webglHealth';

export type HybridRuntimeFallbackReason = WebGLFailure | 'pixi_init_failed';
export interface HybridRendererOptions {
  readonly fallbackFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly webglRendererFactory?: () => WebGLRenderer;
  readonly offscreenCanvasFactory?: () => HTMLCanvasElement;
  readonly innerFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly bloomThreshold?: number;
}

/**
 * Hybrid WebGL 2D Deferred Lighting backend:
 * Synchronizes 3 zero-alloc channels (Albedo with transparent outer void, 100% opaque Normal Map,
 * and dedicated Emissive Buffer) composited over a 3-layer GPU Parallax Abyss with per-pixel
 * diffuse + metallic Blinn-Phong shading, dual-scale HDR bloom, shockwaves, and ACES filmic grading.
 */
export class HybridRenderer implements IGameRenderer {
  public readonly backend = 'hybrid' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  private readonly options: HybridRendererOptions;
  private readonly stage = new Container();
  private readonly parallaxAbyss: ParallaxAbyssLayerHandle;
  private readonly livingWorld: GpuLivingWorldLayerHandle;
  private readonly baseSprite = new Sprite();
  private readonly bloomCoreSprite = new Sprite();
  private readonly bloomWideSprite = new Sprite();
  private readonly deferredLighting: DeferredLightingFilterHandle;
  private readonly postFx: HybridPostFxPipeline;
  private readonly normalBuffer = createNormalBufferState();
  private readonly emissiveBuffer = createEmissiveBufferState();
  private canvas: HTMLCanvasElement | null = null;
  private replacementCanvas: HTMLCanvasElement | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private canvasSource: CanvasSource | null = null;
  private screenTexture: Texture | null = null;
  private normalSource: CanvasSource | null = null;
  private emissiveSource: CanvasSource | null = null;
  private emissiveTexture: Texture | null = null;
  private inner: IGameRenderer | null = null;
  private webglRenderer: WebGLRenderer | null = null;
  private fallbackRenderer: IGameRenderer | null = null;
  private fallbackReason: HybridRuntimeFallbackReason | null = null;
  private fallbackDetail: string | null = null;
  private fallbackFirstFrameRendered = false;
  private contextLossListener: ((lost: boolean) => void) | null = null;
  private fallbackListener: ((selection: RendererSelectionResult) => void) | null = null;
  private lastNotifiedContextLost = false;
  private bloomQuality: BloomQuality = resolveDefaultBloomQuality();
  private deferredEnabled = true;
  private mounted = false;
  private webglReady = false;
  private health = new WebGLHealth();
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
  private readonly frameTimer = new HybridFrameTimer();

  constructor(canvas?: HTMLCanvasElement, options: HybridRendererOptions = {}) {
    this.options = options;
    this.stage.label = 'hybrid_root_stage';
    this.parallaxAbyss = createParallaxAbyssLayer(this.viewportWidth, this.viewportHeight);
    this.livingWorld = createGpuLivingWorldLayer(this.viewportWidth, this.viewportHeight);
    this.deferredLighting = createDeferredLightingFilter();
    this.stage.addChild(this.parallaxAbyss.container, this.baseSprite, this.livingWorld.container, this.bloomCoreSprite, this.bloomWideSprite);
    this.postFx = createHybridPostFx(this.stage, this.bloomCoreSprite, {
      quality: this.bloomQuality,
      bloomThreshold: options.bloomThreshold,
      bloomWideLayer: this.bloomWideSprite,
      dedicatedEmissive: true,
    });
    this.syncDeferredMode();
    if (canvas) this.mount(canvas);
  }
  public get isFallbackActive(): boolean { return this.fallbackRenderer !== null; }
  public get activeFallbackReason(): HybridRuntimeFallbackReason | null { return this.fallbackReason; }
  public get activeFallbackDetail(): string | null { return this.fallbackDetail; }
  public get isWebGLReady(): boolean { return this.webglReady && this.fallbackRenderer === null; }
  public isContextLost(): boolean {
    return this.health.isContextLost && !(this.fallbackRenderer !== null && this.fallbackFirstFrameRendered);
  }
  public getRuntimeDiagnostics(): RendererSelectionResult {
    return buildHybridRuntimeDiagnostics(this.fallbackRenderer !== null, this.fallbackReason, this.fallbackDetail);
  }
  public setContextLossListener(listener: ((lost: boolean) => void) | null): void {
    this.contextLossListener = listener;
    const lost = this.isContextLost();
    this.lastNotifiedContextLost = lost;
    if (listener && lost) listener(true);
  }
  public setFallbackListener(listener: ((selection: RendererSelectionResult) => void) | null): void {
    this.fallbackListener = listener;
    if (listener && this.fallbackRenderer !== null) listener(this.getRuntimeDiagnostics());
  }
  private notifyContextLossIfChanged(): void {
    const lost = this.isContextLost();
    if (lost === this.lastNotifiedContextLost) return;
    this.lastNotifiedContextLost = lost;
    this.contextLossListener?.(lost);
  }
  public isDeferredLightingActive(): boolean {
    return this.deferredEnabled && this.bloomQuality !== 'off' && this.fallbackRenderer === null;
  }
  public setDeferredLightingActive(enabled: boolean): void {
    this.deferredEnabled = Boolean(enabled);
    this.syncDeferredMode();
  }
  private get delegate(): IGameRenderer | null { return this.fallbackRenderer ?? this.inner; }

  private syncDeferredMode(): void {
    const active = this.isDeferredLightingActive();
    this.inner?.setDeferredLightingActive?.(active);
    this.baseSprite.filters = active && this.deferredLighting.filter ? [this.deferredLighting.filter] : [];
    if (!active) {
      this.parallaxAbyss.update({
        biomeId: 'tech', camX: 0, camY: 0, timeSec: this.elapsedTimeSec, quality: 'off', visible: false,
      });
      this.livingWorld.setVisible(false);
    }
  }

  private syncAuxiliaryChannels(): void {
    const normResized = ensureNormalBufferSurface(this.normalBuffer, this.viewportWidth, this.viewportHeight, this.bloomQuality);
    if (this.normalBuffer.canvas) {
      if (!this.normalSource) {
        this.normalSource = new CanvasSource({
          resource: this.normalBuffer.canvas, resolution: 1, autoDensity: false, alphaMode: 'no-premultiply-alpha',
        });
        this.deferredLighting.setNormalSource(this.normalSource);
      } else if (normResized) {
        this.normalSource.resize(this.normalBuffer.width, this.normalBuffer.height, 1);
      }
    }
    const emResized = ensureEmissiveBufferSurface(this.emissiveBuffer, this.viewportWidth, this.viewportHeight);
    if (this.emissiveBuffer.canvas) {
      if (!this.emissiveSource) {
        this.emissiveSource = new CanvasSource({ resource: this.emissiveBuffer.canvas, resolution: 1, autoDensity: false });
        this.emissiveTexture = new Texture({ source: this.emissiveSource });
        this.bloomCoreSprite.texture = this.emissiveTexture;
        this.bloomWideSprite.texture = this.emissiveTexture;
      } else if (emResized) {
        this.emissiveSource.resize(this.emissiveBuffer.width, this.emissiveBuffer.height, 1);
      }
    }
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) this.dispose();
    if (!this.options.webglRendererFactory && !isWebGLAvailable()) throw new Error('WebGL unavailable for HybridRenderer');
    this.disposed = false; this.canvas = canvas; this.mounted = true;
    this.fallbackRenderer = null; this.fallbackReason = null; this.fallbackDetail = null;
    this.fallbackFirstFrameRendered = false; this.lastNotifiedContextLost = false;
    this.webglReady = false; this.health = new WebGLHealth();
    this.updateViewportMetrics();
    const offscreen = this.options.offscreenCanvasFactory ? this.options.offscreenCanvasFactory() : document.createElement('canvas');
    this.offscreenCanvas = offscreen;
    const inner = this.options.innerFactory ? this.options.innerFactory(offscreen) : new CanvasRenderer(offscreen);
    inner.mount(offscreen); inner.resize(this.viewportWidth, this.viewportHeight); this.inner = inner;
    this.canvasSource = new CanvasSource({ resource: offscreen, resolution: this.dpr, autoDensity: false });
    this.screenTexture = new Texture({ source: this.canvasSource });
    this.baseSprite.texture = this.screenTexture;
    this.syncAuxiliaryChannels();
    this.syncDeferredMode();
    this.syncStageGeometry(); this.applyCanvasStyle();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.addEventListener('resize', this.handleResize);
    }
    canvas.addEventListener?.('webglcontextlost', this.handleWebGLContextLost, false);
    canvas.addEventListener?.('webglcontextrestored', this.handleWebGLContextRestored, false);
    this.initWebGLRenderer(canvas);
  }
  private initWebGLRenderer(canvas: HTMLCanvasElement): void {
    const epoch = ++this.initEpoch;
    const renderer = this.options.webglRendererFactory ? this.options.webglRendererFactory() : new WebGLRenderer();
    this.webglRenderer = renderer;
    const init = renderer.init({
      canvas, width: this.viewportWidth, height: this.viewportHeight, resolution: this.dpr,
      autoDensity: false, antialias: false, backgroundColor: 0x05070c, powerPreference: 'high-performance',
    });
    void Promise.resolve(init)
      .then(() => {
        if (this.disposed || this.initEpoch !== epoch || this.fallbackRenderer !== null) { this.safeDestroyWebGL(renderer); return; }
        if (renderer.gl) this.health.watch(renderer.gl);
        this.webglReady = true; this.applyCanvasStyle(); renderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
      })
      .catch((error: unknown) => { if (!this.disposed && this.initEpoch === epoch) this.activateCanvasFallback('pixi_init_failed', String(error)); });
  }

  private readonly handleResize = (): void => this.resize();
  private readonly handleOrientationChange = (): void => {
    this.resize();
    if (typeof window === 'undefined') return;
    if (this.orientationRafId !== null) window.cancelAnimationFrame(this.orientationRafId);
    this.orientationRafId = window.requestAnimationFrame(() => { this.orientationRafId = null; this.resize(); });
  };
  private readonly handleWebGLContextLost = (e: Event): void => {
    e.preventDefault?.();
    this.health.contextLost(hybridNowMs());
    this.notifyContextLossIfChanged();
  };
  private readonly handleWebGLContextRestored = (): void => {
    this.health.contextRestored();
    this.notifyContextLossIfChanged();
  };

  private activateCanvasFallback(reason: HybridRuntimeFallbackReason, detail: string): boolean {
    if (this.fallbackRenderer || !this.canvas) return this.fallbackRenderer !== null;
    logHybridFallbackWarning(reason, detail);
    this.initEpoch += 1; this.webglReady = false; this.fallbackReason = reason;
    this.fallbackDetail = detail.trim() || null; this.fallbackFirstFrameRendered = false;
    this.destroyTextureAndWebGL(); this.inner?.dispose(); this.inner = null; this.offscreenCanvas = null;
    try {
      const resolved = resolveHybridFallbackCanvas(this.canvas, this.viewportWidth, this.viewportHeight, this.dpr);
      this.replacementCanvas = resolved.replacement;
      const factory = this.options.fallbackFactory ?? ((c: HTMLCanvasElement): IGameRenderer => new CanvasRenderer(c));
      const fallback: IGameRenderer = factory(resolved.target);
      fallback.mount(resolved.target); fallback.resize(this.viewportWidth, this.viewportHeight);
      fallback.setDeferredLightingActive?.(false);
      fallback.setBloomQuality?.(this.bloomQuality);
      this.fallbackRenderer = fallback;
      this.fallbackListener?.(this.getRuntimeDiagnostics());
      return true;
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
    this.parallaxAbyss.resize(this.viewportWidth, this.viewportHeight);
    this.livingWorld.resize(this.viewportWidth, this.viewportHeight);
    this.baseSprite.width = this.viewportWidth; this.baseSprite.height = this.viewportHeight;
    this.bloomCoreSprite.width = this.viewportWidth; this.bloomCoreSprite.height = this.viewportHeight;
    this.bloomWideSprite.width = this.viewportWidth; this.bloomWideSprite.height = this.viewportHeight;
    this.stage.filterArea = new Rectangle(0, 0, this.viewportWidth, this.viewportHeight);
  }
  private applyCanvasStyle(): void {
    if (this.canvas?.style) { this.canvas.style.width = `${this.viewportWidth}px`; this.canvas.style.height = `${this.viewportHeight}px`; }
  }
  private safeDestroyWebGL(renderer: WebGLRenderer): void {
    try { renderer.destroy({ removeView: false }); } catch { /* context already lost */ }
  }
  private destroyTextureAndWebGL(): void {
    this.baseSprite.texture = Texture.EMPTY;
    this.bloomCoreSprite.texture = Texture.EMPTY;
    this.bloomWideSprite.texture = Texture.EMPTY;
    this.screenTexture?.destroy(false); this.screenTexture = null;
    this.canvasSource?.destroy(); this.canvasSource = null;
    this.normalSource?.destroy(); this.normalSource = null;
    this.emissiveTexture?.destroy(false); this.emissiveTexture = null;
    this.emissiveSource?.destroy(); this.emissiveSource = null;
    disposeNormalBufferState(this.normalBuffer);
    disposeEmissiveBufferState(this.emissiveBuffer);
    if (this.webglRenderer) { this.safeDestroyWebGL(this.webglRenderer); this.webglRenderer = null; }
  }
  public resize(width?: number, height?: number): void {
    this.updateViewportMetrics(width, height);
    if (this.fallbackRenderer) { this.fallbackRenderer.resize(this.viewportWidth, this.viewportHeight); return; }
    if (this.lastResizedW === this.viewportWidth && this.lastResizedH === this.viewportHeight && this.lastResizedDpr === this.dpr) return;
    this.lastResizedW = this.viewportWidth; this.lastResizedH = this.viewportHeight; this.lastResizedDpr = this.dpr;
    this.applyCanvasStyle();
    this.inner?.resize(this.viewportWidth, this.viewportHeight);
    this.canvasSource?.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    this.syncAuxiliaryChannels();
    this.syncStageGeometry();
    if (this.webglRenderer && this.webglReady) this.webglRenderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
  }
  public render(world: World, camera: Camera, pointer: PointerState, phase: GamePhase, alpha: number, realDt: number): void {
    const dtSec = Number.isFinite(realDt) && realDt > 0 ? Math.min(0.1, realDt) : 0;
    this.elapsedTimeSec += dtSec;
    if (this.fallbackRenderer) {
      const t0 = hybridNowMs();
      this.fallbackRenderer.render(world, camera, pointer, phase, alpha, realDt);
      if (!this.fallbackFirstFrameRendered) {
        this.fallbackFirstFrameRendered = true;
        this.notifyContextLossIfChanged();
      }
      this.frameTimer.record(dtSec * 1000, hybridNowMs() - t0, 0);
      return;
    }
    const inner = this.inner;
    if (!inner) return;
    if (inner.viewportWidth !== this.viewportWidth || inner.viewportHeight !== this.viewportHeight) inner.resize(this.viewportWidth, this.viewportHeight);
    const deferredActive = this.isDeferredLightingActive();
    inner.setDeferredLightingActive?.(deferredActive);

    const me = world.getLocalPlayer();
    const isHub = phase === 'hub';
    const canvasStart = hybridNowMs();
    inner.render(world, camera, pointer, phase, alpha, realDt);
    const camView = inner.getEffectiveCameraView?.() ?? null;
    const camProj = camView ?? camera.getAimProjection();
    if (deferredActive) {
      this.livingWorld.update({
        biomeId: world.room.biomeId, camX: camProj.aimX, camY: camProj.aimY, timeSec: this.elapsedTimeSec,
        quality: this.bloomQuality, visible: !isHub && !world.runtime.worldRegion, localPlayerHp: me.hp,
      });
      renderNormalBufferFrame(this.normalBuffer, world, camera, this.viewportWidth, this.viewportHeight, this.bloomQuality, isHub, camView);
      renderEmissiveBufferFrame(
        this.emissiveBuffer, world, camera, inner.getEnemyVisualState?.() ?? HYBRID_EMPTY_ENEMY,
        this.viewportWidth, this.viewportHeight, alpha, this.elapsedTimeSec, isHub,
        this.livingWorld.drawEmissiveSparks, camView, this.bloomQuality,
      );
    }
    const canvasMs = hybridNowMs() - canvasStart;

    const screenHero = worldToScreenWithCamera(me.x, me.y, this.viewportWidth, this.viewportHeight, camProj);
    this.lastHeroNormX = Math.max(0.05, Math.min(0.95, screenHero.x / Math.max(1, this.viewportWidth)));
    this.lastHeroNormY = Math.max(0.05, Math.min(0.95, screenHero.y / Math.max(1, this.viewportHeight)));
    const hitFlash01 = me.hitFlashTimer > 0 ? Math.min(1, me.hitFlashTimer / FEEL.hitFlash.playerSec) : 0;
    const lowHpRatio = me.hp > 0 && me.hp <= 2 ? (me.hp === 1 ? 1 : 0.6) : 0;
    const degradeTier = inner.getAtmosphereAndCameraState?.()?.degradeTier ?? 0;

    if (deferredActive) {
      this.deferredLighting.update({
        world, camera, pointer,
        lightsSnapshot: inner.getDynamicLightsSnapshot?.() ?? HYBRID_EMPTY_LIGHTS,
        viewportWidth: this.viewportWidth, viewportHeight: this.viewportHeight,
        quality: this.bloomQuality, alpha, timeSec: this.elapsedTimeSec, isHub,
        parryPulseSec: inner.getCameraFeedbackState?.().parryPulseSec ?? 0,
        cameraProjection: camProj,
      });
      this.parallaxAbyss.update({
        biomeId: world.room.biomeId, camX: camProj.aimX, camY: camProj.aimY, timeSec: this.elapsedTimeSec,
        quality: this.bloomQuality, visible: !isHub && !world.runtime.worldRegion,
      });
    }
    this.postFx.updateFrame({
      dtSec, timeSec: this.elapsedTimeSec, biomeId: world.room.biomeId,
      hitFlash01, lowHpRatio, degradeTier, aspectRatio: this.viewportWidth / Math.max(1, this.viewportHeight),
    });

    let webglMs = 0;
    if (this.webglRenderer && this.webglReady && this.canvasSource && !this.health.isContextLost) {
      const glStart = hybridNowMs();
      this.canvasSource.update();
      if (deferredActive) {
        this.normalSource?.update();
        this.emissiveSource?.update();
      }
      try {
        this.webglRenderer.render({ container: this.stage, clear: true, clearColor: 0x05070c });
      } catch (error) {
        this.health.renderThrew(error);
      }
      webglMs = hybridNowMs() - glStart;
    }
    const failure = this.health.failure(hybridNowMs());
    if (failure && this.activateCanvasFallback(failure.reason, failure.detail)) {
      // Same frame, other backend: the player never gets an empty one.
      this.delegate?.render(world, camera, pointer, phase, alpha, 0);
      this.fallbackFirstFrameRendered = true;
      this.notifyContextLossIfChanged();
    }
    this.frameTimer.record(dtSec * 1000, canvasMs, webglMs);
  }

  public getViewportMetrics() { return this.fallbackRenderer?.getViewportMetrics() ?? { width: this.viewportWidth, height: this.viewportHeight, dpr: this.dpr }; }
  public notifyFantasyTier(e: Parameters<NonNullable<IGameRenderer['notifyFantasyTier']>>[0]) { this.delegate?.notifyFantasyTier?.(e); }
  public notifyCatalyst(e: Parameters<NonNullable<IGameRenderer['notifyCatalyst']>>[0]) { this.delegate?.notifyCatalyst?.(e); }
  public notifyPeakMoment(e: Parameters<NonNullable<IGameRenderer['notifyPeakMoment']>>[0]) { this.delegate?.notifyPeakMoment?.(e); }
  public getActivePeakMomentState() { return this.delegate?.getActivePeakMomentState?.() ?? null; }
  public getActiveDeployableLinks() { return this.delegate?.getActiveDeployableLinks?.() ?? []; }
  public getRecentSynergyEvents() { return this.delegate?.getRecentSynergyEvents?.() ?? []; }
  public getEnemyVisualState() { return this.delegate?.getEnemyVisualState?.() ?? HYBRID_EMPTY_ENEMY; }
  public getCameraFeedbackState() { return this.delegate?.getCameraFeedbackState?.() ?? HYBRID_EMPTY_CAM; }
  public getDynamicLightsSnapshot() { return this.delegate?.getDynamicLightsSnapshot?.() ?? HYBRID_EMPTY_LIGHTS; }
  public getWorldRegionVisualState() { return this.delegate?.getWorldRegionVisualState?.() ?? null; }
  public getFactionWorldVisualState() { return this.delegate?.getFactionWorldVisualState?.() ?? null; }
  public getSystemicWorldVisualState() { return this.delegate?.getSystemicWorldVisualState?.() ?? HYBRID_EMPTY_SYS; }
  public getCoopAndBossVisualState() { return this.delegate?.getCoopAndBossVisualState?.() ?? HYBRID_EMPTY_COOP; }
  public getSubBiomeAmbienceState() { return this.delegate?.getSubBiomeAmbienceState?.() ?? null; }
  public getCrucibleEndgameVisualState() { return this.delegate?.getCrucibleEndgameVisualState?.() ?? null; }
  public getAtmosphereAndCameraState() { return this.delegate?.getAtmosphereAndCameraState?.() ?? null; }
  public getVoltaicTerrainVisualState() { return this.delegate?.getVoltaicTerrainVisualState?.() ?? null; }
  public setLowQualityLighting(enabled: boolean) { this.delegate?.setLowQualityLighting?.(enabled); }
  public setBloomQuality(quality: BloomQuality) {
    this.bloomQuality = quality; this.postFx.setQuality(quality);
    if (this.mounted && !this.fallbackRenderer) this.syncAuxiliaryChannels();
    this.syncDeferredMode(); this.fallbackRenderer?.setBloomQuality?.(quality);
  }
  public setGraphicsQuality(quality: BloomQuality) { this.setBloomQuality(quality); this.setLowQualityLighting(quality === 'off'); }
  public notifyParryPulse(durationSec?: number) { this.delegate?.notifyParryPulse?.(durationSec); this.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, 0.95); }
  public notifyCameraRecoil(dx: number, dy: number, px: number) { this.delegate?.notifyCameraRecoil?.(dx, dy, px); }
  public notifyCameraMicroZoom(r: Parameters<NonNullable<IGameRenderer['notifyCameraMicroZoom']>>[0]) { this.delegate?.notifyCameraMicroZoom?.(r); }
  public getEffectiveCameraView() { return this.delegate?.getEffectiveCameraView?.() ?? null; }
  public notifyBossSpectacle(e: Parameters<NonNullable<IGameRenderer['notifyBossSpectacle']>>[0]) { this.delegate?.notifyBossSpectacle?.(e); }
  public notifyCombatChainBurst(e: Parameters<NonNullable<IGameRenderer['notifyCombatChainBurst']>>[0]) { return this.delegate?.notifyCombatChainBurst?.(e) ?? null; }
  public triggerShockwave(normX = 0.5, normY = 0.5, intensity = 1): void {
    if (this.bloomQuality === 'off' || this.fallbackRenderer) return;
    this.postFx.triggerShockwave(normX, normY, intensity);
  }
  public getFrameTimingSnapshot(): FrameTimingSnapshot { return this.frameTimer.getSnapshot(); }
  public setLocalHitstopState(remainingSec: number, targetEntityId: number | null) { this.delegate?.setLocalHitstopState?.(remainingSec, targetEntityId); }
  public clearRoomCaches() {
    clearRoomNormalMapBakeCache();
    clearRoomEmissiveBakeCache();
    this.delegate?.clearRoomCaches();
  }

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
    this.canvas?.removeEventListener?.('webglcontextrestored', this.handleWebGLContextRestored, false);
    this.baseSprite.filters = [];
    this.deferredLighting.dispose();
    this.parallaxAbyss.dispose();
    this.livingWorld.dispose();
    this.postFx.dispose(); this.destroyTextureAndWebGL();
    this.inner?.dispose(); this.inner = null; this.fallbackRenderer?.dispose(); this.fallbackRenderer = null;
    if (this.replacementCanvas) {
      this.replacementCanvas.remove(); if (this.canvas?.style) this.canvas.style.opacity = ''; this.replacementCanvas = null;
    }
    this.offscreenCanvas = null; this.webglReady = false; this.mounted = false; this.canvas = null;
    this.contextLossListener = null; this.fallbackListener = null;
    this.fallbackFirstFrameRendered = false; this.lastNotifiedContextLost = false;
    this.lastResizedW = 0; this.lastResizedH = 0; this.lastResizedDpr = 0;
  }
}

/** Registers the Hybrid backend (`CanvasRenderer` offscreen + PixiJS v8 deferred lighting & post-FX) under `'hybrid'`. */
export function registerHybridRendererBackend(): void { registerRendererBackend('hybrid', (canvas) => new HybridRenderer(canvas)); }
registerHybridRendererBackend();
