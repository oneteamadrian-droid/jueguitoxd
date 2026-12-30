/**
 * Reactive 3-Phase Ilyan Voss ("Arquitecto del Abismo" / `abyss_architect`) Narrative Combat AI (`vossNarrativeAI.ts`).
 * - Phase 1 (*La cena*): calm domestic combat cadence («Con cuidado. Hay gente comiendo.» / «¿Tienes frío?»).
 * - Phase 2 (*Las sillas*): summons seated chairs from `buildLaMesaChairRoster(memory)` plus Marga's empty-chair line
 *   («Marga, díselo tú. ...Marga dice que te quedes.»). Recognizing a seated Name mid-fight via
 *   `recognizeVossSeatedChair(world, chairId)` (or holding Interact near their chair) empties that chair and
 *   PERMANENTLY disables its Phase 2 attack!
 * - Phase 3 (*Solo*): plays the live-Voss tape (`act5.tape.found`) triggering a brief reflection pause
 *   (`vossTapeStagger` + «...Ese era yo.»), then fights alone.
 * - On defeat: triggers First Echo's turn (`onVossDefeatedStartEchoTurn`), preparing the 5 Endings choice (PR 11).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { hasStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import { getNarrativeMemory } from '../../../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import { ARENA_BOSS_MAP } from '../../../data/arenaBosses';
import type { BossArchetypeConfig } from '../../../data/bosses';
import {
  LIVE_VOSS_TAPE_SCENE, VOSS_CHAIR_EMPTIED_LINES, VOSS_NARRATIVE_RULES,
  VOSS_PHASE1_LINES, VOSS_PHASE2_LINES, VOSS_PHASE2_MARGA_LINE, VOSS_PHASE3_LINES,
  type VossChairAttackKind, type VossNarrativeState, type VossSeatedChairRuntime, type VossVoiceCue,
} from '../../../data/act5Scenes';
import { buildLaMesaChairRoster, triggerFirstEchoTurn, type FirstEchoTurnResult, type LaMesaMemoryView } from '../../act5StorySystem';
import { spawnBossMortarCapped, spawnBossOrb } from './bossPatternShared';
import { noteStoryVoice } from '../../story/storyLinePlayer';

export * from '../../../data/act5Scenes';

export interface VossChairRecognizeResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'no_voss_state' | 'chair_not_found' | 'already_recognized';
  readonly chairId: string;
  readonly name?: string;
  readonly phase2AttackKind?: VossChairAttackKind;
  readonly remainingActiveChairs: number;
}

export interface VossChairAssistExecution {
  readonly executed: boolean;
  readonly chairId: string | null;
  readonly phase2AttackKind: VossChairAttackKind | null;
}

export const isVossBoss = (boss: EnemyEntity | null | undefined): boss is EnemyEntity =>
  Boolean(boss && boss.isBoss && boss.bossArchetype === 'abyss_architect' && boss.bossName !== ARENA_BOSS_MAP.rift_weaver.name);

function buildChairRuntimeList(boss: Pick<EnemyEntity, 'x' | 'y'>, memory: LaMesaMemoryView): {
  readonly isNobodyLostVariant: boolean; readonly chairs: VossSeatedChairRuntime[];
} {
  const roster = buildLaMesaChairRoster(memory);
  const count = Math.max(1, roster.chairs.length);
  const radius = VOSS_NARRATIVE_RULES.chairOrbitRadiusPx;
  const chairs = roster.chairs.map((entry, idx): VossSeatedChairRuntime => {
    const a = (idx * Math.PI * 2) / count - Math.PI * 0.5;
    return {
      chairId: entry.id, name: entry.name, speaker: entry.speaker, line: entry.line,
      phase2AttackKind: entry.phase2AttackKind, isLivingNameplate: entry.isLivingNameplate,
      x: Math.round(boss.x + Math.cos(a) * radius), y: Math.round(boss.y + Math.sin(a) * radius),
      summoned: false, recognized: false, disabledPermanently: false, recognizeHoldSec: 0, heldThisTick: false,
    };
  });
  return { isNobodyLostVariant: roster.isNobodyLostVariant, chairs };
}

export function ensureVossNarrativeState(
  world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): VossNarrativeState {
  const existing = world.runtime.vossNarrative;
  if (existing && existing.bossId === boss.id) return existing;
  const built = buildChairRuntimeList(boss, memoryOverride ?? getNarrativeMemory(storage));
  return (world.runtime.vossNarrative = {
    bossId: boss.id, entryLineSpoken: false, phaseCueIndex: { 1: 0, 2: 0, 3: 0 },
    isNobodyLostVariant: built.isNobodyLostVariant, chairs: built.chairs, activeChairCursor: 0,
    disabledChairIds: [], chairAttackExecutions: {}, margaEmptyChairCalled: false,
    tapeFoundAtPhase3: false, tapePlayed: false, tapeStaggerRemainingSec: 0, tapeReplySpoken: false,
    defeated: false, firstEchoTurnStarted: false, emittedCues: [], lastCue: null, lastCueTimerSec: 0,
  });
}

function emitVossCue(world: World, st: VossNarrativeState, cue: VossVoiceCue): VossVoiceCue {
  st.emittedCues.push(cue);
  st.lastCue = cue;
  st.lastCueTimerSec = cue.pauseSec ?? 2.3;
  if (cue.text.length > 0 && cue.phase !== 'echo_turn') {
    noteStoryVoice(world, cue.speaker, cue.text);
    world.encounter.bossTaunt = cue.text;
    world.encounter.bossTauntTimer = Math.max(2.0, st.lastCueTimerSec);
  }
  world.bus.emit('vossVoiceLine', cue);
  return cue;
}

/** Pure query: summoned chairs still active (not recognized / not permanently disabled). */
export const getActiveVossChairs = (world: World): readonly VossSeatedChairRuntime[] =>
  (world.runtime.vossNarrative?.chairs ?? []).filter((c) => c.summoned && !c.recognized && !c.disabledPermanently);

