/**
 * Room-level route integration: initializes ActRouteGraph per stage, resolves chosen multi-door /
 * biome-fork transitions, specializes rooms for chosen Act nodes (Shop, Blacksmith, Event, Elite,
 * Weapon, Heal), places BFS-validated physical route doors, and ensures >= 1 secret wall per biome.
 */
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { SeededRng } from '../../engine/SeededRng';
import { createPickup } from '../../entities/Pickup';
import { ARENA_CONFIG } from '../config';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import type { ExitDirection, RoomNpcKind } from '../types';
import type { World } from '../World';
import { placeRouteDoorsForRoom, type PhysicalRouteDoor } from './runDoors';
import {
  generateActRouteGraph,
  getFactionAffinityForBiome,
  rollNarrativeLandmark,
  type ActRouteNode,
} from './runMap';
import { rollValidatedSecretWallForRoom } from './secretRooms';

export function initActGraphForStage(world: World, stageNumber: number): void {
  const graph = generateActRouteGraph(world.seed, stageNumber, world.route.biomeOverrideIndex ?? undefined);
  world.route.actGraph = graph;
  world.route.currentNodeId = graph.startNodeId;
  world.route.visitedNodeIds = [graph.startNodeId];
  world.route.pendingNodeId = null;
  if (!world.route.biomeHistory.some((entry) => entry.stage === stageNumber)) {
    world.route.biomeHistory.push({
      stage: stageNumber,
      biomeId: graph.biomeId,
      biomeName: graph.biomeName,
      factionAffinity: getFactionAffinityForBiome(graph.biomeId),
    });
  }
}

export function resolveDoorTransition(
  world: World,
  nextStage: number,
  nextRoomInStage: number,
  chosenDoorId?: string,
): {
  chosenDoor: PhysicalRouteDoor | undefined;
  exitDirection: ExitDirection;
  targetNode: ActRouteNode | undefined;
  forcedNpc: RoomNpcKind | undefined;
} {
  const doors = world.room.routeDoors ?? [];
  const chosenDoor = chosenDoorId ? doors.find((d) => d.id === chosenDoorId) ?? doors[0] : doors[0];
  const exitDirection: ExitDirection = chosenDoor?.direction ?? world.room.exitGate.direction;

  world.doorVote = null;
  world.selectedRouteDoorId = null;

  if (chosenDoor?.biomeForkIndex !== undefined) {
    world.route.biomeOverrideIndex = chosenDoor.biomeForkIndex;
    if (!world.route.biomeHistory.some((b) => b.stage === nextStage)) {
      world.route.biomeHistory.push({
        stage: nextStage,
        biomeId: world.room.biomeId,
        biomeName: chosenDoor.biomeForkName ?? chosenDoor.label,
        factionAffinity: chosenDoor.factionAffinity ?? 'sigil_conclave',
      });
    }
  }

  let targetNode: ActRouteNode | undefined;
  let forcedNpc: RoomNpcKind | undefined;

  if (nextStage !== world.room.floorNumber || !world.route.actGraph || chosenDoor?.biomeForkIndex !== undefined) {
    initActGraphForStage(world, nextStage);
    targetNode = world.route.actGraph?.nodeMap[world.route.currentNodeId];
  } else {
    const graph = world.route.actGraph;
    if (nextRoomInStage >= ARENA_CONFIG.roomsPerStage) {
      targetNode = graph.nodeMap[graph.bossNodeId];
    } else if (chosenDoor && graph.nodeMap[chosenDoor.targetNodeId]) {
      targetNode = graph.nodeMap[chosenDoor.targetNodeId];
    } else {
      const cur = graph.nodeMap[world.route.currentNodeId];
      const fallbackId = cur?.nextNodeIds[0];
      targetNode = fallbackId ? graph.nodeMap[fallbackId] : undefined;
    }

    if (targetNode) {
      world.route.currentNodeId = targetNode.id;
      if (!world.route.visitedNodeIds.includes(targetNode.id)) {
        world.route.visitedNodeIds.push(targetNode.id);
      }
      if (targetNode.kind === 'shop') forcedNpc = 'healer';
      else if (targetNode.kind === 'blacksmith') forcedNpc = 'blacksmith';
    }
  }

  return { chosenDoor, exitDirection, targetNode, forcedNpc };
}

