/**
 * Backtracking & Per-Room Persistence for 5-Stage Act Expeditions.
 * Stores active `stageGraph` and JSON-serializable `roomStatesByNodeId` in `world.runtime`.
 * Preserves cleared state (0 enemy respawn), pickups, pedestals, shops, sanctuaries, and tactical props.
 */
import { getCampaignActById, type CampaignActId } from '../../data/campaignActs';
import { INCURSION_PROFILE_MAP } from '../../data/incursionProfiles';
import {
  ACT_COMPLETE_TARGET_ID,
  EXPEDITION_STAGES_PER_ACT,
  isPeacefulStageNodeKind,
  MINIBOSS_BALANCE,
  STAGE_ADVANCE_TARGET_ID,
  type ExpeditionStageIndex,
} from '../../data/expeditionStages';
import { createPickup } from '../../entities/Pickup';
import { activatePendingRoomEcho } from '../../systems/relicMobilityHooks';
import { onEquipmentRoomEnter } from '../../systems/rpg/equipmentCombatHooks';
import { applyDecisionRoomEntryEffects } from '../../systems/decisionNodeEffects';
import { decayDecisionsOnStageOrSectorAdvance } from '../../systems/decisionNodeRuntime';
import {
  enterRoomWithSquadAlly,
  markSquadBreachOnStageRoomCleared,
  recruitAct1SquadAlly,
} from '../../systems/squadAllySystem';
import { reviveSquadAllyOnRoomClear } from '../../systems/squadAllyWounds';
import { joinReyes, placeReyes } from '../../systems/reyesSystem';
import { reserveDuelRooms } from '../../systems/duelRoom';
import { reserveStalkRoom } from '../../systems/stalkRoom';
import { onStoryRoomEntered, reserveStoryRoom } from '../../systems/storyRoomSystem';
import { reserveTruceRoom } from '../../systems/truceSystem';
import { hasPendingCombatWaves } from '../../systems/waveDirector';
import { ARENA_CONFIG } from '../config';
import { oppositeDirection } from '../RoomGenerator';
import type { ExitDirection, HazardKind, PickupKind, RoomLayout } from '../types';
import type { World } from '../World';
import type { TacticalPropEntity } from '../world/tacticalRoomProps';
import { isRoomPacified } from '../../systems/corpseRising';
import { sanitizeRoomLamps } from '../../systems/roomLamps';
import { findSafeArenaPosition } from '../world/worldGeometry';
import { clearTransientRoomState, initAmbientMotes } from '../world/worldRoomLifecycle';
import { generateStageGraph, type StageGraph, type StageGraphNode } from './stageGraphGenerator';
import {
  buildCardinalStageDoors,
  buildSafeDoorEntrySpawn,
  buildStageMinimapSnapshot,
  generateFreshStageNodeLayout,
} from './stageRoomBuilder';

export { buildSafeDoorEntrySpawn, buildStageMinimapSnapshot };

export interface PersistedStagePickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  radius: number;
  value: number;
}

export interface PersistedStageHazard {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  detonated: boolean;
}

export interface PersistedStageRoomState {
  nodeId: string;
  cleared: boolean;
  layout: RoomLayout;
  pickups: PersistedStagePickup[];
  hazards: PersistedStageHazard[];
  tacticalProps: TacticalPropEntity[];
  roomClearAnnounced: boolean;
}

const jsonClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function placeSquadSafelyAtEntry(world: World): void {
  const wall = ARENA_CONFIG.wallThickness;
  const n = world.players.length;
  for (let i = 0; i < n; i++) {
    const p = world.players[i];
    const off = world.getSpawnOffset(i, n);
    const safe = findSafeArenaPosition(
      world.room,
      world.room.playerSpawn.x + off.x,
      world.room.playerSpawn.y + off.y,
      p.radius,
      world.room.playerSpawn,
    );
    const pad = wall + p.radius + 44;
    p.x = Math.max(pad, Math.min(world.room.width - pad, safe.x));
    p.y = Math.max(pad, Math.min(world.room.height - pad, safe.y));
    p.prevX = p.x;
    p.prevY = p.y;
    p.vx = 0;
    p.vy = 0;
    p.invulnTimer = 0.85;
    p.freezeTimer = 0;
    p.poisonTimer = 0;
    p.poisonExposure = 0;
    p.trackingActive = false;
    p.trackingLockedEnemyId = null;
    p.roomCombatHealsUsed = 0;
    p.displacementHistory = [];
    p.pressureLevel = 0;
    p.lockOnProgress = 0;
    if (p.hp <= 0 && n > 1) {
      p.hp = Math.max(1, Math.ceil(p.maxHp * 0.5));
      p.trailHp = p.hp;
      p.downed = false;
      p.reviveProgress = 0;
    }
  }
  if (world.pet) {
    const lead = world.players[0] ?? world.player;
    world.pet.x = lead.x - 42;
    world.pet.y = lead.y + 12;
    world.pet.prevX = world.pet.x;
    world.pet.prevY = world.pet.y;
    world.pet.vx = 0;
    world.pet.vy = 0;
  }
  enterRoomWithSquadAlly(world);
  placeReyes(world);
}

