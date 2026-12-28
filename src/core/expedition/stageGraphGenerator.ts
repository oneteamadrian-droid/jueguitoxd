/**
 * Deterministic 5x5 Orthogonal Stage Graph Generator (6-8 connected rooms per stage)
 * and Pure Graph Validator (`validateStageGraph`).
 * Uses an isolated map RNG (`${seed}:act:${actId}:stage:${stageIndex}:graph`) — never consumes combat/loot RNG.
 */
import type { BossArchetypeId, ExitDirection, RoomNpcKind } from '../types';
import type { Act1StoryRoomId } from '../../data/act1StoryRooms';
import { getCampaignActById, type CampaignActId } from '../../data/campaignActs';
import {
  getExpeditionStageDef,
  isUsefulOptionalKind,
  selectStageMinibossId,
  type ExpeditionStageIndex,
  type StageNodeKind,
} from '../../data/expeditionStages';
import { COMBAT_DOOR_REWARDS, type CombatDoorReward } from '../../data/doorRewards';
import { rollEligibleRoomMutator, type RoomMutatorId } from '../../data/encounters';
import { SeededRng } from '../../engine/SeededRng';
import { oppositeDirection } from '../room/roomGeometry';

export type CardinalDir = ExitDirection;

const DIRS: ReadonlyArray<{ dir: CardinalDir; dx: number; dy: number }> = [
  { dir: 'north', dx: 0, dy: -1 },
  { dir: 'south', dx: 0, dy: 1 },
  { dir: 'east', dx: 1, dy: 0 },
  { dir: 'west', dx: -1, dy: 0 },
];

const DELTA_BY_DIR: Readonly<Record<CardinalDir, { dx: number; dy: number }>> = {
  north: { dx: 0, dy: -1 },
  south: { dx: 0, dy: 1 },
  east: { dx: 1, dy: 0 },
  west: { dx: -1, dy: 0 },
};

export interface StageGraphNode {
  id: string;
  gridX: number;
  gridY: number;
  kind: StageNodeKind;
  distanceFromStart: number;
  isCriticalPath: boolean;
  isStageExit: boolean;
  neighbors: Partial<Record<CardinalDir, string>>;
  bossArchetypeId?: BossArchetypeId;
  npcKind?: RoomNpcKind;
  /** Pre-rolled danger of a non-start combat/elite node (absent in saves older than door rewards). */
  mutator?: RoomMutatorId;
  /** Reward promised on this node's door; only non-start combat/elite nodes have one. */
  doorReward?: CombatDoorReward;
  doorRewardClaimed?: boolean;
  /** Fixed encounter booked for this node (`systems/stalkRoom.ts`, `systems/duelRoom.ts`). Absent in older saves. */
  encounterKind?: 'acecho' | 'duelo';
  /** Act 1 story room booked for a `historia` node (`systems/storyRoomSystem.ts`). Absent in older saves. */
  storyRoomId?: Act1StoryRoomId;
  visited: boolean;
  cleared: boolean;
}

export interface StageGraph {
  seed: string;
  actId: CampaignActId;
  actOrder: number;
  actRoman: string;
  stageIndex: ExpeditionStageIndex;
  biomeIndex: number;
  gridSize: 5;
  startNodeId: string;
  exitNodeId: string;
  currentNodeId: string;
  stageExitUnlocked: boolean;
  nodes: Record<string, StageGraphNode>;
  nodeOrder: string[];
}

export interface StageGraphValidation {
  ok: boolean;
  errors: string[];
  nodeCount: number;
  reachableCount: number;
  criticalPathLength: number;
}

const cellId = (x: number, y: number): string => `n_${x}_${y}`;
const inGrid = (x: number, y: number): boolean => x >= 0 && x < 5 && y >= 0 && y < 5;

function makeNode(x: number, y: number, dist: number, isCriticalPath: boolean): StageGraphNode {
  return {
    id: cellId(x, y),
    gridX: x,
    gridY: y,
    kind: 'combat',
    distanceFromStart: dist,
    isCriticalPath,
    isStageExit: false,
    neighbors: {},
    visited: false,
    cleared: false,
  };
}

function linkNodes(a: StageGraphNode, b: StageGraphNode, dir: CardinalDir): void {
  a.neighbors[dir] = b.id;
  b.neighbors[oppositeDirection(dir)] = a.id;
}

