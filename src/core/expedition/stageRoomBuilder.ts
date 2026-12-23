/**
 * Cardinal Door Placement, Fresh Node Room Layout Builder, Safe Entry Spawn,
 * and Stage Minimap HUD Snapshot Builder for 5-Stage Expeditions.
 */
import { ROOM_MUTATOR_MAP, rollRoomMutator } from '../../data/encounters';
import {
  ACT_COMPLETE_TARGET_ID,
  EXPEDITION_STAGES_PER_ACT,
  formatActStageLabel,
  formatShortActStage,
  STAGE_ADVANCE_TARGET_ID,
  STAGE_NODE_META,
  type ExpeditionStageIndex,
  type StageMinimapEdge,
  type StageMinimapNode,
  type StageMinimapSnapshot,
} from '../../data/expeditionStages';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import { ARENA_CONFIG } from '../config';
import { generateBonusRoomLayout, generateRoomLayout, oppositeDirection } from '../RoomGenerator';
import { buildDoorExclusionZone, buildExitGate, rectsOverlap } from '../room/roomGeometry';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import type { CombatDoorRewardTag, ExitDirection, RoomLayout, RoomMutatorId, RoomShape, Vec2 } from '../types';
import type { World } from '../World';
import type { PhysicalRouteDoor } from '../world/runDoors';
import type { ActNodeKind, DoorRewardKind } from '../world/runMap';
import type { CardinalDir, StageGraph, StageGraphNode } from './stageGraphGenerator';

const CARDINAL_ORDER: readonly CardinalDir[] = ['north', 'east', 'south', 'west'];
const OPEN_CENTER_SHAPES: readonly RoomShape[] = ['octagonal', 'cross', 'gallery'];
const COMBAT_REWARD_POOL: readonly CombatDoorRewardTag[] = ['relic', 'weapon', 'forge', 'gold_cache'];

export const COMBAT_DOOR_REWARD_META: Readonly<
  Record<CombatDoorRewardTag, { rewardKind: DoorRewardKind; glyph: string; label: string; accentColor: string }>
> = {
  relic: { rewardKind: 'relic', glyph: '✦', label: 'RELIQUIA', accentColor: '#c084fc' },
  weapon: { rewardKind: 'weapon', glyph: '⚔', label: 'ARMA', accentColor: '#38bdf8' },
  forge: { rewardKind: 'forge', glyph: '⚒', label: 'FORJA', accentColor: '#fb923c' },
  gold_cache: { rewardKind: 'gold', glyph: '◈', label: 'ORO', accentColor: '#fbbf24' },
};

function nodeRewardKind(node: StageGraphNode): DoorRewardKind {
  if (node.kind === 'miniboss' || node.kind === 'boss') return 'boss';
  if (node.kind === 'shop') return node.npcKind === 'healer' ? 'heal' : 'forge';
  if (node.kind === 'sanctuary') return 'relic';
  if (node.kind === 'treasure') return 'weapon';
  if (node.promisedReward) return COMBAT_DOOR_REWARD_META[node.promisedReward].rewardKind;
  if (node.kind === 'elite') return 'elite';
  return 'gold';
}

function nodeActKind(node: StageGraphNode): ActNodeKind {
  if (node.kind === 'miniboss' || node.kind === 'boss') return 'boss';
  if (node.kind === 'elite') return 'elite';
  if (node.kind === 'shop') return node.npcKind === 'healer' ? 'shop' : 'blacksmith';
  if (node.kind === 'sanctuary') return 'sanctuary';
  if (node.kind === 'start') return 'start';
  return 'combat';
}

export function computeUniqueStageRoomNumber(graph: StageGraph, nodeId: string): number {
  const idx = Math.max(0, graph.nodeOrder.indexOf(nodeId));
  return (graph.actOrder - 1) * 50 + (graph.stageIndex - 1) * 10 + (idx + 1);
}

/**
 * Returns the progression room index passed to `generateRoomLayout` for combat/elite/start nodes.
 * Keeps Stage 1-1 Room 1 at index 1 (clean onboarding, no mutator), while all subsequent combat
 * rooms use >= 2 (avoiding boss multiples of 5) so mutators, NPCs, weapon pedestals, and secret walls spawn.
 */
export function computeCombatGenRoomNumber(graph: StageGraph, node: StageGraphNode): number {
  const isStage1Start = graph.actOrder === 1 && graph.stageIndex === 1 && node.id === graph.startNodeId;
  if (isStage1Start) return 1;
  const uniqueNum = computeUniqueStageRoomNumber(graph, node.id);
  if (node.kind === 'elite') {
    const base = Math.max(3, uniqueNum);
    return base % 5 === 0 ? base + 3 : base;
  }
  const base = Math.max(2, uniqueNum);
  return base % 5 === 0 ? base + 1 : base;
}

