/**
 * Reactive 3-Phase Soberano de Vidrio (`glass_sovereign`) Narrative Combat AI (`sovereignNarrativeAI.ts`).
 * - Phase 1 speaks the OPPOSITE of your Act 1 Compuerta choice («Yo habría cerrado antes.» / «Yo habría aguantado.»).
 * - Mirrors player's combat routine/habit (`copiedHabit` + repeated weapon/approach/dodge direction):
 *   blocks & counters repeated routine strikes (`routineBlockActive`) until the player breaks their own routine
 *   (switches weapon, changes attack angle, or breaks dash pattern -> shatters guard!).
 * - Rejects any recognition attempt with a blank dog tag + First Echo [C]: «Ese no soy yo. Tampoco tú.»
 *   (the ONLY boss with nobody inside!).
 * - Defeat: all crystals show the empty room with table & two chairs; Mara [R]: «¿Quién ha vuelto?»
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CopiedPlayerHabit, NarrativeMemory } from '../../../core/narrative/narrativeMemory';
import { offerStage } from '../../../core/narrative/stagedScenes';
import { hasStoryFact } from '../../../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../../../core/save/runSaveTypes';
import { getNarrativeMemory } from '../../../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity, WeaponId } from '../../../core/types';
import type { World } from '../../../core/World';
import { FOLLOWER_MET_LINES } from '../../../data/follower';
import type { BossArchetypeConfig } from '../../../data/bosses';
import {
  SOVEREIGN_BLANK_PLATE_EXCHANGE, SOVEREIGN_DEFEAT_EXCHANGE, SOVEREIGN_NARRATIVE_RULES,
  SOVEREIGN_PHASE1_OPPOSITE_LINES, SOVEREIGN_PHASE2_LINES, SOVEREIGN_PHASE3_LINES,
  SOVEREIGN_ROUTINE_BLOCK_LINES, SOVEREIGN_ROUTINE_BROKEN_LINES,
  type Act3DialogueLine, type SovereignDirection, type SovereignNarrativeState, type SovereignVoiceCue,
} from '../../../data/act3Scenes';
import { spawnBossOrb } from './bossPatternShared';
import { noteStoryVoice } from '../../story/storyLinePlayer';

export * from '../../../data/act3Scenes';

export interface SovereignRecognizeRejection {
  readonly ok: false; readonly reason: 'nobody_inside'; readonly blankPlate: true; readonly lines: readonly Act3DialogueLine[];
}

export interface SovereignStrikeResolution {
  readonly blocked: boolean; readonly shattered: boolean; readonly routineBlockActive: boolean;
  readonly weaponId: WeaponId; readonly direction: SovereignDirection;
}

export const isSovereignBoss = (boss: EnemyEntity | null | undefined): boss is EnemyEntity =>
  Boolean(boss && boss.isBoss && boss.bossArchetype === 'glass_sovereign');

const mapCopiedHabitToDirection = (habit: CopiedPlayerHabit | null | undefined): SovereignDirection | null =>
  habit === 'flank_left' ? 'left' : habit === 'flank_right' ? 'right' :
    habit === 'dash_close' || habit === 'melee_rush' ? 'towards' : habit === 'long_kite' ? 'away' : null;

/** Pure resolver: Phase 1 line is ALWAYS the opposite of the player's Act 1 Compuerta choice. */
export function resolveSovereignPhase1Line(memory: Pick<NarrativeMemory, 'facts'>): string {
  return hasStoryFact(memory, 'act1.gate.sacrificed')
    ? SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveHeld
    : SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveClosed;
}

