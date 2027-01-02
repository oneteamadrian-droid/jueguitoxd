/**
 * Semi-Open WorldRegion Runtime:
 * - Sector entry & seamless co-op SectorGate transitions (100% instant, >= 50% 3.0s countdown)
 * - Permanent metroidvania ShortcutSwitch unlocks (`unlocksGateKey` -> `unlockedShortcuts[]`)
 * - Fights that start on entering the room and hold its doors (`regionRoomFight.ts`), and their clear rewards
 * - InteractableNode bridge (`expedition_portal`, `camp_forge`, `shrine`, `npc_hub`, `reactive_event`)
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { PlayerEntity, RoomLayout, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { clearCityHubState } from '../core/hub/cityHubState';
import { setWorldHubMode } from '../core/rpg/campaignAndContracts';
import {
  findWaypointForAnchor,
  getCachedWorldSaveV2,
  hydrateWorldRegionFromWorldSave,
  syncWorldSaveFromLiveWorld,
  tryReclaimRecoveryEcho,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import { clearTransientRoomState, initAmbientMotes } from '../core/world/worldRoomLifecycle';
import { CRUCIBLE_REGION_1_ID, getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { getRegionRegistryEntry, isRegionUnlocked } from '../core/worldRegion/regionRegistry';
import {
  COOP_SECTOR_GATE_COUNTDOWN_SEC,
  type SectorGateEntityIR,
  type WorldRegionIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import type { IncursionProfileId } from '../data/incursionProfiles';
import { REGION_YARDS } from '../data/regionYards';
import { initWorldTacticalProps } from '../core/world/tacticalRoomProps';
import { pullWagonLever, stepRegionWagon } from './regionWagon';
import { pullRoomMachine, tickRoomMachine } from './roomMachines';
import { isOrbOrRestHealingBlocked } from './decisionNodeEffects';
import { decayDecisionsOnStageOrSectorAdvance, tickWagerAltar } from './decisionNodeRuntime';
import { buildFactionWorldVisualState, tickFactionWorldRuntime } from './factionWorldState';
import { hydrateCorruptedSectorOnEntry, tickCorruptedSectorRuntime } from './corruptedSectors';
import { applyShatteredHorizonCoverReduction, tickCrucibleRuntime } from './crucibleRuntime';
import { resetPlayerCombatCommitment } from './weapons/combatCommitmentAndParry';
import { isRoomPacified } from './corpseRising';
import { findWalkableSectorPosition } from './worldRegionCollision';
import {
  hasPendingRegionEncounterWaves,
  resolveRegionEncounterCleared,
  tickWorldRegionEncounterWaves,
  triggerRegionEncounterZone,
} from './worldRegionEncounters';
import { areRegionDoorsHeld, findPendingRoomFight, NEXT_ROOM_FIGHT_DELAY_SEC, pickZoneToStart, returnStrayEnemies } from './regionRoomFight';
import { holdCentinelaThreshold, isCentinelaClosurePending, isInertBastionNode } from './bastionCentinelaZone';
import { ORDER_9_NODE_ID } from '../data/act1CentinelaData';
import {
  hydrateBastionSectorIntoWorld,
  initBastionRegionSession,
  tickBastionSectorRuntime,
} from './bastionStoryBridge';
import { BASTION_REGION_ID } from './frontStateSystem';
import { inferSectorGateEdge, type CardinalEdge } from './atmosphereAndCamera';
import { activateRegionLayout } from './regionVariation';
import { tickEnding } from './endings/endingRunner';
import { isEndingOn } from './endings/endingState';
import { hasRegionMark, openDoorMark } from '../core/worldRegion/regionMarks';
import { isBrineRunning, tickBrineFlight } from './brineFlight';
import { enterRoomWithCompanions } from './companions';
import { tickCorrosiveRain } from './corrosiveRain';
import { tickDescent } from './descent';
import { tickFurnace } from './furnace';
import { tickFurnaceQueue } from './furnaceQueue';
import { closeLine } from './lineSoldiers';
import { doorOpeners, isLocalCoop, LOCAL_GATE_PULL_SEC } from './localCoop';
import { tickSahriDebt } from './sahriDebt';
import { tickDeposito } from './depositoBattle';
import { ensureFallenEchoRunState } from './fallenEchoSystem';
import { tickFalseVoice } from './falseVoice';
import { tickAnhelStand } from './anhelStand';
import { tickFollower } from './follower';
import { tickRadioVoices } from './radioVoices';
import { dressClimaxRoom, escapeFlight, findEntryGate, isClimaxPending, isFlightOn, tickRoomClimax } from './roomClimax';
import { resetSectorVoltaicTransientState } from './voltaicTerrainSystem';

export interface ActiveWorldRegionContext {
  readonly region: WorldRegionIR;
  readonly sector: WorldSectorIR;
  readonly state: WorldRegionRuntimeState;
}

export interface WorldRegionStepResult {
  readonly active: boolean;
  readonly transitionedToSectorId: string | null;
  readonly transitionedGateEdge?: CardinalEdge | null;
  readonly encounterTriggeredZoneId: string | null;
  readonly encounterClearedZoneId: string | null;
  readonly checkpointNeeded: boolean;
}

export type WorldRegionInteractResult =
  | { readonly kind: 'none' }
  | { readonly kind: 'shortcut_unlocked'; readonly shortcutId: string; readonly gateKey: string; readonly checkpointNeeded: true }
  | { readonly kind: 'wagon_lever'; readonly x: number }
  | { readonly kind: 'room_machine' }
  | { readonly kind: 'launch_expedition'; readonly nodeId: string; readonly incursionProfile?: IncursionProfileId }
  | { readonly kind: 'return_hub'; readonly nodeId: string }
  | { readonly kind: 'faction_field_npc'; readonly nodeId: string }
  | { readonly kind: 'decision_shrine'; readonly nodeId: string }
  | { readonly kind: 'reactive_event'; readonly nodeId: string }
  | { readonly kind: 'order9_plaque'; readonly nodeId: string }
  | { readonly kind: 'shrine_claimed'; readonly nodeId: string; readonly checkpointNeeded: true }
  | { readonly kind: 'camp_forge'; readonly nodeId: string }
  | { readonly kind: 'waypoint'; readonly waypointId: string; readonly nodeId: string }
  | { readonly kind: 'enter_region'; readonly regionId: string; readonly nodeId: string };

export function getActiveWorldRegion(world: World): ActiveWorldRegionContext | null {
  const state = world.runtime.worldRegion;
  if (!state) return null;
  const region = getWorldRegionById(state.regionId);
  const sector = region?.sectorById[state.activeSectorId];
  return region && sector ? { region, sector, state } : null;
}

export function isRegionGateUnlocked(state: WorldRegionRuntimeState, lockKey?: string): boolean {
  return !lockKey || state.unlockedShortcuts.includes(lockKey) || hasRegionMark(state, openDoorMark(lockKey));
}

function resolveSpawnPoint(sector: WorldSectorIR, spawnId?: string): { spawnId: string; x: number; y: number } {
  const sp = (spawnId ? sector.spawns.find((s) => s.spawnId === spawnId) : undefined) ?? sector.spawns[0];
  return { spawnId: sp.spawnId, x: sp.x, y: sp.y };
}

export function buildSectorRoomLayout(
  region: WorldRegionIR,
  sector: WorldSectorIR,
  spawn: Vec2,
  enemySpawns: Vec2[] = [],
): RoomLayout {
  return {
    roomNumber: 1,
    floorNumber: sector.biomeIndex + 1,
    roomInStage: 1,
    roomsInCurrentStage: 5,
    biomeIndex: sector.biomeIndex,
    biomeId: sector.biomeId,
    resolvedAesthetic: 'plano',
    shape: 'gallery',
    width: sector.widthPx,
    height: sector.heightPx,
    isBossRoom: false,
    isEliteRoom: false,
    isBonusRoom: false,
    mutator: 'none',
    entryDirection: 'south',
    wallBlocks: [],
    obstacles: [],
    playerSpawn: { x: spawn.x, y: spawn.y },
    enemySpawns,
    hazardSpawns: [],
    biomeTrapSpawns: [],
    floorDetails: [],
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: null,
    weaponDrop: null,
    exitGate: { direction: 'north', x: 0, y: 0, width: 0, height: 0, unlocked: false },
    routeDoors: [],
    secretWall: null,
    narrativeLandmark: null,
    riskSkulls: sector.encounterZones.some((z) => z.isElite) ? 3 : sector.encounterZones.length > 0 ? 2 : 0,
    encounterSynergyName: `${region.title} · ${sector.name}`,
  };
}

function hydrateSectorIntoWorld(
  world: World,
  region: WorldRegionIR,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  spawnId?: string,
): void {
  const sp = resolveSpawnPoint(sector, spawnId);
  state.activeSectorId = sector.id;
  state.activeSpawnId = sp.spawnId;
  state.activeEncounterZoneId = null;
  state.nextFightDelaySec = 0;
  state.gateTransition = null;
  state.triggeredZoneIds = state.triggeredZoneIds.filter((zid) => state.clearedZoneIds.includes(zid));

  clearTransientRoomState(world);
  closeLine(world);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.pickups = [];
  world.doorVote = null;
  world.selectedRouteDoorId = null;
  world.roomClearAnnounced = true;
  world.roomElapsedTime = 0;
  world.room = buildSectorRoomLayout(region, sector, { x: sp.x, y: sp.y });

  const count = Math.max(1, world.players.length);
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const off = world.getSpawnOffset(i, count);
    const safe = findWalkableSectorPosition(sector, state, sp.x + off.x, sp.y + off.y);
    p.x = safe.x; p.y = safe.y; p.prevX = safe.x; p.prevY = safe.y; p.vx = 0; p.vy = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.55);
    if (p.hp <= 0) {
      p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
      p.trailHp = p.hp; p.downed = false; p.reviveProgress = 0;
      resetPlayerCombatCommitment(p, world);
    }
  }
  initAmbientMotes(world);
  initWorldTacticalProps(world);
  spawnYardBarrels(world, sector.id);
  resetSectorVoltaicTransientState(world);
  hydrateCorruptedSectorOnEntry(world, sector);
  applyShatteredHorizonCoverReduction(world);
  hydrateBastionSectorIntoWorld(world, region, sector, state);
  dressClimaxRoom(world, sector, state);
  bringEchoToFloor(sector, state);
  enterRoomWithCompanions(world);
}

/** What was dropped on dying may have a wall on top now that the room changed. */
function bringEchoToFloor(sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const save = getCachedWorldSaveV2();
  const echo = save.recoveryEcho;
  if (!echo || echo.sectorId !== sector.id || echo.regionId !== state.regionId) return;
  const floor = findWalkableSectorPosition(sector, state, echo.x, echo.y);
  if (floor.x === echo.x && floor.y === echo.y) return;
  updateCachedWorldSaveV2({ ...save, recoveryEcho: { ...echo, x: Math.round(floor.x), y: Math.round(floor.y) } });
}

