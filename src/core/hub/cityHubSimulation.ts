/**
 * Deterministic City-Hub Simulation (1-4 Players, Agile Movement, 5 Interactive Stations,
 * Co-op Expedition Portal Ready Voting, and Clean Hub <-> Expedition Transitions).
 * Re-exports Training Dummy simulation from `trainingDummySim.ts`.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import {
  DEFAULT_CAMPAIGN_ACT_ID,
  getCampaignActById,
  type CampaignActId,
  type CampaignRouteStyleId,
} from '../../data/campaignActs';
import { INCURSION_PROFILE_MAP, type IncursionProfileId } from '../../data/incursionProfiles';
import type { PlayerInputSource } from '../../engine/InputManager';
import { keepHubReserveStocked } from '../../systems/ammo';
import { isLocalCoop } from '../../systems/localCoop';
import { hasReyesFallen } from '../../systems/reyesSystem';
import { updateMovementSystem } from '../../systems/MovementSystem';
import { updateWeaponSystem } from '../../systems/WeaponSystem';
import { applyEquipmentStartingLoadout } from '../../systems/rpg/equipmentCombatHooks';
import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import {
  beginWorldCampaignExpedition,
  ensureCampaignProfile,
  getWorldCampaignContext,
  setWorldHubMode,
} from '../rpg/campaignAndContracts';
import { syncRpgBonusesToPlayer } from '../rpg/rpgCharacter';
import { applyClassStartingLoadout } from '../rpg/rpgClasses';
import { getCachedRpgProfile } from '../rpg/rpgPersistence';
import { profileOf } from '../rpg/squadLoadout';
import { getNarrativeMemory } from '../save/worldSaveStore';
import type { PlayerEntity, RoomLayout } from '../types';
import type { World } from '../World';
import { resolveCircleVsRect } from '../world/worldGeometry';
import { clearTransientRoomState, initAmbientMotes } from '../world/worldRoomLifecycle';
import { beginStageExpedition } from '../expedition/stageRoomPersistence';
import { createHubVisitor, hitHubVisitor, isOnHubVisitor, updateHubVisitor } from './hubVisitor';
import { evaluateAmarraLivingSpots, getAmarraLivingHooks } from './amarraLivingStations';
import {
  CITY_HUB_DIMS,
  CITY_HUB_STATION_MAP,
  CITY_HUB_STATIONS,
  clearCityHubState,
  createCityHubState,
  getCityHubState,
  REYES_NOTEBOOK_STATION,
  setCityHubState,
  syncCityHubFromProfile,
  type CityHubState,
  type HubStationDef,
  type HubStationId,
} from './cityHubState';
import {
  cycleHubDummyMode,
  strikeTrainingDummy,
  syncDummyBuildSummary,
  syncDummyEntityFromRuntime,
  tickTrainingDummyRuntime,
  type HubDummyHitResult,
} from './trainingDummySim';

export { CITY_HUB_DIMS, CITY_HUB_STATION_MAP, cycleHubDummyMode, strikeTrainingDummy, type HubDummyHitResult };

export const HUB_MOVE_SPEED_MULT = 1.28;
const COOP_PORTAL_COUNTDOWN_SEC = 2.5;

export interface HubStepOutcome {
  readonly launchExpedition: boolean;
  readonly actId: CampaignActId;
  readonly routeStyle: CampaignRouteStyleId;
}

function buildCityHubRoomLayout(hub: CityHubState, seed: string): RoomLayout {
  const act = getCampaignActById(hub.selectedActId);
  return {
    roomNumber: 0,
    floorNumber: 1,
    roomInStage: 1,
    roomsInCurrentStage: 1,
    biomeIndex: act.biomeIndex,
    biomeId: act.biomeId,
    resolvedAesthetic: 'plano',
    shape: 'octagonal',
    width: hub.width,
    height: hub.height,
    isBossRoom: false,
    isEliteRoom: false,
    isBonusRoom: true,
    mutator: 'none',
    entryDirection: 'south',
    wallBlocks: [],
    obstacles: [...hub.obstacles],
    playerSpawn: { ...hub.spawnPoint },
    enemySpawns: [],
    hazardSpawns: [],
    biomeTrapSpawns: [],
    floorDetails: [],
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: null,
    weaponDrop: null,
    exitGate: {
      direction: 'north',
      x: hub.width * 0.5 - 64,
      y: 0,
      width: 128,
      height: hub.wallThickness,
      unlocked: false,
    },
    routeDoors: [],
    secretWall: null,
    narrativeLandmark: null,
    riskSkulls: 0,
    encounterSynergyName: `AMARRA · ${seed}`,
  };
}

export function enterCityHubInWorld(world: World, seed?: string): CityHubState {
  if (seed && seed.trim().length > 0) {
    world.seed = seed.trim().toUpperCase().slice(0, 12);
  }
  world.rpgProfile = ensureCampaignProfile(getCachedRpgProfile());
  setWorldHubMode(world, true);
  world.runtime.worldRegion = null;
  world.runtime.squadAlly = null;
  clearTransientRoomState(world);

  const hub = setCityHubState(world, createCityHubState(world.rpgProfile));
  if (world.netRole !== 'client' && hasReyesFallen()) hub.notebook = REYES_NOTEBOOK_STATION;
  if (world.netRole !== 'client') getAmarraLivingHooks().onEnterAmarra?.(world);
  // Whose memory it is for a guest: `core/net/hostCampaign.ts`.
  const living = evaluateAmarraLivingSpots(getNarrativeMemory());
  hub.livingStations = living.livingStations;
  hub.bed7Active = living.bed7Active;
  if (world.netRole !== 'client') hub.visitor = createHubVisitor(hub.evolutionTier, getNarrativeMemory());
  hub.brunState = living.brunState;
  hub.activeRouteId = living.activeRouteId;
  world.room = buildCityHubRoomLayout(hub, world.seed);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.pickups = [];
  world.pet = null;
  world.roomClearAnnounced = true;
  world.doorVote = null;
  world.selectedRouteDoorId = null;

  world.initPlayers();
  for (const p of world.players) {
    const own = profileOf(world, p);
    applyClassStartingLoadout(p, own);
    applyEquipmentStartingLoadout(p, own);
    syncRpgBonusesToPlayer(p, own);
    p.buildSnapshot = computeBuildCombatSnapshot(p, own);
    p.hp = p.maxHp;
    p.trailHp = p.maxHp;
    p.mana = p.maxMana;
    p.downed = false;
    p.reviveProgress = 0;
  }
  syncDummyEntityFromRuntime(hub);
  syncDummyBuildSummary(world, hub, world.getLocalPlayer());
  initAmbientMotes(world);
  return hub;
}

export function toggleHubPortalReady(world: World, slot: number): { launched: boolean; readyCount: number } {
  const hub = getCityHubState(world);
  if (!hub) return { launched: false, readyCount: 0 };
  // Alone or on one machine nobody is waited for: player 1 opens it and both go.
  if (world.players.length <= 1 || isLocalCoop(world)) {
    if (slot !== world.localSlot) return { launched: false, readyCount: 0 };
    hub.portal.readySlots = [slot];
    hub.portal.launching = true;
    hub.portal.countdownSec = 0;
    return { launched: true, readyCount: 1 };
  }
  const idx = hub.portal.readySlots.indexOf(slot);
  if (idx >= 0) {
    hub.portal.readySlots.splice(idx, 1);
    hub.portal.countdownSec = 0;
    hub.portal.launching = false;
  } else {
    hub.portal.readySlots.push(slot);
    if (hub.portal.readySlots.length >= world.players.length) {
      hub.portal.countdownSec = 0.35;
      hub.portal.launching = true;
    } else if (slot === world.localSlot && hub.portal.countdownSec <= 0) {
      // Tres goes, and the rest have a moment. A guest alone is ready and waits: the road is not theirs.
      hub.portal.countdownSec = COOP_PORTAL_COUNTDOWN_SEC;
    }
  }
  return { launched: false, readyCount: hub.portal.readySlots.length };
}

/** Whoever goes away is not ready any more, and nobody leaves on their word. */
export function forgetPortalReady(world: World, slot: number): void {
  const portal = getCityHubState(world)?.portal;
  if (!portal?.readySlots.includes(slot)) return;
  portal.readySlots = portal.readySlots.filter((s) => s !== slot);
  if (portal.readySlots.length === 0) Object.assign(portal, { countdownSec: 0, launching: false });
}

