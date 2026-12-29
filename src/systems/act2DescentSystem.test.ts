import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import { CORPSE_RULES } from '../data/levantados';
import {
  advanceAct2DescentFloor,
  getAct2DescentCorpseRiseRateMult,
  getAct2DescentFloorProfile,
  getAct2DescentState,
  isIlsaFallenAtCompuerta,
  resolveAct2DescentExitSpeaker,
  standUpFromAct2DescentExit,
  startAct2Descent,
  stepAct2Descent,
} from './act2DescentSystem';
import { getSomaticFearSignals } from './somaticFearSystem';
import { evaluateRangedShotCommitment } from './weapons/combatCommitmentAndParry';

function makeWorld(seed = 'DESCENT_TEST'): World {
  const world = new World(new EventBus<GameEvents>(8), seed);
  world.resetRun(seed, false, 2);
  world.enemies = [];
  world.pickups = [];
  world.player.vx = 0;
  world.player.vy = 0;
  world.player.aimAngle = 0.55;
  return world;
}

test('El Descenso progresses faithfully across all 4 floors without ever stealing control or degrading aim', () => {
  const world = makeWorld('DESCENT_4F');

  // Floor 1: full control, slow breath, full radio
  const f1 = startAct2Descent(world);
  assert.equal(f1.phase, 'floor_1');
  assert.equal(f1.floor, 1);
  assert.equal(f1.fullControl, true);
  assert.equal(f1.breathCadence, 'slow');
  assert.equal(f1.radioState, 'full');
  assert.equal(f1.teoOnRadio, true);
  assert.equal(f1.radioAvailable, true);
  assert.equal(f1.weaponLightFlickerActive, false);
  assert.equal(f1.weaponLightIntensity01, 1);
  assert.equal(f1.corpseRiseRateMult, 1.0);
  assert.equal(getAct2DescentCorpseRiseRateMult(world), 1.0);

  // Floor 2: radio loses Teo, weapon light flickers deterministically, aim/control stay untouched
  const f2 = advanceAct2DescentFloor(world)!;
  assert.equal(f2.phase, 'floor_2');
  assert.equal(f2.floor, 2);
  assert.equal(f2.fullControl, true);
  assert.equal(f2.radioState, 'teo_lost');
  assert.equal(f2.teoOnRadio, false);
  assert.equal(f2.radioAvailable, true);
  assert.equal(f2.weaponLightFlickerActive, true);
  const intensities = new Set<number>();
  for (let i = 0; i < 20; i++) {
    stepAct2Descent(world, 0.1);
    intensities.add(f2.weaponLightIntensity01);
    assert.ok(f2.weaponLightIntensity01 >= 0.32 && f2.weaponLightIntensity01 <= 1);
  }
  assert.ok(intensities.size > 3, 'weapon light flicker must expose varying deterministic cue values');
  const shot = evaluateRangedShotCommitment(world, world.player, 'sniper', 12);
  assert.equal(shot.aimAngle, 0.55, 'Floor 2 flicker must never steal control or degrade combat aim');

  // Floor 3: rising corpse speed escalates — cannot cut all, must choose & push down
  const f3 = advanceAct2DescentFloor(world)!;
  assert.equal(f3.phase, 'floor_3');
  assert.equal(f3.floor, 3);
  assert.equal(f3.canCutAllCorpses, false);
  assert.equal(f3.pushDownRequired, true);
  assert.ok(f3.corpseRiseRateMult > getAct2DescentFloorProfile(1).corpseRiseRateMult);
  assert.equal(f3.silenceCue, 'terror');

  world.runtime.risingCorpses.push({
    id: 9001,
    archetype: 'feinter',
    x: 400,
    y: 400,
    angle: 0,
    radius: 16,
    isElite: false,
    elapsed: 0,
    maxHp: 40,
    baseSpeed: 100,
    neckPulseActive: true,
    neckPulsePhase: 0,
  });
  stepAct2Descent(world, 1.0);
  // Extra elapsed from (corpseRiseRateMult - 1) * dt accelerates corpse toward CORPSE_RULES.riseSec
  assert.ok(
    world.runtime.risingCorpses[0].elapsed >= f3.corpseRiseRateMult - 1 - 1e-6,
    'Floor 3 must accelerate rising corpse timers deterministically',
  );
  assert.ok(CORPSE_RULES.riseSec > 0);

  // Floor 4: no music, no radio (silence/terror cue), labored breath + exhausted somatic state
  const f4 = advanceAct2DescentFloor(world)!;
  assert.equal(f4.phase, 'floor_4');
  assert.equal(f4.floor, 4);
  assert.equal(f4.fullControl, true);
  assert.equal(f4.musicMode, 'silence');
  assert.equal(f4.musicMuted, true);
  assert.equal(f4.radioState, 'silent');
  assert.equal(f4.radioAvailable, false);
  assert.equal(f4.silenceCue, 'silence_terror');
  assert.equal(f4.breathCadence, 'labored');
  stepAct2Descent(world, 0.25);
  const fearF4 = getSomaticFearSignals(world);
  assert.equal(fearF4.state, 'exhausted');
  assert.equal(fearF4.shortBreathActive, true);
  assert.ok(fearF4.idleHandTremor01 > 0, 'Floor 4 idle hands must reflect somatic exhaustion');
});