function buildSpine(rng: SeededRng, spineLen: number): { nodes: Record<string, StageGraphNode>; order: string[] } {
  for (let attempt = 0; attempt < 24; attempt++) {
    const nodes: Record<string, StageGraphNode> = {};
    const order: string[] = [];
    let cx = 2;
    let cy = 2;
    const start = makeNode(cx, cy, 0, true);
    start.kind = 'start';
    start.visited = true;
    nodes[start.id] = start;
    order.push(start.id);

    let stuck = false;
    for (let step = 1; step < spineLen; step++) {
      const cands = DIRS.filter(({ dx, dy }) => inGrid(cx + dx, cy + dy) && !nodes[cellId(cx + dx, cy + dy)]);
      if (cands.length === 0) {
        stuck = true;
        break;
      }
      const outward = cands.filter(
        ({ dx, dy }) => Math.abs(cx + dx - 2) + Math.abs(cy + dy - 2) >= Math.abs(cx - 2) + Math.abs(cy - 2),
      );
      const chosen = outward.length > 0 && rng.chance(0.78) ? rng.pick(outward) : rng.pick(cands);
      const next = makeNode(cx + chosen.dx, cy + chosen.dy, step, true);
      linkNodes(nodes[cellId(cx, cy)], next, chosen.dir);
      nodes[next.id] = next;
      order.push(next.id);
      cx += chosen.dx;
      cy += chosen.dy;
    }
    if (!stuck) return { nodes, order };
  }

  // Deterministic guaranteed-valid fallback spine on 5x5
  const nodes: Record<string, StageGraphNode> = {};
  const order: string[] = [];
  const coords: ReadonlyArray<[number, number]> = [[2, 2], [2, 1], [3, 1], [4, 1], [4, 0]];
  for (let i = 0; i < Math.min(spineLen, coords.length); i++) {
    const [x, y] = coords[i];
    const n = makeNode(x, y, i, true);
    if (i === 0) { n.kind = 'start'; n.visited = true; }
    nodes[n.id] = n;
    order.push(n.id);
    if (i > 0) {
      const prev = nodes[order[i - 1]];
      const d = DIRS.find((c) => c.dx === x - prev.gridX && c.dy === y - prev.gridY)!;
      linkNodes(prev, n, d.dir);
    }
  }
  return { nodes, order };
}

function attachOptionalBranches(
  rng: SeededRng,
  nodes: Record<string, StageGraphNode>,
  order: string[],
  exitNodeId: string,
  targetRooms: number,
): void {
  const maxAllowedDist = nodes[exitNodeId].distanceFromStart - 1;
  let guard = 0;
  while (order.length < targetRooms && guard < 120) {
    guard += 1;
    const parents = order.map((id) => nodes[id]).filter((n) => n.id !== exitNodeId && n.distanceFromStart < maxAllowedDist);
    const pool = parents.length > 0 ? parents : order.map((id) => nodes[id]).filter((n) => n.id !== exitNodeId);
    const parent = rng.pick(pool);
    const freeDirs = DIRS.filter(({ dx, dy }) => inGrid(parent.gridX + dx, parent.gridY + dy) && !nodes[cellId(parent.gridX + dx, parent.gridY + dy)]);
    if (freeDirs.length === 0) continue;
    const chosen = rng.pick(freeDirs);
    const child = makeNode(parent.gridX + chosen.dx, parent.gridY + chosen.dy, parent.distanceFromStart + 1, false);
    linkNodes(parent, child, chosen.dir);
    nodes[child.id] = child;
    order.push(child.id);
  }
}

export function isDoorRewardNode(node: StageGraphNode): boolean {
  return node.kind === 'combat' || node.kind === 'elite';
}

/** Combat/elite rooms one step farther from the start: the choices offered by this room's forward doors. */
export function getForwardCombatNodes(graph: Pick<StageGraph, 'nodes'>, node: StageGraphNode): StageGraphNode[] {
  return Object.values(node.neighbors)
    .map((id) => graph.nodes[id])
    .filter((n) => Boolean(n) && n.distanceFromStart > node.distanceFromStart && isDoorRewardNode(n));
}

/**
 * Puts a branch hanging off the critical path in slot 1, the slot that always becomes combat/elite.
 * Its sibling on the critical path is always combat, so the pair is the stage's guaranteed fork.
 */
function reserveForkBranch(nodes: Record<string, StageGraphNode>, branches: StageGraphNode[]): void {
  const hangsOffCriticalPath = (b: StageGraphNode): boolean =>
    Object.values(b.neighbors).some((id) => nodes[id].isCriticalPath && nodes[id].distanceFromStart < b.distanceFromStart);
  if (branches.length < 2 || hangsOffCriticalPath(branches[1])) return;
  const forkIdx = branches.findIndex(hangsOffCriticalPath);
  if (forkIdx >= 0) [branches[1], branches[forkIdx]] = [branches[forkIdx], branches[1]];
}