export function ensureSovereignNarrativeState(
  world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null,
  memoryOverride?: Pick<NarrativeMemory, 'facts' | 'copiedHabit'>,
): SovereignNarrativeState {
  const existing = world.runtime.sovereignNarrative;
  if (existing && existing.bossId === boss.id) return existing;
  const mem = memoryOverride ?? getNarrativeMemory(storage);
  const seeded = mapCopiedHabitToDirection(mem.copiedHabit);
  return (world.runtime.sovereignNarrative = {
    bossId: boss.id, entryLineSpoken: false, phase1Line: resolveSovereignPhase1Line(mem),
    metLine: hasStoryFact(mem, 'follower.shot') ? FOLLOWER_MET_LINES.shot : hasStoryFact(mem, 'follower.seen') ? FOLLOWER_MET_LINES.spared : null,
    phaseCueIndex: { 1: 0, 2: 0, 3: 0 }, seededHabitDirection: seeded,
    mirroredWeaponId: world.player.activeWeapon, mirroredDirection: seeded,
    recentStrikeWeapons: [], recentStrikeDirections: [], recentDodges: [],
    consecutiveRoutineStrikes: 0, routineBlockActive: false, routineBlocksCount: 0, routineBrokenCount: 0,
    shatterWindowSec: 0, shatterCooldownSec: 0, mirrorsShowFullSquad: false, mirrorsShowEmptyRoom: false,
    recognitionAttempted: false, blankPlateShown: false, recognizeAttemptCooldownSec: 0, defeated: false,
    lastPlayerDashTimer: 0, lateralSampleAccumSec: 0, emittedCues: [], lastCue: null, lastCueTimerSec: 0,
  });
}

function emitSovereignCue(world: World, st: SovereignNarrativeState, cue: SovereignVoiceCue): SovereignVoiceCue {
  st.emittedCues.push(cue); st.lastCue = cue; st.lastCueTimerSec = cue.pauseSec ?? 2.3;
  if (cue.text.length > 0) {
    noteStoryVoice(world, cue.speaker, cue.text);
    world.encounter.bossTaunt = cue.text;
    world.encounter.bossTauntTimer = Math.max(2.0, st.lastCueTimerSec);
  }
  world.bus.emit('sovereignVoiceLine', cue);
  return cue;
}

/** Classifies a player dodge/movement vector relative to Soberano. */
export function classifySovereignDodgeDirection(
  boss: Pick<EnemyEntity, 'x' | 'y'>, player: Pick<PlayerEntity, 'x' | 'y'>, dirX: number, dirY: number,
): SovereignDirection | null {
  const mag = Math.hypot(dirX, dirY);
  if (mag < 0.05) return null;
  const nx = dirX / mag, ny = dirY / mag, toBx = boss.x - player.x, toBy = boss.y - player.y;
  const dist = Math.hypot(toBx, toBy);
  if (dist < 1) return nx < 0 ? 'left' : 'right';
  const fx = toBx / dist, fy = toBy / dist, cross = fx * ny - fy * nx;
  return cross > 0.32 ? 'right' : cross < -0.32 ? 'left' : fx * nx + fy * ny >= 0 ? 'towards' : 'away';
}

/** Classifies the arena approach quadrant from which the player strikes Soberano. */
export function classifySovereignStrikeAngle(
  boss: Pick<EnemyEntity, 'x' | 'y'>, player: Pick<PlayerEntity, 'x' | 'y'>,
): SovereignDirection {
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx <= 0 ? 'left' : 'right') : dy <= 0 ? 'towards' : 'away';
}

export function resolveSovereignDominantDirection(st: SovereignNarrativeState): SovereignDirection {
  const counts: Record<SovereignDirection, number> = { left: 0, right: 0, towards: 0, away: 0 };
  if (st.seededHabitDirection) counts[st.seededHabitDirection] += 0.75;
  for (const d of st.recentDodges) counts[d] += 1;
  for (const d of st.recentStrikeDirections) counts[d] += 1;
  let best: SovereignDirection = st.mirroredDirection ?? 'left';
  let bestScore = -1;
  for (const dir of ['left', 'right', 'towards', 'away'] as const) {
    if (counts[dir] > bestScore) { bestScore = counts[dir]; best = dir; }
  }
  return best;
}

const isOppositeDir = (a: SovereignDirection, b: SovereignDirection): boolean =>
  (a === 'left' && b === 'right') || (a === 'right' && b === 'left') ||
  (a === 'towards' && b === 'away') || (a === 'away' && b === 'towards');

