import assert from 'node:assert/strict';
import test from 'node:test';
import { bindWeaponMemoryEvents } from '../core/controller/controllerWeaponMemoryBridge';
import { sanitizeNarrativeMemory } from '../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
} from '../core/save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../core/save/worldSaveTypes';
import type { GameEvents, WeaponId } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import {
  ACT1_WEAPON_LANDMARK_LABELS,
  describeWeaponMemory,
  getWeaponMemoryEntry,
  recordWeaponLandmark,
  recordWeaponWitness,
  WEAPON_WITNESS_LINES,
} from './weaponMemorySystem';

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('1) Legacy saves load losslessly without weaponMemory and corrupt entries are sanitized', () => {
  const store = memStore();
  const legacySave = createDefaultWorldSaveV2(70);
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(legacySave));

  const loaded = loadWorldSaveV2(store);
  assert.equal(loaded.narrativeMemory?.weaponMemory, undefined);
  assert.deepEqual(describeWeaponMemory('flick', store), []);

  const sanitized = sanitizeNarrativeMemory({
    weaponMemory: {
      flick: { landmarks: ['bastion_b1_puerta_dique', 'bastion_b1_puerta_dique', '', 12], witnessed: ['tregua'] },
      not_a_real_weapon: { landmarks: ['x'], witnessed: ['tregua'] },
      shotgun: { landmarks: [], witnessed: [] },
      sniper: 'corrupt',
    },
  });
  assert.deepEqual(sanitized.weaponMemory, {
    flick: { landmarks: ['bastion_b1_puerta_dique'], witnessed: ['tregua'] },
  });
});

test('2) recordWeaponLandmark & recordWeaponWitness track per weapon, deduplicate, and skip co-op clients', () => {
  const store = memStore();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(71));
  const world = new World(new EventBus<GameEvents>(), 'WMEM-1');
  world.player.activeWeapon = 'shotgun';

  assert.equal(recordWeaponLandmark(world, 'bastion_b1_puerta_dique', store), true);
  assert.equal(recordWeaponLandmark(world, 'bastion_b1_puerta_dique', store), false, 'duplicate landmark ignored');
  assert.equal(recordWeaponLandmark(world, 'bastion_b3_galeria_pistones', store), true);
  assert.equal(recordWeaponWitness(world, 'tregua', store), true);
  assert.equal(recordWeaponWitness(world, 'tregua', store), false, 'duplicate witness ignored');
  assert.equal(recordWeaponWitness(world, 'centinela', store), true);

  // Switch weapon and verify independent history
  world.player.activeWeapon = 'sniper';
  assert.equal(recordWeaponWitness(world, 'compuerta', store), true);

  // Co-op client must never mutate host NarrativeMemory
  world.netRole = 'client';
  assert.equal(recordWeaponLandmark(world, 'bastion_b4_nucleo_monolito', store), false);
  assert.equal(recordWeaponWitness(world, 'centinela', store), false);

  // Reload from storage to confirm persistence
  const persisted = loadWorldSaveV2(store).narrativeMemory;
  assert.deepEqual(getWeaponMemoryEntry('shotgun', persisted), {
    landmarks: ['bastion_b1_puerta_dique', 'bastion_b3_galeria_pistones'],
    witnessed: ['tregua', 'centinela'],
  });
  assert.deepEqual(getWeaponMemoryEntry('sniper', persisted), {
    landmarks: [],
    witnessed: ['compuerta'],
  });

  // describeWeaponMemory returns at most 2 short canon-clean Spanish lines
  const shotgunLines = describeWeaponMemory('shotgun', store);
  assert.equal(shotgunLines.length, 2);
  assert.equal(shotgunLines[0], 'Pasó por la Puerta del Dique y la Galería de Pistones.');
  assert.equal(shotgunLines[1], WEAPON_WITNESS_LINES.centinela);

  const sniperLines = describeWeaponMemory('sniper', store);
  assert.deepEqual(sniperLines, [WEAPON_WITNESS_LINES.compuerta]);

  assert.deepEqual(describeWeaponMemory('flick', store), []);
  resetWorldSaveV2CacheForTest(null);
});