/** Pre-rolls every door promise: a mutator per node, and rewards that never repeat between sibling doors. */
function assignDoorPromises(rng: SeededRng, nodes: Record<string, StageGraphNode>, order: readonly string[]): void {
  for (const id of order) {
    if (isDoorRewardNode(nodes[id])) nodes[id].mutator = rollEligibleRoomMutator(rng);
  }
  for (const id of order) {
    const siblings = getForwardCombatNodes({ nodes }, nodes[id]);
    const elites = siblings.filter((n) => n.kind === 'elite');
    for (const elite of elites) elite.doorReward = 'weapon';
    const pool = rng.shuffle(COMBAT_DOOR_REWARDS.filter((r) => elites.length === 0 || r !== 'weapon'));
    siblings
      .filter((n) => n.kind === 'combat')
      .forEach((n, i) => {
        n.doorReward = pool[i];
      });
  }
}

/** Generates a deterministic connected 5x5 orthogonal StageGraph (6..8 rooms) via isolated map RNG. */
export function generateStageGraph(
  seed: string,
  actId: CampaignActId,
  stageIndex: ExpeditionStageIndex,
  biomeIndexOverride?: number,
): StageGraph {
  const act = getCampaignActById(actId);
  const def = getExpeditionStageDef(stageIndex);
  const rng = new SeededRng(`${seed}:act:${act.id}:stage:${stageIndex}:graph`);
  const targetRooms = Math.max(6, Math.min(8, rng.int(def.minRooms, def.maxRooms)));
  const spineLen = targetRooms >= 8 ? (rng.chance(0.5) ? 5 : 4) : 4;

  const { nodes, order } = buildSpine(rng, spineLen);
  const startNodeId = order[0];
  const exitNodeId = order[order.length - 1];
  attachOptionalBranches(rng, nodes, order, exitNodeId, targetRooms);

  const exitNode = nodes[exitNodeId];
  exitNode.isStageExit = true;
  exitNode.kind = def.finaleKind;
  if (stageIndex === 3) exitNode.bossArchetypeId = selectStageMinibossId(seed, act.id, act.bossId);
  else if (stageIndex === 5) exitNode.bossArchetypeId = act.bossId;

  const branches = order.map((id) => nodes[id]).filter((n) => !n.isCriticalPath);
  rng.shuffle(branches);
  reserveForkBranch(nodes, branches);

  if (branches.length > 0) {
    branches[0].kind = def.requirePrepNode
      ? (rng.chance(0.55) ? 'shop' : 'sanctuary')
      : rng.pick(['treasure', 'shop', 'sanctuary'] as const);
    if (branches[0].kind === 'shop') branches[0].npcKind = rng.chance(0.58) ? 'blacksmith' : 'healer';
  }
  if (branches.length > 1) {
    branches[1].kind = def.allowOptionalElite ? 'elite' : 'combat';
  }
  for (let i = 2; i < branches.length; i++) {
    const roll = rng.next();
    if (roll < 0.35) branches[i].kind = 'treasure';
    else if (roll < 0.6) branches[i].kind = 'sanctuary';
    else if (roll < 0.8) { branches[i].kind = 'shop'; branches[i].npcKind = rng.chance(0.5) ? 'blacksmith' : 'healer'; }
    else branches[i].kind = 'combat';
  }
  assignDoorPromises(rng, nodes, order);

  return {
    seed,
    actId: act.id,
    actOrder: act.order,
    actRoman: act.roman,
    stageIndex,
    biomeIndex: biomeIndexOverride ?? act.biomeIndex,
    gridSize: 5,
    startNodeId,
    exitNodeId,
    currentNodeId: startNodeId,
    stageExitUnlocked: false,
    nodes,
    nodeOrder: order,
  };
}

