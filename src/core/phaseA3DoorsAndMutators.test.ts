import test from 'node:test';
import assert from 'node:assert/strict';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import { RELIC_MAP } from '../data/relics';
import type { ItemRarityTier } from '../data/rpgItemization';
import { EventBus } from '../engine/EventBus';
import { getRoomGoldDropMultiplier, getRoomXpMultiplier } from '../systems/encounterHooks';
import { deliverPromisedRoomReward, updateProgressionSystem } from '../systems/ProgressionSystem';
import {
  computeCombatGenRoomNumber,
  generateFreshStageNodeLayout,
  resolveStageNodeMutator,
} from './expedition/stageRoomBuilder';
import { enterStageNode } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import type { CombatDoorRewardTag, GameEvents } from './types';
import { World } from './World';

const RARITY_RANK: Readonly<Record<ItemRarityTier, number>> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  cursed: 3,
};

function resetRoomDrops(world: World): void {
  world.room.npc = null;
  world.room.weaponDrop = null;
  world.pickups = [];
  world.pendingRelicDraft = false;
}

function clearCurrentCombatRoom(world: World): void {
  world.enemies = [];
  for (let step = 0; step < 6 && !world.room.exitGate.unlocked; step++) {
    updateProgressionSystem(world, 0.95);
    world.enemies = [];
  }
  updateProgressionSystem(world, 1 / 60);
}

test('Normal combat nodes beyond Stage 1-1 Room 1 roll mutators/events while Stage 1-1 Room 1 stays clean', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());

  let sawMutator = false;
  let sawNpc = false;
  let sawWeaponPedestal = false;
  let sawSecretWall = false;

  for (let i = 0; i < 36; i++) {
    const seed = `A3_NORM_${i}`;
    const world = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(world, 'act_1_bastion', seed);
    const graph = world.runtime.stageGraph!;
    const startNode = graph.nodes[graph.startNodeId];

    // Stage 1-1 Room 1 stays clean (no mutator) for Minute-1 onboarding
    assert.equal(computeCombatGenRoomNumber(graph, startNode), 1);
    assert.equal(world.room.mutator, 'none', `Stage 1-1 Room 1 must remain unmutated for seed ${seed}`);

    const combatNodes = Object.values(graph.nodes).filter((n) => n.kind === 'combat');
    for (const node of combatNodes) {
      const genNum = computeCombatGenRoomNumber(graph, node);
      assert.ok(genNum >= 2, `Normal combat node ${node.id} must generate with roomNumber >= 2 (got ${genNum})`);
      assert.notEqual(genNum % 5, 0, `Normal combat node ${node.id} must not hit boss multiple of 5 (${genNum})`);

      const layout = generateFreshStageNodeLayout(world, graph, node, 'south');
      assert.equal(
        layout.mutator,
        resolveStageNodeMutator(graph, node),
        'Generated layout mutator must match pre-entry door mutator prediction',
      );
      if (layout.mutator !== 'none') sawMutator = true;
      if (layout.npc) sawNpc = true;
      if (layout.weaponDrop) sawWeaponPedestal = true;
      if (layout.secretWall) sawSecretWall = true;
    }
  }

  assert.equal(sawMutator, true, 'Normal combat rooms beyond Room 1 must roll room mutators');
  assert.equal(sawNpc, true, 'Normal combat rooms beyond Room 1 must be able to spawn NPCs');
  assert.equal(sawWeaponPedestal, true, 'Normal combat rooms beyond Room 1 must be able to spawn weapon pedestals');
  assert.equal(sawSecretWall, true, 'Normal combat rooms beyond Room 1 must be able to spawn secret walls');
});

