import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../../engine/EventBus';
import { hasStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../../../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../../../core/types';
import { World } from '../../../core/World';
import { getBossConfig } from '../../../data/bosses';
import { createEnemy } from '../../../entities/Enemy';
import { collectOlmedoPaper } from '../../act2StorySystem';
import {
  canRecognizeOlmedo,
  ensureOlmedoNarrativeState,
  finishOlmedo,
  isOlmedoInDefeatThreshold,
  isOlmedoPunishWindowOpen,
  OLMEDO_FINISH_LINE,
  OLMEDO_NARRATIVE_RULES,
  OLMEDO_PHASE1_ENTRY_LINE,
  OLMEDO_PHASE1_HABIT_LINES,
  OLMEDO_PHASE2_LINES,
  OLMEDO_PHASE3_LINES,
  OLMEDO_RECOGNIZE_EXCHANGE,
  onOlmedoAttackCue,
  onOlmedoPhase1Start,
  onOlmedoPhaseChange,
  predictPlayerDodgeTarget,
  recordOlmedoPlayerDodge,
  trackOlmedoRecognizeInput,
  tryHoldOlmedoDefeatThreshold,
  updateOlmedoDefeatAndAftermath,
  updateOlmedoNarrativeAI,
} from './olmedoNarrativeAI';
import { sigilOraclePatterns } from './sigilOraclePatterns';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeOlmedoWorld(seed = 'OLMEDO-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 15);
  const cfg = getBossConfig('sigil_oracle');
  const boss = createEnemy(world.allocId(), 'boss', { x: 760, y: 380 }, 15, world.rngs.ai, {
    bossArchetype: 'sigil_oracle',
    bossName: cfg.name,
  });
  boss.shield = 90;
  boss.maxShield = 90;
  world.enemies = [boss];
  world.player.x = 460;
  world.player.y = 380;
  return { world, boss };
}

test('Olmedo Phase 1/2/3 calm low [S] voice cues contain zero ALL-CAPS and adapt to NarrativeMemory.copiedHabit', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(21));
  updateNarrativeMemory({ copiedHabit: 'flank_right' }, store);

  const { world, boss } = makeOlmedoWorld('OLMEDO-VOICES');
  const cues: string[] = [];
  world.bus.on('olmedoVoiceLine', (ev) => cues.push(ev.text));

  const entry = onOlmedoPhase1Start(world, boss, store);
  assert.equal(entry?.text, OLMEDO_PHASE1_ENTRY_LINE);
  assert.equal(entry?.breath, 'S');
  assert.equal(onOlmedoPhase1Start(world, boss, store), null, 'Entry line speaks once');

  // Seeded from copiedHabit='flank_right' -> Phase 1 attack cue predicts right
  const p1Cue = onOlmedoAttackCue(world, boss);
  assert.equal(p1Cue?.text, OLMEDO_PHASE1_HABIT_LINES.right);

  boss.bossPhase = 2;
  assert.equal(onOlmedoPhaseChange(world, boss, 2)?.text, OLMEDO_PHASE2_LINES[0]);
  assert.equal(onOlmedoAttackCue(world, boss)?.text, OLMEDO_PHASE2_LINES[1]);

  boss.bossPhase = 3;
  assert.equal(onOlmedoPhaseChange(world, boss, 3)?.text, OLMEDO_PHASE3_LINES[0]);
  assert.equal(onOlmedoAttackCue(world, boss)?.text, OLMEDO_PHASE3_LINES[1]);

  for (const text of cues) {
    assert.equal(/\p{Lu}{4,}/u.test(text), false, `Olmedo must never shout in ALL-CAPS: ${text}`);
  }
  resetWorldSaveV2CacheForTest(null);
});

test('Predictive sigil runes target where player WAS GOING to dodge; breaking habit triggers olmedoHabitBroken punish window', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(22));
  const { world, boss } = makeOlmedoWorld('OLMEDO-HABIT');
  const cfg = getBossConfig('sigil_oracle');
  const brokenEvents: Array<{ predicted: string; actual: string; punishSec: number }> = [];
  world.bus.on('olmedoHabitBroken', (ev) => {
    brokenEvents.push({ predicted: ev.predicted, actual: ev.actual, punishSec: ev.punishSec });
  });

  // Boss is east of player (+x); dodging north (-y) is 'left', dodging south (+y) is 'right'.
  recordOlmedoPlayerDodge(world, boss, world.player, 0, -1, true, store);
  recordOlmedoPlayerDodge(world, boss, world.player, 0, -1, true, store);
  recordOlmedoPlayerDodge(world, boss, world.player, 0, -1, true, store);

  // Predict target & fire oracle_mortar_ring -> spawns predictive mortar north (-y) of player
  const pred = predictPlayerDodgeTarget(world, boss, world.player, OLMEDO_NARRATIVE_RULES.predictionLeadPx, store);
  assert.equal(pred.direction, 'left');
  assert.ok(pred.y < world.player.y - 60, 'Predicted left dodge from west of boss must aim north (-y)');

  world.mortarTelegraphs = [];
  sigilOraclePatterns.release({
    world, boss, player: world.player, cfg, attack: 'oracle_mortar_ring', chillMult: 1,
  });
  assert.ok(
    world.mortarTelegraphs.some((m) => Math.hypot(m.x - pred.x, m.y - pred.y) < 12),
    'Sigil Oracle mortar ring must place a predictive rune at predictPlayerDodgeTarget',
  );

  // Now player BREAKS habit by dodging opposite (south / +y -> 'right')!
  const res = recordOlmedoPlayerDodge(world, boss, world.player, 0, 1, true, store);
  assert.equal(res.direction, 'right');
  assert.equal(res.habitBroken, true);
  assert.equal(brokenEvents.length, 1);
  assert.equal(brokenEvents[0].predicted, 'left');
  assert.equal(brokenEvents[0].actual, 'right');
  assert.equal(brokenEvents[0].punishSec, OLMEDO_NARRATIVE_RULES.habitBrokenPunishSec);
  assert.equal(boss.shield, 0, 'Breaking habit opens Olmedo guard');
  assert.equal(isOlmedoPunishWindowOpen(world), true);

  // Boss stays stalled during punish window, then resumes cleanly
  assert.equal(updateOlmedoNarrativeAI(world, boss, world.player, 1.0, store), true);
  assert.equal(isOlmedoPunishWindowOpen(world), true);
  updateOlmedoNarrativeAI(world, boss, world.player, 1.5, store);
  assert.equal(isOlmedoPunishWindowOpen(world), false);

  resetWorldSaveV2CacheForTest(null);
});

