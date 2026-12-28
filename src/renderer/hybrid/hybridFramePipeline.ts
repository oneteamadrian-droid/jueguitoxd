/**
 * PixiJS v8 stage graph, deferred 2D lighting/emissive/combat-mask channels, parallax abyss,
 * living world layer, post-FX pipeline, and per-frame render orchestration extracted from
 * `HybridRenderer` so the backend stays modular and strictly under 420 lines.
 */
import { Container, Rectangle, Sprite, type CanvasSource, type Texture, type WebGLRenderer } from 'pixi.js';
import { FEEL } from '../../data/feel';
import { areRoomLampsOut } from '../../data/roomLight';
import type { BloomQuality } from '../../data/visualPalette';
import type { GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { worldToScreenWithCamera } from '../../systems/atmosphereAndCamera';
import type { NativeWorld } from '../gpu/gpuWorld';
import type { HostedRenderer } from '../rendererContract';
import {
  HYBRID_EMPTY_ENEMY,
  HYBRID_EMPTY_LIGHTS,
  hybridNowMs,
  teardownHybridStageResources,
} from './hybridFallbackHelper';
import { createDeferredLightingFilter, type DeferredLightingFilterHandle } from './deferredLightingFilter';
import { createGlowGuardFilter } from './glowGuardFilter';
import { createGpuLivingWorldLayer, type GpuLivingWorldLayerHandle } from './gpuLivingWorldLayer';
import { HybridChannels, type HybridChannelUsers } from './hybridChannels';
import { createParallaxAbyssLayer, type ParallaxAbyssLayerHandle } from './parallaxAbyssLayer';
import { createHybridPostFx, type HybridPostFxPipeline } from './postFxFilters';
import type { WebGLHealth } from './webglHealth';
import { WorldSwitch } from './worldSwitch';

export interface HybridFramePipelineOptions {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly bloomQuality: BloomQuality;
  readonly bloomThreshold?: number;
  readonly nativeWorldFactory?: () => NativeWorld;
}

export interface HybridFrameRenderParams {
  readonly world: World;
  readonly camera: Camera;
  readonly pointer: PointerState;
  readonly phase: GamePhase;
  readonly alpha: number;
  readonly realDt: number;
  readonly dtSec: number;
  readonly elapsedTimeSec: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly bloomQuality: BloomQuality;
  readonly degradeTier: number;
  readonly deferredActive: boolean;
  readonly webglReady: boolean;
  readonly inner: HostedRenderer;
  readonly webglRenderer: WebGLRenderer | null;
  readonly canvasSource: CanvasSource | null;
  readonly health: WebGLHealth;
}

export interface HybridFrameRenderResult {
  readonly canvasMs: number;
  readonly webglMs: number;
  readonly renderedWebGL: boolean;
}

export class HybridFramePipeline {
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
    setEmissiveTexture: (texture) => {
      this.bloomCoreSprite.texture = texture;
      this.bloomWideSprite.texture = texture;
    },
    setCombatMask: (source) => {
      this.deferredLighting.setCombatMask(source);
      this.glowGuard.setCombatMask(source);
    },
  };
  private readonly channels = new HybridChannels(this.channelUsers);
  private readonly worlds: WorldSwitch;
  private lastHeroNormX = 0.5;
  private lastHeroNormY = 0.5;

  constructor(options: HybridFramePipelineOptions) {
    this.worlds = new WorldSwitch(this.baseSprite, this.channels, this.channelUsers, options.nativeWorldFactory);
    this.stage.label = 'hybrid_root_stage';
    this.parallaxAbyss = createParallaxAbyssLayer(options.viewportWidth, options.viewportHeight);
    this.livingWorld = createGpuLivingWorldLayer(options.viewportWidth, options.viewportHeight);
    this.deferredLighting = createDeferredLightingFilter();
    this.glow.addChild(this.livingWorld.rays, this.bloomCoreSprite, this.bloomWideSprite);
    this.stage.addChild(this.parallaxAbyss.container, this.baseSprite, this.glow, this.livingWorld.container);
    this.postFx = createHybridPostFx(this.stage, this.bloomCoreSprite, {
      quality: options.bloomQuality,
      bloomThreshold: options.bloomThreshold,
      bloomWideLayer: this.bloomWideSprite,
      dedicatedEmissive: true,
    });
  }

  public setBaseTexture(texture: Texture): void {
    this.baseSprite.texture = texture;
  }

  public mount(viewportWidth: number, viewportHeight: number, bloomQuality: BloomQuality): void {
    this.channels.sync(viewportWidth, viewportHeight, bloomQuality);
    this.worlds.mount(this.stage);
  }

  public syncChannels(viewportWidth: number, viewportHeight: number, bloomQuality: BloomQuality): void {
    this.channels.sync(viewportWidth, viewportHeight, bloomQuality);
  }

  public syncDeferredMode(active: boolean, elapsedTimeSec: number): void {
    this.worlds.setLighting(active && this.deferredLighting.filter ? [this.deferredLighting.filter] : []);
    this.glow.filters = active && this.glowGuard.filter ? [this.glowGuard.filter] : [];
    if (!active) {
      this.parallaxAbyss.update({
        biomeId: 'tech', camX: 0, camY: 0, timeSec: elapsedTimeSec, quality: 'off', visible: false,
      });
      this.livingWorld.setVisible(false);
    }
  }

  public syncGeometry(viewportWidth: number, viewportHeight: number, dpr: number): void {
    this.parallaxAbyss.resize(viewportWidth, viewportHeight);
    this.livingWorld.resize(viewportWidth, viewportHeight);
    this.worlds.resize(viewportWidth, viewportHeight, dpr);
    this.bloomCoreSprite.width = viewportWidth;
    this.bloomCoreSprite.height = viewportHeight;
    this.bloomWideSprite.width = viewportWidth;
    this.bloomWideSprite.height = viewportHeight;
    this.stage.filterArea = new Rectangle(0, 0, viewportWidth, viewportHeight);
    this.glow.filterArea = this.stage.filterArea;
  }

  public setQuality(quality: BloomQuality): void {
    this.postFx.setQuality(quality);
  }

  public triggerShockwave(normX: number, normY: number, intensity: number): void {
    this.postFx.triggerShockwave(normX, normY, intensity);
  }

  public triggerHeroShockwave(intensity: number): void {
    this.postFx.triggerShockwave(this.lastHeroNormX, this.lastHeroNormY, intensity);
  }

  public clearRoomCaches(): void {
    this.channels.clearRoomCaches();
  }

  public renderFrame(params: HybridFrameRenderParams): HybridFrameRenderResult {
    const {
      world, camera, pointer, phase, alpha, realDt, dtSec, elapsedTimeSec,
      viewportWidth, viewportHeight, bloomQuality, degradeTier,
      deferredActive, webglReady, inner, webglRenderer, canvasSource, health,
    } = params;
    const me = world.getLocalPlayer();
    const isHub = phase === 'hub';
    const native = this.worlds.show(deferredActive && webglReady && !isHub && !world.runtime.worldRegion);
    const canvasStart = hybridNowMs();
    inner.setSurface?.(native?.begin() ?? null);
    inner.render(world, camera, pointer, phase, alpha, realDt);
    const camView = inner.getEffectiveCameraView?.() ?? null;
    const camProj = camView ?? camera.getAimProjection();
    if (deferredActive) {
      this.livingWorld.update({
        biomeId: world.room.biomeId, camX: camProj.aimX, camY: camProj.aimY, timeSec: elapsedTimeSec,
        quality: bloomQuality, visible: !isHub && !world.runtime.worldRegion, localPlayerHp: me.hp,
        lampsOut: areRoomLampsOut(world.room),
      });
      (native ?? this.channels).paint({
        world, camera, cameraView: camView, viewportWidth, viewportHeight,
        enemyVisualState: inner.getEnemyVisualState?.() ?? HYBRID_EMPTY_ENEMY, alpha, timeSec: elapsedTimeSec, isHub,
        quality: bloomQuality, drawScreenSpace: this.livingWorld.drawEmissiveSparks,
      });
    }
    const canvasMs = hybridNowMs() - canvasStart;

    const screenHero = worldToScreenWithCamera(me.x, me.y, viewportWidth, viewportHeight, camProj);
    this.lastHeroNormX = Math.max(0.05, Math.min(0.95, screenHero.x / Math.max(1, viewportWidth)));
    this.lastHeroNormY = Math.max(0.05, Math.min(0.95, screenHero.y / Math.max(1, viewportHeight)));
    const hitFlash01 = me.hitFlashTimer > 0 ? Math.min(1, me.hitFlashTimer / FEEL.hitFlash.playerSec) : 0;
    const lowHpRatio = me.hp > 0 && me.hp <= 2 ? (me.hp === 1 ? 1 : 0.6) : 0;

    if (deferredActive) {
      this.deferredLighting.update({
        world, camera, pointer,
        lightsSnapshot: inner.getDynamicLightsSnapshot?.() ?? HYBRID_EMPTY_LIGHTS,
        viewportWidth, viewportHeight, quality: bloomQuality, alpha, timeSec: elapsedTimeSec, isHub,
        parryPulseSec: inner.getCameraFeedbackState?.().parryPulseSec ?? 0,
        cameraProjection: camProj,
      });
      this.parallaxAbyss.update({
        biomeId: world.room.biomeId, camX: camProj.aimX, camY: camProj.aimY, timeSec: elapsedTimeSec,
        quality: bloomQuality, visible: !isHub && !world.runtime.worldRegion,
      });
    }
    this.postFx.updateFrame({
      dtSec, timeSec: elapsedTimeSec, biomeId: world.room.biomeId,
      hitFlash01, lowHpRatio, degradeTier, aspectRatio: viewportWidth / Math.max(1, viewportHeight),
    });

    let webglMs = 0;
    let renderedWebGL = false;
    if (webglRenderer && webglReady && canvasSource && !health.isContextLost) {
      const glStart = hybridNowMs();
      try {
        this.worlds.prepare(webglRenderer, canvasSource, deferredActive);
        webglRenderer.render({ container: this.stage, clear: true, clearColor: 0x05070c });
        renderedWebGL = true;
      } catch (error) {
        health.renderThrew(error);
      }
      webglMs = hybridNowMs() - glStart;
    }
    return { canvasMs, webglMs, renderedWebGL };
  }

  public releaseStageResources(
    screenTexture: Texture | null,
    canvasSource: CanvasSource | null,
    webglRenderer: WebGLRenderer | null,
  ): void {
    this.worlds.release();
    teardownHybridStageResources({
      baseSprite: this.baseSprite, glow: this.glow, bloomCoreSprite: this.bloomCoreSprite,
      bloomWideSprite: this.bloomWideSprite, stage: this.stage, deferredLighting: this.deferredLighting,
      glowGuard: this.glowGuard, screenTexture, canvasSource, channels: this.channels, webglRenderer,
    });
  }

  public dispose(): void {
    this.deferredLighting.dispose();
    this.glowGuard.dispose();
    this.parallaxAbyss.dispose();
    this.livingWorld.dispose();
    this.postFx.dispose();
  }
}
