import { beginActorFrame, clearActorAtlas } from './atlas/actorAtlas';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../core/config';
import type { GamePhase, ResolvedAesthetic } from '../core/types';
import type { World } from '../core/World';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';
import { clearRoomArchitectureBakeCache } from './depth/biomeArchitectureBake';
import { clearCityHubBakeCache } from './depth/cityHubDepth25D';
import { getReduceMotionPreference } from '../systems/atmosphereAndCamera';
import { createCameraMoodState, resetCameraMoodState, stepCameraMood, type CameraMoodState } from '../systems/cameraMood';
import {
  applyCombatCameraRecoil,
  createCombatCameraChoreographyState,
  resetCombatCameraChoreography,
  resolveCombatCameraView,
  stepCombatCameraChoreography,
  triggerCombatCameraMicroZoom,
  type CombatCameraView,
  type CombatCameraZoomReason,
} from './combatCameraChoreography';
import {
  createBossSpectacleState,
  recordCombatChainBurst,
  resetBossSpectacleState,
  triggerBossSpectacle,
  type BossSpectacleTriggerInput,
  type CombatChainBurstInput,
  type CombatChainBurstResult,
} from './layers/bossSpectacleAndComboFeedback';
import {
  renderGameplayWorldPass,
  renderHubWorldPass,
  type CanvasWorldPassMutableState,
} from './layers/canvasWorldPass';
import { createCombatPhysicsDebrisState, resetCombatPhysicsDebrisState } from './layers/combatPhysicsDebrisLayer';
import { createEmptyCoopAndBossVisualState, type CoopAndBossVisualState } from './layers/coopAndBossLayer';
import { createHeroGaugeState } from './layers/heroGaugeLayer';
import { buildDynamicLightsSnapshot, createDynamicLightPool } from './layers/lightingLayer';
import { clearLivingFloorRoomCache, createLivingFloorSurfacesState } from './layers/livingFloorSurfacesLayer';
import { createDramaticLightmapState, disposeDramaticLightmapState } from './layers/dramaticLightingLayer';
import { createSubBiomeBannerTracker, type SubBiomeAmbienceState } from './layers/subBiomeBanner';
import type { SystemicWorldVisualState } from './layers/systemicWorldLayer';
import type {
  AtmosphereAndCameraSnapshot,
  CameraFeedbackState,
  CatalystVisualEvent,
  CrucibleEndgameVisualState,
  DeployableNetworkLinkState,
  DynamicLightsSnapshot,
  EnemyEncounterVisualSnapshot,
  FactionWorldVisualState,
  FantasyTierVisualEvent,
  IGameRenderer,
  PeakMomentRenderState,
  PeakMomentVisualEvent,
  RendererViewportMetrics,
  SynergyVisualEvent,
  VoltaicTerrainVisualState,
  WorldRegionVisualState,
} from './rendererContract';

/**
 * Pure presentation layer with sharp, mature, aggressive high-contrast visuals
 * supporting 8 switchable & biome-fused aesthetics (Brutalism, Gothic, Cyberpunk,
 * Y2K Chrome, Steampunk, Nanopunk, Futurism, Classic Dark).
 */
export class CanvasRenderer implements IGameRenderer {
  public readonly backend = 'canvas' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;

  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private surface: CanvasRenderingContext2D | null = null;
  private mounted = false;
  private orientationRafId: number | null = null;
  private recentSynergyEvents: SynergyVisualEvent[] = [];
  private readonly passState: CanvasWorldPassMutableState = {
    pulseClock: 0,
    dpr: 1,
    viewportWidth: 1280,
    viewportHeight: 720,
    lowQualityLighting: false,
    deferredLightingActive: false,
    externalDegradeTier: null,
    localHitstopSec: 0,
    hitstopTargetId: null,
    parryPulseSec: 0,
    peakBurst: null,
    dynamicLightPool: createDynamicLightPool(),
    dramaticLightmap: createDramaticLightmapState(),
    livingFloorState: createLivingFloorSurfacesState(),
    combatPhysicsState: createCombatPhysicsDebrisState(),
    cameraChoreography: createCombatCameraChoreographyState(),
    bossSpectacle: createBossSpectacleState(),
    heroGauge: createHeroGaugeState(),
    cameraView: null,
    activeDeployableLinks: [],
    enemyVisualState: {
      telegraphs: [],
      directionalShields: [],
      channels: [],
      tethers: [],
      eliteAffixes: [],
    },
    worldRegionVisualState: null,
    factionWorldVisualState: null,
    coopAndBossVisualState: createEmptyCoopAndBossVisualState(),
    systemicWorldVisualState: { steamClouds: [], recoveryEcho: null, waypoints: [] },
    subBiomeTracker: createSubBiomeBannerTracker(),
    subBiomeAmbienceState: null,
    crucibleEndgameVisualState: null,
    atmosphereSnapshot: null,
    voltaicTerrainVisualState: null,
    lastCameraFeedback: {
      shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0,
      localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0,
    },
  };

