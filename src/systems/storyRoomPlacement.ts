/**
 * Act 1 story room stage reservation (`reserveStoryRoom`) and safe per-room anchor placement.
 * Solo only; deterministic via isolated stage RNG (zero DOM, zero Math.random).
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { CardinalDir, StageGraph, StageGraphNode } from '../core/expedition/stageGraphGenerator';
import { oppositeDirection } from '../core/room/roomGeometry';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import {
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
  if (!squad || squad.assignedAllyId !== 'teo') return false;
  return squad.decision === 'sacrificed' || squad.wound.state === 'retired';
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

/**
 * Books 1 unseen eligible Act 1 story room (`kind: 'historia'`) on a free adjacent 5x5 cell
 * branching off the critical path (`dist 1..2` preferred so cadence stays <= 3 combat rooms).
 * Never replaces start, boss, miniboss, safe/refuge, acecho, duelo, horda_media, cambia, or truce.
 */
export function reserveStoryRoom(world: World, graph: StageGraph): StageGraphNode | null {
  if (graph.actId !== 'act_1_bastion') return null;
  if (world.netRole !== 'solo' || world.players.length !== 1 || world.runtime.activeIncursionProfile) return null;

  const st = ensureStoryRoomsState(world);
  const eligible = getEligibleAct1StoryRooms(graph.stageIndex).filter((id) => !st.seenRoomIds.includes(id));
  if (eligible.length === 0) return null;

  const rng = new SeededRng(`${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:story_room`);
  const storyRoomId: Act1StoryRoomId = rng.pick(eligible);

  const exitNode = graph.nodes[graph.exitNodeId];
  const maxParentDist = exitNode ? exitNode.distanceFromStart - 1 : 2;
  const allNodes = graph.nodeOrder.map((id) => graph.nodes[id]).filter((n): n is StageGraphNode => Boolean(n));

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
  st.seenRoomIds.push(storyRoomId);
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
      bodyDone: false,
      radioState: 'off',
      sahriOutcome: 'alive',
      startleTimer: 0,
      kneelTimer: 0,
      bowTimer: 0,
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
      bodyDone: false,
      radioState: 'static',
      sahriOutcome: 'alive',
      startleTimer: 0,
      kneelTimer: 0,
      bowTimer: 0,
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
    bodyDone: false,
    radioState: 'off',
    sahriOutcome: 'alive',
    startleTimer: 0,
    kneelTimer: 0,
    bowTimer: 0,
    knockSeq: 0,
  };
}
