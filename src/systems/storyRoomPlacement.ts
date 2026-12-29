/**
 * Act 1 story room stage reservation (`reserveStoryRoom`) and safe per-room anchor placement.
 * Solo only; deterministic via isolated stage RNG (zero DOM, zero Math.random).
 */
import { ARENA_CONFIG } from '../core/config';
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import {
  getForwardCombatNodes,
  validateStageGraph,
  type CardinalDir,
  type StageGraph,
  type StageGraphNode,
} from '../core/expedition/stageGraphGenerator';
import { oppositeDirection } from '../core/room/roomGeometry';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { ExitDirection, RoomLayout } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import {
  ACT1_STORY_RULES,
  getEligibleAct1StoryRooms,
  type Act1StoryRoomId,
} from '../data/act1StoryRooms';
import { SeededRng } from '../engine/SeededRng';
import { getActiveSquadAllyId } from './squadAllySystem';
import {
  createStoryRoomsRunState,
  type StoryRoomInstanceState,
  type StoryRoomsRunState,
} from './storyRoomPersistence';

const DIRS: ReadonlyArray<{ dir: CardinalDir; dx: number; dy: number }> = [
  { dir: 'north', dx: 0, dy: -1 },
  { dir: 'east', dx: 1, dy: 0 },
  { dir: 'south', dx: 0, dy: 1 },
  { dir: 'west', dx: -1, dy: 0 },
];

const cellId = (x: number, y: number): string => `n_${x}_${y}`;
const inGrid = (x: number, y: number, size: number): boolean => x >= 0 && x < size && y >= 0 && y < size;

export function ensureStoryRoomsState(world: World): StoryRoomsRunState {
  return (world.runtime.storyRooms ??= createStoryRoomsRunState());
}

/** Stable per-run room key (`${stage}:${nodeId}`). */
export function getStoryRoomKey(world: World): string | null {
  const graph = world.runtime.stageGraph;
  const nodeId = graph?.currentNodeId || world.route.currentNodeId || world.room.routeNodeId || '';
  if (!nodeId) return null;
  const stage = graph?.stageIndex ?? resolveWorldDifficultyContext(world).stageIndex;
  return `${stage}:${nodeId}`;
}

export function isSoloAct1StoryContext(world: World): boolean {
  if (world.netRole !== 'solo' || world.players.length !== 1) return false;
  if (world.runtime.activeIncursionProfile) return false;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return false;
  const graph = world.runtime.stageGraph;
  if (!graph || graph.actId !== 'act_1_bastion') return false;
  const node = graph.nodes[graph.currentNodeId];
  return node?.kind === 'historia' && Boolean(node.storyRoomId);
}

/** True when the player is currently standing inside an Act 1 solo story room. */
export function isInActiveStoryRoom(world: World): boolean {
  return isSoloAct1StoryContext(world);
}

/** Active story room instance for rendering, audio cues, and interaction queries. */
export function getActiveStoryRoomInstance(world: World): StoryRoomInstanceState | null {
  if (!isSoloAct1StoryContext(world)) return null;
  const key = getStoryRoomKey(world);
  if (!key) return null;
  return world.runtime.storyRooms?.rooms[key] ?? null;
}

/** Avoids drawing a duplicate follower Teo inside Room A while Teo stands beside the supply crate. */
export function isSquadAllyOccupiedByStoryRoom(world: World): boolean {
  const inst = getActiveStoryRoomInstance(world);
  if (!inst || inst.roomId !== 'teo_rehearsal' || !inst.teoPresent) return false;
  return getActiveSquadAllyId(world) === 'teo';
}

function isTeoRetiredOrSacrificed(world: World, storage?: RunSaveStorageLike | null): boolean {
  const memory = getNarrativeMemory(storage);
  if (memory.fallenAllies.includes('teo')) return true;
  const squad = world.runtime.squadAlly;
  if (!squad) return false;
  if (squad.assignedAllyId === 'teo') {
    return squad.decision === 'sacrificed' || squad.wound.state === 'retired';
  }
  if (squad.overwatchAllyId === 'teo') {
    return squad.overwatchWound?.state === 'retired';
  }
  return false;
}

function findFreeAttachmentSlots(
  graph: StageGraph,
  parent: StageGraphNode,
): Array<{ dir: CardinalDir; nx: number; ny: number }> {
  const out: Array<{ dir: CardinalDir; nx: number; ny: number }> = [];
  for (const { dir, dx, dy } of DIRS) {
    const nx = parent.gridX + dx;
    const ny = parent.gridY + dy;
    if (!inGrid(nx, ny, graph.gridSize)) continue;
    if (graph.nodes[cellId(nx, ny)]) continue;
    out.push({ dir, nx, ny });
  }
  return out;
}

