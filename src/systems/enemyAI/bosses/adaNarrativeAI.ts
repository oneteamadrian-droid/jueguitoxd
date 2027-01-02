/**
 * Reactive 3-Phase Ada Rivas ("Serafín de Ceniza" / `cinder_seraph`) Narrative Combat AI (`adaNarrativeAI.ts`).
 * Duel without rage: calm [S] lines in Phases 1–2; Phase 3 cuts music cleanly (`adaPhase3Silence`) and
 * alternates «¿Por qué tardó tanto?» -> open-mic Kael breath wait window -> attack.
 * Defeat threshold Recognize (`act4.ada.rested` + `act4.kael.unheard` when `act4.watch.relieved`) vs Finish (`act4.ada.finished`).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { offerStage } from '../../../core/narrative/stagedScenes';
import { hasStoryFact, recordStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import { getNarrativeMemory } from '../../../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import {
  ADA_FINISH_LINE, ADA_FINISH_SILENCE_NOTE, ADA_NARRATIVE_RULES, ADA_PHASE1_LINES,
  ADA_PHASE2_LINES, ADA_PHASE3_QUESTION_LINE, ADA_RECOGNIZE_EXCHANGE, LA_ULTIMA_ORDEN_SCENE,
  type Act4DialogueLine, type AdaNarrativeState, type AdaVoiceCue,
} from '../../../data/act4Scenes';
import { ensureAct4StoryState, tellLaUltimaOrden, triggerLaUltimaOrden } from '../../act4StorySystem';
import { clearAfflictions, standDown } from '../../echoWavering';
import { noteStoryVoice } from '../../story/storyLinePlayer';
import { announceBossRoomCleared } from '../../regionActBoss';

export * from '../../../data/act4Scenes';

export interface AdaEndingResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved';
  readonly laUltimaOrdenTriggered: boolean;
  readonly exchange: readonly Act4DialogueLine[];
}

export const isAdaBoss = (boss: EnemyEntity | null | undefined): boss is EnemyEntity =>
  Boolean(boss && boss.isBoss && boss.bossArchetype === 'cinder_seraph');

export function ensureAdaNarrativeState(world: World, boss: EnemyEntity): AdaNarrativeState {
  const existing = world.runtime.adaNarrative;
  if (existing && existing.bossId === boss.id) return existing;
  return (world.runtime.adaNarrative = {
    bossId: boss.id, entryLineSpoken: false, phaseCueIndex: { 1: 0, 2: 0, 3: 0 },
    phase3SilenceActive: false, phase3CycleState: 'inactive', phase3BreathWaitSec: 0, phase3QuestionCycles: 0,
    defeatThreshold: null, climaxOutcome: null, activeExchange: null,
    laUltimaOrdenTriggered: false, kaelSilentRemainderOfAct: false,
    emittedCues: [], lastCue: null, lastCueTimerSec: 0,
  });
}

function emitAdaCue(world: World, st: AdaNarrativeState, cue: AdaVoiceCue): AdaVoiceCue {
  st.emittedCues.push(cue);
  st.lastCue = cue;
  st.lastCueTimerSec = cue.pauseSec ?? 2.3;
  if (cue.text.length > 0 && cue.phase !== 'kael_breath' && cue.phase !== 'last_order') {
    noteStoryVoice(world, cue.speaker, cue.text);
    world.encounter.bossTaunt = cue.text;
    world.encounter.bossTauntTimer = Math.max(2.0, st.lastCueTimerSec);
  }
  world.bus.emit('adaVoiceLine', cue);
  return cue;
}

function setPhase3Silence(
  world: World, st: AdaNarrativeState, bossId: number, active: boolean,
  source: 'phase3_enter' | 'ending_complete' | 'ada_finished',
): void {
  if (st.phase3SilenceActive === active) return;
  st.phase3SilenceActive = active;
  world.bus.emit('adaPhase3Silence', { active, bossId, source });
}

function startPhase3QuestionBreathWindow(world: World, boss: EnemyEntity, st: AdaNarrativeState): AdaVoiceCue {
  st.phase3QuestionCycles += 1;
  st.phaseCueIndex[3] = st.phase3QuestionCycles;
  st.phase3CycleState = 'waiting_breath';
  st.phase3BreathWaitSec = ADA_NARRATIVE_RULES.phase3BreathWaitSec;
  boss.vx = 0; boss.vy = 0;
  boss.attackCooldown = Math.max(boss.attackCooldown, st.phase3BreathWaitSec);
  const questionCue = emitAdaCue(world, st, {
    speaker: 'ada', breath: 'S', text: ADA_PHASE3_QUESTION_LINE, phase: 3, pauseSec: st.phase3BreathWaitSec,
  });
  // Kael opens channel on every Phase 3 question: audible breathing [R], zero words.
  emitAdaCue(world, st, { speaker: 'kael', breath: 'R', text: '', phase: 'kael_breath', pauseSec: st.phase3BreathWaitSec });
  world.bus.emit('adaKaelOpenMicBreath', { bossId: boss.id, cycle: st.phase3QuestionCycles, durationSec: st.phase3BreathWaitSec });
  return questionCue;
}

export function onAdaPhase1Start(world: World, boss: EnemyEntity): AdaVoiceCue | null {
  if (!isAdaBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureAdaNarrativeState(world, boss);
  if (st.entryLineSpoken) return null;
  st.entryLineSpoken = true;
  st.phaseCueIndex[1] = 1;
  return emitAdaCue(world, st, { speaker: 'ada', breath: 'S', text: ADA_PHASE1_LINES[0], phase: 1 });
}

export function onAdaPhaseChange(world: World, boss: EnemyEntity, nextPhase: 2 | 3): AdaVoiceCue | null {
  if (!isAdaBoss(boss)) return null;
  const st = ensureAdaNarrativeState(world, boss);
  if (nextPhase === 2) {
    st.phaseCueIndex[2] = 1;
    return emitAdaCue(world, st, { speaker: 'ada', breath: 'S', text: ADA_PHASE2_LINES[0], phase: 2 });
  }
  setPhase3Silence(world, st, boss.id, true, 'phase3_enter');
  return startPhase3QuestionBreathWindow(world, boss, st);
}

export function onAdaAttackCue(world: World, boss: EnemyEntity): AdaVoiceCue | null {
  if (!isAdaBoss(boss) || boss.bossPhase === 3) return null;
  const st = ensureAdaNarrativeState(world, boss);
  const lines = boss.bossPhase === 1 ? ADA_PHASE1_LINES : ADA_PHASE2_LINES;
  const idx = st.phaseCueIndex[boss.bossPhase] % lines.length;
  st.phaseCueIndex[boss.bossPhase] += 1;
  return emitAdaCue(world, st, { speaker: 'ada', breath: 'S', text: lines[idx], phase: boss.bossPhase });
}

/** Called from `cinderSeraphPatterns.ts` when Ada releases a pattern. */
export function onAdaPatternRelease(world: World, boss: EnemyEntity): void {
  if (!isAdaBoss(boss)) return;
  const st = ensureAdaNarrativeState(world, boss);
  if (boss.bossPhase === 3) { st.phase3CycleState = 'question_pending'; return; }
  onAdaAttackCue(world, boss);
}

