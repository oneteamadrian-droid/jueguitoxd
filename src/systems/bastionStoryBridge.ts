/**
 * Act 1 Bastión Story-System Bridge (`bastionStoryBridge.ts`):
 * Connects the semi-open Bastión WorldRegion (`BASTION_REGION_ID`) to all Act 1 story & encounter systems:
 * - `act1RoomsSystem` (Lía's door, Battery switches #1/#2, Brun's storeroom, Ilsa's letter)
 * - `storyRoomSystem` (`teo_rehearsal`, `barred_post`, `wounded_sahri` in story/refuge slots)
 * - `truceSystem` (1-minute Truce at `bastion_b1_puerta_dique`)
 * - `reyesSystem` (Sergeant Reyes joins and accompanies Tres until the Truce)
 * - `yharaSystem` (activates automatically during the Truce via `EnemyAISystem`)
 * - `roomLamps` (lighting kind + lamp panel + persistent cut-lamp scars in `siegeScars`)
 * - `stalkRoom` (`oscura` dark rooms) & `duelRoom` (`duelo` bright rooms)
 * - Rift pre-warning flag (`world.runtime.riftPreWarning`) for Grieta sectors & adjacent thresholds.
 *
 * Solo-only gated for story scenes (co-op keeps current WorldRegion behavior unchanged).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { StageGraph, StageGraphNode } from '../core/expedition/stageGraphGenerator';
import { getCachedWorldSaveV2 } from '../core/save/worldSaveStore';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import type { World } from '../core/World';
import type { WorldRegionIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import type { Act1StoryRoomId } from '../data/act1StoryRooms';
import { createLampPanel, LAMP_RULES } from '../data/roomLight';
import { createAct1RoomsRunState } from './act1RoomsSystem';
import {
  ANTESALA_SECTOR_ID,
  enterAntesalaMonolito,
  leaveAntesalaMonolito,
} from './act1MontesSystem';
import {
  createEncounterPacingState,
  planNextBastionSectorBeat,
  type PacingBeatDecision,
} from './encounterPacingDirector';
import {
  BASTION_CANONICAL_SECTORS,
  BASTION_REGION_ID,
  createInitialFrontState,
  getBastionSectorFrontDef,
  getBastionSectorOwner,
  hasAdjacentGrietaSector,
  isBastionRefugeSector,
  normalizeFrontState,
} from './frontStateSystem';
import { joinReyes, placeReyes } from './reyesSystem';
import { onStoryRoomEntered } from './storyRoomSystem';
import { reserveTruceRoom } from './truceSystem';
import { recordWeaponLandmark } from './weaponMemorySystem';

const BASTION_TRUCE_SECTOR_ID = 'bastion_b1_puerta_dique' as const;

const STORY_ROOM_BY_SECTOR_ID: Readonly<Record<string, Act1StoryRoomId>> = {
  bastion_r2_puesto_relevo: 'teo_rehearsal',
  bastion_s1_trinchera_norte: 'barred_post',
  bastion_s2_conducto_aceite: 'wounded_sahri',
};

function isSoloBastionStoryEligible(world: World): boolean {
  return (
    world.netRole === 'solo' &&
    world.players.length === 1 &&
    !world.runtime.activeIncursionProfile &&
    !world.runtime.cityHub &&
    !world.runtime.campaignCtx?.isHubMode
  );
}

function makeBastionProjectedNode(sectorId: string, idx: number): StageGraphNode {
  const def = getBastionSectorFrontDef(sectorId);
  const isRefuge = def?.role === 'refuge';
  const isBoss = Boolean(def?.isBossSector);
  const storyRoomId = STORY_ROOM_BY_SECTOR_ID[sectorId];
  const isPureStory = Boolean(storyRoomId && isRefuge);
  return {
    id: sectorId,
    gridX: idx % 5,
    gridY: Math.min(4, Math.floor(idx / 5)),
    kind: isBoss ? 'boss' : isPureStory ? 'historia' : isRefuge ? 'sanctuary' : 'combat',
    distanceFromStart: idx,
    isCriticalPath: true,
    isStageExit: sectorId === BASTION_TRUCE_SECTOR_ID || sectorId === 'bastion_s3_pasarela_compuerta',
    neighbors: {},
    mutator: 'none',
    ...(isPureStory && storyRoomId ? { storyRoomId } : {}),
    visited: false,
    cleared: false,
  };
}

/**
 * Builds a lightweight Act 1 `StageGraph` projection keyed by Bastión sector IDs so all existing
 * solo Act 1 story systems (`act1Rooms`, `storyRoom`, `truce`, `reyes`, `yhara`, `duel`, `squadAlly`)
 * run seamlessly inside the connected Bastión without duplicating their state machines.
 */