test('Combat doors expose deterministic promised rewards and clearing the room delivers the exact matching reward', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());

  // 1. Determinism check across two identical seeded runs
  const worldA = new World(new EventBus<GameEvents>(3), 'A3_DET_SEED');
  const worldB = new World(new EventBus<GameEvents>(3), 'A3_DET_SEED');
  launchExpeditionFromCityHub(worldA, 'act_1_bastion', 'A3_DET_SEED');
  launchExpeditionFromCityHub(worldB, 'act_1_bastion', 'A3_DET_SEED');

  const doorsA = worldA.room.routeDoors ?? [];
  const doorsB = worldB.room.routeDoors ?? [];
  assert.ok(doorsA.length >= 1, 'Start room must have cardinal doors');
  assert.equal(doorsA.length, doorsB.length);

  const validRewards = new Set<CombatDoorRewardTag>(['relic', 'weapon', 'forge', 'gold_cache']);
  const graphA = worldA.runtime.stageGraph!;
  for (let i = 0; i < doorsA.length; i++) {
    assert.equal(doorsA[i].promisedReward, doorsB[i].promisedReward);
    assert.equal(doorsA[i].glyph, doorsB[i].glyph);
    assert.equal(doorsA[i].label, doorsB[i].label);
    assert.equal(doorsA[i].mutatorId, doorsB[i].mutatorId);
    const targetNode = graphA.nodes[doorsA[i].targetNodeId];
    if (targetNode && (targetNode.kind === 'combat' || targetNode.kind === 'elite')) {
      assert.ok(
        doorsA[i].promisedReward && validRewards.has(doorsA[i].promisedReward!),
        `Combat door ${doorsA[i].id} must expose a valid promisedReward`,
      );
    }
  }

  // 2. Clearing each of the 4 promised reward types delivers that exact reward
  const allRewards: readonly CombatDoorRewardTag[] = ['relic', 'weapon', 'forge', 'gold_cache'];
  for (const rewardTag of allRewards) {
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
    const world = new World(new EventBus<GameEvents>(3), `A3_DELIVER_${rewardTag}`);
    launchExpeditionFromCityHub(world, 'act_1_bastion', `A3_DELIVER_${rewardTag}`);
    const graph = world.runtime.stageGraph!;
    const combatNode = Object.values(graph.nodes).find((n) => n.kind === 'combat')!;
    combatNode.promisedReward = rewardTag;

    enterStageNode(world, combatNode.id, 'south', false);
    world.room.mutator = 'none';
    world.room.encounterSynergyName = '';
    resetRoomDrops(world);

    assert.equal(world.room.promisedReward, rewardTag);
    clearCurrentCombatRoom(world);
    assert.equal(world.room.exitGate.unlocked, true);
    assert.equal(world.room.promisedRewardDelivered, true);

    if (rewardTag === 'relic') {
      assert.equal(world.pendingRelicDraft, true, 'relic room must open relic draft on clear');
    } else if (rewardTag === 'weapon') {
      const drop = world.room.weaponDrop;
      assert.ok(drop && !drop.collected, 'weapon room must spawn weapon pedestal');
      assert.ok(drop.rolledItem, 'weapon pedestal must have a rolled item');
    } else if (rewardTag === 'forge') {
      const npc = world.room.npc;
      assert.ok(npc && npc.kind === 'blacksmith', 'forge room must spawn blacksmith anvil');
      assert.ok(npc.usesLeft >= 3, 'forge anvil must have >= 3 uses');
    } else if (rewardTag === 'gold_cache') {
      const shardPickups = world.pickups.filter((p) => p.kind === 'shard');
      const totalGold = shardPickups.reduce((sum, p) => sum + p.value, 0);
      assert.ok(shardPickups.length >= 4, 'gold_cache room must drop gold cache shards');
      assert.equal(totalGold, 24 + world.room.floorNumber * 10);
    }

    // Idempotency: calling deliverPromisedRoomReward again does not double-drop
    const pickupCountAfter = world.pickups.length;
    deliverPromisedRoomReward(world);
    assert.equal(world.pickups.length, pickupCountAfter);
  }
});

