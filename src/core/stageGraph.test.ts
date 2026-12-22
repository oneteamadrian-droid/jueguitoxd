import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { STAGE_ADVANCE_TARGET_ID, type ExpeditionStageIndex } from '../data/expeditionStages';
import { EventBus } from '../engine/EventBus';
import { createPickup } from '../entities/Pickup';
import { BOSS_PATTERN_REGISTRY } from '../systems/enemyAI/bosses/bossPatternRegistry';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { generateStageGraph, validateStageGraph } from './expedition/stageGraphGenerator';
import { enterStageNode } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { bindCampaignCombatTracker } from './rpg/campaignAndContracts';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import type { GameEvents } from './types';
import { World } from './World';

test('(a) 250 seeds pass validateStageGraph and enforce X-3 miniboss & X-5 Act boss rules', () => {
  for (let i = 0; i < 250; i++) {
    const act = CAMPAIGN_ACTS[i % CAMPAIGN_ACTS.length];
    const stage = ((i % 5) + 1) as ExpeditionStageIndex;
    const g = generateStageGraph(`STAGE_SEED_${i}`, act.id, stage);
    const v = validateStageGraph(g);
    assert.equal(v.ok, true, `Seed ${i} (${act.id} s${stage}): ${v.errors.join('; ')}`);
    const exit = g.nodes[g.exitNodeId];
    if (stage === 3) {
      assert.ok(exit.kind === 'miniboss' && exit.bossArchetypeId && exit.bossArchetypeId in BOSS_PATTERN_REGISTRY && exit.bossArchetypeId !== act.bossId);
    } else if (stage === 5) {
      assert.ok(exit.kind === 'boss' && exit.bossArchetypeId === act.bossId);
    }
  }
});

test('(b) Backtracking A -> B -> A preserves cleared status, 0 respawned enemies, and untouched pickups', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world = new World(new EventBus<GameEvents>(3), 'BACKTRACK1');
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'BACKTRACK1');
  const g = world.runtime.stageGraph!;
  const roomA = g.currentNodeId;
  const clearAllWaves = (w: World): void => {
    w.enemies = [];
    for (let step = 0; step < 6 && !w.room.exitGate.unlocked; step++) {
      updateProgressionSystem(w, 0.95);
      w.enemies = [];
    }
    updateProgressionSystem(w, 1 / 60);
  };
  clearAllWaves(world);
  assert.equal(world.room.exitGate.unlocked, true);
  assert.equal(g.nodes[roomA].cleared, true);
  world.pickups.push(createPickup(world.allocId(), 'shard', world.room.width * 0.5, world.room.height * 0.5, 0, 0, 77));

  const doorToB = world.room.routeDoors!.find((d) => d.targetNodeId !== roomA && Boolean(g.nodes[d.targetNodeId]))!;
  world.loadNextCombatRoom(doorToB.id);
  assert.equal(g.currentNodeId, doorToB.targetNodeId);
  clearAllWaves(world);

  const doorBackToA = world.room.routeDoors!.find((d) => d.targetNodeId === roomA)!;
  world.loadNextCombatRoom(doorBackToA.id);
  assert.equal(g.currentNodeId, roomA);
  assert.ok(g.nodes[roomA].cleared && world.enemies.length === 0 && world.room.exitGate.unlocked && world.pickups.some((p) => p.value === 77));
});

test('(c) Clearing X-1..X-4 advances stages and only clearing X-5 completes the Act', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world = new World(new EventBus<GameEvents>(3), 'FIVE_STAGES');
  bindCampaignCombatTracker(world);
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'FIVE_STAGES');
  for (let s = 1; s <= 4; s++) {
    const g = world.runtime.stageGraph!;
    assert.equal(g.stageIndex, s);
    enterStageNode(world, g.exitNodeId, 'south', false);
    world.enemies = [];
    for (let step = 0; step < 6 && !world.room.exitGate.unlocked; step++) {
      updateProgressionSystem(world, 0.95);
      world.enemies = [];
    }
    updateProgressionSystem(world, 1 / 60);
    assert.equal(world.rpgProfile.campaignState?.completedActIds.includes('act_1_bastion'), false);
    const portal = world.room.routeDoors!.find((d) => d.targetNodeId === STAGE_ADVANCE_TARGET_ID)!;
    world.loadNextCombatRoom(portal.id);
    assert.equal(world.runtime.stageGraph!.stageIndex, s + 1);
  }
  enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south', false);
  world.enemies = [];
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.rpgProfile.campaignState?.completedActIds.includes('act_1_bastion'), true);
});
