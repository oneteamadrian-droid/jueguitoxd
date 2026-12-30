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
import {
  ADA_FINISH_LINE,
  ADA_NARRATIVE_RULES,
  ADA_PHASE1_LINES,
  ADA_PHASE2_LINES,
  ADA_PHASE3_QUESTION_LINE,
  ADA_RECOGNIZE_EXCHANGE,
  ensureAdaNarrativeState,
  finishAda,
  isAdaInDefeatThreshold,
  isAdaPhase3SilenceActive,
  isAdaThresholdGraceActive,
  isAdaWaitingKaelBreath,
  onAdaAttackCue,
  onAdaPatternRelease,
  onAdaPhase1Start,
  onAdaPhaseChange,
  trackAdaRecognizeInput,
  tryHoldAdaDefeatThreshold,
  updateAdaDefeatAndAftermath,
  updateAdaNarrativeAI,
} from './adaNarrativeAI';
import { cinderSeraphPatterns } from './cinderSeraphPatterns';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeAdaWorld(seed = 'ADA-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 15);
  const cfg = getBossConfig('cinder_seraph');
  const boss = createEnemy(world.allocId(), 'boss', { x: 760, y: 380 }, 15, world.rngs.ai, {
    bossArchetype: 'cinder_seraph',
    bossName: cfg.name,
  });
  boss.shield = 90;
  boss.maxShield = 90;
  world.enemies = [boss];
  world.player.x = 460;
  world.player.y = 380;
  return { world, boss };
}

test('Ada Rivas Phases 1-2 emit calm [S] duel lines with zero ALL-CAPS shouting', () => {
  const { world, boss } = makeAdaWorld('ADA-CALM');
  const cues: Array<{ speaker: string; breath: string; text: string }> = [];
  world.bus.on('adaVoiceLine', (ev) => cues.push({ speaker: ev.speaker, breath: ev.breath, text: ev.text }));

  const p1Entry = onAdaPhase1Start(world, boss);
  assert.equal(p1Entry?.text, ADA_PHASE1_LINES[0]);
  assert.equal(p1Entry?.breath, 'S');
  assert.equal(onAdaPhase1Start(world, boss), null, 'Entry line speaks once');

  const p1Next = onAdaAttackCue(world, boss);
  assert.equal(p1Next?.text, ADA_PHASE1_LINES[1]);

  boss.bossPhase = 2;
  assert.equal(onAdaPhaseChange(world, boss, 2)?.text, ADA_PHASE2_LINES[0]);
  assert.equal(onAdaAttackCue(world, boss)?.text, ADA_PHASE2_LINES[1]);

  for (const cue of cues) {
    assert.equal(cue.breath, 'S');
    assert.equal(/\p{Lu}{4,}/u.test(cue.text), false, `Ada must never shout in ALL-CAPS: ${cue.text}`);
  }
});

