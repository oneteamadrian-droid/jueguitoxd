/**
 * Reactive 3-Phase Berta Olmedo ("Oráculo Sigilista" / `sigil_oracle`) Narrative Combat AI (`olmedoNarrativeAI.ts`).
 * Tracks dodge/movement habits & `NarrativeMemory.copiedHabit`, places predictive sigil runes where the player
 * *was going* to dodge, opens a punish window on `olmedoHabitBroken`, and runs Phase 1–3 cues, defeat threshold
 * Recognize (`act2.olmedo.rested`) vs Finish (`act2.olmedo.finished`), & 60s radio farewell chorus aftermath.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CopiedPlayerHabit } from '../../../core/narrative/narrativeMemory';
import { offerStage } from '../../../core/narrative/stagedScenes';
import { hasStoryFact, recordStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import { getNarrativeMemory } from '../../../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity } from '../../../core/types';
import type { World } from '../../../core/World';
import { ARENA_BOSS_MAP } from '../../../data/arenaBosses';
import type { BossArchetypeConfig } from '../../../data/bosses';
import {
  OLMEDO_FINISH_LINE, OLMEDO_HABIT_BROKEN_LINES, OLMEDO_NARRATIVE_RULES,
  OLMEDO_PHASE1_ENTRY_LINE, OLMEDO_PHASE1_HABIT_LINES, OLMEDO_PHASE2_LINES,
  OLMEDO_PHASE3_LINES, OLMEDO_RADIO_FAREWELL_CHORUS, OLMEDO_RECOGNIZE_EXCHANGE,
  type Act2DialogueLine, type OlmedoDodgeDirection, type OlmedoNarrativeState, type OlmedoVoiceCue,
} from '../../../data/act2Scenes';
import { hasCollectedAllOlmedoPapers } from '../../act2StorySystem';
import { clearAfflictions, standDown } from '../../echoWavering';
import { clampArenaPos, spawnBossMortarCapped } from './bossPatternShared';
import { noteStoryVoice } from '../../story/storyLinePlayer';
import { announceBossRoomCleared } from '../../regionActBoss';

export * from '../../../data/act2Scenes';

export interface OlmedoPredictedTarget {
  readonly x: number;
  readonly y: number;
  readonly direction: OlmedoDodgeDirection;
  readonly confidence: number;
}

export interface OlmedoEndingResult {
  readonly ok: boolean;
  readonly reason?: 'report_missing' | 'client_readonly' | 'already_resolved';
  readonly exchange: readonly Act2DialogueLine[];
}

export const isOlmedoBoss = (boss: EnemyEntity | null | undefined): boss is EnemyEntity =>
  Boolean(boss && boss.isBoss && boss.bossArchetype === 'sigil_oracle' && boss.bossName !== ARENA_BOSS_MAP.crucible_architect.name);

const mapCopiedHabit = (habit: CopiedPlayerHabit | null | undefined): OlmedoDodgeDirection | null =>
  habit === 'flank_left' ? 'left' : habit === 'flank_right' ? 'right' :
    habit === 'dash_close' || habit === 'melee_rush' ? 'towards' : habit === 'long_kite' ? 'away' : null;

export function ensureOlmedoNarrativeState(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): OlmedoNarrativeState {
  const existing = world.runtime.olmedoNarrative;
  if (existing && existing.bossId === boss.id) return existing;
  return (world.runtime.olmedoNarrative = {
    bossId: boss.id, entryLineSpoken: false, phaseCueIndex: { 1: 0, 2: 0, 3: 0 }, recentDodges: [],
    seededHabitDirection: mapCopiedHabit(getNarrativeMemory(storage).copiedHabit),
    predictedDirection: null, predictionActiveSec: 0, lastPredictedX: boss.x, lastPredictedY: boss.y,
    habitBrokenCount: 0, habitBrokenCooldownSec: 0, punishWindowSec: 0, lastPlayerDashTimer: 0, lateralSampleAccumSec: 0,
    defeatThreshold: null, climaxOutcome: null, activeExchange: null,
    radioFarewellRemainingSec: 0, radioFarewellNextBeatSec: 0, radioFarewellIndex: 0,
    emittedCues: [], lastCue: null, lastCueTimerSec: 0,
  });
}

function emitOlmedoCue(world: World, st: OlmedoNarrativeState, cue: OlmedoVoiceCue): OlmedoVoiceCue {
  st.emittedCues.push(cue);
  st.lastCue = cue;
  st.lastCueTimerSec = cue.pauseSec ?? 2.3;
  if (cue.text.length > 0 && cue.phase !== 'farewell') {
    noteStoryVoice(world, cue.speaker, cue.text);
    world.encounter.bossTaunt = cue.text;
    world.encounter.bossTauntTimer = Math.max(2.0, st.lastCueTimerSec);
  }
  world.bus.emit('olmedoVoiceLine', cue);
  return cue;
}

export function classifyPlayerDodgeRelativeToBoss(
  boss: Pick<EnemyEntity, 'x' | 'y'>, player: Pick<PlayerEntity, 'x' | 'y'>, dirX: number, dirY: number,
): OlmedoDodgeDirection | null {
  const mag = Math.hypot(dirX, dirY);
  if (mag < 0.05) return null;
  const nx = dirX / mag;
  const ny = dirY / mag;
  const toBx = boss.x - player.x;
  const toBy = boss.y - player.y;
  const dist = Math.hypot(toBx, toBy);
  if (dist < 1) return nx < 0 ? 'left' : 'right';
  const fx = toBx / dist;
  const fy = toBy / dist;
  const cross = fx * ny - fy * nx;
  if (cross > 0.32) return 'right';
  if (cross < -0.32) return 'left';
  return fx * nx + fy * ny >= 0 ? 'towards' : 'away';
}

export function resolveOlmedoDominantDirection(st: OlmedoNarrativeState): { readonly direction: OlmedoDodgeDirection; readonly confidence: number } {
  if (st.recentDodges.length === 0) {
    return { direction: st.seededHabitDirection ?? 'left', confidence: st.seededHabitDirection ? 0.65 : 0.4 };
  }
  const counts: Record<OlmedoDodgeDirection, number> = { left: 0, right: 0, towards: 0, away: 0 };
  if (st.seededHabitDirection) counts[st.seededHabitDirection] += 0.5;
  for (const d of st.recentDodges) counts[d] += 1;
  let best: OlmedoDodgeDirection = 'left';
  let bestScore = -1;
  for (const dir of ['left', 'right', 'towards', 'away'] as const) {
    if (counts[dir] > bestScore) { bestScore = counts[dir]; best = dir; }
  }
  return { direction: best, confidence: Math.min(1, bestScore / Math.max(1, st.recentDodges.length + (st.seededHabitDirection ? 0.5 : 0))) };
}

const isOppositeDir = (a: OlmedoDodgeDirection, b: OlmedoDodgeDirection): boolean =>
  (a === 'left' && b === 'right') || (a === 'right' && b === 'left') || (a === 'towards' && b === 'away') || (a === 'away' && b === 'towards');

function triggerHabitBrokenPunish(
  world: World, boss: EnemyEntity, st: OlmedoNarrativeState, predicted: OlmedoDodgeDirection, actual: OlmedoDodgeDirection,
): void {
  const sec = OLMEDO_NARRATIVE_RULES.habitBrokenPunishSec;
  st.habitBrokenCount += 1;
  st.punishWindowSec = Math.max(st.punishWindowSec, sec);
  st.habitBrokenCooldownSec = OLMEDO_NARRATIVE_RULES.habitBrokenCooldownSec;
  st.predictionActiveSec = 0;
  st.predictedDirection = null;
  st.recentDodges = [actual];
  boss.shield = 0; boss.attackState = 'idle'; boss.attackTimer = 0; boss.bossTelegraphKind = undefined;
  boss.attackCooldown = Math.max(boss.attackCooldown, sec);
  boss.fractureTimer = Math.max(boss.fractureTimer ?? 0, sec);
  boss.vx = 0; boss.vy = 0;
  const line = OLMEDO_HABIT_BROKEN_LINES[(st.habitBrokenCount - 1) % OLMEDO_HABIT_BROKEN_LINES.length];
  emitOlmedoCue(world, st, { speaker: 'olmedo', breath: 'S', text: line, phase: 'habit_broken', pauseSec: sec });
  world.bus.emit('shieldBroken', { enemyId: boss.id, x: boss.x, y: boss.y });
  world.bus.emit('olmedoHabitBroken', { bossId: boss.id, predicted, actual, punishSec: sec, x: boss.x, y: boss.y });
}

/** Records a player dodge/movement sample and checks if the player broke Olmedo's predicted habit. */
export function recordOlmedoPlayerDodge(
  world: World, boss: EnemyEntity, player: PlayerEntity, dirX: number, dirY: number, isDash = true, storage?: RunSaveStorageLike | null,
): { readonly direction: OlmedoDodgeDirection | null; readonly habitBroken: boolean } {
  if (!isOlmedoBoss(boss)) return { direction: null, habitBroken: false };
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  const dir = classifyPlayerDodgeRelativeToBoss(boss, player, dirX, dirY);
  if (!dir) return { direction: null, habitBroken: false };
  const predicted = st.predictedDirection;
  const repeated = st.recentDodges.length >= 2 && st.recentDodges.at(-1) === predicted && st.recentDodges.at(-2) === predicted;
  if (isDash && predicted && st.predictionActiveSec > 0 && st.habitBrokenCooldownSec <= 0 && (isOppositeDir(predicted, dir) || (repeated && dir !== predicted))) {
    triggerHabitBrokenPunish(world, boss, st, predicted, dir);
    return { direction: dir, habitBroken: true };
  }
  st.recentDodges.push(dir);
  if (st.recentDodges.length > OLMEDO_NARRATIVE_RULES.habitWindowSize) st.recentDodges.shift();
  return { direction: dir, habitBroken: false };
}

