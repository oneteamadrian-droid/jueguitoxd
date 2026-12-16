import { AESTHETIC_THEMES, BIOME_PALETTES } from '../core/config';
import type { GamePhase, ResolvedAesthetic } from '../core/types';
import type { World } from '../core/World';
import { getWorldRubbleVersion } from '../core/world/tacticalRoomProps';
import type { Camera } from '../engine/Camera';
import type { PointerState } from '../engine/InputManager';
import { drawCityHubWorld } from './layers/cityHubLayer';
import { drawBiomeTraps, drawFloorDecals } from './layers/arenaFloorLayer';
import { drawArenaFloorProps } from './layers/arenaFloorPropsLayer';
import {
  drawRouteDoorsAndTooltips,
  drawSecretWallAndDust,
} from './layers/doorsAndSecretsLayer';
import {
  drawBeamFlashes,
  drawMortarTelegraphs,
  drawShockwaves,
  drawSlashes,
  drawStatusZones,
  drawTrackingBeam,
} from './layers/combatFieldLayer';
import {
  drawFloatingTexts,
  drawParticles,
  drawProjectiles,
} from './layers/combatFeedbackLayer';
import {
  drawAmbientMotes,
  drawDashGhosts,
  drawMuzzleFlashes,
  drawReticle,
} from './layers/effectsOverlayLayer';
import {
  buildDynamicLightsSnapshot,
  createDynamicLightPool,
  drawAtmosphericVignette,
  drawLowHpPeripheralPulse,
  drawSceneLighting,
} from './layers/lightingLayer';
import { buildWorldRegionVisualState, drawWorldRegionSector } from './layers/worldRegionLayer';
import { drawFactionWorldOverlays } from './layers/factionWorldLayer';
import { buildFactionWorldVisualState } from '../systems/factionWorldState';
import { buildSystemicWorldVisualState, drawSystemicWorldLayer, type SystemicWorldVisualState } from './layers/systemicWorldLayer';
import { createEmptyCoopAndBossVisualState, renderCoopAndBossLayer, type CoopAndBossVisualState } from './layers/coopAndBossLayer';
import { drawBossBeamTelegraphs } from './layers/bossTelegraphsLayer';
import {
  drawClassPlayerOverlays,
  drawClassSkillZones,
  drawEnemyClassStatuses,
} from './layers/classSkillsLayer';
import { drawTurretPods, drawWeaponChargeIndicator } from './layers/exoticProjectilesLayer';
import { drawOffscreenIndicators } from './layers/offscreenIndicatorsLayer';
import { drawChainArcs, drawOrbitalOrbs } from './layers/relicEffectsLayer';
import {
  drawDeployableNetworkTethers,
  drawEmptyChaliceCue,
  drawPeakMomentEdgeFlare,
  drawPeakMomentWorldVfx,
  type PeakVisualBurstState,
} from './layers/synergyPeakLayer';
import { collectDeployableNetworkLinks } from '../systems/synergyDeployableNetwork';
import { collectEnemyEncounterVisualState } from '../systems/telegraphSystem';
import { drawUnifiedEnemyOverlays, drawUnifiedTelegraphsGround } from './layers/unifiedTelegraphLayer';
import {
  drawBiomeAmbientParticles,
  drawBiomeAnimatedRoomDetails,
  drawBiomeVolumetricLightShafts,
} from './depth/biomeAmbientAtmosphere';
import { clearRoomArchitectureBakeCache, drawBakedRoomArchitecture } from './depth/biomeArchitectureBake';
import { clearCityHubBakeCache } from './depth/cityHubDepth25D';
import { drawYSortedWorld } from './depth/ySortedWorldLayer';
import type {
  CameraFeedbackState,
  CatalystVisualEvent,
  DeployableNetworkLinkState,
  DynamicLightsSnapshot,
  EnemyEncounterVisualSnapshot,
  FantasyTierVisualEvent,
  IGameRenderer,
  PeakMomentRenderState,
  PeakMomentVisualEvent,
  RendererViewportMetrics,
  SynergyVisualEvent,
  WorldRegionVisualState,
  FactionWorldVisualState,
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
  private mounted = false;
  private dpr = 1;
  private pulseClock = 0;
  private orientationRafId: number | null = null;
  private peakBurst: (PeakVisualBurstState & { fantasyId: PeakMomentVisualEvent['fantasyId']; durationSec: number }) | null = null;
  private activeDeployableLinks: DeployableNetworkLinkState[] = [];
  private enemyVisualState: EnemyEncounterVisualSnapshot = {
    telegraphs: [],
    directionalShields: [],
    channels: [],
    tethers: [],
    eliteAffixes: [],
  };
  private recentSynergyEvents: SynergyVisualEvent[] = [];
  private readonly dynamicLightPool = createDynamicLightPool();
  private worldRegionVisualState: WorldRegionVisualState | null = null;
  private factionWorldVisualState: FactionWorldVisualState | null = null;
  private coopAndBossVisualState: CoopAndBossVisualState = createEmptyCoopAndBossVisualState();
  private systemicWorldVisualState: SystemicWorldVisualState = { steamClouds: [], recoveryEcho: null, waypoints: [] };
  private lowQualityLighting = false;
  private parryPulseSec = 0;
  private localHitstopSec = 0;
  private hitstopTargetId: number | null = null;
  private lastCameraFeedback: CameraFeedbackState = {
    shakeX: 0, shakeY: 0, kickX: 0, kickY: 0, trauma: 0,
    localHitstopSec: 0, hitstopTargetId: null, parryPulseSec: 0, lowHpPulse: 0,
  };

  constructor(canvas?: HTMLCanvasElement) {
    if (canvas) {
      this.mount(canvas);
    }
  }

  public mount(canvas: HTMLCanvasElement): void {
    if (this.mounted && this.canvas === canvas) return;
    if (this.mounted) {
      this.dispose();
    }
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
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
    if (this.orientationRafId !== null) {
      window.cancelAnimationFrame(this.orientationRafId);
    }
    this.orientationRafId = window.requestAnimationFrame(() => {
      this.orientationRafId = null;
      this.resize();
    });
  };

  public getViewportMetrics(): RendererViewportMetrics {
    return {
      width: this.viewportWidth,
      height: this.viewportHeight,
      dpr: this.dpr,
    };
  }

  private pushSynergyEvent(event: SynergyVisualEvent): void {
    this.recentSynergyEvents.push(event);
    if (this.recentSynergyEvents.length > 16) {
      this.recentSynergyEvents.shift();
    }
  }

  public notifyFantasyTier(event: FantasyTierVisualEvent): void {
    this.pushSynergyEvent({ kind: 'fantasy_tier', ...event });
  }

  public notifyCatalyst(event: CatalystVisualEvent): void {
    this.pushSynergyEvent({ kind: 'catalyst', ...event });
  }

  public notifyPeakMoment(event: PeakMomentVisualEvent): void {
    this.pushSynergyEvent({ kind: 'peak_moment', ...event });
    this.peakBurst = {
      fantasyId: event.fantasyId,
      color: event.color,
      label: event.name,
      flashSec: 0.72,
      maxFlashSec: 0.72,
      durationSec: event.durationSec,
    };
  }

  public getActivePeakMomentState(): PeakMomentRenderState | null {
    if (!this.peakBurst || this.peakBurst.flashSec <= 0) return null;
    return {
      fantasyId: this.peakBurst.fantasyId,
      name: this.peakBurst.label,
      color: this.peakBurst.color,
      remainingFlashSec: this.peakBurst.flashSec,
      durationSec: this.peakBurst.durationSec,
    };
  }

  public getActiveDeployableLinks(): readonly DeployableNetworkLinkState[] {
    return this.activeDeployableLinks;
  }

  public getRecentSynergyEvents(): readonly SynergyVisualEvent[] {
    return this.recentSynergyEvents;
  }

  public getEnemyVisualState(): EnemyEncounterVisualSnapshot {
    return this.enemyVisualState;
  }

  public getCameraFeedbackState(): CameraFeedbackState { return this.lastCameraFeedback; }
  public getDynamicLightsSnapshot(): DynamicLightsSnapshot { return buildDynamicLightsSnapshot(this.dynamicLightPool, this.lowQualityLighting); }
  public getWorldRegionVisualState(): WorldRegionVisualState | null { return this.worldRegionVisualState; }
  public getFactionWorldVisualState(): FactionWorldVisualState | null { return this.factionWorldVisualState; }
  public getSystemicWorldVisualState(): SystemicWorldVisualState { return this.systemicWorldVisualState; }
  public getCoopAndBossVisualState(): CoopAndBossVisualState { return this.coopAndBossVisualState; }
  public setLowQualityLighting(enabled: boolean): void {
    this.lowQualityLighting = Boolean(enabled);
    if (this.lowQualityLighting) this.dynamicLightPool.count = 0;
  }
  public notifyParryPulse(durationSec = 0.22): void { this.parryPulseSec = Math.max(this.parryPulseSec, durationSec); }
  public setLocalHitstopState(remainingSec: number, targetEntityId: number | null): void {
    this.localHitstopSec = Math.max(0, remainingSec);
    this.hitstopTargetId = this.localHitstopSec > 0 ? targetEntityId : null;
  }

  public resize(width?: number, height?: number): void {
    if (!this.canvas) return;
    const hasWindow = typeof window !== 'undefined';
    this.dpr = hasWindow ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    if (
      typeof width === 'number' &&
      Number.isFinite(width) &&
      width > 0 &&
      typeof height === 'number' &&
      Number.isFinite(height) &&
      height > 0
    ) {
      this.viewportWidth = Math.max(1, Math.round(width));
      this.viewportHeight = Math.max(1, Math.round(height));
    } else {
      const parent = this.canvas.parentElement;
      const vv = hasWindow ? window.visualViewport : null;
      const fallbackW = hasWindow ? window.innerWidth : this.viewportWidth;
      const fallbackH = hasWindow ? window.innerHeight : this.viewportHeight;
      const measuredW = parent?.clientWidth || (vv ? Math.round(vv.width) : fallbackW);
      const measuredH = parent?.clientHeight || (vv ? Math.round(vv.height) : fallbackH);
      this.viewportWidth = Math.max(1, Math.round(measuredW || fallbackW));
      this.viewportHeight = Math.max(1, Math.round(measuredH || fallbackH));
    }
    this.canvas.width = Math.max(1, Math.floor(this.viewportWidth * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.viewportHeight * this.dpr));
    if (this.canvas.style) {
      this.canvas.style.width = `${this.viewportWidth}px`;
      this.canvas.style.height = `${this.viewportHeight}px`;
    }
  }

  public clearRoomCaches(): void {
    clearRoomArchitectureBakeCache();
    clearCityHubBakeCache();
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
    this.mounted = false;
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
    const ctx = this.ctx;
    if (!ctx) return;
    this.pulseClock += realDt;
    if (this.peakBurst && this.peakBurst.flashSec > 0) {
      this.peakBurst.flashSec = Math.max(0, this.peakBurst.flashSec - realDt);
    }
    if (this.parryPulseSec > 0) {
      this.parryPulseSec = Math.max(0, this.parryPulseSec - realDt);
    }
    const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
    const resolvedStyle: ResolvedAesthetic = world.resolveAesthetic();
    const theme = AESTHETIC_THEMES[resolvedStyle];
    const zoom = Math.max(0.5, camera.zoom);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer abyss backdrop
    ctx.fillStyle = palette.voidFill;
    ctx.fillRect(0, 0, this.viewportWidth, this.viewportHeight);

    ctx.save();
    ctx.translate(
      this.viewportWidth * 0.5 + camera.shakeX * zoom,
      this.viewportHeight * 0.5 + camera.shakeY * zoom,
    );
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);

    if (phase === 'hub') {
      this.factionWorldVisualState = buildFactionWorldVisualState(world);
      drawCityHubWorld(ctx, world, this.pulseClock, alpha);
      drawFactionWorldOverlays(ctx, this.factionWorldVisualState, true, this.pulseClock, world.room.width, world.room.height);
      drawShockwaves(ctx, world);
      drawDashGhosts(ctx, world);
      drawClassPlayerOverlays(ctx, world, alpha, this.pulseClock);
      drawWeaponChargeIndicator(ctx, world, alpha);
      drawMuzzleFlashes(ctx, world);
      drawSlashes(ctx, world);
      drawBeamFlashes(ctx, world);
      drawProjectiles(ctx, world, alpha, this.pulseClock);
      drawParticles(ctx, world);
      drawAmbientMotes(ctx, world, theme);
      drawFloatingTexts(ctx, world);
      ctx.restore();
      if (pointer.inside) drawReticle(ctx, world, pointer, theme);
      ctx.restore();
      return;
    }

    // 1. Cached offscreen 2.5D biome architecture OR LDtk semi-open WorldRegion sector
    if (world.runtime.worldRegion) {
      this.factionWorldVisualState = buildFactionWorldVisualState(world);
      drawWorldRegionSector(ctx, world, palette, this.pulseClock);
      drawFactionWorldOverlays(ctx, this.factionWorldVisualState, false, this.pulseClock, world.room.width, world.room.height);
      this.worldRegionVisualState = buildWorldRegionVisualState(world);
    } else {
      this.factionWorldVisualState = buildFactionWorldVisualState(world);
      this.worldRegionVisualState = null;
      drawBakedRoomArchitecture(ctx, world.room, palette, theme, getWorldRubbleVersion(world));
      drawBiomeAnimatedRoomDetails(ctx, world.room, palette, this.pulseClock);
    }
    drawFloorDecals(ctx, world);
    drawBiomeTraps(ctx, world, this.pulseClock);
    drawArenaFloorProps(ctx, world, palette, this.pulseClock);

    // 2. Run Fantasy & Catalyst area/tether/nova/Peak VFX — strictly BELOW enemy telegraphs & enemy projectiles
    this.activeDeployableLinks = collectDeployableNetworkLinks(world);
    this.systemicWorldVisualState = buildSystemicWorldVisualState(world);
    drawSystemicWorldLayer(ctx, this.systemicWorldVisualState, this.pulseClock);
    this.coopAndBossVisualState = renderCoopAndBossLayer(ctx, world, this.pulseClock);
    drawStatusZones(ctx, world, this.pulseClock);
    drawClassSkillZones(ctx, world, this.pulseClock);
    if (!this.lowQualityLighting) drawBiomeVolumetricLightShafts(ctx, world, this.pulseClock);
    drawSceneLighting(ctx, world, palette, this.pulseClock, {
      lowQuality: this.lowQualityLighting,
      pool: this.dynamicLightPool,
      peakColor: this.peakBurst && this.peakBurst.flashSec > 0 ? this.peakBurst.color : null,
      cameraX: camera.x,
      cameraY: camera.y,
    });
    drawDeployableNetworkTethers(ctx, world, this.activeDeployableLinks, alpha, this.pulseClock);
    drawShockwaves(ctx, world);
    drawPeakMomentWorldVfx(ctx, world, alpha, this.pulseClock);

    // 2b. <= 2 HP soft crimson peripheral pulse strictly BELOW T1/T2/T3 telegraphs
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const lowHpPulse = drawLowHpPeripheralPulse(ctx, world, this.viewportWidth, this.viewportHeight, this.pulseClock);
    ctx.restore();

    // 3. Enemy & Boss ground telegraphs strictly ABOVE all player synergy/Catalyst/Peak VFX & <=2 HP pulse
    this.enemyVisualState = collectEnemyEncounterVisualState(world);
    drawMortarTelegraphs(ctx, world);
    drawBossBeamTelegraphs(ctx, world, this.pulseClock);
    drawUnifiedTelegraphsGround(ctx, world, this.enemyVisualState, this.pulseClock);
    drawSecretWallAndDust(ctx, world, this.pulseClock);
    drawRouteDoorsAndTooltips(ctx, world, palette, theme, this.pulseClock);

    // 4. Grounded combat trails & turrets underneath Y-sorted actors
    drawTrackingBeam(ctx, world);
    drawDashGhosts(ctx, world);
    drawTurretPods(ctx, world);

    // 5. True 2.5D Y-sorted world queue (obstacles, 5 tactical prop families, stations, pickups, pet, enemies, players)
    drawYSortedWorld(
      ctx, world, palette, theme, alpha, this.pulseClock,
      this.localHitstopSec > 0 ? { active: true, targetEntityId: this.hitstopTargetId } : undefined,
    );

    // 6. High-contrast combat overlays & two-pass projectiles (enemy projectiles strictly on top)
    drawUnifiedEnemyOverlays(ctx, world, this.enemyVisualState, this.pulseClock);
    drawEnemyClassStatuses(ctx, world, alpha, this.pulseClock);
    drawClassPlayerOverlays(ctx, world, alpha, this.pulseClock);
    drawWeaponChargeIndicator(ctx, world, alpha);
    drawEmptyChaliceCue(ctx, world, alpha, this.pulseClock);
    drawOrbitalOrbs(ctx, world, alpha, this.pulseClock);
    drawMuzzleFlashes(ctx, world);
    drawSlashes(ctx, world);
    drawBeamFlashes(ctx, world);
    drawChainArcs(ctx, world, this.pulseClock);
    drawProjectiles(ctx, world, alpha, this.pulseClock);
    drawParticles(ctx, world);
    drawBiomeAmbientParticles(ctx, world.room, this.pulseClock, this.viewportWidth);
    drawAmbientMotes(ctx, world, theme);
    drawFloatingTexts(ctx, world);

    ctx.restore();

    // Synergy rim flare renders strictly BELOW low-HP (<= 2 HP) & boss danger vignettes
    drawPeakMomentEdgeFlare(ctx, world, this.peakBurst, this.viewportWidth, this.viewportHeight, this.pulseClock);
    drawAtmosphericVignette(ctx, world, theme, this.viewportWidth, this.viewportHeight, this.pulseClock);
    this.lastCameraFeedback = {
      shakeX: camera.shakeX, shakeY: camera.shakeY, kickX: camera.kickOffsetX, kickY: camera.kickOffsetY,
      trauma: camera.trauma, localHitstopSec: this.localHitstopSec, hitstopTargetId: this.hitstopTargetId,
      parryPulseSec: this.parryPulseSec, lowHpPulse,
    };

    // Discrete Y2K perimeter threat & unlocked-exit indicators for offscreen targets
    if (phase === 'playing') {
      drawOffscreenIndicators(
        ctx,
        world,
        camera,
        this.viewportWidth,
        this.viewportHeight,
        this.pulseClock,
      );
    }

    // Custom sharp tactical crosshair during active play
    if (phase === 'playing' && pointer.inside) {
      drawReticle(ctx, world, pointer, theme);
    }

    ctx.restore();
  }
}