/** Pure query: true once a seated chair has been recognized and its Phase 2 attack permanently disabled. */
export const isVossChairAttackDisabled = (world: World, chairId: string): boolean =>
  Boolean(world.runtime.vossNarrative?.disabledChairIds.includes(chairId));

/** Pure query: true while Voss pauses in reflection listening to his live-Voss tape at Phase 3 start. */
export const isVossTapeStaggerActive = (world: World): boolean =>
  (world.runtime.vossNarrative?.tapeStaggerRemainingSec ?? 0) > 0;

/** Phase 1 (*La cena*) calm domestic entry cue. */
export function onVossPhase1Start(
  world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): VossVoiceCue | null {
  if (!isVossBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureVossNarrativeState(world, boss, storage, memoryOverride);
  if (st.entryLineSpoken) return null;
  st.entryLineSpoken = true;
  st.phaseCueIndex[1] = 1;
  return emitVossCue(world, st, { speaker: 'voss', breath: 'C', text: VOSS_PHASE1_LINES[0], phase: 1 });
}

/** Phase 2 (*Las sillas*) summons chairs from `buildLaMesaChairRoster`; Phase 3 (*Solo*) plays tape if found. */
export function onVossPhaseChange(
  world: World, boss: EnemyEntity, nextPhase: 2 | 3,
  storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): VossVoiceCue | null {
  if (!isVossBoss(boss)) return null;
  const memory = memoryOverride ?? getNarrativeMemory(storage);
  const st = ensureVossNarrativeState(world, boss, storage, memory);
  if (nextPhase === 2) {
    st.phaseCueIndex[2] = 1;
    st.margaEmptyChairCalled = true;
    const count = Math.max(1, st.chairs.length);
    const radius = VOSS_NARRATIVE_RULES.chairOrbitRadiusPx;
    for (let i = 0; i < st.chairs.length; i++) {
      const ch = st.chairs[i];
      if (ch.disabledPermanently) continue;
      const a = (i * Math.PI * 2) / count - Math.PI * 0.5;
      ch.x = Math.round(boss.x + Math.cos(a) * radius);
      ch.y = Math.round(boss.y + Math.sin(a) * radius);
      ch.summoned = true;
      world.bus.emit('vossChairSummoned', {
        bossId: boss.id, chairId: ch.chairId, name: ch.name,
        phase2AttackKind: ch.phase2AttackKind, x: ch.x, y: ch.y,
      });
    }
    return emitVossCue(world, st, { speaker: 'voss', breath: 'C', text: VOSS_PHASE2_MARGA_LINE, phase: 2 });
  }
  for (const ch of st.chairs) { ch.summoned = false; ch.heldThisTick = false; ch.recognizeHoldSec = 0; }
  const hasTape = hasStoryFact(memory, 'act5.tape.found') || Boolean(world.runtime.act5Story?.vossTapeFound);
  st.tapeFoundAtPhase3 = hasTape;
  if (hasTape && !st.tapePlayed) {
    st.tapePlayed = true;
    st.tapeStaggerRemainingSec = VOSS_NARRATIVE_RULES.tapeStaggerSec;
    boss.vx = 0; boss.vy = 0; boss.attackState = 'idle'; boss.attackTimer = 0;
    boss.attackCooldown = Math.max(boss.attackCooldown, st.tapeStaggerRemainingSec);
    world.bus.emit('vossTapeStagger', {
      bossId: boss.id, durationSec: st.tapeStaggerRemainingSec,
      tapeLine: LIVE_VOSS_TAPE_SCENE.keyLine.text, vossReplyLine: LIVE_VOSS_TAPE_SCENE.vossPhase3Reply.text,
      x: boss.x, y: boss.y,
    });
    return emitVossCue(world, st, {
      speaker: 'voss_tape', breath: 'R', text: LIVE_VOSS_TAPE_SCENE.keyLine.text,
      phase: 'tape', pauseSec: LIVE_VOSS_TAPE_SCENE.keyLine.pauseAfterSec,
    });
  }
  st.phaseCueIndex[3] = 1;
  return emitVossCue(world, st, { speaker: 'voss', breath: 'C', text: VOSS_PHASE3_LINES[0], phase: 3 });
}

/** Recognizes a seated Name mid-fight in Phase 2: empties chair and PERMANENTLY disables its Phase 2 attack. */
export function recognizeVossSeatedChair(world: World, chairId: string): VossChairRecognizeResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', chairId, remainingActiveChairs: 0 };
  const st = world.runtime.vossNarrative;
  if (!st) return { ok: false, reason: 'no_voss_state', chairId, remainingActiveChairs: 0 };
  const chair = st.chairs.find((c) => c.chairId === chairId);
  if (!chair) return { ok: false, reason: 'chair_not_found', chairId, remainingActiveChairs: getActiveVossChairs(world).length };
  if (chair.recognized || chair.disabledPermanently) {
    return {
      ok: false, reason: 'already_recognized', chairId, name: chair.name,
      phase2AttackKind: chair.phase2AttackKind, remainingActiveChairs: getActiveVossChairs(world).length,
    };
  }
  chair.recognized = true;
  chair.disabledPermanently = true;
  chair.summoned = false;
  chair.heldThisTick = false;
  chair.recognizeHoldSec = 0;
  if (!st.disabledChairIds.includes(chair.chairId)) st.disabledChairIds.push(chair.chairId);
  const remaining = getActiveVossChairs(world).length;
  const line = VOSS_CHAIR_EMPTIED_LINES[(st.disabledChairIds.length - 1) % VOSS_CHAIR_EMPTIED_LINES.length];
  emitVossCue(world, st, { speaker: 'voss', breath: 'C', text: line, phase: 'chair_emptied', pauseSec: 2.0 });
  world.spawnShockwave(chair.x, chair.y, 92, '#f8fafc', 0.34);
  world.bus.emit('vossChairRecognized', {
    bossId: st.bossId, chairId: chair.chairId, name: chair.name,
    phase2AttackKind: chair.phase2AttackKind, remainingActiveChairs: remaining,
  });
  return {
    ok: true, chairId: chair.chairId, name: chair.name,
    phase2AttackKind: chair.phase2AttackKind, remainingActiveChairs: remaining,
  };
}