const BARRED_DOOR_WALL_ORDER: readonly ExitDirection[] = ['north', 'west', 'east', 'south'];
const BARRED_DOOR_NORTH_OFFSET_PX = 160;

export interface BarredDoorAnchor {
  readonly wall: ExitDirection;
  readonly x: number;
  readonly y: number;
}

/**
 * Picks the first wall among `north, west, east, south` without a route door, centred `56 px` inside;
 * if all four walls have route doors, places cleanly offset on north without overlapping the door.
 */
export function resolveBarredDoorAnchor(room: RoomLayout): BarredDoorAnchor {
  const wall = ARENA_CONFIG.wallThickness;
  const inset = ACT1_STORY_RULES.barredDoorInsetPx;
  const used = new Set((room.routeDoors ?? []).map((d) => d.direction));
  const free = BARRED_DOOR_WALL_ORDER.find((d) => !used.has(d));
  if (free === 'north') return { wall: 'north', x: room.width * 0.5, y: wall + inset };
  if (free === 'west') return { wall: 'west', x: wall + inset, y: room.height * 0.5 };
  if (free === 'east') return { wall: 'east', x: room.width - wall - inset, y: room.height * 0.5 };
  if (free === 'south') return { wall: 'south', x: room.width * 0.5, y: room.height - wall - inset };
  return { wall: 'north', x: room.width * 0.5 - BARRED_DOOR_NORTH_OFFSET_PX, y: wall + inset };
}

/**
 * Books 1 unseen eligible Act 1 story room (`kind: 'historia'`), preferring an eligible critical-path
 * combat node (highest `distanceFromStart` first) whenever `validateStageGraph` stays valid, and
 * falling back to a free adjacent 5x5 branch cell when no critical-path candidate keeps the graph valid.
 */
export function reserveStoryRoom(world: World, graph: StageGraph): StageGraphNode | null {
  if (graph.actId !== 'act_1_bastion') return null;
  if (world.netRole !== 'solo' || world.players.length !== 1 || world.runtime.activeIncursionProfile) return null;

  const st = ensureStoryRoomsState(world);
  const eligible = getEligibleAct1StoryRooms(graph.stageIndex).filter((id) => !st.seenRoomIds.includes(id));
  if (eligible.length === 0) return null;

  const rng = new SeededRng(`${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:story_room`);
  const storyRoomId: Act1StoryRoomId = rng.pick(eligible);

  const truceNodeId = world.runtime.truce?.nodeId;
  const allNodes = graph.nodeOrder.map((id) => graph.nodes[id]).filter((n): n is StageGraphNode => Boolean(n));

  const criticalCandidates = allNodes
    .filter(
      (n) =>
        n.isCriticalPath &&
        n.kind === 'combat' &&
        n.id !== graph.startNodeId &&
        !n.isStageExit &&
        n.encounterKind === undefined &&
        n.id !== truceNodeId,
    )
    .sort((a, b) => b.distanceFromStart - a.distanceFromStart);

  for (const candidate of criticalCandidates) {
    const prevKind = candidate.kind;
    const prevStoryRoomId = candidate.storyRoomId;
    const hadDoorReward = 'doorReward' in candidate;
    const prevDoorReward = candidate.doorReward;
    const hadMutator = 'mutator' in candidate;
    const prevMutator = candidate.mutator;

    candidate.kind = 'historia';
    candidate.storyRoomId = storyRoomId;
    delete candidate.doorReward;
    delete candidate.mutator;

    // The start room must keep at least one combat door with its reward promise.
    const start = graph.nodes[graph.startNodeId];
    if (validateStageGraph(graph).ok && getForwardCombatNodes(graph, start).length > 0) return candidate;

    candidate.kind = prevKind;
    if (prevStoryRoomId !== undefined) candidate.storyRoomId = prevStoryRoomId;
    else delete candidate.storyRoomId;
    if (hadDoorReward) candidate.doorReward = prevDoorReward;
    if (hadMutator) candidate.mutator = prevMutator;
  }

  const exitNode = graph.nodes[graph.exitNodeId];
  const maxParentDist = exitNode ? exitNode.distanceFromStart - 1 : 2;

  const tier1 = allNodes.filter(
    (n) =>
      n.isCriticalPath &&
      !n.isStageExit &&
      n.distanceFromStart >= 1 &&
      n.distanceFromStart <= Math.min(2, maxParentDist) &&
      findFreeAttachmentSlots(graph, n).length > 0,
  );
  const tier2 = allNodes.filter(
    (n) =>
      n.isCriticalPath &&
      !n.isStageExit &&
      n.distanceFromStart <= maxParentDist &&
      findFreeAttachmentSlots(graph, n).length > 0,
  );
  const tier3 = allNodes.filter(
    (n) => !n.isStageExit && n.distanceFromStart <= maxParentDist && findFreeAttachmentSlots(graph, n).length > 0,
  );
  const pool = tier1.length > 0 ? tier1 : tier2.length > 0 ? tier2 : tier3;
  if (pool.length === 0) return null;

  const parent = rng.pick(pool);
  const slot = rng.pick(findFreeAttachmentSlots(graph, parent));
  const id = cellId(slot.nx, slot.ny);
  const node: StageGraphNode = {
    id,
    gridX: slot.nx,
    gridY: slot.ny,
    kind: 'historia',
    storyRoomId,
    distanceFromStart: parent.distanceFromStart + 1,
    isCriticalPath: false,
    isStageExit: false,
    neighbors: { [oppositeDirection(slot.dir)]: parent.id },
    visited: false,
    cleared: false,
  };
  parent.neighbors[slot.dir] = node.id;
  graph.nodes[node.id] = node;
  graph.nodeOrder.push(node.id);
  return node;
}

