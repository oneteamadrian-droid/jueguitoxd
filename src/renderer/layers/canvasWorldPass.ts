import { AESTHETIC_THEMES, type BiomePalette } from '../../core/config';
import type { GamePhase, ResolvedAesthetic } from '../../core/types';
type AestheticTheme = (typeof AESTHETIC_THEMES)[ResolvedAesthetic];
import type { World } from '../../core/World';
import { getCityHubState } from '../../core/hub/cityHubState';
import { getWorldRubbleVersion } from '../../core/world/tacticalRoomProps';
import { isStageFreezing } from '../../core/narrative/sceneDirector';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { collectDeployableNetworkLinks } from '../../systems/synergyDeployableNetwork';
import { buildFactionWorldVisualState } from '../../systems/factionWorldState';
import { collectEnemyEncounterVisualState } from '../../systems/telegraphSystem';
import {
  buildAtmosphereAndCameraSnapshot,
  stepAtmosphereRuntime,
  stepFrameBudgetGuard,
  syncFrameBudgetDegradeTier,
  type AtmosphereAndCameraSnapshot,
} from '../../systems/atmosphereAndCamera';
import { hasActiveCrucibleMutator } from '../../systems/crucibleRuntime';
import {
  drawDirectionalWipeAndToasts,
  drawGroundedContactShadows,
  drawOccludedActorSilhouettes,
  drawSubBiomeColorGrading,
  drawSystemicWeatherLayer,
} from './atmosphereDepthLayer';
import {
  drawBiomeAmbientParticles,
  drawBiomeAnimatedRoomDetails,
  drawBiomeVolumetricLightShafts,
} from '../depth/biomeAmbientAtmosphere';
import { drawBakedRoomArchitecture } from '../depth/biomeArchitectureBake';
import { collectHubDynamicLightsPooled } from '../depth/hubAndRegionDeferredOverhaul';
import { drawYSortedWorld } from '../depth/ySortedWorldLayer';
import type {
  CameraFeedbackState,
  DeployableNetworkLinkState,
  EnemyEncounterVisualSnapshot,
  FactionWorldVisualState,
  PeakMomentVisualEvent,
  WorldRegionVisualState,
} from '../rendererContract';
import { drawFloorDecals } from './arenaFloorLayer';
import { drawBiomeTraps } from './biomeTrapsLayer';
import { drawArenaFloorProps } from './arenaFloorPropsLayer';
import { drawCityHubWorld } from './cityHubLayer';
import { drawClassPlayerOverlays, drawEnemyClassStatuses } from './classSkillsLayer';
import { drawClassSkillZones } from './tradeToolsLayer';
import { drawParticles, drawProjectiles } from './combatFeedbackLayer';
import { drawFloatingTexts } from './floatingTextLayer';
import { getAmmoReadout } from '../../systems/ammo';
import { isRoomPacified } from '../../systems/corpseRising';
import { drawRadioDial } from './radioDialLayer';
import { drawHeroGauge, type HeroGaugeState, stepHeroGauge } from './heroGaugeLayer';
import { getHudMode, getScreenTextOwner } from '../../systems/screenClarity';
import {
  drawCombatPhysicsAirborne,
  drawCombatPhysicsGrounded,
  stepCombatPhysicsDebris,
  type CombatPhysicsDebrisState,
} from './combatPhysicsDebrisLayer';
import type { CombatCameraChoreographyState, CombatCameraView } from '../combatCameraChoreography';
import {
  drawBossSpectacleBanner,
  drawBossSpectacleEmissives,
  stepBossSpectacleAndCombo,
  type BossSpectacleAndComboState,
} from './bossSpectacleAndComboFeedback';
import {
  drawBeamFlashes,
  drawShockwaves,
  drawSlashes,
  drawStatusZones,
  drawTrackingBeam,
} from './combatFieldLayer';
import { renderCoopAndBossLayer, type CoopAndBossVisualState } from './coopAndBossLayer';
import { drawRouteDoorsAndTooltips, drawSecretWallAndDust } from './doorsAndSecretsLayer';
import { drawAmbientMotes, drawDashGhosts, drawMuzzleFlashes, drawReticle } from './effectsOverlayLayer';
import { drawTurretPods, drawWeaponChargeIndicator } from './exoticProjectilesLayer';
import { drawFactionWorldOverlays } from './factionWorldLayer';
import {
  buildDynamicLightsSnapshot,
  drawAtmosphericVignette,
  drawLowHpPeripheralPulse,
  drawSceneLighting,
  type PooledDynamicLightBuffer,
} from './lightingLayer';
import {
  drawDirectionalCastShadows,
  drawDramaticLightingPass,
  drawFloorLightSpill,
  type DramaticLightingPassParams,
  type DramaticLightmapState,
} from './dramaticLightingLayer';
import {
  drawLivingFloorOverhead,
  drawLivingFloorSurfaces,
  stepLivingFloorDynamics,
  type LivingFloorSurfacesState,
} from './livingFloorSurfacesLayer';
import { drawOffscreenIndicators } from './offscreenIndicatorsLayer';
import { drawChainArcs, drawOrbitalOrbs } from './relicEffectsLayer';
import {
  drawSubBiomeAmbientWash,
  drawSubBiomeFadeBanner,
  stepSubBiomeAmbience,
  type SubBiomeAmbienceState,
  type SubBiomeBannerTracker,
} from './subBiomeBanner';
import {
  drawDeployableNetworkTethers,
  drawEmptyChaliceCue,
  drawPeakMomentEdgeFlare,
  drawPeakMomentWorldVfx,
  type PeakVisualBurstState,
} from './synergyPeakLayer';
import {
  buildSystemicWorldVisualState,
  drawSystemicWorldLayer,
  type SystemicWorldVisualState,
} from './systemicWorldLayer';
import { drawEchoNamesLayer } from './echoNamesLayer';
import {
  drawUnifiedEnemyOverlays,
  drawUnifiedTelegraphsEmissive,
  drawUnifiedTelegraphsGround,
} from './unifiedTelegraphLayer';
import { buildWorldRegionVisualState, drawWorldRegionSector } from './worldRegionLayer';
import {
  buildCrucibleEndgameVisualState,
  drawCrucibleEndgameLayer,
  type CrucibleEndgameVisualState,
} from './crucibleEndgameLayer';
import {
  buildVoltaicTerrainVisualState,
  drawVoltaicTerrainLayer,
  type VoltaicTerrainVisualState,
} from './voltaicTerrainLayer';
import { drawRoomWords } from './roomWordsLayer';
import { drawCorrosiveRain, drawRainFloor } from './corrosiveRainLayer';
import { drawStoryMarkers } from './storyMarkerLayer';

