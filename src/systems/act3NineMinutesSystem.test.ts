import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDefaultNarrativeMemory,
  sanitizeNarrativeMemory,
} from '../core/narrative/narrativeMemory';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import {
  ACT3_NINE_MINUTES_FAILURE_LINES,
  HUNDRED_BODIES_COUNT,
  NINE_MINUTES_DECISION_WINDOW_SEC,
  NINE_MINUTES_WATCH_START_REMAINING_SEC,
  chooseNineMinutesWitness,
  formatNineMinutesClock,
  getAct3NineMinutesState,
  startAct3NineMinutes,
  stepAct3NineMinutes,
  triggerHundredBodiesBeat,
} from './act3NineMinutesSystem';
import { getSomaticFearSignals, tickSomaticFearSystem } from './somaticFearSystem';
import { evaluateRangedShotCommitment } from './weapons/combatCommitmentAndParry';

function makeWorld(seed = 'ACT3_NINE'): World {
  const world = new World(new EventBus<GameEvents>(8), seed);
  world.resetRun(seed, false, 3);
  world.enemies = [];
  return world;
}

test('Los Nueve Minutos: hopeful start (7:00) -> 1:30 decision window -> 0:00 breath fails [R]->[S] and Osvaldo cannot be saved', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  try {
    const world = makeWorld('NINE_01');
    const st = startAct3NineMinutes(world);

    assert.equal(st.phase, 'hopeful');
    assert.equal(st.subjectName, 'Osvaldo Trillo');
    assert.equal(st.clockRemainingSec, NINE_MINUTES_WATCH_START_REMAINING_SEC);
    assert.equal(st.clockDisplay, '7:00');
    assert.equal(st.osvaldoBreath, 'R');
    assert.equal(st.canSaveOsvaldo, false);
    assert.equal(st.osvaldoSaved, false);
    assert.equal(st.hopefulLines[0].text, '¿Ha nevado?');
    assert.equal(st.hopefulLines[0].breath, 'R');
    assert.match(st.maraWatchLine.text, /Julio/i);

    // Advance from 7:00 (420s) to 1:30 (90s)
    stepAct3NineMinutes(world, 330);
    assert.equal(st.phase, 'decision_window');
    assert.equal(st.clockRemainingSec, NINE_MINUTES_DECISION_WINDOW_SEC);
    assert.equal(st.clockDisplay, '1:30');
    assert.equal(st.decisionWindowOpen, true);
    assert.equal(st.osvaldoBreath, 'R');

    // Player chooses to sit with Osvaldo
    chooseNineMinutesWitness(world, 'sit_with_osvaldo');
    assert.equal(st.witnessChoice, 'sit_with_osvaldo');
    assert.equal(st.satWithOsvaldo, true);
    assert.equal(st.roomCleared, false);
    assert.equal(st.everyoneWatched, false);

    // Countdown reaches 0:00 -> breath fails [R] -> [S], Rule 6 holds (Osvaldo cannot be saved)
    stepAct3NineMinutes(world, 90);
    assert.equal(st.phase, 'ended');
    assert.equal(st.completed, true);
    assert.equal(st.clockRemainingSec, 0);
    assert.equal(st.clockDisplay, '0:00');
    assert.equal(st.osvaldoBreath, 'S');
    assert.equal(st.canSaveOsvaldo, false);
    assert.equal(st.osvaldoSaved, false);
    assert.deepEqual(st.activeFailureLines, ACT3_NINE_MINUTES_FAILURE_LINES);
    assert.equal(st.activeFailureLines[0].breath, 'R');
    assert.equal(st.activeFailureLines[2].breath, 'S');
    assert.match(st.activeFailureLines[2].text, /Desde arriba se ve el mar/i);

    // Teo did NOT stay for 'sit_with_osvaldo' -> teoSilentUntilAct5 remains unset
    assert.equal(st.teoStayedAndWatched, false);
    assert.equal(getNarrativeMemory().teoSilentUntilAct5, undefined);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }
});