/** Computes safe interior anchors for a newly entered Act 1 story room. */
export function buildFreshStoryRoomInstance(
  world: World,
  roomId: Act1StoryRoomId,
  storage?: RunSaveStorageLike | null,
): StoryRoomInstanceState {
  const { width: w, height: h, playerSpawn } = world.room;
  if (roomId === 'teo_rehearsal') {
    const focal = findSafeArenaPosition(world.room, w * 0.56, h * 0.38, 30, playerSpawn);
    const lamp = findSafeArenaPosition(world.room, focal.x - 42, focal.y - 12, 18, playerSpawn);
    const crate = findSafeArenaPosition(world.room, focal.x + 28, focal.y + 4, 22, playerSpawn);
    const awayFromEntry = Math.atan2(focal.y - playerSpawn.y, focal.x - playerSpawn.x);
    return {
      roomId,
      x: focal.x,
      y: focal.y,
      secondaryX: lamp.x,
      secondaryY: lamp.y,
      decorX: crate.x,
      decorY: crate.y,
      facing: awayFromEntry,
      teoPresent: !isTeoRetiredOrSacrificed(world, storage),
      entrySpoken: false,
      primaryDone: false,
      secondDone: false,
      secondOffered: false,
      bodyDone: false,
      radioState: 'off',
      sahriOutcome: 'alive',
      startleTimer: 0,
      kneelTimer: 0,
      bowTimer: 0,
      secondOfferTimer: 0,
      knockSeq: 0,
    };
  }

  if (roomId === 'barred_post') {
    const body = findSafeArenaPosition(world.room, w * 0.42, h * 0.42, 26, playerSpawn);
    const radio = findSafeArenaPosition(world.room, w * 0.64, h * 0.42, 24, playerSpawn);
    const table = findSafeArenaPosition(world.room, w * 0.5, h * 0.25, 28, playerSpawn);
    return {
      roomId,
      x: body.x,
      y: body.y,
      secondaryX: radio.x,
      secondaryY: radio.y,
      decorX: table.x,
      decorY: table.y,
      facing: 0.2,
      teoPresent: false,
      entrySpoken: true,
      primaryDone: false,
      secondDone: false,
      secondOffered: false,
      bodyDone: false,
      radioState: 'static',
      sahriOutcome: 'alive',
      startleTimer: 0,
      kneelTimer: 0,
      bowTimer: 0,
      secondOfferTimer: 0,
      knockSeq: 0,
    };
  }

  const sahri = findSafeArenaPosition(world.room, w * 0.52, h * 0.26, 26, playerSpawn);
  const weapon = findSafeArenaPosition(world.room, sahri.x + 74, sahri.y + 38, 18, playerSpawn);
  const canteen = findSafeArenaPosition(world.room, sahri.x - 24, sahri.y + 16, 14, playerSpawn);
  return {
    roomId,
    x: sahri.x,
    y: sahri.y,
    secondaryX: weapon.x,
    secondaryY: weapon.y,
    decorX: canteen.x,
    decorY: canteen.y,
    facing: Math.PI * 0.5,
    teoPresent: false,
    entrySpoken: true,
    primaryDone: false,
    secondDone: false,
    secondOffered: false,
    bodyDone: false,
    radioState: 'off',
    sahriOutcome: 'alive',
    startleTimer: 0,
    kneelTimer: 0,
    bowTimer: 0,
    secondOfferTimer: 0,
    knockSeq: 0,
  };
}