function triggerSovereignRoutineBroken(
  world: World, boss: EnemyEntity, st: SovereignNarrativeState,
  reason: 'weapon_switch' | 'angle_break' | 'dash_break', newWeapon: WeaponId, newDir: SovereignDirection,
): void {
  const sec = SOVEREIGN_NARRATIVE_RULES.shatterWindowSec;
  st.routineBlockActive = false; st.routineBrokenCount += 1;
  st.shatterWindowSec = Math.max(st.shatterWindowSec, sec);
  st.shatterCooldownSec = SOVEREIGN_NARRATIVE_RULES.shatterCooldownSec;
  st.consecutiveRoutineStrikes = 0; st.mirroredWeaponId = newWeapon; st.mirroredDirection = newDir;
  st.recentStrikeWeapons = [newWeapon]; st.recentStrikeDirections = [newDir];
  boss.shield = 0; boss.attackState = 'idle'; boss.attackTimer = 0; boss.bossTelegraphKind = undefined;
  boss.attackCooldown = Math.max(boss.attackCooldown, sec);
  boss.fractureTimer = Math.max(boss.fractureTimer ?? 0, sec);
  boss.vx = 0; boss.vy = 0;
  const line = SOVEREIGN_ROUTINE_BROKEN_LINES[(st.routineBrokenCount - 1) % SOVEREIGN_ROUTINE_BROKEN_LINES.length];
  emitSovereignCue(world, st, { speaker: 'sovereign', breath: 'C', text: line, phase: 'routine_broken', pauseSec: sec });
  world.spawnShockwave(boss.x, boss.y, boss.radius + 78, '#38bdf8', 0.34);
  world.bus.emit('shieldBroken', { enemyId: boss.id, x: boss.x, y: boss.y });
  world.bus.emit('sovereignRoutineBroken', { bossId: boss.id, reason, shatterSec: sec, x: boss.x, y: boss.y });
}

function fireSovereignRoutineCounter(world: World, boss: EnemyEntity, player: PlayerEntity, st: SovereignNarrativeState): void {
  const a = Math.atan2(player.y - boss.y, player.x - boss.x);
  spawnBossOrb(
    world, boss.x + Math.cos(a) * (boss.radius + 10), boss.y + Math.sin(a) * (boss.radius + 10),
    a, SOVEREIGN_NARRATIVE_RULES.routineCounterSpeedPx, 7, 2.0, '#38bdf8',
  );
  world.spawnShockwave(boss.x, boss.y, boss.radius + 32, '#f8fafc', 0.2);
  world.bus.emit('shieldClanged', { enemyId: boss.id, x: boss.x, y: boss.y });
  const line = SOVEREIGN_ROUTINE_BLOCK_LINES[(st.routineBlocksCount - 1) % SOVEREIGN_ROUTINE_BLOCK_LINES.length];
  emitSovereignCue(world, st, { speaker: 'sovereign', breath: 'C', text: line, phase: 'routine_block', pauseSec: 1.8 });
  world.bus.emit('sovereignRoutineBlocked', {
    bossId: boss.id, weaponId: st.mirroredWeaponId ?? player.activeWeapon,
    direction: st.mirroredDirection ?? 'left', x: boss.x, y: boss.y,
  });
}

