/**
 * Semi-Open WorldRegion Runtime:
 * - Sector entry & seamless co-op SectorGate transitions (100% instant, >= 50% 3.0s countdown)
 * - Permanent metroidvania ShortcutSwitch unlocks (`unlocksGateKey` -> `unlockedShortcuts[]`)
 * - EncounterZone Director ambush triggers (PR #49 `spawnDirectedEncounter`) & clear tracking
 * - InteractableNode bridge (`expedition_portal`, `camp_forge`, `shrine`, `npc_hub`)
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { PlayerEntity, RoomLayout, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { clearCityHubState } from '../core/hub/cityHubState';
import { setWorldHubMode } from '../core/rpg/campaignAndContracts';
import { clearTransientRoomState, initAmbientMotes } from '../core/world/worldRoomLifecycle';
import { getWorldRegionById, PILOT_REGION_ID } from '../core/worldRegion/ldtkLoader';
import {
  COOP_SECTOR_GATE_COUNTDOWN_SEC,
  REGION_CELL,
  type EncounterZoneEntityIR,
  type SectorGateEntityIR,
  type WorldRegionIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { createPickup } from '../entities/Pickup';
import { spawnDirectedEncounter } from './encounterDirector';
import { getRiskPactExtraElites, isOrbOrRestHealingBlocked } from './decisionNodeEffects';
import { decayDecisionsOnStageOrSectorAdvance, tickWagerAltar } from './decisionNodeRuntime';
import { buildFactionWorldVisualState, maybeInjectRivalHunterElite, tickFactionWorldRuntime } from './factionWorldState';
import {
  findWaypointForAnchor,
  getCachedWorldSaveV2,
  hydrateWorldRegionFromWorldSave,
  syncWorldSaveFromLiveWorld,
  tryReclaimRecoveryEcho,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import { findWalkableSectorPosition, getEffectiveCollisionCell } from './worldRegionCollision';
import { spawnArenaBoss } from './enemyAI/arenaBossAI';

export interface ActiveWorldRegionContext {
  readonly region: WorldRegionIR;
  readonly sector: WorldSectorIR;
  readonly state: WorldRegionRuntimeState;
}

export interface WorldRegionStepResult {
  readonly active: boolean;
  readonly transitionedToSectorId: string | null;
  readonly encounterTriggeredZoneId: string | null;
  readonly encounterClearedZoneId: string | null;
  readonly checkpointNeeded: boolean;
}

export type WorldRegionInteractResult =
  | { readonly kind: 'none' }
  | { readonly kind: 'shortcut_unlocked'; readonly shortcutId: string; readonly gateKey: string; readonly checkpointNeeded: true }
  | { readonly kind: 'launch_expedition'; readonly nodeId: string }
  | { readonly kind: 'return_hub'; readonly nodeId: string }
  | { readonly kind: 'faction_field_npc'; readonly nodeId: string }
  | { readonly kind: 'decision_shrine'; readonly nodeId: string }
  | { readonly kind: 'shrine_claimed'; readonly nodeId: string; readonly checkpointNeeded: true }
  | { readonly kind: 'camp_forge'; readonly nodeId: string }
  | { readonly kind: 'waypoint'; readonly waypointId: string; readonly nodeId: string };

export function getActiveWorldRegion(world: World): ActiveWorldRegionContext | null {
  const state = world.runtime.worldRegion;
  if (!state) return null;
  const region = getWorldRegionById(state.regionId);
  const sector = region?.sectorById[state.activeSectorId];
  return region && sector ? { region, sector, state } : null;
}

export function isRegionGateUnlocked(state: WorldRegionRuntimeState, lockKey?: string): boolean {
  return !lockKey || state.unlockedShortcuts.includes(lockKey);
}

function resolveSpawnPoint(sector: WorldSectorIR, spawnId?: string): { spawnId: string; x: number; y: number } {
  const sp = (spawnId ? sector.spawns.find((s) => s.spawnId === spawnId) : undefined) ?? sector.spawns[0];
  return { spawnId: sp.spawnId, x: sp.x, y: sp.y };
}

function collectWalkableZoneSpawns(sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): Vec2[] {
  const ts = sector.tileSize;
  const minCol = Math.max(1, Math.floor(zone.x / ts));
  const maxCol = Math.min(sector.cols - 2, Math.floor((zone.x + zone.width - 1) / ts));
  const minRow = Math.max(1, Math.floor(zone.y / ts));
  const maxRow = Math.min(sector.rows - 2, Math.floor((zone.y + zone.height - 1) / ts));
  const pts: Vec2[] = [];
  for (let row = minRow; row <= maxRow; row += 2) {
    for (let col = minCol; col <= maxCol; col += 2) {
      const cell = getEffectiveCollisionCell(sector, state, col, row);
      if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE) {
        pts.push({ x: (col + 0.5) * ts, y: (row + 0.5) * ts });
      }
    }
  }
  return pts;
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
    resolvedAesthetic: 'brutalism',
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
  state.gateTransition = null;
  state.triggeredZoneIds = state.triggeredZoneIds.filter((zid) => state.clearedZoneIds.includes(zid));

  clearTransientRoomState(world);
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
    }
  }
  initAmbientMotes(world);
}

/** Enters a semi-open LDtk WorldRegion from the City-Hub (or fresh run). */
export function enterWorldRegion(
  world: World,
  regionId: string = PILOT_REGION_ID,
  sectorId?: string,
  spawnId?: string,
): WorldRegionRuntimeState {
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
    activeSectorId: targetSector.id,
    activeSpawnId: resolvedSpawn,
    brokenCoverBySector: {},
    crackedCoverBySector: {},
    clearedZoneIds: [],
    triggeredZoneIds: [],
    activeEncounterZoneId: null,
    unlockedShortcuts: [],
    usedInteractableIds: [],
    gateTransition: null,
  };
  world.runtime.worldRegion = state;
  hydrateWorldRegionFromWorldSave(world);
  hydrateSectorIntoWorld(world, region, targetSector, state, resolvedSpawn);
  return state;
}