/** Deterministically resolves the combat door reward tag for a stage node (zero Math.random). */
export function resolveStageNodePromisedReward(
  graph: StageGraph,
  node: StageGraphNode,
): CombatDoorRewardTag | undefined {
  if (node.kind !== 'combat' && node.kind !== 'elite') return undefined;
  if (node.promisedReward) return node.promisedReward;
  const seedTag = `${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:${node.id}:reward`;
  const resolved = new SeededRng(seedTag).pick(COMBAT_REWARD_POOL);
  node.promisedReward = resolved;
  return resolved;
}

/** Deterministically resolves a combat node's room mutator before entry so doors can display it accurately. */
export function resolveStageNodeMutator(graph: StageGraph, node: StageGraphNode): RoomMutatorId {
  if (node.kind !== 'combat' && node.kind !== 'elite' && node.kind !== 'start') return 'none';
  const genRoomNum = computeCombatGenRoomNumber(graph, node);
  if (genRoomNum <= 1) return 'none';
  const seedTag = `${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:${node.id}`;
  return rollRoomMutator(new SeededRng(`${seedTag}:mutator`), genRoomNum, false, false);
}

/** Safe spawn point opposite the crossed door with wide anti-retrigger buffer for 1-4 players. */
export function buildSafeDoorEntrySpawn(
  entryDir: ExitDirection,
  width: number,
  height: number,
  wall: number,
): Vec2 {
  const safeMargin = wall + 124;
  if (entryDir === 'north') return { x: Math.round(width * 0.5), y: safeMargin };
  if (entryDir === 'south') return { x: Math.round(width * 0.5), y: height - safeMargin };
  if (entryDir === 'east') return { x: width - safeMargin, y: Math.round(height * 0.5) };
  return { x: safeMargin, y: Math.round(height * 0.5) };
}

function pickUnusedWallForPortal(node: StageGraphNode, entryDir: ExitDirection): CardinalDir {
  const preferred = oppositeDirection(entryDir);
  if (!node.neighbors[preferred]) return preferred;
  return CARDINAL_ORDER.find((d) => !node.neighbors[d]) ?? preferred;
}