/** Evaluates a player strike against Soberano (`worldCombat.ts`): blocks routine repeats, shatters on break. */
export function evaluateSovereignRoutineOnStrike(
  world: World, boss: EnemyEntity, player: PlayerEntity, storage?: RunSaveStorageLike | null,
): SovereignStrikeResolution {
  const weaponId = player.activeWeapon;
  const direction = classifySovereignStrikeAngle(boss, player);
  if (!isSovereignBoss(boss) || boss.dying) {
    return { blocked: false, shattered: false, routineBlockActive: false, weaponId, direction };
  }
  const st = ensureSovereignNarrativeState(world, boss, storage);
  if (st.shatterWindowSec > 0) return { blocked: false, shattered: false, routineBlockActive: false, weaponId, direction };
  const sameWeapon = st.mirroredWeaponId === weaponId;
  const sameDir = st.mirroredDirection === direction;
  if (st.routineBlockActive) {
    if (sameWeapon && sameDir) {
      st.routineBlocksCount += 1;
      fireSovereignRoutineCounter(world, boss, player, st);
      return { blocked: true, shattered: false, routineBlockActive: true, weaponId, direction };
    }
    triggerSovereignRoutineBroken(world, boss, st, !sameWeapon ? 'weapon_switch' : 'angle_break', weaponId, direction);
    return { blocked: false, shattered: true, routineBlockActive: false, weaponId, direction };
  }
  st.recentStrikeWeapons.push(weaponId); st.recentStrikeDirections.push(direction);
  if (st.recentStrikeWeapons.length > SOVEREIGN_NARRATIVE_RULES.habitWindowSize) st.recentStrikeWeapons.shift();
  if (st.recentStrikeDirections.length > SOVEREIGN_NARRATIVE_RULES.habitWindowSize) st.recentStrikeDirections.shift();
  if (sameWeapon && (sameDir || st.mirroredDirection === null)) {
    st.mirroredDirection = direction; st.consecutiveRoutineStrikes += 1;
  } else {
    st.mirroredWeaponId = weaponId; st.mirroredDirection = direction; st.consecutiveRoutineStrikes = 1;
  }
  const armAt = boss.bossPhase === 3
    ? SOVEREIGN_NARRATIVE_RULES.routineRepeatsToArmPhase3
    : SOVEREIGN_NARRATIVE_RULES.routineRepeatsToArmPhase12;
  if (st.shatterCooldownSec <= 0 && st.consecutiveRoutineStrikes >= armAt) st.routineBlockActive = true;
  return { blocked: false, shattered: false, routineBlockActive: st.routineBlockActive, weaponId, direction };
}

/** Boolean wrapper for `worldCombat.ts`: returns true when mirror guard blocks the routine strike. */
export const trySovereignRoutineBlock = (
  world: World, boss: EnemyEntity, player: PlayerEntity, storage?: RunSaveStorageLike | null,
): boolean => isSovereignBoss(boss) && !boss.dying && evaluateSovereignRoutineOnStrike(world, boss, player, storage).blocked;

/** Records player dodge habits; breaking a mirrored dodge routine with an opposite dash shatters guard! */
export function recordSovereignPlayerDodge(
  world: World, boss: EnemyEntity, player: PlayerEntity, dirX: number, dirY: number,
  isDash = true, storage?: RunSaveStorageLike | null,
): { readonly direction: SovereignDirection | null; readonly shattered: boolean } {
  if (!isSovereignBoss(boss) || boss.dying) return { direction: null, shattered: false };
  const st = ensureSovereignNarrativeState(world, boss, storage);
  const dir = classifySovereignDodgeDirection(boss, player, dirX, dirY);
  if (!dir) return { direction: null, shattered: false };
  if (isDash && st.routineBlockActive && st.mirroredDirection && isOppositeDir(st.mirroredDirection, dir)) {
    triggerSovereignRoutineBroken(world, boss, st, 'dash_break', player.activeWeapon, dir);
    return { direction: dir, shattered: true };
  }
  st.recentDodges.push(dir);
  if (st.recentDodges.length > SOVEREIGN_NARRATIVE_RULES.habitWindowSize) st.recentDodges.shift();
  const repeated = st.recentDodges.length >= 2 && st.recentDodges.at(-1) === dir && st.recentDodges.at(-2) === dir;
  if (repeated && st.shatterWindowSec <= 0 && st.shatterCooldownSec <= 0) {
    st.mirroredDirection = dir; st.mirroredWeaponId = player.activeWeapon; st.routineBlockActive = true;
  }
  return { direction: dir, shattered: false };
}