function buildBastionStageProjection(seed: string, region: WorldRegionIR, activeSectorId: string): StageGraph {
  const nodes: Record<string, StageGraphNode> = {};
  const nodeOrder: string[] = [];

  const sectorIds = new Set<string>(region.sectors.map((s) => s.id));
  for (const canonical of BASTION_CANONICAL_SECTORS) sectorIds.add(canonical.id);

  let idx = 0;
  for (const id of sectorIds) {
    nodes[id] = makeBastionProjectedNode(id, idx);
    nodeOrder.push(id);
    idx += 1;
  }

  const startNodeId = region.entrySectorId;
  const exitNodeId = nodes[BASTION_TRUCE_SECTOR_ID] ? BASTION_TRUCE_SECTOR_ID : activeSectorId;
  const activeDef = getBastionSectorFrontDef(activeSectorId);

  return {
    seed,
    actId: 'act_1_bastion',
    actOrder: 1,
    actRoman: 'I',
    stageIndex: activeDef?.stageIndex ?? 1,
    biomeIndex: 0,
    gridSize: 5,
    startNodeId,
    exitNodeId,
    currentNodeId: activeSectorId,
    stageExitUnlocked: false,
    nodes,
    nodeOrder,
  };
}

/** Ensures `act1Rooms` ordinals line up with canonical Bastión sector slots regardless of visit order. */
export function alignAct1RoomsSlotForBastionSector(world: World, sectorId: string): void {
  if (!isSoloBastionStoryEligible(world)) return;
  const st = (world.runtime.act1Rooms ??= createAct1RoomsRunState(world.seed));
  const def = getBastionSectorFrontDef(sectorId);
  const graph = world.runtime.stageGraph;
  if (!def || !graph) return;

  if (sectorId === 'bastion_b1_puerta_dique') {
    graph.stageIndex = 1;
    st.liaRoom = (st.combatRoomsByStage['1'] ?? 0) + 1;
  } else if (sectorId === 'bastion_b2_patio_municion') {
    graph.stageIndex = 2;
    const nextOrd = (st.combatRoomsByStage['2'] ?? 0) + 1;
    st.batteryRoomStage2 = nextOrd;
    if (nextOrd > 1 && !st.brunCalled) st.legacyBrunRetry = true;
  } else if (sectorId === 'bastion_s2_conducto_aceite') {
    graph.stageIndex = 2;
  } else if (sectorId === 'bastion_b3_galeria_pistones') {
    graph.stageIndex = 1;
    st.batteryRoomStage1 = (st.combatRoomsByStage['1'] ?? 0) + 1;
  } else if (sectorId === 'bastion_s3_pasarela_compuerta') {
    graph.stageIndex = 2;
    const node = graph.nodes[sectorId];
    if (node) node.isStageExit = true;
  } else {
    graph.stageIndex = def.stageIndex;
  }
}

/** Initializes Act 1 Bastión session state (front, pacing director, Truce booking, Reyes). */
export function initBastionRegionSession(
  world: World,
  region: WorldRegionIR,
  state: WorldRegionRuntimeState,
): void {
  if (region.regionId !== BASTION_REGION_ID) return;
  const save = getCachedWorldSaveV2();
  state.bastionFront = normalizeFrontState(save.act1Front ?? state.bastionFront ?? createInitialFrontState());
  state.bastionPacing ??= createEncounterPacingState();

  if (!isSoloBastionStoryEligible(world)) {
    world.runtime.stageGraph = null;
    return;
  }

  const graph = buildBastionStageProjection(world.seed, region, state.activeSectorId);
  world.runtime.stageGraph = graph;
  world.runtime.act1Rooms ??= createAct1RoomsRunState(world.seed);
  reserveTruceRoom(world, graph);
  joinReyes(world);
}