export const isAdaPhase3SilenceActive = (world: World): boolean =>
  Boolean(world.runtime.adaNarrative?.phase3SilenceActive);
export const isAdaWaitingKaelBreath = (world: World): boolean =>
  world.runtime.adaNarrative?.phase3CycleState === 'waiting_breath' && (world.runtime.adaNarrative.phase3BreathWaitSec ?? 0) > 0;
export const canRecognizeAda = (world: World): boolean => world.netRole !== 'client';
export const isAdaInDefeatThreshold = (world: World, boss?: EnemyEntity | null): boolean =>
  Boolean(world.runtime.adaNarrative?.defeatThreshold && (!boss || world.runtime.adaNarrative.defeatThreshold.bossId === boss.id));
/** Nothing decides for the player while the key to recognise is held: gear also strikes on its own. */
const isLastBlowHeld = (th: { graceRemainingSec: number; recognizeHoldSec: number }): boolean => th.graceRemainingSec > 0 || th.recognizeHoldSec > 0;
export const isAdaThresholdGraceActive = (world: World, boss: EnemyEntity): boolean =>
  Boolean(world.runtime.adaNarrative?.defeatThreshold?.bossId === boss.id && isLastBlowHeld(world.runtime.adaNarrative.defeatThreshold));

function emitLaUltimaOrdenCues(world: World, st: AdaNarrativeState): void {
  const kaelLine = LA_ULTIMA_ORDEN_SCENE.lines.find((l) => l.speaker === 'kael');
  const anhelLine = LA_ULTIMA_ORDEN_SCENE.lines.find((l) => l.speaker === 'anhel');
  if (kaelLine) emitAdaCue(world, st, { speaker: 'kael', breath: 'R', text: kaelLine.text, phase: 'last_order', pauseSec: kaelLine.pauseAfterSec });
  if (anhelLine) emitAdaCue(world, st, { speaker: 'anhel', breath: 'R', text: anhelLine.text, phase: 'last_order', pauseSec: 1.6 });
}