/** Predicts where the player *was going* to dodge based on recent habits & `copiedHabit`. */
export function predictPlayerDodgeTarget(
  world: World, boss: EnemyEntity, player: PlayerEntity, leadDistPx: number = OLMEDO_NARRATIVE_RULES.predictionLeadPx, storage?: RunSaveStorageLike | null,
): OlmedoPredictedTarget {
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  const { direction, confidence } = resolveOlmedoDominantDirection(st);
  const toBx = boss.x - player.x;
  const toBy = boss.y - player.y;
  const dist = Math.max(1, Math.hypot(toBx, toBy));
  const fx = toBx / dist;
  const fy = toBy / dist;
  const [dx, dy] = direction === 'right' ? [-fy, fx] : direction === 'towards' ? [fx, fy] : direction === 'away' ? [-fx, -fy] : [fy, -fx];
  const pt = clampArenaPos(world, player.x + dx * leadDistPx, player.y + dy * leadDistPx);
  st.predictedDirection = direction;
  st.predictionActiveSec = OLMEDO_NARRATIVE_RULES.predictionWindowSec;
  st.lastPredictedX = pt.x;
  st.lastPredictedY = pt.y;
  return { x: pt.x, y: pt.y, direction, confidence };
}

export function placeOlmedoPredictiveSigilRune(
  world: World, boss: EnemyEntity, player: PlayerEntity, cfg: BossArchetypeConfig, leadDistPx?: number,
): OlmedoPredictedTarget {
  const target = predictPlayerDodgeTarget(world, boss, player, leadDistPx);
  spawnBossMortarCapped(world, target.x, target.y, OLMEDO_NARRATIVE_RULES.predictiveRuneRadiusPx, OLMEDO_NARRATIVE_RULES.predictiveRuneDurationSec, cfg.sigilColor);
  return target;
}