export function decorateRoomWithRouteAndSecrets(world: World, targetNode?: ActRouteNode): void {
  const room = world.room;
  const graph = world.route.actGraph;

  if (targetNode && !room.isBossRoom && !room.isBonusRoom) {
    room.routeNodeId = targetNode.id;
    if (targetNode.kind === 'elite') {
      if (room.floorNumber >= 2 || room.roomInStage === 3) {
        room.isEliteRoom = true;
      }
      room.riskSkulls = Math.max(room.riskSkulls ?? 1, targetNode.riskSkulls) as 0 | 1 | 2 | 3;
    }
    if ((targetNode.kind === 'event' || targetNode.kind === 'sanctuary') && !room.narrativeLandmark) {
      room.narrativeLandmark = rollNarrativeLandmark(
        world.seed,
        room.floorNumber * 17 + room.roomNumber,
        room.width,
        room.height,
        [room.playerSpawn, ...(room.npc ? [{ x: room.npc.x, y: room.npc.y }] : [])],
        [...room.wallBlocks, ...room.obstacles],
        true,
      );
    }
    if (targetNode.rewardKind === 'weapon' && !room.weaponDrop) {
      const wRng = new SeededRng(`${world.seed}:nodeweapon:${room.roomNumber}`);
      const wId = rollWeightedWeaponDrop(wRng, room.floorNumber, world.player?.unlockedWeapons ?? ['flick'], 'pedestal');
      room.weaponDrop = {
        weaponId: wId,
        x: Math.round(room.width * 0.5),
        y: Math.round(room.height * 0.42),
        radius: 24,
        collected: false,
      };
    }
    if (targetNode.rewardKind === 'heal') {
      world.pickups.push(
        createPickup(world.allocId(), 'vitality', room.playerSpawn.x + 48, room.playerSpawn.y - 24, 0, 0, 1),
      );
    }
  } else if (graph) {
    room.routeNodeId = room.isBossRoom ? graph.bossNodeId : world.route.currentNodeId;
  }

  // Roll deterministic RPG itemization affixes/rarity onto room weapon pedestals
  if (room.weaponDrop && !room.weaponDrop.rolledItem) {
    const itemRng = new SeededRng(`${world.seed}:pedestal_item:${room.roomNumber}:${room.weaponDrop.weaponId}`);
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    room.weaponDrop.rolledItem = rollWeaponItemInstance(
      itemRng,
      room.weaponDrop.weaponId,
      room.floorNumber,
      world.rpgProfile.attributes.luck,
      bonuses.lootRarityShift,
      'Pedestal',
    );
  }

  // Place 1-3 BFS-validated physical route doors on distinct walls
  if (graph && !room.isBonusRoom) {
    const curNode = graph.nodeMap[room.routeNodeId ?? world.route.currentNodeId] ?? graph.nodeMap[graph.startNodeId];
    let nextNodes: ActRouteNode[] = [];
    if (room.isBossRoom) {
      nextNodes = [graph.nodeMap[graph.startNodeId]];
    } else if (room.roomInStage >= ARENA_CONFIG.roomsPerStage - 1) {
      nextNodes = [graph.nodeMap[graph.bossNodeId]];
    } else {
      const rawNext = curNode.nextNodeIds
        .map((id) => graph.nodeMap[id])
        .filter((n): n is ActRouteNode => Boolean(n && n.kind !== 'boss'));
      if (rawNext.length >= 2) {
        nextNodes = rawNext.slice(0, 3);
      } else {
        const unvisited = graph.nodes.filter(
          (n) => n.kind !== 'boss' && n.kind !== 'start' && !world.route.visitedNodeIds.includes(n.id),
        );
        const merged = [...rawNext, ...unvisited.filter((u) => !rawNext.some((r) => r.id === u.id))];
        nextNodes = merged.length > 0 ? merged.slice(0, 2) : [graph.nodeMap[graph.bossNodeId]];
      }
    }
    const doors = placeRouteDoorsForRoom(room, nextNodes);
    room.routeDoors = doors;
    if (doors.length > 0) {
      room.exitGate.direction = doors[0].direction;
      room.exitGate.x = doors[0].x;
      room.exitGate.y = doors[0].y;
      room.exitGate.width = doors[0].width;
      room.exitGate.height = doors[0].height;
    }
  }

  // Guarantee >= 1 cracked secret wall per biome (never in boss/bonus rooms), non-overlapping doors/cutouts
  if (!room.isBossRoom && !room.isBonusRoom) {
    const bonuses = computeRpgDerivedBonuses(world.rpgProfile);
    const occupied = (room.routeDoors ?? []).map((d) => d.direction);
    room.secretWall = rollValidatedSecretWallForRoom({
      runSeed: world.seed,
      stageNumber: room.floorNumber,
      roomNumber: room.roomNumber,
      roomInStage: room.roomInStage,
      isBossRoom: room.isBossRoom,
      isBonusRoom: room.isBonusRoom,
      entryDirection: room.entryDirection,
      occupiedDirections: occupied.length > 0 ? occupied : [room.exitGate.direction],
      width: room.width,
      height: room.height,
      wall: ARENA_CONFIG.wallThickness,
      wallBlocks: room.wallBlocks,
      extraChanceBonus: bonuses.secretChanceBonus,
    });
  } else {
    room.secretWall = null;
  }
}