/** Transitions cleanly to a connected sector while preserving shortcuts, cleared zones, and broken cover. */
export function transitionWorldRegionSector(world: World, targetSectorId: string, targetSpawnId: string): boolean {
  const ctx = getActiveWorldRegion(world);
  const nextSector = ctx?.region.sectorById[targetSectorId];
  if (!ctx || !nextSector) return false;
  if (ctx.state.activeSectorId !== targetSectorId) {
    decayDecisionsOnStageOrSectorAdvance(world);
  }
  hydrateSectorIntoWorld(world, ctx.region, nextSector, ctx.state, targetSpawnId);
  hydrateWorldRegionFromWorldSave(world);
  const local = world.getLocalPlayer();
  world.spawnFloatingText(local.x, local.y - 42, nextSector.name.toUpperCase(), '#38bdf8', 1.15);
  return true;
}

/** Rebuilds sector RoomLayout after loading a suspended save without teleporting players. */
export function rehydrateWorldRegionRoomFromSave(world: World): boolean {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) return false;
  const sp = resolveSpawnPoint(ctx.sector, ctx.state.activeSpawnId);
  world.room = buildSectorRoomLayout(ctx.region, ctx.sector, { x: sp.x, y: sp.y });
  return true;
}

function pointInRect(x: number, y: number, r: { x: number; y: number; width: number; height: number }, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.width + pad && y >= r.y - pad && y <= r.y + r.height + pad;
}