export interface CanvasWorldPassMutableState {
  pulseClock: number;
  dpr: number;
  viewportWidth: number;
  viewportHeight: number;
  lowQualityLighting: boolean;
  deferredLightingActive: boolean;
  externalDegradeTier: number | null;
  localHitstopSec: number;
  hitstopTargetId: number | null;
  parryPulseSec: number;
  peakBurst: (PeakVisualBurstState & { fantasyId: PeakMomentVisualEvent['fantasyId']; durationSec: number }) | null;
  dynamicLightPool: PooledDynamicLightBuffer;
  dramaticLightmap: DramaticLightmapState;
  livingFloorState: LivingFloorSurfacesState;
  combatPhysicsState: CombatPhysicsDebrisState;
  cameraChoreography: CombatCameraChoreographyState;
  bossSpectacle: BossSpectacleAndComboState;
  heroGauge: HeroGaugeState;
  cameraView: CombatCameraView | null;
  activeDeployableLinks: DeployableNetworkLinkState[];
  enemyVisualState: EnemyEncounterVisualSnapshot;
  worldRegionVisualState: WorldRegionVisualState | null;
  factionWorldVisualState: FactionWorldVisualState | null;
  coopAndBossVisualState: CoopAndBossVisualState;
  systemicWorldVisualState: SystemicWorldVisualState;
  subBiomeTracker: SubBiomeBannerTracker;
  subBiomeAmbienceState: SubBiomeAmbienceState | null;
  crucibleEndgameVisualState: CrucibleEndgameVisualState | null;
  atmosphereSnapshot: AtmosphereAndCameraSnapshot | null;
  voltaicTerrainVisualState: VoltaicTerrainVisualState | null;
  lastCameraFeedback: CameraFeedbackState;
}

