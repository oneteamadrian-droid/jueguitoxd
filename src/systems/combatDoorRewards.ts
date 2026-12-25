/**
 * Delivers the reward promised on a combat door, exactly once, when the room's final wave is cleared.
 * The stage graph node is the single source of truth (promise, mutator and claimed flag), so it survives
 * backtracking, suspend saves and co-op room sync without extra state.
 */
import type { StageGraphNode } from '../core/expedition/stageGraphGenerator';
import { computeRpgDerivedBonuses } from '../core/rpg/rpgCharacter';
import { rollWeaponItemInstance } from '../core/rpg/rpgItemization';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import {
  computeDoorGoldReward,
  DOOR_REWARD_BALANCE,
  formatDoorReward,
  getDoorForgeUses,
  isMutatedRoom,
} from '../data/doorRewards';
import { PICKUP_ROLE_HEX } from '../data/visualPalette';
import { rollWeightedWeaponDrop } from '../data/weapons';
import { SeededRng } from '../engine/SeededRng';

function getCurrentNode(world: World): StageGraphNode | undefined {
  const graph = world.runtime.stageGraph;
  return graph?.nodes[graph.currentNodeId];
}

/** The room has one pedestal slot: while a promised weapon is pending, no other source may take it. */
export function isWeaponPedestalReserved(world: World): boolean {
  const node = getCurrentNode(world);
  return node?.doorReward === 'weapon' && !node.doorRewardClaimed;
}

/** Tier shift for the weapon promised by a node (+1 rarity in mutated rooms). */
export function getDoorWeaponRarityShift(node: StageGraphNode): number {
  return isMutatedRoom(node.mutator) ? DOOR_REWARD_BALANCE.mutatedWeaponRarityShift : 0;
}

function spawnRewardWeapon(world: World, node: StageGraphNode, stageIndex: number, x: number, y: number): void {
  const rng = new SeededRng(`${world.seed}:door_weapon:${world.room.roomNumber}`);
  const weaponId = rollWeightedWeaponDrop(rng, stageIndex, world.player.unlockedWeapons, 'pedestal');
  world.room.weaponDrop = {
    weaponId,
    x,
    y,
    radius: 26,
    collected: false,
    rolledItem: rollWeaponItemInstance(
      rng,
      weaponId,
      stageIndex,
      world.rpgProfile.attributes.luck,
      computeRpgDerivedBonuses(world.rpgProfile).lootRarityShift,
      'Pedestal',
      getDoorWeaponRarityShift(node),
    ),
  };
}

/** Call every tick: no-op until the exits open, and again once the current node's reward was claimed. */
export function deliverDoorReward(world: World): void {
  const graph = world.runtime.stageGraph;
  const node = getCurrentNode(world);
  if (!graph || !node?.doorReward || node.doorRewardClaimed || !world.room.exitGate.unlocked) return;
  // Another source (e.g. the Guardian) queued a relic draft this tick: wait so neither draft swallows the other.
  if (node.doorReward === 'relic' && world.pendingRelicDraft) return;

  const mutated = isMutatedRoom(node.mutator);
  const { width, height, playerSpawn } = world.room;
  const pos = findSafeArenaPosition(world.room, width * 0.5, height * 0.5, 30, playerSpawn);
  node.doorRewardClaimed = true;

  if (node.doorReward === 'relic') {
    world.encounter.doorRelicDraftActive = true;
    world.pendingRelicDraft = true;
  } else if (node.doorReward === 'forge') {
    world.room.npc = { kind: 'blacksmith', x: pos.x, y: pos.y, radius: 30, usesLeft: getDoorForgeUses(mutated) };
  } else if (node.doorReward === 'gold') {
    world.shards += computeDoorGoldReward(graph.stageIndex, mutated);
  } else if (node.kind !== 'elite') {
    // Elite rooms already hold their promised pedestal since generation.
    spawnRewardWeapon(world, node, graph.stageIndex, pos.x, pos.y);
  }

  world.spawnShockwave(pos.x, pos.y, 96, PICKUP_ROLE_HEX, 0.36);
  world.spawnFloatingText(
    width * 0.5,
    height * 0.5 - 56,
    `PREMIO · ${formatDoorReward(node.doorReward, mutated, graph.stageIndex)}`,
    PICKUP_ROLE_HEX,
    'callout',
    1.2,
  );
}

/** True while the open (or queued) relic draft is a mutated room's door reward. */
export function isUpgradedDoorRelicDraft(world: World): boolean {
  return Boolean(world.encounter.doorRelicDraftActive) && isMutatedRoom(getCurrentNode(world)?.mutator);
}

/** Context key of a mid-run relic draft; its prefix selects the relic tier in `rollRelicDraft`. */
export function resolveMidRunDraftContext(world: World): string {
  const graph = world.runtime.stageGraph;
  if (world.encounter.doorRelicDraftActive) return isUpgradedDoorRelicDraft(world) ? 'door_upgraded' : 'door';
  if (world.room.isBonusRoom) return 'obelisk';
  if (graph && graph.stageIndex === 1 && graph.currentNodeId === graph.startNodeId) return 'room1';
  return `secret_${world.room.roomNumber}`;
}

/** Text of the reward still waiting in the current room, or '' when there is none. */
export function getPendingDoorRewardLabel(world: World): string {
  const node = getCurrentNode(world);
  if (!node?.doorReward || node.doorRewardClaimed) return '';
  return formatDoorReward(node.doorReward, isMutatedRoom(node.mutator), world.room.floorNumber);
}