test('Defeat threshold Recognize (act2.olmedo.rested) requires act2.yield.found or 3 Olmedo papers, plays Orin exchange & 60s radio farewell', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(23));
  const { world, boss } = makeOlmedoWorld('OLMEDO-REC');

  // Without act2.yield.found or 3 papers, cannot recognize
  assert.equal(canRecognizeOlmedo(world, store), false);

  // With act2.yield.found, can recognize
  updateNarrativeMemory({ facts: ['act2.yield.found'] }, store);
  assert.equal(canRecognizeOlmedo(world, store), true);

  const farewells: Array<{ text: string; addressedToPlayer: boolean }> = [];
  const voices: Array<{ speaker: string; text: string }> = [];
  world.bus.on('olmedoRadioFarewell', (ev) => {
    farewells.push({ text: ev.text, addressedToPlayer: ev.addressedToPlayer });
  });
  world.bus.on('olmedoVoiceLine', (ev) => {
    voices.push({ speaker: ev.speaker, text: ev.text });
  });

  // Lethal blow holds Olmedo at 1 HP in defeat threshold
  assert.equal(tryHoldOlmedoDefeatThreshold(world, boss, store), true);
  assert.equal(boss.hp, 1);
  assert.equal(isOlmedoInDefeatThreshold(world, boss), true);

  // Move player within recognize range and hold interact for 1.5s
  world.player.x = boss.x - 40;
  world.player.y = boss.y;
  let holdTicks = 0;
  while (isOlmedoInDefeatThreshold(world, boss) && holdTicks < 20) {
    assert.equal(trackOlmedoRecognizeInput(world, world.player, true), true);
    updateOlmedoDefeatAndAftermath(world, 0.1, store);
    holdTicks += 1;
  }
  assert.ok(holdTicks >= 15 && holdTicks <= 16, `Expected ~1.5s hold to recognize, took ${holdTicks} ticks`);
  assert.equal(isOlmedoInDefeatThreshold(world, boss), false);

  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.olmedo.rested'), true);
  assert.equal(world.room.exitGate.unlocked, true);

  // Tick through the Orin + Olmedo recognition exchange and 60s radio farewell chorus
  for (let i = 0; i < 65; i++) updateOlmedoDefeatAndAftermath(world, 1.0, store);

  for (const beat of OLMEDO_RECOGNIZE_EXCHANGE) {
    assert.ok(voices.some((v) => v.speaker === beat.speaker && v.text === beat.text), `Missing beat: ${beat.text}`);
  }
  assert.ok(farewells.length >= 6, '1-minute aftermath must emit multiple independent radio farewell voices');
  assert.ok(farewells.every((f) => f.addressedToPlayer === false), 'No radio farewell addresses Tres');
  assert.equal(ensureOlmedoNarrativeState(world, boss, store).radioFarewellRemainingSec, 0);

  // Also verify 3 Olmedo papers alone enable recognition
  const storePapers = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(24));
  const pCase = makeOlmedoWorld('OLMEDO-PAPERS');
  assert.equal(canRecognizeOlmedo(pCase.world, storePapers), false);
  collectOlmedoPaper(pCase.world, 'paper_1');
  collectOlmedoPaper(pCase.world, 'paper_2');
  collectOlmedoPaper(pCase.world, 'paper_3');
  assert.equal(canRecognizeOlmedo(pCase.world, storePapers), true);

  resetWorldSaveV2CacheForTest(null);
});

test('Finish path records act2.olmedo.finished, speaks calm final line, and launches 60s radio farewell chorus', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(25));
  const { world, boss } = makeOlmedoWorld('OLMEDO-FIN');
  const farewells: string[] = [];
  world.bus.on('olmedoRadioFarewell', (ev) => farewells.push(ev.text));

  const res = finishOlmedo(world, boss, store);
  assert.equal(res.ok, true);
  assert.equal(res.exchange[0]?.text, OLMEDO_FINISH_LINE.text);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act2.olmedo.finished'), true);
  assert.equal(ensureOlmedoNarrativeState(world, boss, store).radioFarewellRemainingSec, OLMEDO_NARRATIVE_RULES.radioFarewellDurationSec);
  assert.equal(farewells.length, 1);

  assert.doesNotThrow(() => JSON.stringify(world.runtime));
  resetWorldSaveV2CacheForTest(null);
});