function triggerEncounterZone(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): void {
  state.triggeredZoneIds.push(zone.zoneId);
  state.activeEncounterZoneId = zone.zoneId;
  world.room.enemySpawns = collectWalkableZoneSpawns(sector, state, zone);
  world.room.isEliteRoom = zone.isElite;
  if (sector.id === 'sector_c' && zone.isElite) {
    const bossPos = { x: zone.x + zone.width * 0.5, y: zone.y + zone.height * 0.45 };
    spawnArenaBoss(world, 'crucible_architect', bossPos, Math.max(10, sector.biomeIndex + 3));
    return;
  }
  const compId = world.rngs.ai.pick(zone.squadPool);
  const maxUnits = Math.max(4, Math.min(10, Math.round(zone.budget / 2.2) + (world.playerCount - 1) * 2));
  const plan = spawnDirectedEncounter(world, Math.max(2, sector.biomeIndex + 2), {
    compositionId: compId,
    extraElites: (zone.isElite ? 1 : 0) + getRiskPactExtraElites(world),
  });
  if (world.enemies.length > maxUnits) world.enemies.length = maxUnits;
  if (sector.id === 'sector_b' || sector.id === 'sector_c') {
    maybeInjectRivalHunterElite(world, sector.id);
  }
  world.spawnFloatingText(
    zone.x + zone.width * 0.5,
    zone.y + zone.height * 0.5 - 28,
    zone.isElite ? `★ ÉLITE: ${plan.composition.name.toUpperCase()}` : `⚔ ${plan.composition.name.toUpperCase()}`,
    zone.isElite ? '#c084fc' : '#f43f5e',
    1.18,
  );
}

/**
 * Fixed-tick update for active WorldRegion:
 * - Triggers PR #49 EncounterZones on player entry and marks them cleared when defeated.
 * - Evaluates SectorGate transitions (solo or 100% alive party = instant; >= 50% alive party = 3.0s countdown).
 */