/** Fires the next active (unrecognized) seated chair's Phase 2 attack; disabled chairs NEVER fire again. */
export function executeVossPhase2ChairAssist(
  world: World, boss: EnemyEntity, player: PlayerEntity, cfg: BossArchetypeConfig,
): VossChairAssistExecution {
  if (!isVossBoss(boss) || boss.bossPhase !== 2) return { executed: false, chairId: null, phase2AttackKind: null };
  const st = ensureVossNarrativeState(world, boss);
  const active = st.chairs.filter((c) => c.summoned && !c.recognized && !c.disabledPermanently);
  if (active.length === 0) return { executed: false, chairId: null, phase2AttackKind: null };
  const chair = active[st.activeChairCursor % active.length];
  st.activeChairCursor += 1;
  st.chairAttackExecutions[chair.chairId] = (st.chairAttackExecutions[chair.chairId] ?? 0) + 1;
  const toPlayer = Math.atan2(player.y - chair.y, player.x - chair.x);
  if (chair.phase2AttackKind === 'relay_mortars') {
    spawnBossMortarCapped(world, player.x, player.y, 58, 1.05, cfg.sigilColor);
  } else if (chair.phase2AttackKind === 'crowd_ring') {
    for (let k = 0; k < 6; k++) {
      spawnBossOrb(world, chair.x, chair.y, toPlayer + (k * Math.PI * 2) / 6, 255, 6.5, 2.2, cfg.accentColor);
    }
  } else if (chair.phase2AttackKind === 'bulkhead_wall') {
    for (let k = -1; k <= 1; k++) spawnBossOrb(world, chair.x, chair.y, toPlayer + k * 0.28, 285, 7, 2.3, cfg.sigilColor);
  } else if (chair.phase2AttackKind === 'breach_lance') {
    spawnBossOrb(world, chair.x, chair.y, toPlayer, 355, 7, 2.2, cfg.accentColor);
    spawnBossOrb(world, chair.x, chair.y, toPlayer, 295, 6.5, 2.2, cfg.sigilColor);
  } else {
    for (const off of [-0.18, 0.18]) spawnBossOrb(world, chair.x, chair.y, toPlayer + off, 310, 6.5, 2.2, cfg.accentColor);
  }
  return { executed: true, chairId: chair.chairId, phase2AttackKind: chair.phase2AttackKind };
}

