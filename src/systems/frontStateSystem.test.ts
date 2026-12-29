import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import {
  advanceFrontOnPlayerDeathWake,
  createDefaultWorldSaveV2,
  handleSemiOpenWorldDeath,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  saveWorldSaveV2,
  validateWorldSaveV2,
} from '../core/save/worldSaveStore';
import { EventBus } from '../engine/EventBus';
import {
  advanceFront,
  BASTION_CANONICAL_SECTORS,
  BASTION_REFUGE_SECTOR_IDS,
  BASTION_REGION_ID,
  createInitialFrontState,
  getBastionSectorOwner,
  getSectorSpawnProfileForOwner,
  isBastionRefugeSector,
} from './frontStateSystem';

function memStore() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

function diffOwnerKeys(a: Record<string, string>, b: Record<string, string>): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => a[k] !== b[k]);
}

test('1. Initial Bastión front map is deterministic, has all 3 owners, and keeps refuges Pacto', () => {
  assert.equal(BASTION_REGION_ID, 'bastionAct1');
  const f1 = createInitialFrontState();
  const f2 = createInitialFrontState();
  assert.deepEqual(f1, f2);
  assert.equal(f1.step, 0);

  const uniqueOwners = new Set(Object.values(f1.owners));
  assert.ok(uniqueOwners.has('pacto'));
  assert.ok(uniqueOwners.has('marea'));
  assert.ok(uniqueOwners.has('grieta'));

  for (const refugeId of BASTION_REFUGE_SECTOR_IDS) {
    assert.equal(isBastionRefugeSector(refugeId), true);
    assert.equal(f1.owners[refugeId], 'pacto');
  }
  assert.equal(BASTION_CANONICAL_SECTORS.length, 10);
});

test('2. advanceFront moves exactly ONE non-refuge sector per step and never flips refuges', () => {
  const seeds = ['BASTION-A', 'BASTION-B', 'MUD-MEMORY-9', 'RELEVO-411'];
  for (const seed of seeds) {
    let cur = createInitialFrontState();
    for (let step = 1; step <= 40; step++) {
      const next = advanceFront(cur, seed);
      assert.equal(next.step, step);
      const changed = diffOwnerKeys(cur.owners, next.owners);
      assert.equal(changed.length, 1, `seed=${seed} step=${step} must flip exactly 1 sector`);
      assert.equal(isBastionRefugeSector(changed[0]), false, 'refuge must never change owner');
      for (const refugeId of BASTION_REFUGE_SECTOR_IDS) {
        assert.equal(next.owners[refugeId], 'pacto', `refuge ${refugeId} drifted at step ${step}`);
      }
      cur = next;
    }
  }

  // Determinism check: identical inputs produce identical output.
  const start = createInitialFrontState();
  assert.deepEqual(advanceFront(start, 'DET-SEED-1'), advanceFront(start, 'DET-SEED-1'));
});

test('3. Ownership drives distinct spawn profiles and Rift presence', () => {
  const pacto = getSectorSpawnProfileForOwner('pacto');
  const marea = getSectorSpawnProfileForOwner('marea');
  const grieta = getSectorSpawnProfileForOwner('grieta');

  assert.equal(pacto.riftPresent, false);
  assert.equal(marea.riftPresent, false);
  assert.equal(grieta.riftPresent, true);
  assert.notDeepEqual(pacto.squadPool, grieta.squadPool);
  assert.notEqual(pacto.occupantKind, marea.occupantKind);
  assert.notEqual(marea.occupantKind, grieta.occupantKind);
});