/** Fuel drums of a painted yard. They come back each time somebody walks in. */
function spawnYardBarrels(world: World, sectorId: string): void {
  for (const b of REGION_YARDS[sectorId]?.barrels ?? []) {
    world.hazards.push({ id: world.allocId(), kind: 'explosive', x: b.x, y: b.y, radius: 19, hp: 18, maxHp: 18, hitFlashTimer: 0, detonated: false });
  }
}

/** Enters a semi-open LDtk WorldRegion from the City-Hub (or fresh run). */
export function enterWorldRegion(
  world: World,
  regionId: string = CRUCIBLE_REGION_1_ID,
  sectorId?: string,
  spawnId?: string,
  layoutSeed?: string,
): WorldRegionRuntimeState {
  if (layoutSeed) activateRegionLayout(regionId, layoutSeed);
  const region = getWorldRegionById(regionId);
  if (!region) throw new Error(`[worldRegionRuntime] Unknown world region "${regionId}".`);
  clearCityHubState(world);
  setWorldHubMode(world, false);
  world.runtime.stageGraph = null;
  world.runtime.roomStatesByNodeId = {};
  if (world.players.length === 0) world.initPlayers();

  const targetSector = (sectorId && region.sectorById[sectorId]) || region.sectorById[region.entrySectorId];
  const resolvedSpawn =
    spawnId ?? (targetSector.id === region.entrySectorId ? region.entrySpawnId : targetSector.spawns[0].spawnId);
  const state: WorldRegionRuntimeState = {
    regionId: region.regionId,
    ...(layoutSeed ? { layoutSeed } : {}),
    activeSectorId: targetSector.id,
    activeSpawnId: resolvedSpawn,
    brokenCoverBySector: {},
    crackedCoverBySector: {},
    openedSecretCellsBySector: {},
    secretWallHitsBySector: {},
    discoveredSecrets: [],
    clearedZoneIds: [],
    triggeredZoneIds: [],
    activeEncounterZoneId: null,
    unlockedShortcuts: [],
    usedInteractableIds: [],
    gateTransition: null,
  };
  world.runtime.worldRegion = state;
  if (world.netRole !== 'client') ensureFallenEchoRunState(world);
  hydrateWorldRegionFromWorldSave(world);
  initBastionRegionSession(world, region, state);
  hydrateSectorIntoWorld(world, region, targetSector, state, resolvedSpawn);
  return state;
}