/** Calm domestic combat voice cadence + Phase 2 chair assist, called from `abyssArchitectPatterns.ts`. */
export function onVossPatternRelease(
  world: World, boss: EnemyEntity, player: PlayerEntity, cfg: BossArchetypeConfig,
): VossChairAssistExecution {
  if (!isVossBoss(boss)) return { executed: false, chairId: null, phase2AttackKind: null };
  const st = ensureVossNarrativeState(world, boss);
  const phase = boss.bossPhase;
  const pool = phase === 1 ? VOSS_PHASE1_LINES : phase === 2 ? VOSS_PHASE2_LINES : VOSS_PHASE3_LINES;
  const text = pool[st.phaseCueIndex[phase] % pool.length];
  st.phaseCueIndex[phase] += 1;
  emitVossCue(world, st, { speaker: 'voss', breath: 'C', text, phase });
  return phase === 2 ? executeVossPhase2ChairAssist(world, boss, player, cfg) : { executed: false, chairId: null, phase2AttackKind: null };
}

/** WeaponSystem interact hook: hold Interact near a summoned seated chair mid-fight to recognize that Name. */
export function trackVossChairRecognizeInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  const st = world.runtime.vossNarrative;
  if (!st || st.defeated || world.netRole === 'client') return false;
  let nearest: VossSeatedChairRuntime | null = null;
  let nearestDist: number = VOSS_NARRATIVE_RULES.chairRecognizeRangePx;
  for (const ch of st.chairs) {
    if (!ch.summoned || ch.recognized || ch.disabledPermanently) continue;
    const d = Math.hypot(player.x - ch.x, player.y - ch.y);
    if (d <= nearestDist) { nearestDist = d; nearest = ch; }
  }
  if (!nearest) return false;
  if (interactHeld) nearest.heldThisTick = true;
  return true;
}

