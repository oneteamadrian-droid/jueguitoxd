import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { createPickup } from '../entities/Pickup';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateMovementSystem } from '../systems/MovementSystem';
import { onStageRoomCleared } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { computeClassSkillModifiers } from './rpg/rpgClasses';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { RunStateMachine } from './RunStateMachine';
import { applyRunSuspendSave, bindRunSaveAutoClear, captureRunSuspendSave } from './save/runSaveSerializer';
import { loadRunSuspendSave, saveRunSuspendSave } from './save/runSaveStorage';
import { RUN_SAVE_STORAGE_KEY, type RunSaveStorageLike } from './save/runSaveTypes';
import type { GameEvents } from './types';
import { World } from './World';
import { createRunSessionState } from './world/runStateStore';

const createMemStorage = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

test('(a) Round-trip serialize -> JSON -> restore preserves graph, rooms, player, Set flags & RNG', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const store = createMemStorage();
  const w1 = new World(new EventBus<GameEvents>(3), 'SAVE_DET_01');
  launchExpeditionFromCityHub(w1, 'act_1_bastion', 'SAVE_DET_01');
  w1.enemies = []; w1.room.exitGate.unlocked = true;
  onStageRoomCleared(w1);
  w1.shards = 321; w1.player.triggerHeat = 0.65;
  w1.player.relics = { volatile_core: 2, blood_lens: 1 };
  w1.player.relicOrder = ['volatile_core', 'blood_lens'];
  w1.player.weaponCooldowns = { flick: 0.25, sniper: 0.9 };
  w1.player.classSkillMods = { ...computeClassSkillModifiers(w1.rpgProfile), flags: new Set(['stalker_blink', 'rift_echo']) };
  w1.rngs.combat.next(); w1.rngs.loot.next(); w1.rngs.ai.next();
  const snap = captureRunSuspendSave(w1, { ...createRunSessionState(), runKills: 14, runSeconds: 128 }, 'room_calm', 1700000000000);
  assert.ok(snap && saveRunSuspendSave(snap, store));
  const loaded = loadRunSuspendSave(store); assert.ok(loaded);

  const w2 = new World(new EventBus<GameEvents>(3), 'OTHER_SEED');
  const s2 = createRunSessionState();
  applyRunSuspendSave(w2, loaded, s2);
  assert.deepEqual(w2.runtime.stageGraph, w1.runtime.stageGraph);
  assert.deepEqual(w2.runtime.roomStatesByNodeId, w1.runtime.roomStatesByNodeId);
  assert.deepEqual(w2.player.relics, w1.player.relics);
  assert.deepEqual(w2.player.weaponCooldowns, w1.player.weaponCooldowns);
  assert.ok(w2.player.classSkillMods?.flags instanceof Set);
  assert.deepEqual([...w2.player.classSkillMods!.flags].sort(), ['rift_echo', 'stalker_blink']);
  assert.equal(w2.player.triggerHeat, 0.65);
  assert.equal(w2.enemies.length, 0); assert.equal(s2.runSeconds, 128);
  for (let i = 0; i < 5; i++) {
    assert.equal(w2.rngs.combat.next(), w1.rngs.combat.next());
    assert.equal(w2.rngs.loot.next(), w1.rngs.loot.next());
    assert.equal(w2.rngs.ai.next(), w1.rngs.ai.next());
  }
});

test('(b) Corrupt JSON or incompatible schemaVersion is safely discarded', () => {
  const store = createMemStorage();
  store.setItem(RUN_SAVE_STORAGE_KEY, '{corrupt_json');
  assert.equal(loadRunSuspendSave(store), null); assert.equal(store.getItem(RUN_SAVE_STORAGE_KEY), null);
  store.setItem(RUN_SAVE_STORAGE_KEY, JSON.stringify({ schemaVersion: 99, seed: 'BAD' }));
  assert.equal(loadRunSuspendSave(store), null); assert.equal(store.getItem(RUN_SAVE_STORAGE_KEY), null);
});

test('(c) Auto-clears suspend-save on gameover and blocks co-op saves', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const store = createMemStorage();
  const w = new World(new EventBus<GameEvents>(3), 'SAVE_END_01');
  launchExpeditionFromCityHub(w, 'act_1_bastion', 'SAVE_END_01');
  const fsm = new RunStateMachine(w.bus, 'playing');
  bindRunSaveAutoClear(w, store);
  const snap = captureRunSuspendSave(w, createRunSessionState(), 'room_entry');
  assert.ok(snap && saveRunSuspendSave(snap, store) && loadRunSuspendSave(store) !== null);
  fsm.transition('gameover');
  assert.equal(loadRunSuspendSave(store), null);
  w.netRole = 'host';
  assert.equal(captureRunSuspendSave(w, createRunSessionState(), 'room_entry'), null);
});

test('(d) After resuming, dashing and picking up gold work: the build keeps its special rules as a Set', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const store = createMemStorage();
  const w1 = new World(new EventBus<GameEvents>(3), 'SAVE_BUILD_01');
  launchExpeditionFromCityHub(w1, 'act_1_bastion', 'SAVE_BUILD_01');
  w1.enemies = [];
  const snap = captureRunSuspendSave(w1, createRunSessionState(), 'room_entry');
  assert.ok(snap && saveRunSuspendSave(snap, store));
  const w2 = new World(new EventBus<GameEvents>(3), 'OTHER_SEED');
  applyRunSuspendSave(w2, loadRunSuspendSave(store)!);
  assert.ok(w2.player.buildSnapshot?.itemBonuses.specialRules instanceof Set);

  const input = new InputManager();
  input.setVirtualMove(1, 0);
  input.triggerVirtualDash();
  updateMovementSystem(w2, input, 1 / 60);
  assert.ok(w2.player.dashTimer > 0, 'he dashes');
  const { shards } = w2;
  w2.pickups = [createPickup(w2.allocId(), 'shard', w2.player.x, w2.player.y, 0, 0, 5)];
  updateCollisionSystem(w2, 1 / 60);
  assert.equal(w2.pickups.length, 0);
  assert.ok(w2.shards > shards, 'and picks up the gold');
});
