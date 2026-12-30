import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultNarrativeMemory } from '../../../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../../../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../../../core/types';
import { World } from '../../../core/World';
import { getBossConfig } from '../../../data/bosses';
import { EventBus } from '../../../engine/EventBus';
import { createEnemy } from '../../../entities/Enemy';
import { abyssArchitectPatterns } from './abyssArchitectPatterns';
import {
  FIRST_ECHO_TURN_SCENE,
  LIVE_VOSS_TAPE_SCENE,
  VOSS_NARRATIVE_RULES,
  VOSS_PHASE1_LINES,
  VOSS_PHASE2_MARGA_LINE,
  VOSS_PHASE3_LINES,
  executeVossPhase2ChairAssist,
  getActiveVossChairs,
  isVossChairAttackDisabled,
  isVossTapeStaggerActive,
  onVossDefeatedStartEchoTurn,
  onVossPhase1Start,
  onVossPhaseChange,
  recognizeVossSeatedChair,
  trackVossChairRecognizeInput,
  updateVossAftermath,
  updateVossNarrativeAI,
} from './vossNarrativeAI';

function makeMemoryStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
}

function makeVossWorld(seed = 'VOSS-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 15);
  const cfg = getBossConfig('abyss_architect');
  const boss = createEnemy(world.allocId(), 'boss', { x: 740, y: 390 }, 15, world.rngs.ai, {
    bossArchetype: 'abyss_architect',
    bossName: cfg.name,
  });
  boss.shield = 0;
  boss.maxShield = 120;
  world.enemies = [boss];
  world.player.x = 460;
  world.player.y = 390;
  return { world, boss };
}

test('Ilyan Voss Phase 1 (La cena) emits calm domestic [C] lines with zero ALL-CAPS shouting', () => {
  const { world, boss } = makeVossWorld('VOSS-P1');
  const cfg = getBossConfig('abyss_architect');
  const cues: Array<{ speaker: string; breath: string; text: string }> = [];
  world.bus.on('vossVoiceLine', (ev) => cues.push({ speaker: ev.speaker, breath: ev.breath, text: ev.text }));

  const entry = onVossPhase1Start(world, boss);
  assert.equal(entry?.text, VOSS_PHASE1_LINES[0]);
  assert.equal(entry?.breath, 'C');
  assert.equal(onVossPhase1Start(world, boss), null, 'Phase 1 entry line speaks once');

  abyssArchitectPatterns.release({
    world, boss, player: world.player, cfg, attack: 'architect_ordered_spiral', chillMult: 1,
  });
  assert.equal(cues[1]?.text, VOSS_PHASE1_LINES[1]);

  for (const cue of cues) {
    assert.equal(cue.breath, 'C');
    assert.equal(/\p{Lu}{4,}/u.test(cue.text), false, `Voss must never shout in ALL-CAPS: ${cue.text}`);
  }
});