/** Defeat aftermath (`worldEnemyDeath.ts`): triggers First Echo's turn, preparing the 5 Endings choice (PR 11). */
export function onVossDefeatedStartEchoTurn(
  world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): FirstEchoTurnResult | null {
  if (!isVossBoss(boss)) return null;
  const st = ensureVossNarrativeState(world, boss, storage, memoryOverride);
  if (st.defeated) return null;
  st.defeated = true;
  st.tapeStaggerRemainingSec = 0;
  for (const ch of st.chairs) { ch.summoned = false; ch.heldThisTick = false; }
  const echoTurn = triggerFirstEchoTurn(world, storage, memoryOverride);
  st.firstEchoTurnStarted = echoTurn.ok || st.firstEchoTurnStarted;
  const firstEchoSpoken = echoTurn.lines.find((l) => l.speaker === 'echo');
  if (firstEchoSpoken) {
    emitVossCue(world, st, { speaker: 'echo', breath: 'C', text: firstEchoSpoken.text, phase: 'echo_turn', pauseSec: 2.6 });
  }
  world.bus.emit('vossDefeatedEchoTurn', {
    bossId: boss.id, verdict: echoTurn.verdict, lineCount: echoTurn.lines.length, endingsChoiceReady: true,
  });
  return echoTurn;
}

/** Per-frame boss combat AI hook: handles Phase 2 chair recognition holds & Phase 3 live-Voss tape stagger. */
export function updateVossNarrativeAI(
  world: World, boss: EnemyEntity, player: PlayerEntity, dt: number, storage?: RunSaveStorageLike | null,
): boolean {
  if (!isVossBoss(boss) || dt <= 0) return false;
  const st = ensureVossNarrativeState(world, boss, storage);
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (boss.bossPhase === 2) {
    for (const ch of st.chairs) {
      if (!ch.summoned || ch.recognized || ch.disabledPermanently) continue;
      if (ch.heldThisTick) {
        ch.recognizeHoldSec += dt;
        ch.heldThisTick = false;
        if (ch.recognizeHoldSec >= VOSS_NARRATIVE_RULES.chairRecognizeHoldSec) recognizeVossSeatedChair(world, ch.chairId);
      } else ch.recognizeHoldSec = 0;
    }
    return false;
  }
  if (boss.bossPhase === 3 && st.tapeStaggerRemainingSec > 0) {
    st.tapeStaggerRemainingSec = Math.max(0, st.tapeStaggerRemainingSec - dt);
    boss.vx *= 0.8; boss.vy *= 0.8;
    boss.angle = Math.atan2(player.y - boss.y, player.x - boss.x);
    if (!st.tapeReplySpoken && st.tapeStaggerRemainingSec <= VOSS_NARRATIVE_RULES.tapeReplyAtRemainingSec) {
      st.tapeReplySpoken = true;
      emitVossCue(world, st, {
        speaker: 'voss', breath: 'C', text: LIVE_VOSS_TAPE_SCENE.vossPhase3Reply.text,
        phase: 'tape', pauseSec: LIVE_VOSS_TAPE_SCENE.vossPhase3Reply.pauseAfterSec,
      });
    }
    return true;
  }
  return false;
}

/** Per-frame aftermath tick so cue timers decay cleanly after Voss falls. */
export function updateVossAftermath(world: World, dt: number): void {
  const st = world.runtime.vossNarrative;
  if (!st || dt <= 0) return;
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
}