test('Ada Phase 3 cuts music cleanly (adaPhase3Silence) and alternates «¿Por qué tardó tanto?» -> open-mic Kael breath -> attack', () => {
  const { world, boss } = makeAdaWorld('ADA-PHASE3');
  const cfg = getBossConfig('cinder_seraph');
  const silenceEvents: Array<{ active: boolean; source: string }> = [];
  const breathEvents: Array<{ cycle: number; durationSec: number }> = [];
  const questionTexts: string[] = [];

  world.bus.on('adaPhase3Silence', (ev) => silenceEvents.push({ active: ev.active, source: ev.source }));
  world.bus.on('adaKaelOpenMicBreath', (ev) => breathEvents.push({ cycle: ev.cycle, durationSec: ev.durationSec }));
  world.bus.on('adaVoiceLine', (ev) => {
    if (ev.phase === 3) questionTexts.push(ev.text);
  });

  boss.bossPhase = 3;
  onAdaPhaseChange(world, boss, 3);

  assert.equal(isAdaPhase3SilenceActive(world), true);
  assert.deepEqual(silenceEvents, [{ active: true, source: 'phase3_enter' }]);
  assert.deepEqual(questionTexts, [ADA_PHASE3_QUESTION_LINE]);
  assert.equal(breathEvents.length, 1);
  assert.equal(breathEvents[0].cycle, 1);
  assert.equal(breathEvents[0].durationSec, ADA_NARRATIVE_RULES.phase3BreathWaitSec);
  assert.equal(isAdaWaitingKaelBreath(world), true);

  // While Kael breathes on open mic, Ada stalls her attack
  assert.equal(updateAdaNarrativeAI(world, boss, world.player, 1.0), true);
  assert.equal(isAdaWaitingKaelBreath(world), true);

  // Once the breath wait finishes, Ada is ready to attack
  assert.equal(updateAdaNarrativeAI(world, boss, world.player, ADA_NARRATIVE_RULES.phase3BreathWaitSec), false);
  assert.equal(isAdaWaitingKaelBreath(world), false);
  assert.equal(world.runtime.adaNarrative?.phase3CycleState, 'attack_ready');

  // Releasing a Phase 3 pattern arms the next question -> breath -> attack cycle after recovery
  cinderSeraphPatterns.release({
    world, boss, player: world.player, cfg, attack: 'seraph_eclipse_burn', chillMult: 1,
  });
  assert.equal(world.runtime.adaNarrative?.phase3CycleState, 'question_pending');

  // Simulate returning to idle after recovery -> triggers cycle 2 question & Kael breath wait!
  boss.attackState = 'idle';
  assert.equal(updateAdaNarrativeAI(world, boss, world.player, 0.016), true);
  assert.equal(breathEvents.length, 2);
  assert.equal(breathEvents[1].cycle, 2);
  assert.equal(questionTexts.length, 2);
  assert.equal(isAdaWaitingKaelBreath(world), true);
});

test('Defeat threshold Recognize writes act4.ada.rested AND act4.kael.unheard when act4.watch.relieved holds, playing full exchange + La última orden', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(48));
  updateNarrativeMemory({ facts: ['act4.watch.relieved'] }, store);

  const { world, boss } = makeAdaWorld('ADA-REC-RELIEVED');
  const voices: Array<{ speaker: string; text: string; phase: string | number }> = [];
  const silenceEvents: Array<{ active: boolean; source: string }> = [];
  world.bus.on('adaVoiceLine', (ev) => voices.push({ speaker: ev.speaker, text: ev.text, phase: ev.phase }));
  world.bus.on('adaPhase3Silence', (ev) => silenceEvents.push({ active: ev.active, source: ev.source }));

  boss.bossPhase = 3;
  onAdaPhaseChange(world, boss, 3);

  // First lethal hit holds Ada at 1 HP in defeat threshold with grace window
  assert.equal(tryHoldAdaDefeatThreshold(world, boss, store), true);
  assert.equal(boss.hp, 1);
  assert.equal(isAdaInDefeatThreshold(world, boss), true);
  assert.equal(isAdaThresholdGraceActive(world, boss), true);

  // Move within recognize range and hold interact for ~1.5s
  world.player.x = boss.x - 40;
  world.player.y = boss.y;
  let holdTicks = 0;
  while (isAdaInDefeatThreshold(world, boss) && holdTicks < 20) {
    assert.equal(trackAdaRecognizeInput(world, world.player, true), true);
    updateAdaDefeatAndAftermath(world, 0.1, store);
    holdTicks += 1;
  }
  assert.ok(holdTicks >= 15 && holdTicks <= 16, `Expected ~1.5s hold to recognize Ada, took ${holdTicks} ticks`);
  assert.equal(isAdaInDefeatThreshold(world, boss), false);
  assert.equal(world.room.exitGate.unlocked, true);

  // Both act4.ada.rested and act4.kael.unheard are persisted immediately
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.ada.rested'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act4.kael.unheard'), true);

  // Tick through the 5-beat Kael/Ada exchange -> emits La última orden cues and releases silence
  for (let i = 0; i < 12; i++) updateAdaDefeatAndAftermath(world, 1.0, store);

  for (const beat of ADA_RECOGNIZE_EXCHANGE) {
    assert.ok(
      voices.some((v) => v.speaker === beat.speaker && v.text === beat.text),
      `Missing Ada recognize beat: ${beat.text}`,
    );
  }
  assert.ok(voices.some((v) => v.speaker === 'kael' && v.text === 'Se acabó. Pueden descansar.'));
  assert.ok(voices.some((v) => v.speaker === 'anhel' && v.text === 'Podemos recordar sin verlos.'));
  assert.equal(isAdaPhase3SilenceActive(world), false);
  assert.equal(silenceEvents.at(-1)?.source, 'ending_complete');

  resetWorldSaveV2CacheForTest(null);
});