export function renderHubWorldPass(
  ctx: CanvasRenderingContext2D,
  state: CanvasWorldPassMutableState,
  world: World,
  camera: Camera,
  theme: AestheticTheme,
  pointer: PointerState,
  alpha: number,
): void {
  state.factionWorldVisualState = buildFactionWorldVisualState(world);
  state.worldRegionVisualState = null;
  state.subBiomeAmbienceState = null;
  state.crucibleEndgameVisualState = buildCrucibleEndgameVisualState(world);
  state.voltaicTerrainVisualState = null;
  state.subBiomeTracker.lastSectorKey = null;
  state.subBiomeTracker.bannerRemainingSec = 0;

  drawCityHubWorld(ctx, world, state.pulseClock, alpha);
  drawFactionWorldOverlays(ctx, state.factionWorldVisualState, true, state.pulseClock, world.room.width, world.room.height);
  const hubState = getCityHubState(world);
  if (hubState) collectHubDynamicLightsPooled(hubState, state.pulseClock, state.dynamicLightPool);
  const hubLightsSnap = buildDynamicLightsSnapshot(state.dynamicLightPool, state.lowQualityLighting);
  drawDramaticLightingPass(ctx, state.dramaticLightmap, {
    world,
    camera,
    pointer,
    viewportWidth: state.viewportWidth,
    viewportHeight: state.viewportHeight,
    dpr: state.dpr,
    alpha,
    pulseClock: state.pulseClock,
    lowQuality: state.lowQualityLighting,
    lightsSnapshot: hubLightsSnap,
    isHub: true,
    deferredLightingActive: state.deferredLightingActive,
  });
  drawShockwaves(ctx, world);
  drawDashGhosts(ctx, world);
  drawClassPlayerOverlays(ctx, world, alpha, state.pulseClock);
  drawWeaponChargeIndicator(ctx, world, alpha);
  drawMuzzleFlashes(ctx, world);
  drawSlashes(ctx, world);
  drawBeamFlashes(ctx, world);
  drawProjectiles(ctx, world, alpha, state.pulseClock);
  drawParticles(ctx, world);
  drawAmbientMotes(ctx, world, theme);
  drawFloatingTexts(ctx, world, state);
  ctx.restore();
  if (pointer.inside) drawReticle(ctx, world, pointer, theme);
  ctx.restore();
}

