import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import {
  resolveSlotKey,
  setActiveCampaignSlotId,
  startNewCampaignInSlot,
} from '../core/save/campaignSlots';
import { loadRunSuspendSave } from '../core/save/runSaveStorage';
import { RUN_SAVE_STORAGE_KEY, type RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
} from '../core/save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../core/save/worldSaveTypes';
import { BASTION_REGION_ID } from '../core/worldRegion/bastionAct1Loader';
import { createEnemy } from '../entities/Enemy';
import { getPlayerAmmo } from './ammo';
import { applyBastionRefugeEntry, buildRefugeAmmoHint } from './bastionRefugeSystem';
import { getPlayerMedkitState } from './medkitSystem';
import { enterWorldRegion } from './worldRegionRuntime';

function createMemStorage(): RunSaveStorageLike & { keys: () => string[] } {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
    keys: () => [...m.keys()],
  };
}

test('Entering a Bastión refuge refills medkits, gives ammo hint, spawns 0 enemies, and autosaves to active slot', () => {
  const store = createMemStorage();
  startNewCampaignInSlot('slot-2', store, 1000);
  setActiveCampaignSlotId('slot-2', store);
  resetWorldSaveV2CacheForTest(null);

  const world = new World(new EventBus<GameEvents>(2), 'REFUGE_01');
  enterWorldRegion(world, BASTION_REGION_ID, 'bastion_r2_puesto_relevo', 'from_s2');
  world.player.unlockedWeapons = ['sniper'];
  world.player.activeWeapon = 'sniper';

  // Drain medkits and ammo reserve, inject a stray enemy to prove refuge guarantees 0 enemies
  const med = getPlayerMedkitState(world, world.player);
  med.charges = 0;
  const ammo = getPlayerAmmo(world, world.player);
  ammo.reserve.light = 0;
  ammo.reserve.heavy = 0;
  ammo.reserve.explosive = 0;
  world.enemies.push(createEnemy(world.allocId(), 'swarmer', { x: 400, y: 400 }, 1, world.rngs.ai));

  const session = createRunSessionState();
  const res = applyBastionRefugeEntry(world, 'bastion_r2_puesto_relevo', {
    session,
    storage: store,
    nowMs: 2500,
  });

  assert.equal(res.enteredRefuge, true);
  assert.equal(res.slotId, 'slot-2');
  assert.equal(res.medkitsAdded, med.maxCharges);
  assert.equal(getPlayerMedkitState(world, world.player).charges, med.maxCharges);
  assert.equal(res.enemiesCleared, 1);
  assert.equal(world.enemies.length, 0);
  assert.equal(res.autosavedWorld, true);
  assert.equal(res.autosavedRun, true);
  assert.ok(res.ammoHint && /Munición escasa/i.test(res.ammoHint));

  // Verify autosave landed in slot-2 keys and did NOT pollute slot-1
  assert.ok(store.getItem(resolveSlotKey(WORLD_SAVE_STORAGE_KEY, 'slot-2')) !== null);
  assert.ok(store.getItem(resolveSlotKey(RUN_SAVE_STORAGE_KEY, 'slot-2')) !== null);
  assert.equal(store.getItem(resolveSlotKey(RUN_SAVE_STORAGE_KEY, 'slot-1')), null);

  const loadedWorld = loadWorldSaveV2(store);
  assert.ok(loadedWorld.discoveredSectors.includes('bastion_r2_puesto_relevo'));
  const loadedRun = loadRunSuspendSave(store);
  assert.equal(loadedRun?.activeRegionId, BASTION_REGION_ID);
  assert.equal(loadedRun?.activeSectorId, 'bastion_r2_puesto_relevo');

  // When reserve is topped up, ammo hint reflects readiness
  ammo.reserve.light = 999;
  ammo.reserve.heavy = 999;
  ammo.reserve.explosive = 999;
  assert.match(buildRefugeAmmoHint(world, world.player), /reserva lista/i);
});

test('applyBastionRefugeEntry ignores non-refuge sectors', () => {
  const store = createMemStorage();
  const world = new World(new EventBus<GameEvents>(2), 'NON_REFUGE');
  enterWorldRegion(world, BASTION_REGION_ID, 'bastion_b1_puerta_dique', 'from_r1');
  const med = getPlayerMedkitState(world, world.player);
  med.charges = 0;

  const res = applyBastionRefugeEntry(world, 'bastion_b1_puerta_dique', { storage: store });
  assert.equal(res.enteredRefuge, false);
  assert.equal(res.medkitsAdded, 0);
  assert.equal(res.autosavedWorld, false);
  assert.equal(getPlayerMedkitState(world, world.player).charges, 0);
});