export function getActiveStageGraph(world: World): StageGraph | null {
  return world.runtime.stageGraph;
}

export function getCurrentStageNode(world: World): StageGraphNode | null {
  const g = world.runtime.stageGraph;
  return g ? (g.nodes[g.currentNodeId] ?? null) : null;
}

export function saveCurrentStageRoomState(world: World): void {
  const graph = world.runtime.stageGraph;
  if (!graph) return;
  const node = graph.nodes[graph.currentNodeId];
  if (!node) return;
  const cleared = Boolean(
    node.cleared || (world.room.exitGate.unlocked && !hasPendingCombatWaves(world) && isRoomPacified(world)),
  );
  if (cleared) node.cleared = true;

  world.runtime.roomStatesByNodeId[node.id] = {
    nodeId: node.id,
    cleared,
    layout: jsonClone(world.room),
    pickups: world.pickups.map((p) => ({
      id: p.id,
      kind: p.kind,
      x: p.x,
      y: p.y,
      radius: p.radius,
      value: p.value,
    })),
    hazards: world.hazards
      .filter((h) => !h.detonated)
      .map((h) => ({
        id: h.id,
        kind: h.kind,
        x: h.x,
        y: h.y,
        radius: h.radius,
        hp: h.hp,
        maxHp: h.maxHp,
        detonated: false,
      })),
    tacticalProps: jsonClone(world.runtime.tacticalProps.props),
    roomClearAnnounced: world.roomClearAnnounced,
  };
}

export function enterStageNode(
  world: World,
  targetNodeId: string,
  entryDir: ExitDirection,
  isStageStart = false,
): boolean {
  const graph = world.runtime.stageGraph;
  if (!graph) return false;
  const node = graph.nodes[targetNodeId];
  if (!node) return false;

  clearTransientRoomState(world);
  graph.currentNodeId = node.id;
  world.route.currentNodeId = node.id;
  node.visited = true;

  const visitedCount = graph.nodeOrder.filter((id) => graph.nodes[id]?.visited).length;
  const saved = world.runtime.roomStatesByNodeId[node.id];
  if (saved) {
    const restored = jsonClone(saved.layout);
    restored.entryDirection = entryDir;
    restored.playerSpawn = buildSafeDoorEntrySpawn(entryDir, restored.width, restored.height, ARENA_CONFIG.wallThickness);
    buildCardinalStageDoors(graph, node, restored);
    restored.exitGate.unlocked = saved.cleared;
    restored.roomInStage = Math.max(1, visitedCount);
    restored.roomsInCurrentStage = graph.nodeOrder.length;
    sanitizeRoomLamps(restored, []);
    world.room = restored;
    world.roomClearAnnounced = saved.cleared || saved.roomClearAnnounced;
    world.pickups = saved.pickups.map((p) => {
      const ent = createPickup(p.id, p.kind, p.x, p.y, 0, 0, p.value);
      ent.radius = p.radius;
      return ent;
    });
    world.hazards = saved.hazards.map((h) => ({ ...h, hitFlashTimer: 0 }));
    world.runtime.tacticalProps.props = jsonClone(saved.tacticalProps);
    world.runtime.tacticalProps.rubbleVersion += 1;
    world.spawnRoomTraps();
    initAmbientMotes(world);
    world.enemies = [];
    if (!saved.cleared) world.spawnRoomEnemies(restored.roomNumber, false);
  } else {
    const layout = generateFreshStageNodeLayout(world, graph, node, entryDir);
    layout.roomInStage = Math.max(1, visitedCount);
    layout.roomsInCurrentStage = graph.nodeOrder.length;
    world.room = layout;
    if (node.kind === 'historia') {
      world.hazards = [];
      world.biomeTraps = [];
      world.runtime.tacticalProps.props = [];
    } else {
      world.spawnRoomHazards();
      world.spawnRoomTraps();
    }
    initAmbientMotes(world);
    if (isPeacefulStageNodeKind(node.kind)) {
      world.enemies = [];
      node.cleared = true;
      world.room.exitGate.unlocked = true;
      world.roomClearAnnounced = true;
      if (node.kind === 'treasure') {
        const cx = layout.width * 0.5;
        const cy = layout.height * 0.56;
        world.pickups.push(createPickup(world.allocId(), 'shard', cx - 54, cy, 0, 0, 12 + graph.stageIndex * 4));
        world.pickups.push(createPickup(world.allocId(), 'shard', cx + 54, cy, 0, 0, 12 + graph.stageIndex * 4));
      }
    } else {
      world.room.exitGate.unlocked = false;
      world.roomClearAnnounced = false;
      world.spawnRoomEnemies(layout.roomNumber, false);
      onEquipmentRoomEnter(world);
    }
  }

  world.room.roomInStage = Math.max(1, visitedCount);
  world.room.roomsInCurrentStage = graph.nodeOrder.length;
  world.route.currentNodeId = node.id;
  if (!world.route.visitedNodeIds.includes(node.id)) world.route.visitedNodeIds.push(node.id);
  world.syncStagePet(graph.stageIndex);
  if (isStageStart && world.pet) world.pet.healUsedThisStage = false;
  placeSquadSafelyAtEntry(world);
  if (node.kind === 'historia') onStoryRoomEntered(world);
  applyDecisionRoomEntryEffects(world);
  if (!isStageStart && !world.room.exitGate.unlocked) activatePendingRoomEcho(world);
  return true;
}