export function onOlmedoPhase1Start(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): OlmedoVoiceCue | null {
  if (!isOlmedoBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  if (st.entryLineSpoken) return null;
  st.entryLineSpoken = true;
  return emitOlmedoCue(world, st, { speaker: 'olmedo', breath: 'S', text: OLMEDO_PHASE1_ENTRY_LINE, phase: 1 });
}

export function onOlmedoPhaseChange(world: World, boss: EnemyEntity, nextPhase: 2 | 3): OlmedoVoiceCue | null {
  if (!isOlmedoBoss(boss)) return null;
  const st = ensureOlmedoNarrativeState(world, boss);
  st.phaseCueIndex[nextPhase] = 1;
  return emitOlmedoCue(world, st, { speaker: 'olmedo', breath: 'S', text: (nextPhase === 2 ? OLMEDO_PHASE2_LINES : OLMEDO_PHASE3_LINES)[0], phase: nextPhase });
}

export function onOlmedoAttackCue(world: World, boss: EnemyEntity): OlmedoVoiceCue | null {
  if (!isOlmedoBoss(boss)) return null;
  const st = ensureOlmedoNarrativeState(world, boss);
  const phase = boss.bossPhase;
  const text = phase === 1
    ? OLMEDO_PHASE1_HABIT_LINES[resolveOlmedoDominantDirection(st).direction]
    : (phase === 2 ? OLMEDO_PHASE2_LINES : OLMEDO_PHASE3_LINES)[st.phaseCueIndex[phase] % 2];
  st.phaseCueIndex[phase] += 1;
  return emitOlmedoCue(world, st, { speaker: 'olmedo', breath: 'S', text, phase });
}

export const isOlmedoPunishWindowOpen = (world: World): boolean => (world.runtime.olmedoNarrative?.punishWindowSec ?? 0) > 0;
export const canRecognizeOlmedo = (world: World, storage?: RunSaveStorageLike | null): boolean =>
  world.netRole !== 'client' && (hasStoryFact(getNarrativeMemory(storage), 'act2.yield.found') || hasCollectedAllOlmedoPapers(world));
export const isOlmedoInDefeatThreshold = (world: World, boss?: EnemyEntity | null): boolean =>
  Boolean(world.runtime.olmedoNarrative?.defeatThreshold && (!boss || world.runtime.olmedoNarrative.defeatThreshold.bossId === boss.id));
/** Nothing decides for the player while the key to recognise is held: gear also strikes on its own. */
const isLastBlowHeld = (th: { graceRemainingSec: number; recognizeHoldSec: number }): boolean => th.graceRemainingSec > 0 || th.recognizeHoldSec > 0;
export const isOlmedoThresholdGraceActive = (world: World, boss: EnemyEntity): boolean =>
  Boolean(world.runtime.olmedoNarrative?.defeatThreshold?.bossId === boss.id && isLastBlowHeld(world.runtime.olmedoNarrative.defeatThreshold));

function emitFarewellLine(world: World, st: OlmedoNarrativeState): void {
  const line = OLMEDO_RADIO_FAREWELL_CHORUS[st.radioFarewellIndex % OLMEDO_RADIO_FAREWELL_CHORUS.length];
  st.radioFarewellIndex += 1;
  st.radioFarewellNextBeatSec = OLMEDO_NARRATIVE_RULES.radioFarewellIntervalSec;
  emitOlmedoCue(world, st, { speaker: 'farewell_voice', breath: 'S', text: line.text, phase: 'farewell' });
  world.bus.emit('olmedoRadioFarewell', { lineId: line.id, text: line.text, addressedToPlayer: false, remainingSec: st.radioFarewellRemainingSec });
}

function startRadioFarewellChorus(world: World, st: OlmedoNarrativeState): void {
  st.radioFarewellRemainingSec = OLMEDO_NARRATIVE_RULES.radioFarewellDurationSec;
  st.radioFarewellIndex = 0;
  emitFarewellLine(world, st);
}

/** Recognize Berta Olmedo (`act2.olmedo.rested`): requires 2nd report (`act2.yield.found` or 3 papers). */
export function tryRecognizeOlmedo(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): OlmedoEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', exchange: [] };
  if (!canRecognizeOlmedo(world, storage)) return { ok: false, reason: 'report_missing', exchange: [] };
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  if (st.climaxOutcome !== null) return { ok: false, reason: 'already_resolved', exchange: [] };
  st.climaxOutcome = 'rested'; st.defeatThreshold = null;
  standDown(world, boss); clearAfflictions(boss);
  const idx = world.enemies.indexOf(boss);
  if (idx >= 0) world.enemies.splice(idx, 1);
  world.route.bossesDefeated += 1; world.room.exitGate.unlocked = true;
  recordStoryFact(world, 'act2.olmedo.rested', storage);
  const first = OLMEDO_RECOGNIZE_EXCHANGE[0];
  st.activeExchange = { ending: 'rested', beatIndex: 0, beatTimerSec: 0, completed: true };
  offerStage(world, { key: 'olmedo_rests', x: boss.x, y: boss.y, lines: OLMEDO_RECOGNIZE_EXCHANGE }, () => {
    st.activeExchange = { ending: 'rested', beatIndex: 0, beatTimerSec: first.pauseAfterSec ?? 1.4, completed: false };
    emitOlmedoCue(world, st, { speaker: 'orin', breath: 'R', text: first.text, phase: 'ending', pauseSec: first.pauseAfterSec });
  });
  startRadioFarewellChorus(world, st);
  announceBossRoomCleared(world);
  return { ok: true, exchange: OLMEDO_RECOGNIZE_EXCHANGE };
}