/** Recognize Ada Rivas (`act4.ada.rested`, plus `act4.kael.unheard` when `act4.watch.relieved` holds). */
export function tryRecognizeAda(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): AdaEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', laUltimaOrdenTriggered: false, exchange: [] };
  const st = ensureAdaNarrativeState(world, boss);
  if (st.climaxOutcome !== null) {
    return { ok: false, reason: 'already_resolved', laUltimaOrdenTriggered: st.laUltimaOrdenTriggered, exchange: [] };
  }
  st.climaxOutcome = 'rested'; st.defeatThreshold = null; st.phase3CycleState = 'inactive'; st.phase3BreathWaitSec = 0;
  standDown(world, boss); clearAfflictions(boss);
  const idx = world.enemies.indexOf(boss);
  if (idx >= 0) world.enemies.splice(idx, 1);
  world.route.bossesDefeated += 1; world.room.exitGate.unlocked = true;
  recordStoryFact(world, 'act4.ada.rested', storage);
  const laUltimaOrdenTriggered = hasStoryFact(getNarrativeMemory(storage), 'act4.watch.relieved')
    ? triggerLaUltimaOrden(world, storage, undefined, true).ok
    : false;
  st.laUltimaOrdenTriggered = laUltimaOrdenTriggered;
  const first = ADA_RECOGNIZE_EXCHANGE[0];
  st.activeExchange = { ending: 'rested', beatIndex: 0, beatTimerSec: 0, completed: true };
  offerStage(world, {
    key: laUltimaOrdenTriggered ? 'ada_last_order' : 'ada_rests', x: boss.x, y: boss.y,
    lines: [...ADA_RECOGNIZE_EXCHANGE, ...(laUltimaOrdenTriggered ? LA_ULTIMA_ORDEN_SCENE.lines : [])],
    after: () => setPhase3Silence(world, st, boss.id, false, 'ending_complete'),
  }, () => {
    if (laUltimaOrdenTriggered) tellLaUltimaOrden(world);
    st.activeExchange = { ending: 'rested', beatIndex: 0, beatTimerSec: first.pauseAfterSec ?? 1.4, completed: false };
    emitAdaCue(world, st, {
      speaker: first.speaker === 'kael' ? 'kael' : 'ada',
      breath: first.breath === 'R' ? 'R' : 'S',
      text: first.text, phase: 'ending', pauseSec: first.pauseAfterSec,
    });
  });
  announceBossRoomCleared(world);
  return { ok: true, laUltimaOrdenTriggered, exchange: ADA_RECOGNIZE_EXCHANGE };
}

/** Finish Ada Rivas (`act4.ada.finished`): «Ya viene. Lo oigo. Ya viene.» Kael speaks no more in Act 4. */
export function finishAda(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): AdaEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', laUltimaOrdenTriggered: false, exchange: [] };
  const st = ensureAdaNarrativeState(world, boss);
  if (st.climaxOutcome !== null) return { ok: false, reason: 'already_resolved', laUltimaOrdenTriggered: false, exchange: [] };
  st.climaxOutcome = 'finished'; st.defeatThreshold = null; st.phase3CycleState = 'inactive'; st.phase3BreathWaitSec = 0;
  st.kaelSilentRemainderOfAct = true;
  ensureAct4StoryState(world).kaelSilentRemainderOfAct = true;
  recordStoryFact(world, 'act4.ada.finished', storage);
  st.activeExchange = { ending: 'finished', beatIndex: 0, beatTimerSec: 0, completed: true };
  offerStage(world, { key: 'ada_finished', x: boss.x, y: boss.y, lines: [ADA_FINISH_LINE] }, () => {
    emitAdaCue(world, st, { speaker: 'ada', breath: 'S', text: ADA_FINISH_LINE.text, phase: 'ending', pauseSec: ADA_FINISH_LINE.pauseAfterSec });
  });
  setPhase3Silence(world, st, boss.id, false, 'ada_finished');
  return { ok: true, laUltimaOrdenTriggered: false, exchange: [ADA_FINISH_LINE, ADA_FINISH_SILENCE_NOTE] };
}