export function findNearestHubStation(
  x: number,
  y: number,
  notebook?: HubStationDef | null,
  livingStations?: readonly HubStationDef[],
): HubStationId | null {
  let bestId: HubStationId | null = null;
  let bestDist = Infinity;
  const candidates: HubStationDef[] = [...CITY_HUB_STATIONS];
  if (notebook) candidates.push(notebook);
  if (livingStations && livingStations.length > 0) candidates.push(...livingStations);
  for (const st of candidates) {
    const dist = Math.hypot(x - st.x, y - st.y);
    if (dist <= st.interactRadius && dist < bestDist) {
      bestDist = dist;
      bestId = st.id;
    }
  }
  return bestId;
}

/** The guest's machine also asks it, for the person in front of it. */
export function noteNearStation(hub: CityHubState, p: Pick<PlayerEntity, 'slot' | 'x' | 'y'>): boolean {
  const near = findNearestHubStation(p.x, p.y, hub.notebook, hub.livingStations);
  const changed = hub.nearStationBySlot[p.slot] !== near;
  hub.nearStationBySlot[p.slot] = near;
  return changed;
}

function clampPlayerInHub(player: PlayerEntity, hub: CityHubState): void {
  const minX = hub.wallThickness + player.radius;
  const maxX = hub.width - hub.wallThickness - player.radius;
  const minY = hub.wallThickness + player.radius;
  const maxY = hub.height - hub.wallThickness - player.radius;
  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(minY, Math.min(maxY, player.y));

  for (const ob of hub.obstacles) resolveCircleVsRect(player, ob);
  for (const st of hub.stations) {
    if (st.id === 'expedition_portal') continue;
    const dx = player.x - st.x;
    const dy = player.y - st.y;
    const dist = Math.hypot(dx, dy);
    const minDist = player.radius + st.radius;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : 1;
      player.x = st.x + nx * minDist;
      player.y = st.y + ny * minDist;
    }
  }
}