export function buildCardinalStageDoors(
  graph: StageGraph,
  node: StageGraphNode,
  layout: RoomLayout,
): PhysicalRouteDoor[] {
  const wall = ARENA_CONFIG.wallThickness;
  const doors: PhysicalRouteDoor[] = [];

  for (const dir of CARDINAL_ORDER) {
    const neighborId = node.neighbors[dir];
    if (!neighborId) continue;
    const target = graph.nodes[neighborId];
    if (!target) continue;
    const gate = buildExitGate(dir, layout.width, layout.height, wall);
    const meta = STAGE_NODE_META[target.kind];
    const promisedReward = resolveStageNodePromisedReward(graph, target);
    const rewardMeta = promisedReward ? COMBAT_DOOR_REWARD_META[promisedReward] : null;
    const mutatorId: RoomMutatorId = !target.cleared ? resolveStageNodeMutator(graph, target) : 'none';
    const hasMutator = mutatorId !== 'none';
    const mutMeta = hasMutator ? ROOM_MUTATOR_MAP[mutatorId] : null;
    const riskSkulls = target.cleared
      ? 0
      : (Math.min(3, meta.riskSkulls + (hasMutator ? 1 : 0)) as 0 | 1 | 2 | 3);

    let label = target.cleared ? `${meta.label} ✓` : meta.label;
    let sublabel = target.cleared
      ? 'DESPEJADA · VOLVER'
      : target.visited
        ? 'EXPLORADA'
        : riskSkulls > 0
          ? `${meta.label.toUpperCase()} · ${'☠'.repeat(riskSkulls)}`
          : `${meta.label.toUpperCase()} · SEGURA`;
    let glyph = meta.glyph;
    let accentColor = target.cleared ? '#2ea893' : meta.color;

    if (rewardMeta) {
      glyph = rewardMeta.glyph;
      if (!target.cleared) {
        accentColor = rewardMeta.accentColor;
        label = target.kind === 'elite' ? `ÉLITE · ${rewardMeta.label}` : rewardMeta.label;
        if (hasMutator && mutMeta) {
          const payoutHint =
            promisedReward === 'relic' || promisedReward === 'weapon' ? '+1 RAREZA' : '+35% BOTÍN';
          sublabel = `${mutMeta.icon} ${mutMeta.name.toUpperCase()} · ${payoutHint}`;
        } else {
          sublabel =
            target.kind === 'elite'
              ? `RECOMPENSA: ${rewardMeta.label} · ${'☠'.repeat(riskSkulls)}`
              : `RECOMPENSA: ${rewardMeta.label}`;
        }
      } else {
        label = `${rewardMeta.label} ✓`;
      }
    }

    doors.push({
      id: `stage-door-${dir}-${target.id}`,
      targetNodeId: target.id,
      direction: dir,
      x: gate.x,
      y: gate.y,
      width: gate.width,
      height: gate.height,
      rewardKind: nodeRewardKind(target),
      nodeKind: nodeActKind(target),
      riskSkulls,
      label,
      sublabel,
      glyph,
      accentColor,
      promisedReward,
      mutatorId: hasMutator ? mutatorId : undefined,
      mutatorLabel: mutMeta?.name,
      mutatorColor: mutMeta?.accentColor,
      mutatorIcon: mutMeta?.icon,
    });
  }

  if (node.isStageExit) {
    const portalDir = pickUnusedWallForPortal(node, layout.entryDirection);
    const gate = buildExitGate(portalDir, layout.width, layout.height, wall);
    const isFinalStage = graph.stageIndex >= EXPEDITION_STAGES_PER_ACT;
    const nextStage = Math.min(EXPEDITION_STAGES_PER_ACT, graph.stageIndex + 1) as ExpeditionStageIndex;
    doors.push({
      id: isFinalStage ? `act-complete-${graph.actId}` : `stage-advance-${nextStage}`,
      targetNodeId: isFinalStage ? ACT_COMPLETE_TARGET_ID : STAGE_ADVANCE_TARGET_ID,
      direction: portalDir,
      x: gate.x,
      y: gate.y,
      width: gate.width,
      height: gate.height,
      rewardKind: 'boss',
      nodeKind: 'boss',
      riskSkulls: 0,
      label: isFinalStage ? 'REGRESAR AL HUB' : `ETAPA ${formatShortActStage(graph.actOrder, nextStage)}`,
      sublabel: isFinalStage ? 'ACTO COMPLETADO' : 'PORTAL DE AVANCE',
      glyph: isFinalStage ? '★' : '❖',
      accentColor: '#fde047',
      biomeForkIndex: graph.biomeIndex,
    });
  }

  const doorZones = doors.map((d) => buildDoorExclusionZone(d.direction, layout.width, layout.height, wall));
  layout.wallBlocks = layout.wallBlocks.filter((wb) => !doorZones.some((z) => rectsOverlap(wb, z, 12)));
  layout.obstacles = layout.obstacles.filter((ob) => !doorZones.some((z) => rectsOverlap(ob, z, 18)));
  layout.routeDoors = doors;

  const primary =
    doors.find((d) => d.targetNodeId === STAGE_ADVANCE_TARGET_ID || d.targetNodeId === ACT_COMPLETE_TARGET_ID) ??
    doors[0];
  if (primary) {
    layout.exitGate.direction = primary.direction;
    layout.exitGate.x = primary.x;
    layout.exitGate.y = primary.y;
    layout.exitGate.width = primary.width;
    layout.exitGate.height = primary.height;
  }
  return doors;
}