test('4. WorldSaveV2 validates legacy saves losslessly and persists act1Front + siegeScars', () => {
  // Legacy save without act1Front or siegeScars.
  const legacyRaw = {
    schemaVersion: 2,
    savedAt: 1000,
    unlockedShortcuts: ['west_shortcut'],
    discoveredSectors: ['outpost_gate'],
    discoveredWaypoints: [],
    discoveredSecrets: [],
    conqueredRegions: [],
    factionReputation: { iron_forge: 10, sigil_conclave: 0, abyss_scavengers: 0 },
    codexUnlockedIds: [],
    masteredWeapons: [],
    weaponMasteryProgress: {},
    securedShards: 42,
  };
  const parsedLegacy = validateWorldSaveV2(legacyRaw);
  assert.ok(parsedLegacy);
  assert.equal(parsedLegacy.act1Front, undefined);
  assert.deepEqual(parsedLegacy.siegeScars, {});
  assert.equal(parsedLegacy.securedShards, 42);

  // Corrupt act1Front / siegeScars entries are sanitized without rejecting the save.
  const noisy = validateWorldSaveV2({
    ...legacyRaw,
    act1Front: {
      step: -5,
      owners: {
        bastion_b1_puerta_dique: 'grieta',
        bastion_b2_patio_municion: 'invalid_faction',
      },
    },
    siegeScars: {
      bastion_b1_puerta_dique: {
        brokenCovers: [12, 12, -3, 44, 'bad'],
        openedShortcuts: ['shortcut_r1_patio', '', 'shortcut_r1_patio'],
        cutLamps: ['lamp_panel:bastion_b1_puerta_dique'],
        decalSeeds: [901, -1, 901, 902],
        deathMarker: { x: 312.6, y: 488.2, step: 2 },
      },
    },
  });
  assert.ok(noisy);
  assert.equal(noisy.act1Front?.step, 0);
  assert.deepEqual(noisy.act1Front?.owners, { bastion_b1_puerta_dique: 'grieta' });
  assert.deepEqual(noisy.siegeScars?.bastion_b1_puerta_dique, {
    brokenCovers: [12, 44],
    openedShortcuts: ['shortcut_r1_patio'],
    cutLamps: ['lamp_panel:bastion_b1_puerta_dique'],
    decalSeeds: [901, 902],
    deathMarker: { x: 313, y: 488, step: 2 },
  });

  // Full store round-trip.
  const store = memStore();
  assert.equal(saveWorldSaveV2(noisy, store), true);
  const reloaded = loadWorldSaveV2(store);
  assert.deepEqual(reloaded.act1Front, noisy.act1Front);
  assert.deepEqual(reloaded.siegeScars, noisy.siegeScars);
});

test('5. Bastión death-wake advances act1Front by 1 step and records deathMarker in siegeScars', () => {
  const store = memStore();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(10));
  const world = new World(new EventBus<GameEvents>(), 'DEATH-WAKE-1');
  world.resetRun('DEATH-WAKE-1', false, 1);
  world.player.x = 612;
  world.player.y = 388;
  world.shards = 80;
  const initialFront = createInitialFrontState();
  world.runtime.worldRegion = {
    regionId: BASTION_REGION_ID,
    activeSectorId: 'bastion_b2_patio_municion',
    activeSpawnId: 'from_s1',
    brokenCoverBySector: { bastion_b2_patio_municion: [17, 29] },
    crackedCoverBySector: {},
    clearedZoneIds: [],
    triggeredZoneIds: [],
    activeEncounterZoneId: null,
    unlockedShortcuts: ['shortcut_r1_patio'],
    usedInteractableIds: [],
    gateTransition: null,
    bastionFront: initialFront,
    activeSectorDecalSeeds: [404],
  };

  const deathRes = handleSemiOpenWorldDeath(world, store, 500);
  assert.equal(deathRes.save.act1Front?.step, 1);
  assert.equal(diffOwnerKeys(initialFront.owners, deathRes.save.act1Front!.owners).length, 1);
  assert.equal(getBastionSectorOwner(deathRes.save.act1Front, 'bastion_r1_casamata_sur'), 'pacto');
  const scar = deathRes.save.siegeScars?.bastion_b2_patio_municion;
  assert.ok(scar);
  assert.deepEqual(scar.brokenCovers, [17, 29]);
  assert.deepEqual(scar.openedShortcuts, ['shortcut_r1_patio']);
  assert.deepEqual(scar.decalSeeds, [404]);
  assert.deepEqual(scar.deathMarker, { x: 612, y: 388, step: 0 });

  // Explicit wake hook advances a second step cleanly.
  const wakeRes = advanceFrontOnPlayerDeathWake(world, store, 900);
  assert.equal(wakeRes.front.step, 2);
  assert.equal(diffOwnerKeys(deathRes.save.act1Front!.owners, wakeRes.front.owners).length, 1);
});