/** Finish Berta Olmedo (`act2.olmedo.finished`). */
export function finishOlmedo(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): OlmedoEndingResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', exchange: [] };
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  if (st.climaxOutcome !== null) return { ok: false, reason: 'already_resolved', exchange: [] };
  st.climaxOutcome = 'finished'; st.defeatThreshold = null;
  recordStoryFact(world, 'act2.olmedo.finished', storage);
  st.activeExchange = { ending: 'finished', beatIndex: 0, beatTimerSec: 0, completed: true };
  offerStage(world, { key: 'olmedo_finished', x: boss.x, y: boss.y, lines: [OLMEDO_FINISH_LINE] }, () => {
    emitOlmedoCue(world, st, { speaker: 'olmedo', breath: 'S', text: OLMEDO_FINISH_LINE.text, phase: 'ending', pauseSec: OLMEDO_FINISH_LINE.pauseAfterSec });
  });
  startRadioFarewellChorus(world, st);
  return { ok: true, exchange: [OLMEDO_FINISH_LINE] };
}

export function tryHoldOlmedoDefeatThreshold(world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null): boolean {
  if (!isOlmedoBoss(boss) || world.netRole === 'client') return false;
  const st = world.runtime.olmedoNarrative;
  if (st?.climaxOutcome !== null && st?.climaxOutcome !== undefined) return false;
  if (st?.defeatThreshold && st.defeatThreshold.bossId === boss.id) {
    if (st.defeatThreshold.graceRemainingSec > 0) { boss.hp = 1; return true; }
    finishOlmedo(world, boss, storage);
    return false;
  }
  if (canRecognizeOlmedo(world, storage)) {
    const active = ensureOlmedoNarrativeState(world, boss, storage);
    boss.hp = 1; standDown(world, boss); clearAfflictions(boss); boss.vx = 0; boss.vy = 0;
    active.defeatThreshold = {
      bossId: boss.id, canRecognize: true, graceRemainingSec: OLMEDO_NARRATIVE_RULES.thresholdGraceSec,
      recognizeHoldSec: 0, recognizeRequiredSec: OLMEDO_NARRATIVE_RULES.recognizeHoldSec,
      heldThisTick: false, anchorX: boss.x, anchorY: boss.y,
    };
    return true;
  }
  finishOlmedo(world, boss, storage);
  return false;
}