export function updateCityHubSimulation(
  world: World,
  inputsBySlot: ReadonlyMap<number, PlayerInputSource>,
  dt: number,
): HubStepOutcome {
  const hub = getCityHubState(world);
  if (!hub) {
    return { launchExpedition: false, actId: DEFAULT_CAMPAIGN_ACT_ID, routeStyle: 'balanced_vanguard' };
  }

  hub.clock += dt;
  syncCityHubFromProfile(hub, world.rpgProfile);

  for (const p of world.players) {
    const inp = inputsBySlot.get(p.slot);
    p.hp = p.maxHp;
    p.trailHp = p.maxHp;
    p.downed = false;
    p.mana = Math.min(p.maxMana, p.mana + 95 * dt);
    p.freezeTimer = 0;
    p.poisonTimer = 0;

    if (inp) {
      const savedSpeed = p.stats.moveSpeed;
      p.stats.moveSpeed = Math.round(savedSpeed * HUB_MOVE_SPEED_MULT);
      const prevMeleeCd = p.meleeCooldownTimer;
      const prevAbilityCd = p.abilityCooldownTimer;
      const prevClassCd = p.classSkillCooldownTimer ?? 0;
      try {
        world.withPlayer(p, () => {
          updateMovementSystem(world, inp, dt);
          updateWeaponSystem(world, inp, dt, () => undefined);
          keepHubReserveStocked(world, p);
        });
      } finally {
        p.stats.moveSpeed = savedSpeed;
      }

      const distToDummy = Math.hypot(p.x - hub.dummy.x, p.y - hub.dummy.y);
      if (prevMeleeCd <= 0 && p.meleeCooldownTimer > 0 && distToDummy <= p.stats.meleeRange + hub.dummy.radius + 18) {
        strikeTrainingDummy(world, p, p.stats.meleeDamage, { knockX: hub.dummy.x - p.x, knockY: hub.dummy.y - p.y, allowCrit: true });
      }
      if (prevMeleeCd <= 0 && p.meleeCooldownTimer > 0 && isOnHubVisitor(hub, p.x, p.y, p.stats.meleeRange)) hitHubVisitor(world, hub, p.stats.meleeDamage);
      if (prevAbilityCd <= 0 && p.abilityCooldownTimer > 0 && distToDummy <= 185 + hub.dummy.radius) {
        strikeTrainingDummy(world, p, Math.round(p.stats.meleeDamage * 1.35), { allowCrit: true, statusHint: 'shock' });
      }
      if (prevClassCd <= 0 && (p.classSkillCooldownTimer ?? 0) > 0 && distToDummy <= 260) {
        strikeTrainingDummy(world, p, Math.max(36, Math.round(p.stats.meleeDamage * 1.45)), { allowCrit: true, statusHint: 'burn' });
      }
    }
    clampPlayerInHub(p, hub);
    noteNearStation(hub, p);
  }

  const d = hub.dummy;
  world.projectiles.forEachActive((proj) => {
    proj.prevX = proj.x;
    proj.prevY = proj.y;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (
      proj.life <= 0 ||
      proj.x < hub.wallThickness ||
      proj.x > hub.width - hub.wallThickness ||
      proj.y < hub.wallThickness ||
      proj.y > hub.height - hub.wallThickness
    ) {
      world.projectiles.release(proj);
      return;
    }
    if (proj.owner === 'player' && isOnHubVisitor(hub, proj.x, proj.y, proj.radius)) {
      hitHubVisitor(world, hub, proj.damage);
      world.projectiles.release(proj);
      return;
    }
    if (proj.owner === 'player' && Math.hypot(proj.x - d.x, proj.y - d.y) <= proj.radius + d.radius) {
      const statusHint =
        proj.kind === 'flame'
          ? 'burn'
          : proj.kind === 'acid_flask'
            ? 'poison'
            : proj.kind === 'cryo_arrow'
              ? 'cryo'
              : proj.kind === 'plasma' || proj.kind === 'stinger'
                ? 'shock'
                : undefined;
      strikeTrainingDummy(world, world.getPlayerBySlot(proj.ownerSlot ?? world.localSlot) ?? world.getLocalPlayer(), proj.damage, { knockX: proj.vx, knockY: proj.vy, allowCrit: true, statusHint });
      world.projectiles.release(proj);
    }
  });

  tickTrainingDummyRuntime(hub, dt);
  updateHubVisitor(world, hub, dt);

  let launchExpedition = false;
  if (hub.portal.launching && (world.players.length <= 1 || isLocalCoop(world))) {
    launchExpedition = true;
  } else if (hub.portal.countdownSec > 0) {
    hub.portal.countdownSec = Math.max(0, hub.portal.countdownSec - dt);
    if (hub.portal.countdownSec <= 0 && hub.portal.readySlots.length > 0) launchExpedition = true;
  }

  world.updateVisualPools(dt);
  return { launchExpedition, actId: hub.selectedActId, routeStyle: hub.selectedRouteStyle };
}