test('Los Nueve Minutos: let_all_watch sets lossless teoSilentUntilAct5 when Teo is alive, and clear_room spares him', () => {
  // Case A: clear_room -> Teo does NOT stay, flag not set, Osvaldo still cannot be saved
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(200));
  try {
    const wClear = makeWorld('NINE_CLEAR');
    startAct3NineMinutes(wClear);
    const stClear = chooseNineMinutesWitness(wClear, 'clear_room', { finalizeNow: true })!;
    assert.equal(stClear.completed, true);
    assert.equal(stClear.roomCleared, true);
    assert.equal(stClear.osvaldoSaved, false);
    assert.equal(stClear.teoStayedAndWatched, false);
    assert.equal(getNarrativeMemory().teoSilentUntilAct5, undefined);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }

  // Case B: let_all_watch with living Teo -> sets teoSilentUntilAct5: true on NarrativeMemory
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(300));
  try {
    const wWatch = makeWorld('NINE_WATCH');
    startAct3NineMinutes(wWatch);
    const stWatch = chooseNineMinutesWitness(wWatch, 'let_all_watch', { finalizeNow: true })!;
    assert.equal(stWatch.completed, true);
    assert.equal(stWatch.everyoneWatched, true);
    assert.equal(stWatch.osvaldoSaved, false);
    assert.equal(stWatch.teoStayedAndWatched, true);
    assert.equal(stWatch.teoSilentFlagApplied, true);
    assert.equal(getNarrativeMemory().teoSilentUntilAct5, true);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }

  // Case C: let_all_watch when Teo already fell at Act 1 Compuerta -> flag is NOT set
  const saveTeoFallen = createDefaultWorldSaveV2(400);
  saveTeoFallen.narrativeMemory = {
    ...createDefaultNarrativeMemory(),
    act1GateSacrificedAllyId: 'teo',
    fallenAllies: ['teo'],
  };
  resetWorldSaveV2CacheForTest(saveTeoFallen);
  try {
    const wFallen = makeWorld('NINE_FALLEN');
    const stFallen = startAct3NineMinutes(wFallen);
    assert.equal(stFallen.teoPresent, false);
    chooseNineMinutesWitness(wFallen, 'let_all_watch', { finalizeNow: true });
    assert.equal(stFallen.teoStayedAndWatched, false);
    assert.equal(getNarrativeMemory().teoSilentUntilAct5, undefined);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }
});

test('NarrativeMemory sanitize keeps teoSilentUntilAct5 optional & lossless for legacy saves', () => {
  const legacy = sanitizeNarrativeMemory({ facts: ['act1.boss.defeated'] });
  assert.equal('teoSilentUntilAct5' in legacy, false);
  assert.equal(legacy.teoSilentUntilAct5, undefined);

  const updated = sanitizeNarrativeMemory({ facts: ['act1.boss.defeated'], teoSilentUntilAct5: true });
  assert.equal(updated.teoSilentUntilAct5, true);
  assert.equal(formatNineMinutesClock(90), '1:30');
  assert.equal(formatNineMinutesClock(0), '0:00');
});

test('triggerHundredBodiesBeat fires Tres somatic fear beat for 100 bodies without altering combat aim', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(500));
  try {
    const world = makeWorld('HUNDRED_01');
    const p = world.player;
    p.vx = 0;
    p.vy = 0;
    p.aimAngle = 0.77;

    assert.equal(getSomaticFearSignals(world).state, 'calm');
    const beat = triggerHundredBodiesBeat(world, 4.5);

    assert.equal(beat.triggered, true);
    assert.equal(beat.alreadyTriggered, false);
    assert.equal(beat.bodyCount, HUNDRED_BODIES_COUNT);
    assert.equal(beat.gesture, 'neck_pulse');
    assert.equal(beat.somaticBeatKind, 'hundred_bodies_gesture');
    assert.equal(beat.somaticState, 'fear');
    assert.equal(beat.shortBreathActive, true);
    assert.ok(beat.idleHandTremor01 > 0);
    assert.ok(beat.twoTapOffbeatMs > 0);
    assert.equal(getAct3NineMinutesState(world)?.hundredBodiesTriggered, true);

    // Somatic fear must NEVER degrade combat aim or player control
    tickSomaticFearSystem(world, 1 / 60);
    assert.equal(p.aimAngle, 0.77);
    const shot = evaluateRangedShotCommitment(world, p, 'sniper', 12);
    assert.equal(shot.aimAngle, 0.77);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }
});