test('Mutated combat doors surface warning badges before entry and grant boosted risk/reward payouts', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());

  // 1. Locate a door leading to a mutated combat node and verify door badge matches entered room
  let foundMutatedDoor = false;
  for (let i = 0; i < 40 && !foundMutatedDoor; i++) {
    const seed = `A3_MUTDOOR_${i}`;
    const world = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(world, 'act_1_bastion', seed);
    const mutatedDoor = (world.room.routeDoors ?? []).find((d) => Boolean(d.mutatorId && d.mutatorId !== 'none'));
    if (!mutatedDoor) continue;

    foundMutatedDoor = true;
    assert.ok(mutatedDoor.mutatorLabel && mutatedDoor.mutatorLabel.length > 0);
    assert.ok(mutatedDoor.mutatorColor && mutatedDoor.mutatorColor.startsWith('#'));
    assert.ok(mutatedDoor.mutatorIcon && mutatedDoor.mutatorIcon.length > 0);

    const expectedMutator = mutatedDoor.mutatorId;
    const expectedReward = mutatedDoor.promisedReward;
    enterStageNode(world, mutatedDoor.targetNodeId, 'south', false);
    assert.equal(world.room.mutator, expectedMutator, 'Entered room mutator must match door warning');
    assert.equal(world.room.promisedReward, expectedReward, 'Entered room reward must match door reward');
  }
  assert.equal(foundMutatedDoor, true, 'Must find at least one mutated combat door across deterministic seeds');

  // 2. Verify +35% gold & XP multipliers on mutated rooms
  const multWorld = new World(new EventBus<GameEvents>(3), 'A3_MULT');
  launchExpeditionFromCityHub(multWorld, 'act_1_bastion', 'A3_MULT');
  multWorld.room.mutator = 'none';
  assert.equal(getRoomGoldDropMultiplier(multWorld), 1.0);
  assert.equal(getRoomXpMultiplier(multWorld), 1.0);

  multWorld.room.mutator = 'volatile_arena';
  assert.equal(getRoomGoldDropMultiplier(multWorld), ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult);
  assert.equal(getRoomXpMultiplier(multWorld), ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult);

  multWorld.room.mutator = 'cursed_bounty';
  assert.equal(getRoomGoldDropMultiplier(multWorld), ENCOUNTER_CONSTANTS.cursedBountyGoldMult);
  assert.equal(getRoomXpMultiplier(multWorld), ENCOUNTER_CONSTANTS.mutatorPayoutBonusMult);

  // 3. Compare unmutated vs mutated gold_cache clear payout (+35% gold & +35% XP)
  const runGoldCache = (mutated: boolean): { gold: number; xp: number } => {
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
    const w = new World(new EventBus<GameEvents>(3), 'A3_GOLD_CMP');
    launchExpeditionFromCityHub(w, 'act_1_bastion', 'A3_GOLD_CMP');
    const node = Object.values(w.runtime.stageGraph!.nodes).find((n) => n.kind === 'combat')!;
    node.promisedReward = 'gold_cache';
    enterStageNode(w, node.id, 'south', false);
    w.room.mutator = mutated ? 'volatile_arena' : 'none';
    w.room.encounterSynergyName = '';
    w.pickups = [];
    const xpBefore = w.rpgProfile.xp;
    clearCurrentCombatRoom(w);
    const gold = w.pickups.filter((p) => p.kind === 'shard').reduce((s, p) => s + p.value, 0);
    return { gold, xp: w.rpgProfile.xp - xpBefore };
  };

  const safeGold = runGoldCache(false);
  const mutGold = runGoldCache(true);
  assert.equal(mutGold.gold, Math.round(safeGold.gold * 1.35), 'Mutated gold_cache must grant +35% gold');
  assert.equal(mutGold.xp, Math.round(safeGold.xp * 1.35), 'Mutated room clear must grant +35% XP');

  // 4. Compare unmutated vs mutated weapon reward (+1 rarity tier)
  const runWeaponReward = (mutated: boolean): ItemRarityTier => {
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
    const w = new World(new EventBus<GameEvents>(3), 'A3_WEAP_CMP');
    launchExpeditionFromCityHub(w, 'act_1_bastion', 'A3_WEAP_CMP');
    const node = Object.values(w.runtime.stageGraph!.nodes).find((n) => n.kind === 'combat')!;
    node.promisedReward = 'weapon';
    enterStageNode(w, node.id, 'south', false);
    w.room.mutator = mutated ? 'volatile_arena' : 'none';
    resetRoomDrops(w);
    clearCurrentCombatRoom(w);
    const drop = w.room.weaponDrop;
    assert.ok(drop?.rolledItem);
    return drop.rolledItem.tier;
  };

  const safeTier = runWeaponReward(false);
  const mutTier = runWeaponReward(true);
  assert.ok(
    RARITY_RANK[mutTier] >= Math.min(4, RARITY_RANK[safeTier] + 1),
    `Mutated weapon pedestal must promote rarity tier (${safeTier} -> ${mutTier})`,
  );

  // 5. Mutated relic draft rolls rare/epic tier (+1 rarity tier over standard)
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const relicWorld = new World(new EventBus<GameEvents>(3), 'A3_RELIC_MUT');
  launchExpeditionFromCityHub(relicWorld, 'act_1_bastion', 'A3_RELIC_MUT');
  const offers = relicWorld.rollRelicDraft('mutated_2');
  assert.equal(offers.length, 3);
  for (const offer of offers) {
    const def = RELIC_MAP[offer.id];
    assert.ok(def);
    assert.notEqual(def.rarity, 'common', `Mutated relic draft must exclude common relic "${def.id}"`);
  }
});