/** Transitions cleanly to a connected sector while preserving shortcuts, cleared zones, and broken cover. */
export function transitionWorldRegionSector(world: World, targetSectorId: string, targetSpawnId: string): boolean {
  const ctx = getActiveWorldRegion(world);
  const nextSector = ctx?.region.sectorById[targetSectorId];
  if (!ctx || !nextSector) return false;
  if (ctx.state.regionId === BASTION_REGION_ID) {
    updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
  }
  if (ctx.state.activeSectorId !== targetSectorId) decayDecisionsOnStageOrSectorAdvance(world);
  hydrateSectorIntoWorld(world, ctx.region, nextSector, ctx.state, targetSpawnId);
  hydrateWorldRegionFromWorldSave(world);
  const local = world.getLocalPlayer();
  world.spawnFloatingText(local.x, local.y - 42, nextSector.name.toUpperCase(), '#38bdf8', 'callout', 1.15);
  return true;
}

export function rehydrateWorldRegionRoomFromSave(world: World): boolean {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return false;
  const sp = resolveSpawnPoint(ctx.sector, ctx.state.activeSpawnId);
  world.room = buildSectorRoomLayout(ctx.region, ctx.sector, { x: sp.x, y: sp.y });
  dressClimaxRoom(world, ctx.sector, ctx.state);
  return true;
}