export function generateFreshStageNodeLayout(
  world: World,
  graph: StageGraph,
  node: StageGraphNode,
  entryDir: ExitDirection,
): RoomLayout {
  const wall = ARENA_CONFIG.wallThickness;
  const uniqueNum = computeUniqueStageRoomNumber(graph, node.id);
  const seedTag = `${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:${node.id}`;
  const shapeRng = new SeededRng(`${seedTag}:shape`);
  let layout: RoomLayout;

  if (node.kind === 'sanctuary') {
    layout = generateBonusRoomLayout(seedTag, uniqueNum, graph.stageIndex, entryDir, graph.biomeIndex);
    layout.isBonusRoom = true;
  } else if (node.kind === 'miniboss' || node.kind === 'boss') {
    layout = generateRoomLayout(seedTag, 5, entryDir, undefined, graph.biomeIndex, 'cathedral');
    layout.isBossRoom = true;
    layout.isEliteRoom = false;
    layout.riskSkulls = 3;
  } else if (node.kind === 'shop') {
    const npcKind = node.npcKind ?? 'blacksmith';
    layout = generateRoomLayout(seedTag, 2, entryDir, npcKind, graph.biomeIndex, 'octagonal');
    layout.isEliteRoom = false;
    layout.mutator = 'none';
    layout.riskSkulls = 0;
    if (!layout.npc) {
      layout.npc = { kind: npcKind, x: Math.round(layout.width * 0.5), y: Math.round(layout.height * 0.45), radius: 30, usesLeft: 3 };
    }
  } else if (node.kind === 'treasure') {
    layout = generateRoomLayout(seedTag, 2, entryDir, undefined, graph.biomeIndex, 'octagonal');
    layout.isEliteRoom = false;
    layout.mutator = 'none';
    layout.riskSkulls = 0;
    if (!layout.weaponDrop) {
      const wRng = new SeededRng(`${seedTag}:treasure_weapon`);
      const wId = rollWeightedWeaponDrop(wRng, graph.stageIndex, world.player?.unlockedWeapons ?? ['flick'], 'pedestal');
      layout.weaponDrop = { weaponId: wId, x: Math.round(layout.width * 0.5), y: Math.round(layout.height * 0.48), radius: 26, collected: false };
    }
  } else {
    const shape = shapeRng.pick(OPEN_CENTER_SHAPES);
    const genRoomNum = computeCombatGenRoomNumber(graph, node);
    const plannedMutator = resolveStageNodeMutator(graph, node);
    layout = generateRoomLayout(seedTag, genRoomNum, entryDir, undefined, graph.biomeIndex, shape, plannedMutator);
    layout.isEliteRoom = node.kind === 'elite';
    layout.isBossRoom = false;
    layout.mutator = plannedMutator;
    layout.riskSkulls = Math.min(3, STAGE_NODE_META[node.kind].riskSkulls + (plannedMutator !== 'none' ? 1 : 0)) as 0 | 1 | 2 | 3;
    layout.promisedReward = resolveStageNodePromisedReward(graph, node);
    layout.promisedRewardDelivered = false;
  }

  layout.roomNumber = uniqueNum;
  layout.floorNumber = graph.stageIndex;
  layout.roomsInCurrentStage = graph.nodeOrder.length;
  layout.routeNodeId = node.id;
  layout.entryDirection = entryDir;
  layout.playerSpawn = buildSafeDoorEntrySpawn(entryDir, layout.width, layout.height, wall);

  if (layout.weaponDrop && !layout.weaponDrop.rolledItem) {
    const itemRng = new SeededRng(`${seedTag}:pedestal:${layout.weaponDrop.weaponId}`);
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    layout.weaponDrop.rolledItem = rollWeaponItemInstance(
      itemRng,
      layout.weaponDrop.weaponId,
      graph.stageIndex,
      world.rpgProfile.attributes.luck,
      bonuses.lootRarityShift,
      'Pedestal',
    );
  }
  buildCardinalStageDoors(graph, node, layout);
  return layout;
}

export function buildStageMinimapSnapshot(world: World): StageMinimapSnapshot | null {
  const graph = world.runtime.stageGraph;
  if (!graph) return null;

  const discoveredIds = new Set<string>();
  for (const id of graph.nodeOrder) {
    const n = graph.nodes[id];
    if (!n || !n.visited) continue;
    discoveredIds.add(n.id);
    for (const neighborId of Object.values(n.neighbors)) {
      if (neighborId) discoveredIds.add(neighborId);
    }
  }

  const nodes: StageMinimapNode[] = [];
  let clearedCount = 0;
  for (const id of graph.nodeOrder) {
    const n = graph.nodes[id];
    if (!n) continue;
    if (n.cleared) clearedCount += 1;
    if (!discoveredIds.has(n.id)) continue;
    nodes.push({
      id: n.id,
      x: n.gridX,
      y: n.gridY,
      kind: n.kind,
      visited: n.visited,
      cleared: n.cleared,
      discovered: true,
      current: n.id === graph.currentNodeId,
      isStageExit: n.isStageExit,
    });
  }

  const edges: StageMinimapEdge[] = [];
  const seenEdges = new Set<string>();
  for (const id of graph.nodeOrder) {
    const a = graph.nodes[id];
    if (!a) continue;
    for (const targetId of Object.values(a.neighbors)) {
      if (!targetId) continue;
      const key = a.id < targetId ? `${a.id}|${targetId}` : `${targetId}|${a.id}`;
      if (seenEdges.has(key)) continue;
      seenEdges.add(key);
      const b = graph.nodes[targetId];
      if (!b || (!a.visited && !b.visited)) continue;
      edges.push({ fromX: a.gridX, fromY: a.gridY, toX: b.gridX, toY: b.gridY, discovered: true });
    }
  }

  return {
    actId: graph.actId,
    actOrder: graph.actOrder,
    actRoman: graph.actRoman,
    stageIndex: graph.stageIndex,
    stageLabel: formatActStageLabel(graph.actRoman, graph.actOrder, graph.stageIndex),
    shortStageLabel: formatShortActStage(graph.actOrder, graph.stageIndex),
    gridSize: graph.gridSize,
    currentNodeId: graph.currentNodeId,
    clearedCount,
    totalNodes: graph.nodeOrder.length,
    stageExitUnlocked: graph.stageExitUnlocked,
    nodes,
    edges,
  };
}