test('3) bindWeaponMemoryEvents records Tregua, Compuerta, Centinela, and Bastión landmarks via EventBus', () => {
  const store = memStore();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(72));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'WMEM-BUS');
  world.player.activeWeapon = 'flick';
  bindWeaponMemoryEvents({ bus, world }, store);

  // Tregua cue
  bus.emit('act1RoomCue', { cue: 'act1_truce_rise' });
  assert.deepEqual(getWeaponMemoryEntry('flick', store).witnessed, ['tregua']);

  // Compuerta via breach presentation fx
  world.player.activeWeapon = 'plasma';
  bus.emit('combatPresentation', { type: 'breach_preserved', x: 100, y: 100, kind: 'ilsa' });
  assert.deepEqual(getWeaponMemoryEntry('plasma', store).witnessed, ['compuerta']);

  // Compuerta via third exit (batteries)
  world.player.activeWeapon = 'stinger';
  bus.emit('act1RoomCue', { cue: 'act1_batteries_chosen' });
  assert.deepEqual(getWeaponMemoryEntry('stinger', store).witnessed, ['compuerta']);

  // Centinela boss kill in Act 1
  world.player.activeWeapon = 'railgun';
  world.room.isBossRoom = true;
  world.room.biomeId = 'tech';
  bus.emit('enemyKilled', {
    enemyId: 99,
    archetype: 'boss',
    x: 200,
    y: 200,
    scoreAwarded: 500,
    isBoss: true,
    isElite: false,
  });
  assert.deepEqual(getWeaponMemoryEntry('railgun', store).witnessed, ['centinela']);

  // Landmark room cleared
  world.room.routeNodeId = 'bastion_b2_patio_municion';
  bus.emit('roomCleared', { roomNumber: 2, floorNumber: 1, isBossRoom: false });
  assert.deepEqual(getWeaponMemoryEntry('railgun', store).landmarks, ['bastion_b2_patio_municion']);

  const railgunLines = describeWeaponMemory('railgun', store);
  assert.equal(railgunLines.length, 2);
  assert.equal(railgunLines[0], 'Pasó por el Patio de Munición.');
  assert.equal(railgunLines[1], WEAPON_WITNESS_LINES.centinela);

  resetWorldSaveV2CacheForTest(null);
});

test('4) All weapon memory Spanish copy satisfies canonText rules (no gendered Tres, no vosotros, no design jargon) and <= 2 lines', () => {
  const GENDERED_ADDRESS = /bienvenid[oa]s?|(?<!\p{L})(?:sol[oa] tú|tú sol[oa]|ven(?:\.\.\.)? sol[oa])(?!\p{L})/iu;
  const VOSOTROS = /(?<!\p{L})(?!dieciséis|veintiséis)(?:vosotr[oa]s|vuestr[oa]s?|sois|\p{L}+[áé]is|\p{L}{3,}aos)(?!\p{L})/iu;
  const DESIGN_JARGON = /(?<!\p{L})(?:builds?|procs?|endgame|hub|tokens?)(?!\p{L})/iu;

  const allLines: string[] = [
    ...Object.values(WEAPON_WITNESS_LINES),
    ...Object.values(ACT1_WEAPON_LANDMARK_LABELS),
  ];

  // Also test generated drawer lines across rich histories
  const sampleWeapons: WeaponId[] = ['flick', 'shotgun', 'sniper'];
  const snap = {
    weaponMemory: {
      flick: { landmarks: ['bastion_b1_puerta_dique'], witnessed: [] },
      shotgun: {
        landmarks: ['bastion_b1_puerta_dique', 'bastion_b2_patio_municion', 'bastion_b4_nucleo_monolito'],
        witnessed: ['tregua', 'compuerta', 'centinela'],
      },
      sniper: { landmarks: [], witnessed: ['tregua', 'compuerta', 'centinela'] },
    },
  };
  for (const w of sampleWeapons) {
    const lines = describeWeaponMemory(w, snap);
    assert.ok(lines.length <= 2, `Weapon ${w} must return at most 2 lines`);
    allLines.push(...lines);
  }

  for (const line of allLines) {
    assert.doesNotMatch(line, GENDERED_ADDRESS, `Gendered address in: ${line}`);
    assert.doesNotMatch(line, VOSOTROS, `Vosotros in: ${line}`);
    assert.doesNotMatch(line, DESIGN_JARGON, `Design jargon in: ${line}`);
  }
});