  constructor(canvas?: HTMLCanvasElement) {
    if (canvas) this.mount(canvas);
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) this.dispose();
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not acquire 2D canvas context');
    this.canvas = canvas;
    this.ctx = context;
    this.mounted = true;
    this.resize();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
      window.addEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.addEventListener('resize', this.handleResize);
    }
  }

  private readonly handleResize = (): void => {
    this.resize();
  };

  private readonly handleOrientationChange = (): void => {
    this.resize();
    if (typeof window === 'undefined') return;
    if (this.orientationRafId !== null) window.cancelAnimationFrame(this.orientationRafId);
    this.orientationRafId = window.requestAnimationFrame(() => {
      this.orientationRafId = null;
      this.resize();
    });
  };

  public getViewportMetrics(): RendererViewportMetrics {
    return { width: this.viewportWidth, height: this.viewportHeight, dpr: this.passState.dpr };
  }

  private pushSynergyEvent(event: SynergyVisualEvent): void {
    this.recentSynergyEvents.push(event);
    if (this.recentSynergyEvents.length > 16) this.recentSynergyEvents.shift();
  }

  public notifyFantasyTier(event: FantasyTierVisualEvent): void {
    this.pushSynergyEvent({ kind: 'fantasy_tier', ...event });
  }

  public notifyCatalyst(event: CatalystVisualEvent): void {
    this.pushSynergyEvent({ kind: 'catalyst', ...event });
  }

  public notifyPeakMoment(event: PeakMomentVisualEvent): void {
    this.pushSynergyEvent({ kind: 'peak_moment', ...event });
    this.passState.peakBurst = {
      fantasyId: event.fantasyId,
      color: event.color,
      label: event.name,
      flashSec: 0.72,
      maxFlashSec: 0.72,
      durationSec: event.durationSec,
    };
  }

  public getActivePeakMomentState(): PeakMomentRenderState | null {
    const b = this.passState.peakBurst;
    if (!b || b.flashSec <= 0) return null;
    return {
      fantasyId: b.fantasyId,
      name: b.label,
      color: b.color,
      remainingFlashSec: b.flashSec,
      durationSec: b.durationSec,
    };
  }

  public getActiveDeployableLinks(): readonly DeployableNetworkLinkState[] {
    return this.passState.activeDeployableLinks;
  }

  public getRecentSynergyEvents(): readonly SynergyVisualEvent[] {
    return this.recentSynergyEvents;
  }

  public getEnemyVisualState(): EnemyEncounterVisualSnapshot {
    return this.passState.enemyVisualState;
  }

  public getCameraFeedbackState(): CameraFeedbackState {
    return this.passState.lastCameraFeedback;
  }

  public getDynamicLightsSnapshot(): DynamicLightsSnapshot {
    return buildDynamicLightsSnapshot(this.passState.dynamicLightPool, this.passState.lowQualityLighting);
  }

  public getWorldRegionVisualState(): WorldRegionVisualState | null {
    return this.passState.worldRegionVisualState;
  }

  public getFactionWorldVisualState(): FactionWorldVisualState | null {
    return this.passState.factionWorldVisualState;
  }

  public getSystemicWorldVisualState(): SystemicWorldVisualState {
    return this.passState.systemicWorldVisualState;
  }

  public getCoopAndBossVisualState(): CoopAndBossVisualState {
    return this.passState.coopAndBossVisualState;
  }

  public getSubBiomeAmbienceState(): SubBiomeAmbienceState | null {
    return this.passState.subBiomeAmbienceState;
  }

  public getCrucibleEndgameVisualState(): CrucibleEndgameVisualState | null {
    return this.passState.crucibleEndgameVisualState;
  }

  public getAtmosphereAndCameraState(): AtmosphereAndCameraSnapshot | null {
    return this.passState.atmosphereSnapshot;
  }

  public getVoltaicTerrainVisualState(): VoltaicTerrainVisualState | null {
    return this.passState.voltaicTerrainVisualState;
  }

  public setLowQualityLighting(enabled: boolean): void {
    this.passState.lowQualityLighting = Boolean(enabled);
    if (this.passState.lowQualityLighting) this.passState.dynamicLightPool.count = 0;
  }

  public setDeferredLightingActive(enabled: boolean): void {
    this.passState.deferredLightingActive = Boolean(enabled);
  }

  public setExternalDegradeTier(tier: number | null): void {
    this.passState.externalDegradeTier = tier === null ? null : Math.max(0, Math.round(tier));
  }

  public setSurface(surface: CanvasRenderingContext2D | null): void {
    this.surface = surface;
  }

  public isDeferredLightingActive(): boolean {
    return this.passState.deferredLightingActive;
  }

  public notifyParryPulse(durationSec = 0.22): void {
    this.passState.parryPulseSec = Math.max(this.passState.parryPulseSec, durationSec);
  }

  public notifyCameraRecoil(shotDirX: number, shotDirY: number, strengthPx: number): void {
    applyCombatCameraRecoil(
      this.passState.cameraChoreography,
      shotDirX,
      shotDirY,
      strengthPx,
      getReduceMotionPreference(),
      this.lastShakeScale,
    );
  }

  public notifyCameraMicroZoom(reason: CombatCameraZoomReason | number): void {
    triggerCombatCameraMicroZoom(
      this.passState.cameraChoreography,
      reason,
      getReduceMotionPreference(),
      this.lastShakeScale,
    );
  }

  public getEffectiveCameraView(): CombatCameraView | null {
    return this.passState.cameraView;
  }

  public notifyBossSpectacle(input: BossSpectacleTriggerInput): void {
    triggerBossSpectacle(this.passState.bossSpectacle, input);
  }

  public notifyCombatChainBurst(input: CombatChainBurstInput): CombatChainBurstResult {
    return recordCombatChainBurst(this.passState.bossSpectacle, input);
  }

  private lastShakeScale = 1;
  private readonly cameraMood: CameraMoodState = createCameraMoodState();

  public setLocalHitstopState(remainingSec: number, targetEntityId: number | null): void {
    this.passState.localHitstopSec = Math.max(0, remainingSec);
    this.passState.hitstopTargetId = this.passState.localHitstopSec > 0 ? targetEntityId : null;
  }

  public resize(width?: number, height?: number): void {
    if (!this.canvas) return;
    const hasWindow = typeof window !== 'undefined';
    const nextDpr = hasWindow ? Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) : 1;
    let nextWidth: number;
    let nextHeight: number;
    if (
      typeof width === 'number' &&
      Number.isFinite(width) &&
      width > 0 &&
      typeof height === 'number' &&
      Number.isFinite(height) &&
      height > 0
    ) {
      nextWidth = Math.max(1, Math.round(width));
      nextHeight = Math.max(1, Math.round(height));
    } else {
      const parent = this.canvas.parentElement;
      const vv = hasWindow ? window.visualViewport : null;
      const fallbackW = hasWindow ? window.innerWidth : this.viewportWidth;
      const fallbackH = hasWindow ? window.innerHeight : this.viewportHeight;
      const measuredW = parent?.clientWidth || (vv ? Math.round(vv.width) : fallbackW);
      const measuredH = parent?.clientHeight || (vv ? Math.round(vv.height) : fallbackH);
      nextWidth = Math.max(1, Math.round(measuredW || fallbackW));
      nextHeight = Math.max(1, Math.round(measuredH || fallbackH));
    }
    this.passState.dpr = nextDpr;
    this.viewportWidth = nextWidth;
    this.viewportHeight = nextHeight;
    this.passState.viewportWidth = nextWidth;
    this.passState.viewportHeight = nextHeight;
    const targetWidth = Math.max(1, Math.round(nextWidth * nextDpr));
    const targetHeight = Math.max(1, Math.round(nextHeight * nextDpr));
    if (this.canvas.width !== targetWidth) this.canvas.width = targetWidth;
    if (this.canvas.height !== targetHeight) this.canvas.height = targetHeight;
    if (this.canvas.style) {
      const cssW = `${nextWidth}px`;
      const cssH = `${nextHeight}px`;
      if (this.canvas.style.width !== cssW) this.canvas.style.width = cssW;
      if (this.canvas.style.height !== cssH) this.canvas.style.height = cssH;
    }
  }

  public clearRoomCaches(): void {
    clearRoomArchitectureBakeCache();
    clearCityHubBakeCache();
    clearLivingFloorRoomCache();
    resetCombatPhysicsDebrisState(this.passState.combatPhysicsState);
    resetCombatCameraChoreography(this.passState.cameraChoreography);
    resetCameraMoodState(this.cameraMood);
    resetBossSpectacleState(this.passState.bossSpectacle);
  }

  public dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
      window.removeEventListener('orientationchange', this.handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', this.handleResize);
      if (this.orientationRafId !== null) {
        window.cancelAnimationFrame(this.orientationRafId);
        this.orientationRafId = null;
      }
    }
    this.clearRoomCaches();
    clearActorAtlas();
    disposeDramaticLightmapState(this.passState.dramaticLightmap);
    this.mounted = false;
    this.surface = null;
    this.ctx = null;
    this.canvas = null;
  }

  public destroy(): void {
    this.dispose();
  }

  public render(
    world: World,
    camera: Camera,
    pointer: PointerState,
    phase: GamePhase,
    alpha: number,
    realDt: number,
  ): void {
    const ctx = this.surface ?? this.ctx;
    if (!ctx) return;
    const ps = this.passState;
    ps.pulseClock += realDt;
    if (ps.peakBurst && ps.peakBurst.flashSec > 0) ps.peakBurst.flashSec = Math.max(0, ps.peakBurst.flashSec - realDt);
    if (ps.parryPulseSec > 0) ps.parryPulseSec = Math.max(0, ps.parryPulseSec - realDt);

    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const resolvedStyle: ResolvedAesthetic = world.resolveAesthetic();
    const theme = AESTHETIC_THEMES[resolvedStyle];
    const reducedMotion = getReduceMotionPreference();
    this.lastShakeScale = world.shakeScale;

    const me = world.getLocalPlayer();
    const isHub = phase === 'hub';
    let aimDirX = 0;
    let aimDirY = 0;
    let aimWeight = 0;
    if (!isHub && phase === 'playing' && me.hp > 0) {
      if (pointer.inside) {
        const dx = pointer.worldX - me.x;
        const dy = pointer.worldY - me.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          aimDirX = dx / dist;
          aimDirY = dy / dist;
          aimWeight = Math.min(1, dist / 150);
        }
      } else {
        aimDirX = Math.cos(me.aimAngle);
        aimDirY = Math.sin(me.aimAngle);
        aimWeight = 0.72;
      }
    }
    const mood = stepCameraMood(this.cameraMood, world, realDt, isHub || phase !== 'playing', reducedMotion);
    stepCombatCameraChoreography(ps.cameraChoreography, {
      dtSec: realDt,
      aimDirX,
      aimDirY,
      aimWeight: aimWeight * mood.lookAheadWeight,
      lookAheadRateOverride: mood.lookAheadRate,
      moodZoomMult: mood.zoomMult,
      focusOffsetX: mood.focusOffsetX,
      focusOffsetY: mood.focusOffsetY,
      isHub: isHub || phase !== 'playing',
      reducedMotion,
      shakeScale: world.shakeScale,
    });
    const view = resolveCombatCameraView(ps.cameraChoreography, camera);
    ps.cameraView = view;
    const zoom = view.zoom;
    beginActorFrame(zoom * ps.dpr);

    ctx.save();
    ctx.setTransform(ps.dpr, 0, 0, ps.dpr, 0, 0);
    const transparentOuterVoid = ps.deferredLightingActive && !isHub && !world.runtime.worldRegion;
    if (transparentOuterVoid) {
      ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
    } else {
      ctx.fillStyle = palette.voidFill;
      ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);
    }

    ctx.save();
    ctx.translate(
      this.viewportWidth * 0.5 + view.shakeX * zoom,
      this.viewportHeight * 0.5 + view.shakeY * zoom,
    );
    ctx.scale(zoom, zoom);
    ctx.translate(-view.aimX, -view.aimY);

    if (isHub) {
      renderHubWorldPass(ctx, ps, world, camera, theme, pointer, alpha);
      return;
    }

    renderGameplayWorldPass(ctx, ps, world, camera, pointer, phase, palette, theme, alpha, realDt);
  }
}