/** Holds Ada at 1 HP on first lethal blow so player can Recognize (`act4.ada.rested`) or strike again to Finish (`act4.ada.finished`). */
export function tryHoldAdaDefeatThreshold(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): boolean {
  if (!isAdaBoss(boss) || world.netRole === 'client') return false;
  const st = world.runtime.adaNarrative;
  if (st?.climaxOutcome !== null && st?.climaxOutcome !== undefined) return false;
  if (st?.defeatThreshold && st.defeatThreshold.bossId === boss.id) {
    if (st.defeatThreshold.graceRemainingSec > 0) { boss.hp = 1; return true; }
    finishAda(world, boss, storage);
    return false;
  }
  const active = ensureAdaNarrativeState(world, boss);
  boss.hp = 1; standDown(world, boss); clearAfflictions(boss); boss.vx = 0; boss.vy = 0;
  active.phase3CycleState = 'inactive'; active.phase3BreathWaitSec = 0;
  active.defeatThreshold = {
    bossId: boss.id, canRecognize: true, graceRemainingSec: ADA_NARRATIVE_RULES.thresholdGraceSec,
    recognizeHoldSec: 0, recognizeRequiredSec: ADA_NARRATIVE_RULES.recognizeHoldSec,
    heldThisTick: false, anchorX: boss.x, anchorY: boss.y,
  };
  return true;
}

export function trackAdaRecognizeInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  const th = world.runtime.adaNarrative?.defeatThreshold;
  if (!th || !th.canRecognize || Math.hypot(player.x - th.anchorX, player.y - th.anchorY) > ADA_NARRATIVE_RULES.recognizeRangePx) return false;
  if (interactHeld) th.heldThisTick = true;
  return true;
}

/** Per-frame boss combat AI hook: enforces Phase 3 silence & question -> open-mic Kael breath wait -> attack rhythm. */
export function updateAdaNarrativeAI(world: World, boss: EnemyEntity, player: PlayerEntity, dt: number): boolean {
  if (!isAdaBoss(boss) || dt <= 0) return false;
  const st = ensureAdaNarrativeState(world, boss);
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (boss.bossPhase !== 3) return false;
  if (!st.phase3SilenceActive) {
    setPhase3Silence(world, st, boss.id, true, 'phase3_enter');
    startPhase3QuestionBreathWindow(world, boss, st);
    return true;
  }
  if (st.phase3CycleState === 'waiting_breath') {
    st.phase3BreathWaitSec = Math.max(0, st.phase3BreathWaitSec - dt);
    boss.vx *= 0.82; boss.vy *= 0.82;
    boss.angle = Math.atan2(player.y - boss.y, player.x - boss.x);
    if (st.phase3BreathWaitSec <= 0) { st.phase3CycleState = 'attack_ready'; boss.attackCooldown = 0; return false; }
    return true;
  }
  if (st.phase3CycleState === 'question_pending' && boss.attackState === 'idle') {
    startPhase3QuestionBreathWindow(world, boss, st);
    return true;
  }
  return false;
}

/** Per-frame aftermath tick: defeat-threshold hold, Recognize exchange beats, La última orden cues, and silence release. */
export function updateAdaDefeatAndAftermath(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.adaNarrative;
  if (!st || dt <= 0 || world.netRole === 'client') return;
  const th = st.defeatThreshold;
  if (th) {
    const boss = world.enemies.find((e) => e.id === th.bossId && !e.dying);
    if (!boss) st.defeatThreshold = null;
    else {
      boss.x = th.anchorX; boss.y = th.anchorY; boss.vx = 0; boss.vy = 0; clearAfflictions(boss);
      if (th.graceRemainingSec > 0) th.graceRemainingSec = Math.max(0, th.graceRemainingSec - dt);
      if (th.heldThisTick) {
        th.recognizeHoldSec += dt; th.heldThisTick = false;
        if (th.recognizeHoldSec >= th.recognizeRequiredSec) tryRecognizeAda(world, boss, storage);
      } else th.recognizeHoldSec = 0;
    }
  }
  const ex = st.activeExchange;
  if (ex && !ex.completed && ex.ending === 'rested' && (ex.beatTimerSec -= dt) <= 0) {
    const next = ADA_RECOGNIZE_EXCHANGE[++ex.beatIndex];
    if (next) {
      emitAdaCue(world, st, {
        speaker: next.speaker === 'kael' ? 'kael' : 'ada',
        breath: next.breath === 'R' ? 'R' : 'S',
        text: next.text, phase: 'ending', pauseSec: next.pauseAfterSec,
      });
      ex.beatTimerSec = next.pauseAfterSec ?? 1.2;
    } else {
      ex.completed = true;
      if (st.laUltimaOrdenTriggered) emitLaUltimaOrdenCues(world, st);
      setPhase3Silence(world, st, st.bossId, false, 'ending_complete');
    }
  }
}