export function updateWorldRegionRuntime(world: World, dt: number): WorldRegionStepResult {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) {
    return { active: false, transitionedToSectorId: null, encounterTriggeredZoneId: null, encounterClearedZoneId: null, checkpointNeeded: false };
  }
  const { sector, state } = ctx;
  const alive = world.livingPlayers();
  for (let i = 0; i < alive.length; i++) {
    tryReclaimRecoveryEcho(world, alive[i]);
  }
  tickFactionWorldRuntime(world, dt);
  tickWagerAltar(world, dt);
  let encounterTriggeredZoneId: string | null = null;
  let encounterClearedZoneId: string | null = null;
  let checkpointNeeded = false;

  if (state.activeEncounterZoneId && world.livingEnemyCount() === 0) {
    const clearedId = state.activeEncounterZoneId;
    state.activeEncounterZoneId = null;
    if (!state.clearedZoneIds.includes(clearedId)) state.clearedZoneIds.push(clearedId);
    encounterClearedZoneId = clearedId;
    checkpointNeeded = true;
    world.addScore(450);
    const lead = alive[0] ?? world.player;
    world.pickups.push(createPickup(world.allocId(), 'shard', lead.x + 24, lead.y, 0, -40, 28));
    world.spawnFloatingText(lead.x, lead.y - 44, '✓ SECTOR DESPEJADO', '#34d399', 1.18);
    world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: world.room.floorNumber, isBossRoom: false });
  }

  if (!state.activeEncounterZoneId && alive.length > 0) {
    for (let i = 0; i < sector.encounterZones.length; i++) {
      const zone = sector.encounterZones[i];
      if (zone.respawnMode !== 'on_reenter' && state.clearedZoneIds.includes(zone.zoneId)) continue;
      if (state.triggeredZoneIds.includes(zone.zoneId)) continue;
      if (alive.some((p) => pointInRect(p.x, p.y, zone))) {
        triggerEncounterZone(world, sector, state, zone);
        encounterTriggeredZoneId = zone.zoneId;
        break;
      }
    }
  }

  let activeGate: SectorGateEntityIR | null = null;
  let activeInsideSlots: number[] = [];
  if (alive.length > 0) {
    for (let g = 0; g < sector.gates.length; g++) {
      const gate = sector.gates[g];
      if (!isRegionGateUnlocked(state, gate.lockKey)) continue;
      const slots = alive.filter((p) => pointInRect(p.x, p.y, gate, p.radius * 0.5)).map((p) => p.slot);
      if (slots.length > 0 && slots.length * 2 >= alive.length) {
        activeGate = gate;
        activeInsideSlots = slots;
        break;
      }
    }
  }

  if (activeGate) {
    if (activeInsideSlots.length >= alive.length) {
      transitionWorldRegionSector(world, activeGate.targetSectorId, activeGate.targetSpawnId);
      return { active: true, transitionedToSectorId: activeGate.targetSectorId, encounterTriggeredZoneId, encounterClearedZoneId, checkpointNeeded: true };
    }
    const prev = state.gateTransition;
    const remaining = prev && prev.gateId === activeGate.id ? Math.max(0, prev.countdownSec - dt) : COOP_SECTOR_GATE_COUNTDOWN_SEC;
    state.gateTransition = {
      gateId: activeGate.id,
      targetSectorId: activeGate.targetSectorId,
      targetSpawnId: activeGate.targetSpawnId,
      countdownSec: +remaining.toFixed(3),
      maxCountdownSec: COOP_SECTOR_GATE_COUNTDOWN_SEC,
      insideSlots: activeInsideSlots,
      aliveCount: alive.length,
    };
    if (remaining <= 0) {
      transitionWorldRegionSector(world, activeGate.targetSectorId, activeGate.targetSpawnId);
      return { active: true, transitionedToSectorId: activeGate.targetSectorId, encounterTriggeredZoneId, encounterClearedZoneId, checkpointNeeded: true };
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
        world.spawnFloatingText(sw.x, sw.y - 34, '✦ ATAJO DESBLOQUEADO', '#34d399', 1.22);
        return { kind: 'shortcut_unlocked', shortcutId: sw.shortcutId, gateKey: sw.unlocksGateKey, checkpointNeeded: true };
      }
      world.spawnFloatingText(sw.x, sw.y - 28, 'ATAJO YA ABIERTO', '#94a3b8', 0.95);
      return { kind: 'none' };
    }
  }

  // Check Sector A allied field faction NPC (Aliado >= 40 rep)
  const factionVis = buildFactionWorldVisualState(world);
  if (factionVis.sectorAFieldNpc?.active && Math.hypot(player.x - factionVis.sectorAFieldNpc.x, player.y - factionVis.sectorAFieldNpc.y) <= 78) {
    return { kind: 'faction_field_npc', nodeId: `field_npc_${factionVis.sectorAFieldNpc.factionId}` };
  }

  for (let i = 0; i < sector.interactables.length; i++) {
    const node = sector.interactables[i];
    if (Math.hypot(player.x - node.x, player.y - node.y) <= node.radius + 54) {
      if (node.nodeKind === 'expedition_portal') return { kind: 'launch_expedition', nodeId: node.nodeId };
      if (node.nodeKind === 'npc_hub') {
        const wp = findWaypointForAnchor(node.nodeId);
        if (wp) return { kind: 'waypoint', waypointId: wp.id, nodeId: node.nodeId };
        return { kind: 'return_hub', nodeId: node.nodeId };
      }
      if (node.nodeKind === 'shrine') {
        if (state.usedInteractableIds.includes(node.nodeId)) {
          const wp = findWaypointForAnchor(node.nodeId);
          if (wp) return { kind: 'waypoint', waypointId: wp.id, nodeId: node.nodeId };
          world.spawnFloatingText(node.x, node.y - 28, 'SANTUARIO RECLAMADO', '#94a3b8', 0.95);
          return { kind: 'none' };
        }
        return { kind: 'decision_shrine', nodeId: node.nodeId };
      }
      if (node.nodeKind === 'camp_forge') {
        if (!isOrbOrRestHealingBlocked(world)) {
          for (const p of world.livingPlayers()) { p.hp = p.maxHp; p.trailHp = p.maxHp; p.mana = p.maxMana; }
        }
        world.spawnParticles(node.x, node.y, '#fb923c', 16, 180, [2.0, 4.2]);
        world.spawnFloatingText(node.x, node.y - 30, '⚒ FORJA DE CAMPAMENTO', '#fb923c', 1.08);
        return { kind: 'camp_forge', nodeId: node.nodeId };
      }
    }
  }
  return { kind: 'none' };
}