export function launchExpeditionFromCityHub(
  world: World,
  actIdOverride?: CampaignActId,
  seedOverride?: string,
  incursionProfile?: IncursionProfileId | null,
): { actId: CampaignActId; startingRoom: number; biomeIndex: number; incursionProfile: IncursionProfileId | null } {
  const hub = getCityHubState(world);
  const profile = ensureCampaignProfile(world.rpgProfile);
  const prevCtx = getWorldCampaignContext(world);
  const actId =
    actIdOverride ??
    hub?.selectedActId ??
    (prevCtx.inCampaignExpedition ? prevCtx.actId : profile.campaignState!.selectedActId);
  const routeStyle =
    hub?.selectedRouteStyle ??
    (prevCtx.inCampaignExpedition
      ? prevCtx.routeStyle
      : (profile.campaignState!.selectedRouteStyle as CampaignRouteStyleId));
  const act = getCampaignActById(actId);
  const startingRoom = (act.startingStage - 1) * 5 + 1;
  const preservedRiskPact = world.runtime.decisions?.activeRiskPact ?? null;
  const profileDef = incursionProfile ? INCURSION_PROFILE_MAP[incursionProfile] : null;
  const resolvedBiomeIndex = profileDef ? profileDef.biomeIndex : act.biomeIndex;

  clearCityHubState(world);
  beginWorldCampaignExpedition(world, act.id, routeStyle);
  world.route.biomeOverrideIndex = resolvedBiomeIndex;
  world.resetRun(seedOverride ?? world.seed, false, startingRoom, false, undefined, false);
  world.route.biomeOverrideIndex = resolvedBiomeIndex;
  world.runtime.activeIncursionProfile = incursionProfile ?? null;
  if (preservedRiskPact) world.runtime.decisions.activeRiskPact = { ...preservedRiskPact };
  beginStageExpedition(world, act.id, 1, resolvedBiomeIndex);
  return { actId: act.id, startingRoom, biomeIndex: resolvedBiomeIndex, incursionProfile: incursionProfile ?? null };
}
