import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import {
  createDefaultNarrativeMemory,
  sanitizeNarrativeMemory,
} from '../core/narrative/narrativeMemory';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  saveWorldSaveV2,
} from '../core/save/worldSaveStore';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { CORPSE_RULES, getTacticFlags } from '../data/levantados';
import { EventBus } from '../engine/EventBus';
import { GamepadAdapter, PAD } from '../engine/GamepadAdapter';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import {
  cutCorpsesInBlast,
  cutCorpsesInMeleeArc,
  HEAVY_CORPSE_CUT_HOLD_SEC,
  isLevantado,
  stepHeavyCorpseCutHold,
  updateCorpseRisingSystem,
} from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import {
  commitCopiedHabitOnPlayerDeath,
  getCombatHabitTracker,
  recordPlayerCombatHabitSample,
  resolveLevantadoPursuitVector,
} from './levantadoBehavior';
import { getSomaticFearSignals } from './somaticFearSystem';
import { updateWeaponSystem } from './WeaponSystem';

const DT = 1 / 60;
const pointer = new InputManager().pointer;

function makeMemoryStorage(): RunSaveStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeRiftWorld(seed = 'LEV_TEST'): World {
  const world = new World(new EventBus<GameEvents>(8), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.pickups = [];
  world.projectiles.clear();
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.roomNumber = 4; // Rift room
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  return world;
}

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

test('1. Levantado records lastAction at death, exposes neck-pulse while rising, and loops in place until interrupted', () => {
  const world = makeRiftWorld('LOOP01');
  world.player.x = 120;
  world.player.y = 120;

  // Enemy dies right beside the exit gate (inside arena bounds) -> classified as 'cover_door'
  const gate = world.room.exitGate;
  const gx = gate.x + gate.width * 0.5;
  const gy = gate.y + gate.height * 0.5;
  const soldier = createEnemy(
    world.allocId(),
    'lancer',
    {
      x: Math.max(96, Math.min(world.room.width - 96, gx)),
      y: Math.max(96, Math.min(world.room.height - 96, gy)),
    },
    1,
    new SeededRng('s1'),
  );
  world.enemies.push(soldier);
  finalizeEnemyDeath(world, soldier, soldier.hp, 1, 0);
  world.enemies = [];

  assert.equal(world.runtime.risingCorpses.length, 1);
  const corpse = world.runtime.risingCorpses[0];
  assert.equal(corpse.lastAction, 'cover_door');
  assert.equal(corpse.neckPulseActive, true, 'all rising corpses must expose neck-pulse gesture state');

  // Tick half a second: neckPulsePhase advances deterministically
  updateCorpseRisingSystem(world, 0.25);
  assert.equal(corpse.neckPulseActive, true);
  assert.ok((corpse.neckPulsePhase ?? 0) > 0);

  // Rise at 4.11 s
  for (let i = 0; i < Math.ceil(CORPSE_RULES.riseSec / DT); i++) {
    updateCorpseRisingSystem(world, DT);
  }
  assert.equal(world.enemies.length, 1);
  const risen = world.enemies[0];
  assert.ok(isLevantado(risen));
  assert.equal(risen.levantadoLoop?.lastAction, 'cover_door');
  assert.equal(risen.levantadoLoop?.interrupted, false);
  assert.deepEqual(getTacticFlags(risen), { cover: false, flank: false, dodge: false });

  // While player stays far away, Levantado loops its lastAction in place around its anchor
  const anchorX = risen.x;
  const anchorY = risen.y;
  for (let i = 0; i < 60; i++) {
    updateEnemyAISystem(world, pointer, DT);
  }
  assert.equal(risen.levantadoLoop?.interrupted, false);
  assert.ok(Math.hypot(risen.x - anchorX, risen.y - anchorY) <= 24, 'uninterrupted Levantado stays looping near anchor');

  // Damaging it interrupts the loop -> aggressively pursues player straight ahead
  const distBefore = Math.hypot(world.player.x - risen.x, world.player.y - risen.y);
  world.damageEnemy(risen, 5, 0, 0, false);
  for (let i = 0; i < 45; i++) {
    updateEnemyAISystem(world, pointer, DT);
  }
  assert.equal(risen.levantadoLoop?.interrupted, true, 'damage must interrupt Levantado loop');
  const distAfter = Math.hypot(world.player.x - risen.x, world.player.y - risen.y);
  assert.ok(distAfter < distBefore - 20, 'interrupted Levantado must aggressively close on the interrupter');
});

test('2. Nameless rising corpse cuts instantly, while Reyes/Name requires ~0.75 s hold and triggers somatic fear', () => {
  const world = makeRiftWorld('CUT_WEIGHT');
  const nameless = createEnemy(world.allocId(), 'lancer', { x: world.player.x + 42, y: world.player.y }, 1, new SeededRng('n'));
  world.enemies.push(nameless);
  finalizeEnemyDeath(world, nameless, nameless.hp, 1, 0);
  world.enemies = [];

  world.player.aimAngle = 0;
  assert.equal(cutCorpsesInMeleeArc(world, world.player, 100, 1.2, 16), 1, 'nameless corpse cuts instantly');
  assert.equal(world.runtime.risingCorpses.length, 0);

  // Rising Name or Reyes body
  world.runtime.risingCorpses.push({
    id: world.allocId(),
    archetype: 'sniper',
    x: world.player.x + 40,
    y: world.player.y,
    angle: 0,
    radius: 14,
    isElite: false,
    elapsed: 0.1,
    maxHp: 180,
    baseSpeed: 100,
    risenAs: 'reyes',
    lastAction: 'hold_line',
    neckPulseActive: true,
    neckPulsePhase: 0.2,
  });

  // Instant slash or blast must NOT cut Reyes
  assert.equal(cutCorpsesInMeleeArc(world, world.player, 140, Math.PI, 40), 0);
  assert.equal(cutCorpsesInBlast(world, world.player.x + 40, world.player.y, 120), 0);
  assert.equal(world.runtime.risingCorpses.length, 1);

  // Brief tap hold (0.3 s < 0.75 s) advances progress and triggers Tres's somatic fear beat, but does not cut yet
  for (let i = 0; i < 18; i++) {
    stepHeavyCorpseCutHold(world, world.player, true, DT);
  }
  assert.equal(world.runtime.risingCorpses.length, 1);
  const fear = getSomaticFearSignals(world);
  assert.equal(fear.state, 'fear', 'cutting Reyes or a Name must trigger Tres somatic fear beat');
  assert.equal(fear.activeKind, 'cut_name_or_reyes');

  // Completing the ~0.75 s hold cuts the body cleanly
  let cutDone = false;
  for (let i = 0; i < Math.ceil(HEAVY_CORPSE_CUT_HOLD_SEC / DT); i++) {
    const res = stepHeavyCorpseCutHold(world, world.player, true, DT);
    if (res.cutCompleted) cutDone = true;
  }
  assert.equal(cutDone, true);
  assert.equal(world.runtime.risingCorpses.length, 0);
});

test('2b. RB on the pad cuts a heavy body while it is held, without lighting the tracking beam', () => {
  const world = makeRiftWorld('PAD_CUT');
  world.runtime.risingCorpses.push({
    id: world.allocId(), archetype: 'sniper', x: world.player.x + 40, y: world.player.y, angle: 0, radius: 14, isElite: false,
    elapsed: 0.1, maxHp: 180, baseSpeed: 100, risenAs: 'reyes', lastAction: 'hold_line', neckPulseActive: true, neckPulsePhase: 0.2,
  });
  const input = new InputManager();
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === PAD.RB, value: i === PAD.RB ? 1 : 0 }));
  const adapter = new GamepadAdapter({ getPads: () => [{ connected: true, axes: [0, 0, 0, 0], buttons }], isPageActive: () => true });
  for (let i = 0; i <= Math.ceil(HEAVY_CORPSE_CUT_HOLD_SEC / DT); i++) {
    adapter.poll(input, { interact: () => undefined, cycleWeapon: () => undefined, togglePause: () => undefined });
    input.tickBuffers(DT);
    updateWeaponSystem(world, input, DT);
    assert.equal(world.player.trackingActive, false);
  }
  assert.equal(world.runtime.risingCorpses.length, 0);
});

