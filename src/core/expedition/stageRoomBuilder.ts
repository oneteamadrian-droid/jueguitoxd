/**
 * Cardinal Door Placement, Fresh Node Room Layout Builder, Safe Entry Spawn,
 * and Stage Minimap HUD Snapshot Builder for 5-Stage Expeditions.
 */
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
import { formatDoorReward } from '../../data/doorRewards';
import { ROOM_MUTATOR_MAP } from '../../data/encounters';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import { getDoorWeaponRarityShift } from '../../systems/combatDoorRewards';
import { assignRoomLight } from '../../systems/roomLamps';
import { ARENA_CONFIG } from '../config';
import { generateBonusRoomLayout, generateRoomLayout, oppositeDirection } from '../RoomGenerator';
import { buildDoorExclusionZone, buildExitGate, rectsOverlap } from '../room/roomGeometry';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import type { ExitDirection, RoomLayout, RoomShape, Vec2 } from '../types';
import type { World } from '../World';
import { DOOR_REWARD_META, type PhysicalRouteDoor } from '../world/runDoors';
import type { ActNodeKind, DoorRewardKind } from '../world/runMap';
import { findSafeArenaPosition } from '../world/worldGeometry';
import { isDoorRewardNode, type CardinalDir, type StageGraph, type StageGraphNode } from './stageGraphGenerator';

const CARDINAL_ORDER: readonly CardinalDir[] = ['north', 'east', 'south', 'west'];
const OPEN_CENTER_SHAPES: readonly RoomShape[] = ['octagonal', 'cross', 'gallery'];

function nodeRewardKind(node: StageGraphNode): DoorRewardKind {
  if (node.doorReward) return node.doorReward;
  if (node.kind === 'miniboss' || node.kind === 'boss') return 'boss';
  if (node.kind === 'elite') return 'elite';
  if (node.kind === 'shop') return node.npcKind === 'healer' ? 'heal' : 'forge';
  if (node.kind === 'sanctuary') return 'relic';
  if (node.kind === 'treasure') return 'weapon';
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

/** Promise shown on the door of an uncleared combat/elite room: reward glyph, exact text and mutator. */
function buildDoorPromise(
  graph: StageGraph,
  target: StageGraphNode,
): Pick<PhysicalRouteDoor, 'glyph' | 'accentColor' | 'sublabel' | 'rewardLabel' | 'mutatorId'> | null {
  if (!target.doorReward || target.cleared) return null;
  const mutatorId = target.mutator && target.mutator !== 'none' ? target.mutator : undefined;
  const reward = DOOR_REWARD_META[target.doorReward];
  const rewardLabel = formatDoorReward(target.doorReward, Boolean(mutatorId), graph.stageIndex);
  return {
    glyph: reward.glyph,
    accentColor: target.kind === 'elite' ? STAGE_NODE_META.elite.color : reward.accentColor,
    sublabel: mutatorId ? ROOM_MUTATOR_MAP[mutatorId].shortDesc : 'Sin mutador.',
    rewardLabel,
    ...(mutatorId ? { mutatorId } : {}),
  };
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
    const isStory = target.kind === 'historia';
    const sublabel = isStory
      ? (target.visited ? 'EXPLORADA' : 'PASO')
      : target.cleared
        ? 'DESPEJADA · VOLVER'
        : target.visited
          ? 'EXPLORADA'
          : meta.riskSkulls > 0
            ? `${meta.label.toUpperCase()} · ${'☠'.repeat(meta.riskSkulls)}`
            : `${meta.label.toUpperCase()} · SEGURA`;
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
      riskSkulls: target.cleared ? 0 : meta.riskSkulls,
      label: isStory ? meta.label : target.cleared ? `${meta.label} ✓` : meta.label,
      sublabel,
      glyph: meta.glyph,
      accentColor: target.cleared ? '#2ea893' : meta.color,
      ...buildDoorPromise(graph, target),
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
      label: isFinalStage ? 'REGRESAR A AMARRA' : `ETAPA ${formatShortActStage(graph.actOrder, nextStage)}`,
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
    layout = generateBonusRoomLayout(seedTag, uniqueNum, graph.stageIndex, entryDir, graph.biomeIndex, graph.actOrder);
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
  } else if (node.kind === 'historia') {
    layout = generateRoomLayout(seedTag, 1, entryDir, undefined, graph.biomeIndex, 'octagonal');
    layout.isEliteRoom = false;
    layout.isBossRoom = false;
    layout.mutator = 'none';
    layout.riskSkulls = 0;
    layout.hazardSpawns = [];
    layout.biomeTrapSpawns = [];
    layout.obstacles = [];
    layout.lightKind = 'penumbra';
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
    const doorDirections = CARDINAL_ORDER.filter((d) => node.neighbors[d]);
    if (node.isStageExit) doorDirections.push(pickUnusedWallForPortal(node, entryDir));
    // Room 1 (no random NPCs/pedestals) or 3 (elite): eligibility is explicit, never a progression index.
    layout = generateRoomLayout(seedTag, node.kind === 'elite' ? 3 : 1, entryDir, undefined, graph.biomeIndex, shape, {
      mutator: node.mutator ?? 'none',
      ...(isDoorRewardNode(node)
        ? {
            secretWall: {
              seed: seedTag,
              doorDirections,
              extraChanceBonus: computeRpgDerivedBonuses(world.rpgProfile).secretChanceBonus,
            },
          }
        : {}),
    });
    layout.isEliteRoom = node.kind === 'elite';
    layout.isBossRoom = false;
    layout.riskSkulls = STAGE_NODE_META[node.kind].riskSkulls;
    if (node.kind === 'elite' && !layout.weaponDrop) {
      const wRng = new SeededRng(`${seedTag}:elite_weapon`);
      const pos = findSafeArenaPosition(layout, layout.width * 0.5, layout.height * 0.5, 30);
      layout.weaponDrop = {
        weaponId: rollWeightedWeaponDrop(wRng, graph.stageIndex, ['flick'], 'pedestal'),
        x: pos.x,
        y: pos.y,
        radius: 26,
        collected: false,
      };
    }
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
      getDoorWeaponRarityShift(node),
    );
  }
  buildCardinalStageDoors(graph, node, layout);
  assignRoomLight(world, graph, node, layout);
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