function pointInRect(x: number, y: number, r: { x: number; y: number; width: number; height: number }, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.width + pad && y >= r.y - pad && y <= r.y + r.height + pad;
}

export function updateWorldRegionRuntime(world: World, dt: number): WorldRegionStepResult {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) {
    return { active: false, transitionedToSectorId: null, encounterTriggeredZoneId: null, encounterClearedZoneId: null, checkpointNeeded: false };
  }
  const { region, sector, state } = ctx;
  const alive = world.livingPlayers();
  for (let i = 0; i < alive.length; i++) tryReclaimRecoveryEcho(world, alive[i]);
  tickFactionWorldRuntime(world, dt);
  tickWagerAltar(world, dt);
  tickCrucibleRuntime(world, dt);
  tickCorruptedSectorRuntime(world, dt);
  tickBastionSectorRuntime(world, sector, state);
  tickWorldRegionEncounterWaves(world, sector, state, dt);
  stepRegionWagon(world, sector, state, dt);
  tickRoomMachine(world, dt);
  returnStrayEnemies(world, sector, state, dt);
  tickRoomClimax(world, sector, state, dt);
  tickFollower(world, sector, state, dt);
  tickRadioVoices(world, dt);
  tickCorrosiveRain(world, dt);
  tickBrineFlight(world, sector, state, dt);
  tickEnding(world, sector, state, dt);
  tickDescent(world, region, sector, state, dt);
  tickFurnace(world, dt);
  tickFurnaceQueue(world, sector, state, dt);
  tickSahriDebt(world, sector, state, dt);
  tickDeposito(world, sector, state, dt);
  tickFalseVoice(world, sector, state, dt);
  tickAnhelStand(world, sector, state, dt);
  holdCentinelaThreshold(world, state);
  let encounterTriggeredZoneId: string | null = null;
  let encounterClearedZoneId: string | null = null;
  let checkpointNeeded = false;

  if (
    state.activeEncounterZoneId &&
    ((!hasPendingRegionEncounterWaves(state) && !isClimaxPending(world, state) && isRoomPacified(world)) || isCentinelaClosurePending(world, state))
  ) {
    encounterClearedZoneId = resolveRegionEncounterCleared(world, sector, state, alive);
    checkpointNeeded = true;
    if (findPendingRoomFight(world, sector, state)) state.nextFightDelaySec = NEXT_ROOM_FIGHT_DELAY_SEC;
  }

  const zone = pickZoneToStart(world, sector, state, alive, dt);
  if (zone) {
    triggerRegionEncounterZone(world, sector, state, zone);
    encounterTriggeredZoneId = zone.zoneId;
  }

  let activeGate: SectorGateEntityIR | null = null;
  let activeInsideSlots: number[] = [];
  const fleeing = isFlightOn(world, state, sector);
  const local = isLocalCoop(world);
  const opener = doorOpeners(world, alive)[0]?.slot ?? world.localSlot;
  const gateWaitSec = local ? LOCAL_GATE_PULL_SEC : COOP_SECTOR_GATE_COUNTDOWN_SEC;
  if (alive.length > 0 && (fleeing || !(areRegionDoorsHeld(world) || isBrineRunning(world) || isEndingOn(world)))) {
    const entry = fleeing ? findEntryGate(world, sector) : null;
    for (let g = 0; g < sector.gates.length; g++) {
      const gate = sector.gates[g];
      if (gate === entry || !isRegionGateUnlocked(state, gate.lockKey)) continue;
      const slots = alive.filter((p) => pointInRect(p.x, p.y, gate, p.radius * 0.5)).map((p) => p.slot);
      if (local ? slots.includes(opener) : slots.length > 0 && slots.length * 2 >= alive.length) {
        activeGate = gate;
        activeInsideSlots = slots;
        break;
      }
    }
  }

  if (activeGate) {
    const gateEdge = inferSectorGateEdge(activeGate, sector.widthPx, sector.heightPx);
    if (activeInsideSlots.length >= alive.length) {
      if (fleeing) escapeFlight(world, state);
      transitionWorldRegionSector(world, activeGate.targetSectorId, activeGate.targetSpawnId);
      return { active: true, transitionedToSectorId: activeGate.targetSectorId, transitionedGateEdge: gateEdge, encounterTriggeredZoneId, encounterClearedZoneId, checkpointNeeded: true };
    }
    const prev = state.gateTransition;
    const remaining = prev && prev.gateId === activeGate.id ? Math.max(0, prev.countdownSec - dt) : gateWaitSec;
    state.gateTransition = {
      gateId: activeGate.id,
      targetSectorId: activeGate.targetSectorId,
      targetSpawnId: activeGate.targetSpawnId,
      countdownSec: +remaining.toFixed(3),
      maxCountdownSec: gateWaitSec,
      insideSlots: activeInsideSlots,
      aliveCount: alive.length,
    };
    if (remaining <= 0) {
      if (fleeing) escapeFlight(world, state);
      transitionWorldRegionSector(world, activeGate.targetSectorId, activeGate.targetSpawnId);
      return { active: true, transitionedToSectorId: activeGate.targetSectorId, transitionedGateEdge: gateEdge, encounterTriggeredZoneId, encounterClearedZoneId, checkpointNeeded: true };
    }
  } else {
    state.gateTransition = null;
  }

  return { active: true, transitionedToSectorId: null, encounterTriggeredZoneId, encounterClearedZoneId, checkpointNeeded };
}