export function onSovereignPhase1Start(
  world: World, boss: EnemyEntity, storage?: RunSaveStorageLike | null,
  memoryOverride?: Pick<NarrativeMemory, 'facts' | 'copiedHabit'>,
): SovereignVoiceCue | null {
  if (!isSovereignBoss(boss) || boss.bossPhase !== 1) return null;
  const st = ensureSovereignNarrativeState(world, boss, storage, memoryOverride);
  if (st.entryLineSpoken) return null;
  st.entryLineSpoken = true;
  return emitSovereignCue(world, st, { speaker: 'sovereign', breath: 'C', text: st.phase1Line, phase: 1 });
}

export function onSovereignPhaseChange(world: World, boss: EnemyEntity, nextPhase: 2 | 3): SovereignVoiceCue | null {
  if (!isSovereignBoss(boss)) return null;
  const st = ensureSovereignNarrativeState(world, boss);
  st.phaseCueIndex[nextPhase] = 1;
  if (nextPhase === 2) st.mirrorsShowFullSquad = true;
  if (nextPhase === 3 && st.shatterWindowSec <= 0) st.routineBlockActive = true;
  return emitSovereignCue(world, st, {
    speaker: 'sovereign', breath: 'C',
    text: nextPhase === 2 ? SOVEREIGN_PHASE2_LINES[0] : SOVEREIGN_PHASE3_LINES[0], phase: nextPhase,
  });
}

export function onSovereignAttackCue(world: World, boss: EnemyEntity): SovereignVoiceCue | null {
  if (!isSovereignBoss(boss)) return null;
  const st = ensureSovereignNarrativeState(world, boss);
  const phase = boss.bossPhase;
  const text = phase === 1
    ? (st.phaseCueIndex[1] === 0 && st.metLine) || st.phase1Line
    : (phase === 2 ? SOVEREIGN_PHASE2_LINES : SOVEREIGN_PHASE3_LINES)[st.phaseCueIndex[phase] % 2];
  st.phaseCueIndex[phase] += 1;
  return emitSovereignCue(world, st, { speaker: 'sovereign', breath: 'C', text, phase });
}

/** Called by `glassSovereignPatterns.ts` to mirror player habit direction & weapon during attacks. */
export function mirrorPlayerHabitOnPattern(
  world: World, boss: EnemyEntity, player: PlayerEntity, cfg: BossArchetypeConfig,
): SovereignDirection {
  const st = ensureSovereignNarrativeState(world, boss);
  st.mirroredWeaponId = player.activeWeapon;
  const dom = resolveSovereignDominantDirection(st);
  const a = Math.atan2(player.y - boss.y, player.x - boss.x) +
    (dom === 'left' ? -0.34 : dom === 'right' ? 0.34 : dom === 'towards' ? 0 : Math.PI * 0.08);
  spawnBossOrb(world, boss.x + Math.cos(a) * (boss.radius + 8), boss.y + Math.sin(a) * (boss.radius + 8), a, 370, 6.5, 2.2, cfg.accentColor);
  onSovereignAttackCue(world, boss);
  return dom;
}

/** Blank-plate recognition rejection: Soberano is the ONLY boss with nobody inside. */
export function tryRecognizeSovereign(world: World, boss: EnemyEntity): SovereignRecognizeRejection {
  const st = ensureSovereignNarrativeState(world, boss);
  st.recognitionAttempted = true; st.blankPlateShown = true;
  st.recognizeAttemptCooldownSec = SOVEREIGN_NARRATIVE_RULES.recognizeAttemptCooldownSec;
  const echoLine = SOVEREIGN_BLANK_PLATE_EXCHANGE[1];
  emitSovereignCue(world, st, { speaker: 'echo', breath: 'C', text: echoLine.text, phase: 'blank_plate', pauseSec: 2.6 });
  world.bus.emit('sovereignBlankPlate', { bossId: boss.id, echoLine: echoLine.text, x: boss.x, y: boss.y });
  return { ok: false, reason: 'nobody_inside', blankPlate: true, lines: SOVEREIGN_BLANK_PLATE_EXCHANGE };
}