test('Recognize without act4.watch.relieved records act4.ada.rested ONLY; Finish records act4.ada.finished and silences Kael', () => {
  // Case A: Recognize when Los Nueve were enlisted -> act4.ada.rested ONLY (no act4.kael.unheard)
  const storeEnlisted = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(49));
  updateNarrativeMemory({ facts: ['act4.watch.enlisted'] }, storeEnlisted);

  const recCase = makeAdaWorld('ADA-REC-ENLISTED');
  tryHoldAdaDefeatThreshold(recCase.world, recCase.boss, storeEnlisted);
  recCase.world.player.x = recCase.boss.x;
  recCase.world.player.y = recCase.boss.y;
  for (let i = 0; i < 16; i++) {
    trackAdaRecognizeInput(recCase.world, recCase.world.player, true);
    updateAdaDefeatAndAftermath(recCase.world, 0.1, storeEnlisted);
  }
  assert.equal(hasStoryFact(getNarrativeMemory(storeEnlisted), 'act4.ada.rested'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(storeEnlisted), 'act4.kael.unheard'), false);
  assert.equal(ensureAdaNarrativeState(recCase.world, recCase.boss).laUltimaOrdenTriggered, false);

  // Case B: Finish path (second hit after grace expires or finishAda) -> act4.ada.finished & Kael silent
  const storeFin = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(50));
  updateNarrativeMemory({ facts: ['act4.watch.relieved'] }, storeFin);

  const finCase = makeAdaWorld('ADA-FINISH');
  finCase.boss.bossPhase = 3;
  onAdaPhaseChange(finCase.world, finCase.boss, 3);
  assert.equal(tryHoldAdaDefeatThreshold(finCase.world, finCase.boss, storeFin), true);

  // Advance past grace window, then lethal hit finishes Ada
  updateAdaDefeatAndAftermath(finCase.world, ADA_NARRATIVE_RULES.thresholdGraceSec + 0.1, storeFin);
  assert.equal(isAdaThresholdGraceActive(finCase.world, finCase.boss), false);
  assert.equal(tryHoldAdaDefeatThreshold(finCase.world, finCase.boss, storeFin), false);

  assert.equal(hasStoryFact(getNarrativeMemory(storeFin), 'act4.ada.finished'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(storeFin), 'act4.ada.rested'), false);
  assert.equal(hasStoryFact(getNarrativeMemory(storeFin), 'act4.kael.unheard'), false);
  assert.equal(finCase.world.runtime.adaNarrative?.kaelSilentRemainderOfAct, true);
  assert.equal(finCase.world.runtime.act4Story?.kaelSilentRemainderOfAct, true);
  assert.ok(
    finCase.world.runtime.adaNarrative?.emittedCues.some((c) => c.text === ADA_FINISH_LINE.text),
    'Finish must emit Ada calm final line',
  );
  assert.equal(isAdaPhase3SilenceActive(finCase.world), false);

  // Calling finishAda directly on an already-resolved boss is a clean no-op
  assert.equal(finishAda(finCase.world, finCase.boss, storeFin).reason, 'already_resolved');
  assert.equal(onAdaPatternRelease(finCase.world, finCase.boss), undefined);
  assert.doesNotThrow(() => JSON.stringify(finCase.world.runtime));

  resetWorldSaveV2CacheForTest(null);
});