/** Handles [E] interaction with ShortcutSwitch and InteractableNode entities in the active sector. */
export function interactWorldRegionNearby(world: World, player: PlayerEntity): WorldRegionInteractResult {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return { kind: 'none' };
  const { sector, state } = ctx;

  for (let i = 0; i < sector.switches.length; i++) {
    const sw = sector.switches[i];
    if (Math.hypot(player.x - sw.x, player.y - sw.y) <= 84) {
      if (!state.unlockedShortcuts.includes(sw.unlocksGateKey)) {
        state.unlockedShortcuts.push(sw.unlocksGateKey);
        updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2()));
        world.spawnShockwave(sw.x, sw.y, 130, '#34d399', 0.42);
        world.spawnParticles(sw.x, sw.y, '#34d399', 22, 240, [2.4, 5.0]);
        world.spawnFloatingText(sw.x, sw.y - 34, '✦ ATAJO DESBLOQUEADO', '#34d399', 'callout', 1.22);
        return { kind: 'shortcut_unlocked', shortcutId: sw.shortcutId, gateKey: sw.unlocksGateKey, checkpointNeeded: true };
      }
      world.spawnFloatingText(sw.x, sw.y - 28, 'ATAJO YA ABIERTO', '#94a3b8', 'callout', 0.95);
      return { kind: 'none' };
    }
  }

  const pulled = pullWagonLever(world, sector, state, player);
  if (pulled !== null) return pulled ? { kind: 'wagon_lever', x: player.x } : { kind: 'none' };

  if (pullRoomMachine(world, state, player)) return { kind: 'room_machine' };

  const factionVis = buildFactionWorldVisualState(world);
  if (factionVis.sectorAFieldNpc?.active && Math.hypot(player.x - factionVis.sectorAFieldNpc.x, player.y - factionVis.sectorAFieldNpc.y) <= 78) {
    return { kind: 'faction_field_npc', nodeId: `field_npc_${factionVis.sectorAFieldNpc.factionId}` };
  }

  for (let i = 0; i < sector.interactables.length; i++) {
    const node = sector.interactables[i];
    if (isInertBastionNode(state, node.nodeId)) continue;
    if (Math.hypot(player.x - node.x, player.y - node.y) <= node.radius + 54) {
      if (node.nodeKind === 'region_portal' && node.targetRegionId) {
        if (!isRegionUnlocked(node.targetRegionId)) {
          const entry = getRegionRegistryEntry(node.targetRegionId);
          world.spawnFloatingText(node.x, node.y - 32, `🔒 ${entry.unlockHint}`, '#fbbf24', 'callout', 1.02);
          return { kind: 'none' };
        }
        return { kind: 'enter_region', regionId: node.targetRegionId, nodeId: node.nodeId };
      }
      if (node.nodeKind === 'expedition_portal') {
        return { kind: 'launch_expedition', nodeId: node.nodeId, ...(node.incursionProfile ? { incursionProfile: node.incursionProfile } : {}) };
      }
      if (node.nodeId === ORDER_9_NODE_ID) return { kind: 'order9_plaque', nodeId: node.nodeId };
      if (node.nodeKind === 'reactive_event') return { kind: 'reactive_event', nodeId: node.nodeId };
      if (node.nodeKind === 'npc_hub') {
        const wpId = node.waypointId ?? findWaypointForAnchor(node.nodeId)?.id;
        if (wpId) return { kind: 'waypoint', waypointId: wpId, nodeId: node.nodeId };
        return { kind: 'return_hub', nodeId: node.nodeId };
      }
      if (node.nodeKind === 'shrine') {
        if (state.usedInteractableIds.includes(node.nodeId)) {
          const wp = findWaypointForAnchor(node.nodeId);
          if (wp) return { kind: 'waypoint', waypointId: wp.id, nodeId: node.nodeId };
          world.spawnFloatingText(node.x, node.y - 28, 'SANTUARIO RECLAMADO', '#94a3b8', 'callout', 0.95);
          return { kind: 'none' };
        }
        return { kind: 'decision_shrine', nodeId: node.nodeId };
      }
      if (node.nodeKind === 'camp_forge') {
        if (!isOrbOrRestHealingBlocked(world)) {
          for (const p of world.livingPlayers()) { p.hp = p.maxHp; p.trailHp = p.maxHp; p.mana = p.maxMana; }
        }
        world.spawnParticles(node.x, node.y, '#fb923c', 16, 180, [2.0, 4.2]);
        world.spawnFloatingText(node.x, node.y - 30, '⚒ FORJA DE CAMPAMENTO', '#fb923c', 'callout', 1.08);
        return { kind: 'camp_forge', nodeId: node.nodeId };
      }
    }
  }
  return { kind: 'none' };
}