/** WeaponSystem interact hook: pressing/holding Interact near Soberano shows the blank dog tag rejection. */
export function trackSovereignRecognizeAttempt(world: World, player: PlayerEntity, interactHeld: boolean): boolean {
  if (!interactHeld) return false;
  const boss = world.enemies.find((e) => isSovereignBoss(e) && !e.dying);
  if (!boss || Math.hypot(player.x - boss.x, player.y - boss.y) > SOVEREIGN_NARRATIVE_RULES.recognizeAttemptRangePx) return false;
  const st = ensureSovereignNarrativeState(world, boss);
  if (st.recognizeAttemptCooldownSec <= 0) tryRecognizeSovereign(world, boss);
  return true;
}

/** Defeat aftermath (`worldEnemyDeath.ts`): mirrors show empty room with table & two chairs; Mara [R] «¿Quién ha vuelto?» */
export function onSovereignDefeated(world: World, boss: EnemyEntity): readonly Act3DialogueLine[] {
  if (!isSovereignBoss(boss)) return [];
  const st = ensureSovereignNarrativeState(world, boss);
  if (st.defeated) return [];
  st.defeated = true; st.routineBlockActive = false; st.mirrorsShowFullSquad = false; st.mirrorsShowEmptyRoom = true;
  const maraLine = SOVEREIGN_DEFEAT_EXCHANGE[1];
  offerStage(world, { key: 'sovereign_falls', x: boss.x, y: boss.y, lines: SOVEREIGN_DEFEAT_EXCHANGE }, () => {
    emitSovereignCue(world, st, { speaker: 'mara', breath: 'R', text: maraLine.text, phase: 'defeat', pauseSec: 3.0 });
  });
  world.bus.emit('sovereignDefeated', { bossId: boss.id, maraLine: maraLine.text, emptyRoomTableAndTwoChairs: true });
  return SOVEREIGN_DEFEAT_EXCHANGE;
}

export const isSovereignShatterWindowOpen = (world: World): boolean =>
  (world.runtime.sovereignNarrative?.shatterWindowSec ?? 0) > 0;

/** Per-frame boss combat AI hook: samples player dodges & stalls boss during routine-broken shatter window. */
export function updateSovereignNarrativeAI(
  world: World, boss: EnemyEntity, player: PlayerEntity, dt: number, storage?: RunSaveStorageLike | null,
): boolean {
  if (!isSovereignBoss(boss) || dt <= 0) return false;
  const st = ensureSovereignNarrativeState(world, boss, storage);
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (st.shatterCooldownSec > 0) st.shatterCooldownSec = Math.max(0, st.shatterCooldownSec - dt);
  if (st.recognizeAttemptCooldownSec > 0) st.recognizeAttemptCooldownSec = Math.max(0, st.recognizeAttemptCooldownSec - dt);
  if (player.dashTimer > st.lastPlayerDashTimer + 0.01) {
    recordSovereignPlayerDodge(world, boss, player, player.dashDirX, player.dashDirY, true, storage);
  } else if ((st.lateralSampleAccumSec += dt) >= 0.45 && Math.hypot(player.vx, player.vy) > 55) {
    st.lateralSampleAccumSec = 0;
    recordSovereignPlayerDodge(world, boss, player, player.vx, player.vy, false, storage);
  }
  st.lastPlayerDashTimer = player.dashTimer;
  if (st.shatterWindowSec > 0) {
    st.shatterWindowSec = Math.max(0, st.shatterWindowSec - dt);
    boss.vx *= 0.8; boss.vy *= 0.8;
    return true;
  }
  return false;
}

/** Per-frame aftermath tick so cue timers decay cleanly even after Soberano falls. */
export function updateSovereignAftermath(world: World, dt: number): void {
  const st = world.runtime.sovereignNarrative;
  if (!st || dt <= 0) return;
  if (st.lastCueTimerSec > 0) st.lastCueTimerSec = Math.max(0, st.lastCueTimerSec - dt);
  if (st.recognizeAttemptCooldownSec > 0) st.recognizeAttemptCooldownSec = Math.max(0, st.recognizeAttemptCooldownSec - dt);
}