/** Pure validator verifying connectivity, critical path, N<->S/E<->W reciprocity, zero void doors, and stage rules. */
export function validateStageGraph(graph: StageGraph): StageGraphValidation {
  const errors: string[] = [];
  const allNodes = Object.values(graph.nodes);
  const nodeCount = allNodes.length;
  const act = getCampaignActById(graph.actId);

  const maxAllowedNodes = allNodes.some((n) => n.kind === 'historia') ? 9 : 8;
  if (nodeCount < 6 || nodeCount > maxAllowedNodes) errors.push(`Expected 6-${maxAllowedNodes} nodes, got ${nodeCount}`);
  const start = graph.nodes[graph.startNodeId];
  const exit = graph.nodes[graph.exitNodeId];
  if (!start || start.kind !== 'start') errors.push('Missing valid start node');
  if (!exit || !exit.isStageExit || graph.exitNodeId === graph.startNodeId) errors.push('Missing valid stage exit node');

  const seenCoords = new Set<string>();
  for (const node of allNodes) {
    if (!inGrid(node.gridX, node.gridY)) errors.push(`Node ${node.id} outside 5x5 grid`);
    const ck = `${node.gridX},${node.gridY}`;
    if (seenCoords.has(ck)) errors.push(`Duplicate grid cell ${ck}`);
    seenCoords.add(ck);

    for (const [rawDir, targetId] of Object.entries(node.neighbors)) {
      if (!targetId) continue;
      const dir = rawDir as CardinalDir;
      const target = graph.nodes[targetId];
      if (!target) { errors.push(`Void door from ${node.id} (${dir}) -> ${targetId}`); continue; }
      const opp = oppositeDirection(dir);
      if (target.neighbors[opp] !== node.id) errors.push(`Non-reciprocal edge ${node.id} (${dir}) <-> ${target.id} (${opp})`);
      const d = DELTA_BY_DIR[dir];
      if (target.gridX !== node.gridX + d.dx || target.gridY !== node.gridY + d.dy) {
        errors.push(`Geometry mismatch on edge ${node.id} -> ${target.id} (${dir})`);
      }
    }
  }

  const distById = new Map<string, number>();
  if (start) {
    const q: string[] = [start.id];
    distById.set(start.id, 0);
    for (let head = 0; head < q.length; head++) {
      const cur = graph.nodes[q[head]];
      const cd = distById.get(cur.id) ?? 0;
      for (const nextId of Object.values(cur.neighbors)) {
        if (!nextId || !graph.nodes[nextId] || distById.has(nextId)) continue;
        distById.set(nextId, cd + 1);
        q.push(nextId);
      }
    }
  }
  const reachableCount = distById.size;
  if (reachableCount !== nodeCount) errors.push(`Graph disconnected: ${reachableCount}/${nodeCount} reachable`);

  const exitDist = exit ? (distById.get(exit.id) ?? -1) : -1;
  let maxDist = 0;
  for (const d of distById.values()) if (d > maxDist) maxDist = d;
  if (exitDist <= 0) errors.push('Exit node unreachable from start');
  else if (exitDist < maxDist) errors.push(`Exit distance (${exitDist}) is not farthest (${maxDist})`);

  if (!allNodes.some((n) => !n.isCriticalPath && isUsefulOptionalKind(n.kind))) {
    errors.push('Missing useful optional branch (treasure/shop/sanctuary)');
  }
  if (graph.stageIndex === 1 && allNodes.some((n) => n.kind === 'elite')) {
    errors.push('Stage X-1 must not contain elite nodes');
  }
  if (graph.stageIndex === 3 && (!exit || exit.kind !== 'miniboss' || !exit.bossArchetypeId || exit.bossArchetypeId === act.bossId)) {
    errors.push('Stage X-3 exit must be a miniboss distinct from Act main boss');
  }
  if (graph.stageIndex === 4 && !allNodes.some((n) => n.kind === 'shop' || n.kind === 'sanctuary')) {
    errors.push('Stage X-4 must contain a preparation node (shop or sanctuary)');
  }
  if (graph.stageIndex === 5 && (!exit || exit.kind !== 'boss' || exit.bossArchetypeId !== act.bossId)) {
    errors.push('Stage X-5 exit must be Act main boss');
  }

  let hasFork = false;
  for (const node of allNodes) {
    const hasPromise = Boolean(node.doorReward) && node.mutator !== undefined;
    if (hasPromise !== isDoorRewardNode(node)) errors.push(`Node ${node.id} (${node.kind}) has a wrong door promise`);
    if (node.kind === 'elite' && node.doorReward !== 'weapon') errors.push(`Elite ${node.id} must promise a weapon`);
    const forward = getForwardCombatNodes(graph, node);
    if (new Set(forward.map((n) => n.doorReward)).size !== forward.length) {
      errors.push(`Repeated reward on sibling doors of ${node.id}`);
    }
    if (forward.length >= 2) hasFork = true;
  }
  if (!hasFork) errors.push('Missing a fork with 2+ forward combat doors');

  return { ok: errors.length === 0, errors, nodeCount, reachableCount, criticalPathLength: Math.max(0, exitDist + 1) };
}