test('Phase 2 (Las sillas) summons seated chairs from La Mesa and recognizing a Name mid-fight permanently disables that chair attack', () => {
  const memory = {
    ...createDefaultNarrativeMemory(),
    fallenAllies: ['ilsa'],
    facts: ['act1.lia.finished', 'act3.nera.delivered'],
  };
  const { world, boss } = makeVossWorld('VOSS-P2');
  const cfg = getBossConfig('abyss_architect');
  const summonedIds: string[] = [];
  const recognizedEvents: Array<{ chairId: string; remainingActiveChairs: number }> = [];
  world.bus.on('vossChairSummoned', (ev) => summonedIds.push(ev.chairId));
  world.bus.on('vossChairRecognized', (ev) =>
    recognizedEvents.push({ chairId: ev.chairId, remainingActiveChairs: ev.remainingActiveChairs }),
  );

  boss.bossPhase = 2;
  const p2Cue = onVossPhaseChange(world, boss, 2, null, memory);
  assert.equal(p2Cue?.text, VOSS_PHASE2_MARGA_LINE);
  assert.deepEqual(summonedIds, ['ilsa', 'lia', 'nera']);
  assert.equal(getActiveVossChairs(world).length, 3);

  // First chair assist executes Ilsa's chair attack
  const assist1 = executeVossPhase2ChairAssist(world, boss, world.player, cfg);
  assert.equal(assist1.executed, true);
  assert.equal(assist1.chairId, 'ilsa');

  // Recognize Ilsa mid-fight via direct API -> empties her chair & permanently disables her Phase 2 attack
  const recIlsa = recognizeVossSeatedChair(world, 'ilsa');
  assert.equal(recIlsa.ok, true);
  assert.equal(recIlsa.remainingActiveChairs, 2);
  assert.equal(isVossChairAttackDisabled(world, 'ilsa'), true);
  assert.equal(recognizeVossSeatedChair(world, 'ilsa').reason, 'already_recognized');

  // Recognize Lía mid-fight by standing near her chair and holding Interact
  const liaChair = getActiveVossChairs(world).find((c) => c.chairId === 'lia')!;
  assert.ok(liaChair);
  world.player.x = liaChair.x;
  world.player.y = liaChair.y;
  let ticks = 0;
  while (!isVossChairAttackDisabled(world, 'lia') && ticks < 20) {
    assert.equal(trackVossChairRecognizeInput(world, world.player, true), true);
    updateVossNarrativeAI(world, boss, world.player, 0.1);
    ticks += 1;
  }
  assert.ok(ticks >= 12 && ticks <= 13, `Expected ~1.2s hold to recognize seated Name, took ${ticks} ticks`);
  assert.equal(isVossChairAttackDisabled(world, 'lia'), true);
  assert.equal(getActiveVossChairs(world).length, 1);

  // Repeated Phase 2 pattern releases NEVER fire Ilsa's or Lía's permanently disabled chair attacks again
  const execsBefore = { ...(world.runtime.vossNarrative?.chairAttackExecutions ?? {}) };
  for (let i = 0; i < 6; i++) {
    abyssArchitectPatterns.release({
      world, boss, player: world.player, cfg, attack: 'architect_rotating_collapse', chillMult: 1,
    });
  }
  assert.equal(world.runtime.vossNarrative?.chairAttackExecutions.ilsa ?? 0, execsBefore.ilsa ?? 0);
  assert.equal(world.runtime.vossNarrative?.chairAttackExecutions.lia ?? 0, execsBefore.lia ?? 0);
  assert.equal(world.runtime.vossNarrative?.chairAttackExecutions.nera, 6);

  // Recognize the final chair (Nera) -> zero seated chairs remain; Phase 2 chair assist stops completely
  const recNera = recognizeVossSeatedChair(world, 'nera');
  assert.equal(recNera.ok, true);
  assert.equal(recNera.remainingActiveChairs, 0);
  assert.equal(executeVossPhase2ChairAssist(world, boss, world.player, cfg).executed, false);
  assert.equal(recognizedEvents.length, 3);
});