test('Exit room seals door with zero fanfare/loot, seats Tres with tremor & zero timer rush, and delivers Ilsa line', () => {
  const world = makeWorld('DESCENT_EXIT_ILSA');
  world.pickups.push({
    id: world.allocId(),
    kind: 'shard',
    x: 200,
    y: 200,
    vx: 0,
    vy: 0,
    radius: 10,
    value: 25,
    life: 10,
    bobPhase: 0,
  });

  startAct2Descent(world);
  advanceAct2DescentFloor(world); // 2
  advanceAct2DescentFloor(world); // 3
  advanceAct2DescentFloor(world); // 4
  const exit = advanceAct2DescentFloor(world, createDefaultNarrativeMemory())!;

  assert.equal(exit.phase, 'exit_room');
  assert.equal(exit.exitDoorSealed, true);
  assert.equal(exit.fanfareSuppressed, true);
  assert.equal(exit.lootSuppressed, true);
  assert.equal(world.pickups.length, 0, 'Exit room must suppress/clear loot');
  assert.equal(exit.tresSeated, true);
  assert.equal(exit.canStandUpAtWill, true);
  assert.equal(exit.autoStandTimerSec, null);
  assert.equal(exit.exitSpeakerId, 'ilsa');
  assert.equal(exit.exitDeliveryMode, 'beside_tres');
  assert.equal(exit.exitLines[0].text, 'No digas nada.');
  assert.equal(exit.exitLines[1].text, 'Era un chiste.');
  assert.equal(exit.exitLinesRevealedCount, 1);

  // Even after waiting 120 seconds, game NEVER forces Tres to stand up; second line reveals after pause
  for (let i = 0; i < 120; i++) stepAct2Descent(world, 1.0);
  assert.equal(exit.phase, 'exit_room');
  assert.equal(exit.tresSeated, true);
  assert.equal(exit.exitLinesRevealedCount, 2);
  const fear = getSomaticFearSignals(world);
  assert.equal(fear.state, 'exhausted');
  assert.ok(fear.idleHandTremor01 > 0, 'Seated Tres must keep subtle idle hand tremor');

  // Player stands up whenever ready
  assert.equal(standUpFromAct2DescentExit(world), true);
  assert.equal(getAct2DescentState(world)?.phase, 'completed');
  assert.equal(getAct2DescentState(world)?.tresSeated, false);
  assert.equal(getAct2DescentState(world)?.completed, true);
  assert.equal(standUpFromAct2DescentExit(world), false);
});

test('Exit room falls back to Mara over radio when Ilsa fell at Compuerta', () => {
  const memFallenList = { ...createDefaultNarrativeMemory(), fallenAllies: ['ilsa'] };
  const memSacrificed = { ...createDefaultNarrativeMemory(), act1GateSacrificedAllyId: 'ilsa' as const };
  const memAlive = { ...createDefaultNarrativeMemory(), act1GateSacrificedAllyId: 'teo' as const };

  assert.equal(isIlsaFallenAtCompuerta(memFallenList), true);
  assert.equal(isIlsaFallenAtCompuerta(memSacrificed), true);
  assert.equal(isIlsaFallenAtCompuerta(memAlive), false);

  const fallback = resolveAct2DescentExitSpeaker(memSacrificed);
  assert.equal(fallback.speakerId, 'mara');
  assert.equal(fallback.deliveryMode, 'radio_fallback');
  assert.equal(fallback.lines[0].text, 'No digas nada.');
  assert.equal(fallback.lines[1].text, 'Era un chiste.');

  const world = makeWorld('DESCENT_EXIT_MARA');
  startAct2Descent(world);
  advanceAct2DescentFloor(world);
  advanceAct2DescentFloor(world);
  advanceAct2DescentFloor(world);
  const exit = advanceAct2DescentFloor(world, memSacrificed)!;
  assert.equal(exit.exitSpeakerId, 'mara');
  assert.equal(exit.exitDeliveryMode, 'radio_fallback');
  assert.equal(exit.radioAvailable, true);
  assert.equal(exit.exitLines[0].text, 'No digas nada.');
  assert.equal(exit.exitLines[1].text, 'Era un chiste.');
});