export function renderGameplayWorldPass(
  ctx: CanvasRenderingContext2D,
  state: CanvasWorldPassMutableState,
  world: World,
  camera: Camera,
  pointer: PointerState,
  phase: GamePhase,
  palette: BiomePalette,
  theme: AestheticTheme,
  alpha: number,
  realDt: number,
): void {
  // 1. Cached offscreen 2.5D biome architecture OR LDtk semi-open WorldRegion sector
  if (world.runtime.worldRegion) {
    state.factionWorldVisualState = buildFactionWorldVisualState(world);
    state.subBiomeAmbienceState = stepSubBiomeAmbience(state.subBiomeTracker, world, realDt);
    drawWorldRegionSector(ctx, world, palette, state.pulseClock);
    drawRainFloor(ctx, world, camera.getVisibleWorldBounds(state.viewportWidth, state.viewportHeight), state.pulseClock);
    if (!isStageFreezing(world)) drawStoryMarkers(ctx, world, state.pulseClock);
    drawSubBiomeAmbientWash(ctx, state.subBiomeAmbienceState, world.room.width, world.room.height, state.pulseClock);
    drawFactionWorldOverlays(ctx, state.factionWorldVisualState, false, state.pulseClock, world.room.width, world.room.height);
    state.worldRegionVisualState = buildWorldRegionVisualState(world);
  } else {
    state.factionWorldVisualState = buildFactionWorldVisualState(world);
    state.worldRegionVisualState = null;
    state.subBiomeAmbienceState = stepSubBiomeAmbience(state.subBiomeTracker, world, realDt);
    drawBakedRoomArchitecture(ctx, world.room, theme, getWorldRubbleVersion(world), state.deferredLightingActive);
    drawBiomeAnimatedRoomDetails(ctx, world.room, palette, state.pulseClock);
  }
  drawFloorDecals(ctx, world, state.pulseClock);
  drawBiomeTraps(ctx, world, state.pulseClock);
  if (!world.runtime.worldRegion) drawArenaFloorProps(ctx, world, state.pulseClock);

  // 2. Run Fantasy & Catalyst area/tether/nova/Peak VFX — strictly BELOW enemy telegraphs & enemy projectiles
  state.activeDeployableLinks = collectDeployableNetworkLinks(world);
  state.systemicWorldVisualState = buildSystemicWorldVisualState(world);
  drawSystemicWorldLayer(ctx, state.systemicWorldVisualState, state.pulseClock);
  state.coopAndBossVisualState = renderCoopAndBossLayer(ctx, world, state.pulseClock);
  state.crucibleEndgameVisualState = buildCrucibleEndgameVisualState(world);
  drawCrucibleEndgameLayer(ctx, state.crucibleEndgameVisualState, state.pulseClock, world.room.width, world.room.height);
  state.voltaicTerrainVisualState = buildVoltaicTerrainVisualState(world);
  drawVoltaicTerrainLayer(ctx, state.voltaicTerrainVisualState, state.pulseClock);
  drawStatusZones(ctx, world, state.pulseClock);
  drawClassSkillZones(ctx, world, state.pulseClock);
  const isMobileViewport =
    state.viewportWidth <= 820 ||
    (state.viewportWidth > state.viewportHeight && state.viewportHeight <= 500 && state.viewportWidth <= 1024);
  const viewBounds = camera.getVisibleWorldBounds(state.viewportWidth, state.viewportHeight);
  const localHero = world.getLocalPlayer();
  const cosmeticStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
  const atmo = stepAtmosphereRuntime(world, realDt, {
    sectorId: state.subBiomeAmbienceState?.sectorId ?? world.runtime.worldRegion?.activeSectorId ?? null,
    subBiomeId: state.subBiomeAmbienceState?.subBiomeId ?? null,
    isCorrupted: Boolean(state.crucibleEndgameVisualState?.corruptedSectorActive),
    riftPressure: state.crucibleEndgameVisualState?.riftPressure ?? world.runtime.crucible?.riftPressure ?? 0,
    isMobile: isMobileViewport,
    lowQuality: state.lowQualityLighting,
    viewLeft: viewBounds.left,
    viewTop: viewBounds.top,
    viewWidth: viewBounds.right - viewBounds.left,
    viewHeight: viewBounds.bottom - viewBounds.top,
    thermalPullActive: (localHero.triggerHeat ?? 0) >= 0.7 || hasActiveCrucibleMutator(world, 'thermal_pressure'),
  });
  if (state.externalDegradeTier !== null) {
    syncFrameBudgetDegradeTier(atmo.budgetGuard, state.externalDegradeTier, realDt * 1000);
  } else {
    stepFrameBudgetGuard(atmo.budgetGuard, realDt * 1000, realDt);
  }

  // Amarra has its own sky (`amarraSky.ts`): no sunbeams through its rain and its nights.
  if (!state.lowQualityLighting && !getCityHubState(world)) drawBiomeVolumetricLightShafts(ctx, world, state.pulseClock);
  drawSceneLighting(ctx, world, palette, state.pulseClock, {
    lowQuality: state.lowQualityLighting,
    pool: state.dynamicLightPool,
    peakColor: state.peakBurst && state.peakBurst.flashSec > 0 ? state.peakBurst.color : null,
    cameraX: camera.x,
    cameraY: camera.y,
  });
  const lightsSnap = buildDynamicLightsSnapshot(state.dynamicLightPool, state.lowQualityLighting);
  if (!world.runtime.worldRegion) {
    stepLivingFloorDynamics(state.livingFloorState, world, realDt);
    drawLivingFloorSurfaces(ctx, state.livingFloorState, world, lightsSnap, state.pulseClock, state.lowQualityLighting);
  }
  stepCombatPhysicsDebris(state.combatPhysicsState, world, lightsSnap, realDt, state.lowQualityLighting);
  stepBossSpectacleAndCombo(state.bossSpectacle, world, realDt);
  drawCombatPhysicsGrounded(ctx, state.combatPhysicsState, world, lightsSnap, state.pulseClock);
  drawGroundedContactShadows(ctx, world, lightsSnap, atmo, alpha);
  drawDirectionalCastShadows(ctx, world, lightsSnap, atmo, alpha, state.lowQualityLighting);
  drawSystemicWeatherLayer(ctx, atmo, world, state.pulseClock);
  drawCorrosiveRain(ctx, world, viewBounds, state.pulseClock, {
    reduceMotion: atmo.reduceMotion, isLight: isMobileViewport || state.lowQualityLighting || atmo.budgetGuard.degradeTier > 0,
  });
  drawDeployableNetworkTethers(ctx, world, state.activeDeployableLinks, alpha, state.pulseClock);
  drawShockwaves(ctx, world);
  drawPeakMomentWorldVfx(ctx, world, alpha, state.pulseClock);

  // 2b. Sub-biome color grading + <= 2 HP soft crimson peripheral pulse strictly BELOW T1/T2/T3 telegraphs
  ctx.save();
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  drawSubBiomeColorGrading(ctx, atmo, state.viewportWidth, state.viewportHeight);
  const lowHpPulse = drawLowHpPeripheralPulse(ctx, world, state.viewportWidth, state.viewportHeight, state.pulseClock);
  ctx.restore();

  // 3. Doorways, secrets & grounded combat trails underneath Y-sorted actors
  drawSecretWallAndDust(ctx, world, state.pulseClock);
  drawRouteDoorsAndTooltips(ctx, world, state.pulseClock);
  drawTrackingBeam(ctx, world);
  drawDashGhosts(ctx, world);
  drawTurretPods(ctx, world);

  // 3b. Diegetic Telegraph Pass A (Ground Halo — alpha <= 0.14) strictly BELOW Y-sorted hero & enemies
  state.enemyVisualState = collectEnemyEncounterVisualState(world);
  drawUnifiedTelegraphsGround(ctx, world, state.enemyVisualState);

  // 3c. Light cone and coloured pools on the floor: strictly BELOW the actors, so no lamp washes them out
  const lighting: DramaticLightingPassParams = {
    world,
    camera,
    pointer,
    viewportWidth: state.viewportWidth,
    viewportHeight: state.viewportHeight,
    dpr: state.dpr,
    alpha,
    pulseClock: state.pulseClock,
    lowQuality: state.lowQualityLighting,
    lightsSnapshot: lightsSnap,
    corruptionClarityTimer: atmo.corruptionClarityTimer,
    degradeTier: atmo.budgetGuard.degradeTier,
    deferredLightingActive: state.deferredLightingActive,
    cameraView: state.cameraView,
  };
  drawFloorLightSpill(ctx, lighting);

  // 4. True 2.5D Y-sorted world queue
  drawYSortedWorld(
    ctx,
    world,
    palette,
    theme,
    alpha,
    state.pulseClock,
    state.localHitstopSec > 0 ? { active: true, targetEntityId: state.hitstopTargetId } : undefined,
  );
  drawOccludedActorSilhouettes(ctx, world, alpha);
  if (!world.runtime.worldRegion) {
    drawLivingFloorOverhead(ctx, state.livingFloorState, world, state.pulseClock, state.lowQualityLighting);
  }
  drawCombatPhysicsAirborne(ctx, state.combatPhysicsState, world);

  // 5. Dramatic carved darkness lightmap + aim-aligned tactical cone (the coloured light spill is already on the floor, under the actors)
  // Strictly AFTER Y-sorted world geometry and strictly BEFORE emissive telegraphs, projectiles, flashes & reticle.
  drawDramaticLightingPass(ctx, state.dramaticLightmap, lighting);

  if (phase === 'playing') drawRoomWords(ctx, world);

  // 6. Diegetic Telegraph Pass B (Crisp Emissive Sightlines & Rims) strictly ABOVE darkness mask & <=2 HP pulse
  drawUnifiedTelegraphsEmissive(ctx, world, state.enemyVisualState);
  drawEchoNamesLayer(ctx, world, alpha, state.pulseClock);

  // 7. High-contrast combat overlays & two-pass projectiles (enemy projectiles strictly on top)
  drawUnifiedEnemyOverlays(ctx, world, state.enemyVisualState, state.pulseClock);
  drawEnemyClassStatuses(ctx, world, alpha, state.pulseClock);
  drawClassPlayerOverlays(ctx, world, alpha, state.pulseClock);
  drawWeaponChargeIndicator(ctx, world, alpha);
  drawEmptyChaliceCue(ctx, world, alpha, state.pulseClock);
  drawOrbitalOrbs(ctx, world, alpha, state.pulseClock);
  drawMuzzleFlashes(ctx, world);
  drawSlashes(ctx, world);
  drawBeamFlashes(ctx, world);
  drawChainArcs(ctx, world, state.pulseClock);
  drawBossSpectacleEmissives(
    ctx,
    state.bossSpectacle,
    world.room.biomeId,
    localHero.hp,
    state.deferredLightingActive ? 0.55 : 0.92,
  );
  drawParticles(ctx, world);
  drawBiomeAmbientParticles(ctx, world.room, state.pulseClock, state.viewportWidth);
  drawAmbientMotes(ctx, world, theme);
  // Projectiles go over every glow, spark and mote: nothing may hide a shot that is about to land
  drawProjectiles(ctx, world, alpha, state.pulseClock);
  const cleanHud = getHudMode() === 'clean';
  stepHeroGauge(state.heroGauge, localHero, realDt, getAmmoReadout(world, localHero, localHero.activeWeapon));
  const atHand = phase === 'playing' && !isStageFreezing(world);
  if (atHand) {
    drawHeroGauge(ctx, world, state.heroGauge, alpha, cleanHud);
    drawRadioDial(ctx, world, alpha);
  }
  drawFloatingTexts(ctx, world, state);

  ctx.restore();

  // Synergy rim flare renders strictly BELOW low-HP (<= 2 HP) & boss danger vignettes
  drawPeakMomentEdgeFlare(ctx, world, state.peakBurst, state.viewportWidth, state.viewportHeight, state.pulseClock);
  drawAtmosphericVignette(ctx, world, theme, state.viewportWidth, state.viewportHeight, state.pulseClock);
  // The clean HUD keeps the name of a new place for when nobody is fighting or talking, and drops the other banners
  const lineIsFree = !isStageFreezing(world) && (!cleanHud || (isRoomPacified(world) && getScreenTextOwner() === null));
  if (lineIsFree) drawSubBiomeFadeBanner(ctx, state.subBiomeAmbienceState, state.viewportWidth, state.viewportHeight);
  if (!cleanHud) drawBossSpectacleBanner(ctx, state.bossSpectacle, world.room.biomeId, state.viewportWidth, state.viewportHeight, atmo.reduceMotion);
  drawDirectionalWipeAndToasts(ctx, atmo, state.viewportWidth, state.viewportHeight, !cleanHud);
  atmo.budgetGuard.lastCosmeticMs = typeof performance !== 'undefined' ? +(performance.now() - cosmeticStartMs).toFixed(3) : 0;
  state.atmosphereSnapshot = buildAtmosphereAndCameraSnapshot(atmo, camera.zoom);

  state.lastCameraFeedback = {
    shakeX: camera.shakeX,
    shakeY: camera.shakeY,
    kickX: camera.kickOffsetX,
    kickY: camera.kickOffsetY,
    trauma: camera.trauma,
    localHitstopSec: state.localHitstopSec,
    hitstopTargetId: state.hitstopTargetId,
    parryPulseSec: state.parryPulseSec,
    lowHpPulse,
  };

  if (atHand) {
    drawOffscreenIndicators(ctx, world, camera, state.viewportWidth, state.viewportHeight, state.pulseClock);
  }
  if (atHand && pointer.inside) {
    drawReticle(ctx, world, pointer, theme);
  }
  ctx.restore();
}