test('Phase 3 (Solo) plays live-Voss tape (act5.tape.found) causing vossTapeStagger and «...Ese era yo.», then fights alone', () => {
  // Case A: WITH act5.tape.found -> tape plays, triggers vossTapeStagger pause, Voss replies «...Ese era yo.»
  const storeTape = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(55));
  updateNarrativeMemory({ facts: ['act5.tape.found'] }, storeTape);

  const withTape = makeVossWorld('VOSS-P3-TAPE');
  const staggerEvents: Array<{ durationSec: number; tapeLine: string; vossReplyLine: string }> = [];
  const cues: Array<{ speaker: string; text: string; phase: string | number }> = [];
  withTape.world.bus.on('vossTapeStagger', (ev) =>
    staggerEvents.push({ durationSec: ev.durationSec, tapeLine: ev.tapeLine, vossReplyLine: ev.vossReplyLine }),
  );
  withTape.world.bus.on('vossVoiceLine', (ev) => cues.push({ speaker: ev.speaker, text: ev.text, phase: ev.phase }));

  withTape.boss.bossPhase = 3;
  const p3TapeCue = onVossPhaseChange(withTape.world, withTape.boss, 3, storeTape);
  assert.equal(p3TapeCue?.speaker, 'voss_tape');
  assert.equal(p3TapeCue?.text, LIVE_VOSS_TAPE_SCENE.keyLine.text);
  assert.equal(staggerEvents.length, 1);
  assert.equal(staggerEvents[0].durationSec, VOSS_NARRATIVE_RULES.tapeStaggerSec);
  assert.equal(isVossTapeStaggerActive(withTape.world), true);

  // During stagger, updateVossNarrativeAI stalls Voss and halfway through emits «...Ese era yo.»
  assert.equal(updateVossNarrativeAI(withTape.world, withTape.boss, withTape.world.player, 1.2, storeTape), true);
  assert.ok(
    cues.some((c) => c.speaker === 'voss' && c.text === LIVE_VOSS_TAPE_SCENE.vossPhase3Reply.text),
    'Voss must answer the live-Voss tape with «...Ese era yo.»',
  );

  // After remaining stagger finishes, Voss fights alone
  assert.equal(updateVossNarrativeAI(withTape.world, withTape.boss, withTape.world.player, 1.5, storeTape), true);
  assert.equal(isVossTapeStaggerActive(withTape.world), false);
  assert.equal(updateVossNarrativeAI(withTape.world, withTape.boss, withTape.world.player, 0.016, storeTape), false);

  // Case B: WITHOUT act5.tape.found -> zero stagger, enters Solo lines immediately
  const storeNoTape = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(56));
  const noTape = makeVossWorld('VOSS-P3-NOTAPE');
  noTape.boss.bossPhase = 3;
  const p3SoloCue = onVossPhaseChange(noTape.world, noTape.boss, 3, storeNoTape);
  assert.equal(p3SoloCue?.text, VOSS_PHASE3_LINES[0]);
  assert.equal(isVossTapeStaggerActive(noTape.world), false);

  resetWorldSaveV2CacheForTest(null);
});

test('Defeating Voss triggers First Echo turn via onVossDefeatedStartEchoTurn and prepares PR 11 5-Endings choice', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(57));
  updateNarrativeMemory({ facts: ['act4.echo.believed'] }, store);

  const { world, boss } = makeVossWorld('VOSS-DEFEAT-BELIEVED');
  const defeatEvents: Array<{ verdict: string; endingsChoiceReady: boolean }> = [];
  world.bus.on('vossDefeatedEchoTurn', (ev) =>
    defeatEvents.push({ verdict: ev.verdict, endingsChoiceReady: ev.endingsChoiceReady }),
  );

  const result = onVossDefeatedStartEchoTurn(world, boss, store);
  assert.ok(result);
  assert.equal(result.ok, true);
  assert.equal(result.verdict, 'believed');
  assert.equal(result.endingsChoiceReady, true);
  assert.ok(result.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.coreLines[0].text));
  assert.ok(result.lines.some((l) => l.text === FIRST_ECHO_TURN_SCENE.believedLine.text));
  assert.deepEqual(defeatEvents, [{ verdict: 'believed', endingsChoiceReady: true }]);
  assert.equal(world.runtime.act5Story?.endingsChoiceReady, true);
  assert.equal(onVossDefeatedStartEchoTurn(world, boss, store), null, 'Defeat hook triggers once');

  // Verify live finalizeEnemyDeath integration on abyss_architect with act4.echo.ignored
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(58));
  updateNarrativeMemory({ facts: ['act4.echo.ignored'] });
  const live = makeVossWorld('VOSS-DEFEAT-LIVE');
  live.boss.bossPhase = 3;
  live.boss.hp = 1;
  live.boss.shield = 0;
  live.world.damageEnemy(live.boss, 50, 1, 0, false);
  assert.equal(live.boss.dying, true);
  assert.equal(live.world.runtime.vossNarrative?.defeated, true);
  assert.equal(live.world.runtime.vossNarrative?.firstEchoTurnStarted, true);
  assert.equal(live.world.runtime.act5Story?.firstEchoTurnVerdict, 'ignored');
  assert.equal(live.world.runtime.act5Story?.endingsChoiceReady, true);

  updateVossAftermath(live.world, 0.5);
  assert.doesNotThrow(() => JSON.stringify(live.world.runtime));
  resetWorldSaveV2CacheForTest(null);
});