/** Hydrates Bastión sector pacing, lighting/lamps, story rooms, Reyes placement, and Rift pre-warning. */
export function hydrateBastionSectorIntoWorld(
  world: World,
  region: WorldRegionIR,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
): PacingBeatDecision | null {
  if (region.regionId !== BASTION_REGION_ID) {
    world.runtime.riftPreWarning = false;
    return null;
  }

  state.bastionFront = normalizeFrontState(state.bastionFront ?? createInitialFrontState());
  state.bastionPacing ??= createEncounterPacingState();
  state.activeEncounterWaves = null;

  const def = getBastionSectorFrontDef(sector.id);
  const role = def?.role ?? (sector.encounterZones.length === 0 ? 'refuge' : 'stretch');
  if (role === 'landmark') {
    recordWeaponLandmark(world, sector.id);
  }
  const isRefuge = role === 'refuge' || isBastionRefugeSector(sector.id);
  const isBoss = Boolean(def?.isBossSector || sector.encounterZones.some((z) => Boolean(z.bossId)));
  const owner = getBastionSectorOwner(state.bastionFront, sector.id);
  const isTruceSector = sector.id === BASTION_TRUCE_SECTOR_ID && world.runtime.truce?.nodeId === sector.id && world.runtime.truce.phase !== 'done';
  const hasCombatZones = sector.encounterZones.some((z) => !state.clearedZoneIds.includes(z.zoneId) || z.respawnMode === 'on_reenter');

  world.room.routeNodeId = sector.id;
  world.room.isBossRoom = isBoss;
  world.room.exitGate.unlocked = isRefuge || !hasCombatZones;

  // Rift pre-warning flag: active in Grieta sectors and at non-refuge thresholds bordering Grieta.
  world.runtime.riftPreWarning = !isRefuge && !isBoss && (owner === 'grieta' || hasAdjacentGrietaSector(world, sector.id));

  // Deterministic pacing decision (skipped for boss room).
  let decision: PacingBeatDecision | null = null;
  if (!isBoss) {
    const planned = planNextBastionSectorBeat(
      state.bastionPacing,
      {
        sectorId: sector.id,
        role,
        owner,
        isBastionSurge: Boolean(def?.isSurgeSector),
        isQuietOrStorySlot: isRefuge || Boolean(def?.isQuietSlot) || !hasCombatZones,
        preferredKind: isTruceSector ? 'escuadra' : undefined,
        playerCount: world.playerCount,
      },
      `${world.seed}:${state.bastionFront.step}`,
    );
    decision = planned.decision;
    state.bastionPacing = planned.nextState;
    state.activeSectorEncounterKind = isTruceSector ? 'escuadra' : decision.encounterKind;
  } else {
    state.activeSectorEncounterKind = null;
  }

  // Solo Act 1 story systems hookup (co-op stays gated out cleanly).
  if (!isSoloBastionStoryEligible(world)) {
    world.runtime.stageGraph = null;
    return decision;
  }

  const graph = world.runtime.stageGraph ?? buildBastionStageProjection(world.seed, region, sector.id);
  if (!graph.nodes[sector.id]) graph.nodes[sector.id] = makeBastionProjectedNode(sector.id, graph.nodeOrder.length);
  graph.currentNodeId = sector.id;
  const node = graph.nodes[sector.id];
  node.visited = true;

  const storyRoomId = STORY_ROOM_BY_SECTOR_ID[sector.id];
  const activateStoryRoom = Boolean(
    storyRoomId && (isRefuge || decision?.beatKind === 'quiet_story'),
  );
  if (activateStoryRoom && storyRoomId) {
    node.kind = 'historia';
    node.storyRoomId = storyRoomId;
    delete node.encounterKind;
  } else if (isRefuge) {
    node.kind = 'sanctuary';
    delete node.encounterKind;
  } else if (isBoss) {
    node.kind = 'boss';
    delete node.encounterKind;
  } else {
    node.kind = 'combat';
    delete node.storyRoomId;
    if (!isTruceSector && (decision?.encounterKind === 'acecho' || decision?.encounterKind === 'duelo')) {
      node.encounterKind = decision.encounterKind;
    } else {
      delete node.encounterKind;
    }
  }

  world.runtime.stageGraph = graph;
  alignAct1RoomsSlotForBastionSector(world, sector.id);

  // Room lighting & persistent cut-lamp scar hydration (`roomLamps.ts` + `stalkRoom.ts`).
  const lightKind = isRefuge || isTruceSector || isBoss ? 'clara' : (decision?.lightKind ?? 'penumbra');
  world.room.lightKind = lightKind;
  if (lightKind === 'cambia') {
    const pos = findSafeArenaPosition(
      world.room,
      world.room.width * LAMP_RULES.panelXFrac,
      world.room.height * LAMP_RULES.panelYFrac,
      LAMP_RULES.panelRadius,
      world.room.playerSpawn,
    );
    const panel = createLampPanel(pos.x, pos.y);
    const cutLamps = getCachedWorldSaveV2().siegeScars?.[sector.id]?.cutLamps ?? [];
    if (cutLamps.includes(`lamp_panel:${sector.id}`)) {
      panel.state = 'off';
    }
    world.room.lampPanel = panel;
  } else {
    world.room.lampPanel = null;
  }

  if (activateStoryRoom) {
    onStoryRoomEntered(world);
  }
  if (sector.id === ANTESALA_SECTOR_ID) {
    enterAntesalaMonolito(world);
  } else {
    leaveAntesalaMonolito(world);
  }
  placeReyes(world);
  return decision;
}

/** Updates per-frame Bastión sector cues (threshold Rift pre-warning near gates to Grieta sectors). */
export function tickBastionSectorRuntime(
  world: World,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
): void {
  if (state.regionId !== BASTION_REGION_ID) return;
  if (isBastionRefugeSector(sector.id) || world.room.isBossRoom) {
    world.runtime.riftPreWarning = false;
    return;
  }
  const owner = getBastionSectorOwner(state.bastionFront, sector.id);
  if (owner === 'grieta') {
    world.runtime.riftPreWarning = true;
    return;
  }
  const alive = world.livingPlayers();
  const nearGrietaGate = sector.gates.some((gate) => {
    if (getBastionSectorOwner(state.bastionFront, gate.targetSectorId) !== 'grieta') return false;
    const gx = gate.x + gate.width * 0.5;
    const gy = gate.y + gate.height * 0.5;
    return alive.some((p) => Math.hypot(p.x - gx, p.y - gy) <= 220);
  });
  world.runtime.riftPreWarning = nearGrietaGate || hasAdjacentGrietaSector(world, sector.id);
}