export function beginStageExpedition(
  world: World,
  actId: CampaignActId,
  stageIndex: ExpeditionStageIndex = 1,
  biomeIndexOverride?: number,
): StageGraph {
  const act = getCampaignActById(actId);
  const incursionId = world.runtime.activeIncursionProfile;
  const incursionBiome = incursionId ? INCURSION_PROFILE_MAP[incursionId]?.biomeIndex : undefined;
  const resolvedBiomeIndex = biomeIndexOverride ?? incursionBiome ?? act.biomeIndex;
  const graph = generateStageGraph(world.seed, act.id, stageIndex, resolvedBiomeIndex);
  reserveTruceRoom(world, graph);
  reserveStalkRoom(world, graph);
  reserveDuelRooms(world, graph);
  reserveStoryRoom(world, graph);
  world.runtime.reyes = null;
  world.runtime.yhara = null;
  world.runtime.stageGraph = graph;
  world.runtime.roomStatesByNodeId = {};
  world.route.biomeOverrideIndex = resolvedBiomeIndex;
  world.route.visitedNodeIds = [];
  enterStageNode(world, graph.startNodeId, 'south', true);
  recruitAct1SquadAlly(world, act.id, stageIndex);
  joinReyes(world);
  return graph;
}

export function advanceToNextExpeditionStage(world: World): StageGraph | null {
  const cur = world.runtime.stageGraph;
  if (!cur || cur.stageIndex >= EXPEDITION_STAGES_PER_ACT) return null;
  decayDecisionsOnStageOrSectorAdvance(world);
  return beginStageExpedition(world, cur.actId, (cur.stageIndex + 1) as ExpeditionStageIndex);
}

export function transitionStageRoomByDoor(
  world: World,
  chosenDoorId?: string,
): 'moved_room' | 'stage_advanced' | 'act_complete' | null {
  const graph = world.runtime.stageGraph;
  if (!graph) return null;
  const doors = world.room.routeDoors ?? [];
  const effectiveId = chosenDoorId ?? world.selectedRouteDoorId ?? undefined;
  const door = effectiveId ? doors.find((d) => d.id === effectiveId) ?? doors[0] : doors[0];
  world.selectedRouteDoorId = null;
  world.doorVote = null;
  if (!door) return null;

  if (door.targetNodeId === STAGE_ADVANCE_TARGET_ID) {
    advanceToNextExpeditionStage(world);
    return 'stage_advanced';
  }
  if (door.targetNodeId === ACT_COMPLETE_TARGET_ID) return 'act_complete';
  saveCurrentStageRoomState(world);
  enterStageNode(world, door.targetNodeId, oppositeDirection(door.direction), false);
  return 'moved_room';
}

export function onStageRoomCleared(world: World): void {
  // First of all: whatever the cleared room decides next has to find the ally on its feet.
  reviveSquadAllyOnRoomClear(world);
  const graph = world.runtime.stageGraph;
  if (!graph) return;
  const node = graph.nodes[graph.currentNodeId];
  if (!node) return;
  node.cleared = true;
  if (node.isStageExit) {
    graph.stageExitUnlocked = true;
    if (node.kind === 'miniboss') {
      const goldBonus = MINIBOSS_BALANCE.rewardGoldBonus + graph.actOrder * MINIBOSS_BALANCE.rewardGoldPerAct;
      world.shards += goldBonus;
      world.addScore(MINIBOSS_BALANCE.scoreBonus);
      world.spawnFloatingText(
        world.room.width * 0.5,
        world.room.height * 0.42,
        `♛ MINI-JEFE ABATIDO · +${goldBonus} ORO`,
        '#fbbf24',
        'callout',
        1.18,
      );
    }
  }
  markSquadBreachOnStageRoomCleared(world);
  saveCurrentStageRoomState(world);
}