export function trackOlmedoRecognizeInput(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  const th = world.runtime.olmedoNarrative?.defeatThreshold;
  if (!th || !th.canRecognize || Math.hypot(player.x - th.anchorX, player.y - th.anchorY) > OLMEDO_NARRATIVE_RULES.recognizeRangePx) return false;
  if (interactHeld) th.heldThisTick = true;
  return true;
}

/** Per-frame boss combat AI hook: samples player dodges/habits and stalls boss during habit-broken punish window. */
export function updateOlmedoNarrativeAI(world: World, boss: EnemyEntity, player: PlayerEntity, dt: number, storage?: RunSaveStorageLike | null): boolean {
  if (!isOlmedoBoss(boss) || dt <= 0) return false;
  const st = ensureOlmedoNarrativeState(world, boss, storage);
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (st.predictionActiveSec > 0 && (st.predictionActiveSec = Math.max(0, st.predictionActiveSec - dt)) <= 0) st.predictedDirection = null;
  if (st.habitBrokenCooldownSec > 0) st.habitBrokenCooldownSec = Math.max(0, st.habitBrokenCooldownSec - dt);
  if (player.dashTimer > st.lastPlayerDashTimer + 0.01) {
    recordOlmedoPlayerDodge(world, boss, player, player.dashDirX, player.dashDirY, true, storage);
  } else if ((st.lateralSampleAccumSec += dt) >= 0.45 && Math.hypot(player.vx, player.vy) > 55) {
    st.lateralSampleAccumSec = 0;
    recordOlmedoPlayerDodge(world, boss, player, player.vx, player.vy, false, storage);
  }
  st.lastPlayerDashTimer = player.dashTimer;
  if (st.punishWindowSec > 0) {
    st.punishWindowSec = Math.max(0, st.punishWindowSec - dt);
    boss.vx *= 0.8; boss.vy *= 0.8;
    return true;
  }
  return false;
}

/** Per-frame aftermath tick: defeat-threshold hold, Orin/Olmedo exchange beats, and 60s radio farewell chorus. */
export function updateOlmedoDefeatAndAftermath(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.olmedoNarrative;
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
        if (th.recognizeHoldSec >= th.recognizeRequiredSec) tryRecognizeOlmedo(world, boss, storage);
      } else th.recognizeHoldSec = 0;
    }
  }
  const ex = st.activeExchange;
  if (ex && !ex.completed && ex.ending === 'rested' && (ex.beatTimerSec -= dt) <= 0) {
    const next = OLMEDO_RECOGNIZE_EXCHANGE[++ex.beatIndex];
    if (next) {
      emitOlmedoCue(world, st, { speaker: next.speaker === 'orin' ? 'orin' : 'olmedo', breath: next.breath === 'R' ? 'R' : 'S', text: next.text, phase: 'ending', pauseSec: next.pauseAfterSec });
      ex.beatTimerSec = next.pauseAfterSec ?? 1.2;
    } else ex.completed = true;
  }
  if (st.radioFarewellRemainingSec > 0) {
    st.radioFarewellRemainingSec = Math.max(0, st.radioFarewellRemainingSec - dt);
    if (st.radioFarewellRemainingSec > 0 && (st.radioFarewellNextBeatSec -= dt) <= 0) emitFarewellLine(world, st);
  }
}