test('3. Rotating single copiedHabit replaces prior habit on death (never accumulates) and steers Levantado counter', () => {
  const store = makeMemoryStorage();

  // Run 1: player heavily flanks left -> death records 'flank_left'
  const run1 = makeRiftWorld('HABIT1');
  const foe1 = createEnemy(run1.allocId(), 'lancer', { x: run1.player.x + 200, y: run1.player.y }, 1, new SeededRng('h1'));
  run1.enemies.push(foe1);
  // Velocity pointing -Y (left of +X target vector) -> cross < 0 -> flank_left
  run1.player.vx = 0;
  run1.player.vy = -220;
  for (let i = 0; i < 40; i++) recordPlayerCombatHabitSample(run1, run1.player, DT);
  const firstHabit = commitCopiedHabitOnPlayerDeath(run1, store);
  assert.equal(firstHabit, 'flank_left');
  assert.equal(getNarrativeMemory(store).copiedHabit, 'flank_left');

  // Run 2: player now kites from long range -> death REPLACES 'flank_left' with 'long_kite'
  const run2 = makeRiftWorld('HABIT2');
  const foe2 = createEnemy(run2.allocId(), 'lancer', { x: run2.player.x + 360, y: run2.player.y }, 1, new SeededRng('h2'));
  run2.enemies.push(foe2);
  run2.player.vx = -220;
  run2.player.vy = 0;
  for (let i = 0; i < 40; i++) recordPlayerCombatHabitSample(run2, run2.player, DT);
  const secondHabit = commitCopiedHabitOnPlayerDeath(run2, store);
  assert.equal(secondHabit, 'long_kite');
  assert.equal(getNarrativeMemory(store).copiedHabit, 'long_kite', 'copiedHabit must rotate/replace, never accumulate');
  assert.ok(getCombatHabitTracker(run2).samples > 0);

  // Counter-tendency readable on pursuit vector
  const straight = resolveLevantadoPursuitVector(foe2, run2.player, null);
  const counterLeft = resolveLevantadoPursuitVector(foe2, run2.player, 'flank_left');
  const counterKite = resolveLevantadoPursuitVector(foe2, run2.player, 'long_kite');
  assert.notEqual(counterLeft.angle, straight.angle, 'flank_left counter biases intercept angle');
  assert.ok(counterKite.speedMult > straight.speedMult, 'long_kite counter increases closing commitment');
});

test('4. Pre-PR NarrativeMemory saves without copiedHabit load losslessly', () => {
  const store = makeMemoryStorage();
  const base = createDefaultWorldSaveV2(1);
  const legacyMem = { ...createDefaultNarrativeMemory(), seenCommsIds: ['kael_act1_entry'], facts: ['act1.reyes.fell'] };
  delete legacyMem.copiedHabit;
  base.narrativeMemory = legacyMem;
  saveWorldSaveV2(base, store);

  const loaded = loadWorldSaveV2(store);
  assert.ok(loaded.narrativeMemory);
  assert.equal(loaded.narrativeMemory.copiedHabit ?? null, null);
  assert.deepEqual(loaded.narrativeMemory.seenCommsIds, ['kael_act1_entry']);
  assert.deepEqual(loaded.narrativeMemory.facts, ['act1.reyes.fell']);

  // Corrupt copiedHabit values sanitize cleanly to absent/null
  const sanitized = sanitizeNarrativeMemory({ ...legacyMem, copiedHabit: 'invalid_habit' });
  assert.equal(sanitized.copiedHabit ?? null, null);
});
