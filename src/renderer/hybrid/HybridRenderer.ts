import { CanvasSource, Container, Rectangle, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { FEEL } from '../../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../../data/visualPalette';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { worldToScreenWithCamera } from '../../systems/atmosphereAndCamera';
import { CanvasRenderer } from '../CanvasRenderer';
import { GpuWorld, type NativeWorld } from '../gpu/gpuWorld';
import {
  isWebGLAvailable,
  registerRendererBackend,
  type FrameTimingSnapshot,
  type HostedRenderer,
  type IGameRenderer,
  type RendererBackendId,
  type RendererSelectionResult,
} from '../rendererContract';
import {
  bindHybridLifecycleListeners,
  buildHybridRuntimeDiagnostics,
  HYBRID_EMPTY_CAM,
  HYBRID_EMPTY_COOP,
  HYBRID_EMPTY_ENEMY,
  HYBRID_EMPTY_LIGHTS,
  HYBRID_EMPTY_SYS,
  HybridFrameTimer,
  hybridNowMs,
  logHybridFallbackWarning,
  mountHybridCanvasFallback,
  resolveHybridViewportMetrics,
  teardownHybridStageResources,
} from './hybridFallbackHelper';
import {
  AdaptiveQualityController,
  bloomQualityToAdaptiveTier,
  type AdaptiveQualitySnapshot,
} from './adaptiveQualityController';
import { createDeferredLightingFilter, type DeferredLightingFilterHandle } from './deferredLightingFilter';
import { createGlowGuardFilter } from './glowGuardFilter';
import { createGpuLivingWorldLayer, type GpuLivingWorldLayerHandle } from './gpuLivingWorldLayer';
import { HybridChannels, type HybridChannelUsers } from './hybridChannels';
import { createParallaxAbyssLayer, type ParallaxAbyssLayerHandle } from './parallaxAbyssLayer';
import { createHybridPostFx, resolveDefaultBloomQuality, type HybridPostFxPipeline } from './postFxFilters';
import { WebGLHealth, type WebGLFailure } from './webglHealth';
import { WorldSwitch } from './worldSwitch';

export type HybridRuntimeFallbackReason = WebGLFailure | 'pixi_init_failed';
export interface HybridRendererOptions {
  readonly fallbackFactory?: (canvas: HTMLCanvasElement) => IGameRenderer;
  readonly webglRendererFactory?: () => WebGLRenderer;
  readonly offscreenCanvasFactory?: () => HTMLCanvasElement;
  readonly innerFactory?: (canvas: HTMLCanvasElement) => HostedRenderer;
  readonly bloomThreshold?: number;
  /** Draws the fight with it instead of uploading a canvas. That is the `'gpu'` backend. */
  readonly nativeWorldFactory?: () => NativeWorld;
}

/**
 * Hybrid WebGL 2D Deferred Lighting backend:
 * Synchronizes the scene (Albedo with transparent outer void) and the channels of `hybridChannels.ts` (Normal Map,
 * Emissive Buffer and combat mask) composited over a 3-layer GPU Parallax Abyss with per-pixel
 * diffuse + metallic Blinn-Phong shading, dual-scale HDR bloom, shockwaves, and ACES filmic grading.
 */
export class HybridRenderer implements IGameRenderer {
  public readonly backend: RendererBackendId;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  private readonly options: HybridRendererOptions;
  private readonly stage = new Container();
  private readonly parallaxAbyss: ParallaxAbyssLayerHandle;
  private readonly livingWorld: GpuLivingWorldLayerHandle;
  private readonly baseSprite = new Sprite();
  private readonly bloomCoreSprite = new Sprite();
  private readonly bloomWideSprite = new Sprite();
  /** God rays and both blooms: light that never covers a silhouette or a threat. */
  private readonly glow = new Container();
  private readonly glowGuard = createGlowGuardFilter();
  private readonly deferredLighting: DeferredLightingFilterHandle;
  private readonly postFx: HybridPostFxPipeline;
  private readonly channelUsers: HybridChannelUsers = {
    setNormalSource: (source) => this.deferredLighting.setNormalSource(source),
    setEmissiveTexture: (texture) => { this.bloomCoreSprite.texture = texture; this.bloomWideSprite.texture = texture; },
    setCombatMask: (source) => { this.deferredLighting.setCombatMask(source); this.glowGuard.setCombatMask(source); },
  };
  private readonly channels = new HybridChannels(this.channelUsers);
  private readonly worlds: WorldSwitch;
  private canvas: HTMLCanvasElement | null = null;
  private replacementCanvas: HTMLCanvasElement | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private canvasSource: CanvasSource | null = null;
  private screenTexture: Texture | null = null;
  private inner: HostedRenderer | null = null;
  private webglRenderer: WebGLRenderer | null = null;
  private fallbackRenderer: IGameRenderer | null = null;
  private fallbackReason: HybridRuntimeFallbackReason | null = null;
  private fallbackDetail: string | null = null;
  private fallbackFirstFrameRendered = false;
  private contextLossListener: ((lost: boolean) => void) | null = null;
  private fallbackListener: ((selection: RendererSelectionResult) => void) | null = null;
  private lastNotifiedContextLost = false;
  private readonly adaptive: AdaptiveQualityController;
  private bloomQuality: BloomQuality;
  private userLowQualityLighting = false;
  private deferredEnabled = true;
  private mounted = false;
  private webglReady = false;
  private health = new WebGLHealth();
  private disposed = false;
  private dpr = 1;
  private initEpoch = 0;
  private orientationRafId: number | null = null;
  private unbindLifecycle: (() => void) | null = null;
  private elapsedTimeSec = 0;
  private lastRenderNowMs: number | null = null;
  private lastHeroNormX = 0.5;
  private lastHeroNormY = 0.5;
  private lastResizedW = 0;
  private lastResizedH = 0;
  private lastResizedDpr = 0;
  private readonly frameTimer = new HybridFrameTimer();

  constructor(canvas?: HTMLCanvasElement, options: HybridRendererOptions = {}) {
    this.options = options;
    this.backend = options.nativeWorldFactory ? 'gpu' : 'hybrid';
    this.worlds = new WorldSwitch(this.baseSprite, this.channels, this.channelUsers, options.nativeWorldFactory);
    const defaultBloom = resolveDefaultBloomQuality();
    this.adaptive = new AdaptiveQualityController(
      defaultBloom === 'off' ? 'off' : 'auto',
      bloomQualityToAdaptiveTier(defaultBloom),
    );
    this.bloomQuality = this.adaptive.effectiveQuality;
    this.stage.label = 'hybrid_root_stage';
    this.parallaxAbyss = createParallaxAbyssLayer(this.viewportWidth, this.viewportHeight);
    this.livingWorld = createGpuLivingWorldLayer(this.viewportWidth, this.viewportHeight);
    this.deferredLighting = createDeferredLightingFilter();
    this.glow.addChild(this.livingWorld.rays, this.bloomCoreSprite, this.bloomWideSprite);
    this.stage.addChild(this.parallaxAbyss.container, this.baseSprite, this.glow, this.livingWorld.container);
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
    return buildHybridRuntimeDiagnostics(this.fallbackRenderer !== null, this.fallbackReason, this.fallbackDetail, this.backend);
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
    this.worlds.setLighting(active && this.deferredLighting.filter ? [this.deferredLighting.filter] : []);
    this.glow.filters = active && this.glowGuard.filter ? [this.glowGuard.filter] : [];
    if (!active) {
      this.parallaxAbyss.update({
        biomeId: 'tech', camX: 0, camY: 0, timeSec: this.elapsedTimeSec, quality: 'off', visible: false,
      });
      this.livingWorld.setVisible(false);
    }
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) this.dispose();
    if (!this.options.webglRendererFactory && !isWebGLAvailable()) throw new Error('WebGL unavailable for HybridRenderer');
    this.disposed = false; this.canvas = canvas; this.mounted = true;
    this.fallbackRenderer = null; this.fallbackReason = null; this.fallbackDetail = null;
    this.fallbackFirstFrameRendered = false; this.lastNotifiedContextLost = false;
    this.webglReady = false; this.health = new WebGLHealth(); this.lastRenderNowMs = null;
    this.updateViewportMetrics();
    const offscreen = this.options.offscreenCanvasFactory ? this.options.offscreenCanvasFactory() : document.createElement('canvas');
    this.offscreenCanvas = offscreen;
    const inner = this.options.innerFactory ? this.options.innerFactory(offscreen) : new CanvasRenderer(offscreen);
    inner.mount(offscreen); inner.resize(this.viewportWidth, this.viewportHeight); this.inner = inner;
    inner.setExternalDegradeTier?.(this.adaptive.degradeTier);
    inner.setLowQualityLighting?.(this.userLowQualityLighting || this.bloomQuality === 'off');
    this.canvasSource = new CanvasSource({ resource: offscreen, resolution: this.dpr, autoDensity: false });
    this.screenTexture = new Texture({ source: this.canvasSource, dynamic: true });
    this.baseSprite.texture = this.screenTexture;
    this.channels.sync(this.viewportWidth, this.viewportHeight, this.bloomQuality);
    this.worlds.mount(this.stage);
    this.syncDeferredMode();
    this.syncStageGeometry(); this.applyCanvasStyle();
    this.unbindLifecycle = bindHybridLifecycleListeners(canvas, {
      onResize: this.handleResize, onOrientation: this.handleOrientationChange,
      onContextLost: this.handleWebGLContextLost, onContextRestored: this.handleWebGLContextRestored,
    });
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
    const mounted = mountHybridCanvasFallback({
      canvas: this.canvas, viewportWidth: this.viewportWidth, viewportHeight: this.viewportHeight, dpr: this.dpr,
      bloomQuality: this.bloomQuality, lowQualityLighting: this.userLowQualityLighting || this.bloomQuality === 'off',
      factory: this.options.fallbackFactory ?? ((c: HTMLCanvasElement): IGameRenderer => new CanvasRenderer(c)),
    });
    if (!mounted) { this.fallbackRenderer = null; return false; }
    this.replacementCanvas = mounted.replacement;
    this.fallbackRenderer = mounted.fallback;
    this.fallbackListener?.(this.getRuntimeDiagnostics());
    return true;
  }
  private updateViewportMetrics(width?: number, height?: number): void {
    const m = resolveHybridViewportMetrics(this.canvas, this.viewportWidth, this.viewportHeight, width, height);
    this.viewportWidth = m.width; this.viewportHeight = m.height; this.dpr = m.dpr;
  }
  private syncStageGeometry(): void {
    this.parallaxAbyss.resize(this.viewportWidth, this.viewportHeight);
    this.livingWorld.resize(this.viewportWidth, this.viewportHeight);
    this.worlds.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    this.bloomCoreSprite.width = this.viewportWidth; this.bloomCoreSprite.height = this.viewportHeight;
    this.bloomWideSprite.width = this.viewportWidth; this.bloomWideSprite.height = this.viewportHeight;
    this.stage.filterArea = new Rectangle(0, 0, this.viewportWidth, this.viewportHeight);
    this.glow.filterArea = this.stage.filterArea;
  }
  private applyCanvasStyle(): void {
    if (this.canvas?.style) { this.canvas.style.width = `${this.viewportWidth}px`; this.canvas.style.height = `${this.viewportHeight}px`; }
  }
  private safeDestroyWebGL(renderer: WebGLRenderer): void {
    try { renderer.destroy({ removeView: false }); } catch { /* context already lost */ }
  }
  private destroyTextureAndWebGL(): void {
    this.worlds.release();
    teardownHybridStageResources({
      baseSprite: this.baseSprite, glow: this.glow, bloomCoreSprite: this.bloomCoreSprite,
      bloomWideSprite: this.bloomWideSprite, stage: this.stage, deferredLighting: this.deferredLighting,
      glowGuard: this.glowGuard, screenTexture: this.screenTexture, canvasSource: this.canvasSource,
      channels: this.channels, webglRenderer: this.webglRenderer,
    });
    this.screenTexture = null; this.canvasSource = null; this.webglRenderer = null;
  }
  public resize(width?: number, height?: number): void {
    this.updateViewportMetrics(width, height);
    if (this.fallbackRenderer) { this.fallbackRenderer.resize(this.viewportWidth, this.viewportHeight); return; }
    if (this.lastResizedW === this.viewportWidth && this.lastResizedH === this.viewportHeight && this.lastResizedDpr === this.dpr) return;
    this.lastResizedW = this.viewportWidth; this.lastResizedH = this.viewportHeight; this.lastResizedDpr = this.dpr;
    this.applyCanvasStyle();
    this.inner?.resize(this.viewportWidth, this.viewportHeight);
    this.canvasSource?.resize(this.viewportWidth, this.viewportHeight, this.dpr);
    this.channels.sync(this.viewportWidth, this.viewportHeight, this.bloomQuality);
    this.syncStageGeometry();
    if (this.webglRenderer && this.webglReady) this.webglRenderer.resize(this.viewportWidth, this.viewportHeight, this.dpr);
  }
  public render(world: World, camera: Camera, pointer: PointerState, phase: GamePhase, alpha: number, realDt: number): void {
    const dtSec = Number.isFinite(realDt) && realDt > 0 ? Math.min(0.1, realDt) : 0;
    const renderStartMs = hybridNowMs();
    const wallIntervalMs =
      this.lastRenderNowMs !== null && renderStartMs > this.lastRenderNowMs
        ? renderStartMs - this.lastRenderNowMs
        : dtSec * 1000;
    this.lastRenderNowMs = renderStartMs;
    this.elapsedTimeSec += dtSec;
    if (this.fallbackRenderer) {
      this.fallbackRenderer.render(world, camera, pointer, phase, alpha, realDt);
      if (!this.fallbackFirstFrameRendered) {
        this.fallbackFirstFrameRendered = true;
        this.notifyContextLossIfChanged();
      }
      this.frameTimer.record(dtSec * 1000, hybridNowMs() - renderStartMs, 0);
      return;
    }
    const inner = this.inner;
    if (!inner) return;
    if (inner.viewportWidth !== this.viewportWidth || inner.viewportHeight !== this.viewportHeight) inner.resize(this.viewportWidth, this.viewportHeight);
    const deferredActive = this.isDeferredLightingActive();
    inner.setDeferredLightingActive?.(deferredActive);

    const me = world.getLocalPlayer();
    const isHub = phase === 'hub';
    const native = this.worlds.show(deferredActive && this.webglReady && !isHub && !world.runtime.worldRegion);
    const canvasStart = hybridNowMs();
    inner.setSurface?.(native?.begin() ?? null);
    inner.render(world, camera, pointer, phase, alpha, realDt);
    const camView = inner.getEffectiveCameraView?.() ?? null;
    const camProj = camView ?? camera.getAimProjection();
    if (deferredActive) {
      this.livingWorld.update({
        biomeId: world.room.biomeId, camX: camProj.aimX, camY: camProj.aimY, timeSec: this.elapsedTimeSec,
        quality: this.bloomQuality, visible: !isHub && !world.runtime.worldRegion, localPlayerHp: me.hp,
      });
      (native ?? this.channels).paint({
        world, camera, cameraView: camView, viewportWidth: this.viewportWidth, viewportHeight: this.viewportHeight,
        enemyVisualState: inner.getEnemyVisualState?.() ?? HYBRID_EMPTY_ENEMY, alpha, timeSec: this.elapsedTimeSec, isHub,
        quality: this.bloomQuality, drawScreenSpace: this.livingWorld.drawEmissiveSparks,
      });
    }
    const canvasMs = hybridNowMs() - canvasStart;

    const screenHero = worldToScreenWithCamera(me.x, me.y, this.viewportWidth, this.viewportHeight, camProj);
    this.lastHeroNormX = Math.max(0.05, Math.min(0.95, screenHero.x / Math.max(1, this.viewportWidth)));
    this.lastHeroNormY = Math.max(0.05, Math.min(0.95, screenHero.y / Math.max(1, this.viewportHeight)));
    const hitFlash01 = me.hitFlashTimer > 0 ? Math.min(1, me.hitFlashTimer / FEEL.hitFlash.playerSec) : 0;
    const lowHpRatio = me.hp > 0 && me.hp <= 2 ? (me.hp === 1 ? 1 : 0.6) : 0;
    const degradeTier = this.adaptive.degradeTier;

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
    let renderedWebGL = false;
    if (this.webglRenderer && this.webglReady && this.canvasSource && !this.health.isContextLost) {
      const glStart = hybridNowMs();
      try {
        this.worlds.prepare(this.webglRenderer, this.canvasSource, deferredActive);
        this.webglRenderer.render({ container: this.stage, clear: true, clearColor: 0x05070c });
        renderedWebGL = true;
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
    } else if (renderedWebGL && this.adaptive.recordFrame(wallIntervalMs, canvasMs + webglMs)) {
      this.applyEffectiveQuality();
    }
    const timerIntervalMs = wallIntervalMs > 0 && wallIntervalMs <= 250 ? wallIntervalMs : dtSec * 1000;
    this.frameTimer.record(timerIntervalMs, canvasMs, webglMs);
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
  private applyEffectiveQuality(): void {
    const quality = this.adaptive.effectiveQuality;
    this.bloomQuality = quality;
    this.postFx.setQuality(quality);
    if (this.mounted && !this.fallbackRenderer) { this.channels.sync(this.viewportWidth, this.viewportHeight, quality); this.syncStageGeometry(); }
    this.syncDeferredMode();
    const lowLit = this.userLowQualityLighting || quality === 'off';
    this.inner?.setExternalDegradeTier?.(this.adaptive.degradeTier);
    this.inner?.setLowQualityLighting?.(lowLit);
    this.fallbackRenderer?.setBloomQuality?.(quality);
    this.fallbackRenderer?.setLowQualityLighting?.(lowLit);
  }
  public setLowQualityLighting(enabled: boolean) {
    this.userLowQualityLighting = Boolean(enabled);
    this.delegate?.setLowQualityLighting?.(this.userLowQualityLighting || this.bloomQuality === 'off');
  }
  public setExternalDegradeTier(tier: number | null) { this.delegate?.setExternalDegradeTier?.(tier); }
  public setBloomQuality(quality: BloomQuality) {
    this.adaptive.setMode(quality);
    this.applyEffectiveQuality();
  }
  public setGraphicsQuality(quality: GraphicsQualitySetting) {
    this.adaptive.setMode(quality, 0);
    this.applyEffectiveQuality();
  }
  public getAdaptiveQualitySnapshot(): AdaptiveQualitySnapshot { return this.adaptive.getSnapshot(); }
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
    this.adaptive.resetRun();
    this.channels.clearRoomCaches();
    this.delegate?.clearRoomCaches();
  }

  public dispose(): void {
    this.disposed = true; this.initEpoch += 1; this.lastRenderNowMs = null;
    this.unbindLifecycle?.(); this.unbindLifecycle = null;
    if (typeof window !== 'undefined' && this.orientationRafId !== null) window.cancelAnimationFrame(this.orientationRafId);
    this.orientationRafId = null;
    this.destroyTextureAndWebGL();
    this.deferredLighting.dispose(); this.glowGuard.dispose();
    this.parallaxAbyss.dispose(); this.livingWorld.dispose(); this.postFx.dispose();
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

/** Registers the backend under `'hybrid'`, and under `'gpu'` with the fight drawn by the GPU. */
export function registerHybridRendererBackend(): void {
  registerRendererBackend('hybrid', (canvas) => new HybridRenderer(canvas));
  registerRendererBackend('gpu', (canvas) => new HybridRenderer(canvas, { nativeWorldFactory: () => new GpuWorld() }));
}
registerHybridRendererBackend();
