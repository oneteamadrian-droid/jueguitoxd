/**
 * Levantado Last-Action Loop & Rotating Copied Player Habit (`levantadoBehavior.ts`):
 * - Records each soldier's `lastAction` (`cover_door` | `reload` | `drag_wounded` | `hold_line`) on death.
 * - Rising Levantados loop `lastAction` in place until interrupted (proximity/sight or damage),
 *   then aggressively pursue straight ahead without cover, flanking, or dodging.
 * - Tracks player combat habits (`flank_left` | `flank_right` | `dash_close` | `long_kite` | `melee_rush`);
 *   on player death, replaces `NarrativeMemory.copiedHabit` with the single dominant habit (never accumulates).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { LevantadoLastAction, LevantadoLoopState } from '../core/factionTypes';
import type { CopiedPlayerHabit } from '../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import { clampEntityToArena, type World } from '../core/World';
import { doTheFallenComeBack, isQueueRoom } from './descentState';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';

export type { LevantadoLastAction, LevantadoLoopState };

export interface CombatHabitTracker {
  scores: Record<CopiedPlayerHabit, number>;
  samples: number;
}

export const LEVANTADO_BEHAVIOR_CONFIG = {
  interruptRangePx: 210,
  closeSenseRangePx: 135,
  loopPaceAmpPx: 10,
  loopSpeedPx: 42,
  counterAngleBiasRad: 0.34,
  longKiteSpeedMult: 1.12,
  dashCloseRangePx: 175,
  meleeRushRangePx: 135,
  directLungeRangePx: 95,
  directShotRangePx: 300,
  directAttackCooldownSec: 1.35,
  counterAttackCooldownSec: 0.95,
  minHabitThreshold: 0.25,
  /** Acts 4 and 5: one in three has one habit of yours, badly learnt. */
  wearsHabitOneIn: 3,
  habitStepSec: 0.2,
  habitStepSpeedPx: 430,
  habitCooldownSec: 2.6,
} as const;

const SINGLE_SHOT: readonly number[] = [0];
const SQUAD_SHOT_SPREAD: readonly number[] = [-0.3, 0, 0.3];
const HABIT_REGIONS: ReadonlySet<string> = new Set(['cenizasAct4', 'tronoAct5', 'interlude_cal', 'interlude_pozo']);
const HABIT_ORDER: readonly CopiedPlayerHabit[] = ['flank_left', 'flank_right', 'dash_close', 'long_kite', 'melee_rush'];

export function isLevantadoLastAction(raw: unknown): raw is LevantadoLastAction {
  return raw === 'cover_door' || raw === 'reload' || raw === 'drag_wounded' || raw === 'hold_line';
}

export function createCombatHabitTracker(): CombatHabitTracker {
  return {
    scores: { flank_left: 0, flank_right: 0, dash_close: 0, long_kite: 0, melee_rush: 0 },
    samples: 0,
  };
}

export function getCombatHabitTracker(world: World): CombatHabitTracker {
  if (!world.runtime.combatHabitTracker) world.runtime.combatHabitTracker = createCombatHabitTracker();
  return world.runtime.combatHabitTracker;
}

/** Classifies a soldier's last living action deterministically on death. */
export function classifyEnemyLastAction(world: World, enemy: EnemyEntity): LevantadoLastAction {
  if (isLevantadoLastAction(enemy.lastAction)) return enemy.lastAction;
  const gate = world.room.exitGate;
  if (Math.hypot(enemy.x - (gate.x + gate.width * 0.5), enemy.y - (gate.y + gate.height * 0.5)) <= 155) {
    return 'cover_door';
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const o = world.enemies[i];
    if (o.id !== enemy.id && (o.dying || o.hp < o.maxHp * 0.5) && Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 125) {
      return 'drag_wounded';
    }
  }
  for (let i = 0; i < world.runtime.risingCorpses.length; i++) {
    const c = world.runtime.risingCorpses[i];
    if (c.id !== enemy.id && Math.hypot(c.x - enemy.x, c.y - enemy.y) <= 125) return 'drag_wounded';
  }
  const reloading =
    enemy.attackState === 'recovery' ||
    ((enemy.archetype === 'sniper' || enemy.archetype === 'censor' || enemy.archetype === 'rift_weaver') &&
      enemy.attackCooldown > 0.35);
  return reloading ? 'reload' : 'hold_line';
}

export function recordEnemyLastActionOnDeath(world: World, enemy: EnemyEntity): LevantadoLastAction {
  const action = classifyEnemyLastAction(world, enemy);
  enemy.lastAction = action;
  return action;
}

export function initLevantadoLoopState(
  world: World,
  enemy: EnemyEntity,
  lastAction: LevantadoLastAction,
  storage?: RunSaveStorageLike | null,
): LevantadoLoopState {
  clampEntityToArena(enemy, world.room);
  const state: LevantadoLoopState = {
    lastAction,
    interrupted: false,
    loopPhaseSec: 0,
    anchorX: enemy.x,
    anchorY: enemy.y,
    counterHabit: getNarrativeMemory(storage).copiedHabit ?? null,
    lastObservedHp: enemy.hp,
  };
  if (state.counterHabit && HABIT_REGIONS.has(world.runtime.worldRegion?.regionId ?? '') && enemy.id % LEVANTADO_BEHAVIOR_CONFIG.wearsHabitOneIn === 0) {
    state.wearsHabit = true;
    // Who has your habit does not also know how to answer it.
    state.counterHabit = null;
    state.wornHabit = getNarrativeMemory(storage).copiedHabit ?? null;
  }
  enemy.lastAction = lastAction;
  enemy.levantadoLoop = state;
  return state;
}

function shouldInterruptLoop(world: World, enemy: EnemyEntity, player: PlayerEntity, loop: LevantadoLoopState): boolean {
  if (enemy.hp < loop.lastObservedHp || enemy.hitFlashTimer > 0) return true;
  if (player.hp <= 0 || isQueueRoom(world)) return false;
  if (doTheFallenComeBack(world)) return true;
  const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  if (dist > LEVANTADO_BEHAVIOR_CONFIG.interruptRangePx) return false;
  if (dist <= LEVANTADO_BEHAVIOR_CONFIG.closeSenseRangePx) return true;
  return hasClearLineOfSight(getRoomSolids(world), enemy.x, enemy.y, player.x, player.y, 10);
}

function stepInPlaceLastAction(enemy: EnemyEntity, loop: LevantadoLoopState, dt: number): void {
  loop.loopPhaseSec += dt;
  enemy.attackState = 'idle';
  const amp = LEVANTADO_BEHAVIOR_CONFIG.loopPaceAmpPx;
  let targetX = loop.anchorX;
  let targetY = loop.anchorY;
  if (loop.lastAction === 'cover_door') {
    const perp = enemy.angle + Math.PI * 0.5;
    const off = Math.sin(loop.loopPhaseSec * 2.2) * amp;
    targetX += Math.cos(perp) * off;
    targetY += Math.sin(perp) * off;
  } else if (loop.lastAction === 'drag_wounded') {
    const pull = Math.sin(loop.loopPhaseSec * 1.5) * (amp * 0.9);
    targetX -= Math.cos(enemy.angle) * pull;
    targetY -= Math.sin(enemy.angle) * pull;
  } else if (loop.lastAction === 'hold_line') {
    const sway = Math.sin(loop.loopPhaseSec * 1.9) * (amp * 0.4);
    targetX += Math.cos(enemy.angle) * sway;
    targetY += Math.sin(enemy.angle) * sway;
  }
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const d = Math.hypot(dx, dy);
  if (d > 1.5) {
    const spd = Math.min(LEVANTADO_BEHAVIOR_CONFIG.loopSpeedPx, d * 4);
    enemy.vx = (dx / d) * spd;
    enemy.vy = (dy / d) * spd;
  } else {
    enemy.vx *= 0.72;
    enemy.vy *= 0.72;
  }
}

/** Pursuit steering vector with one readable counter-tendency against `copiedHabit` (zero cover/flank/dodge). */
export function resolveLevantadoPursuitVector(
  enemy: EnemyEntity,
  player: PlayerEntity,
  counterHabit: CopiedPlayerHabit | null,
): { angle: number; speedMult: number; attackCdSec: number } {
  const baseAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  let angle = baseAngle;
  let speedMult = 1.0;
  let attackCdSec: number = LEVANTADO_BEHAVIOR_CONFIG.directAttackCooldownSec;
  if (counterHabit === 'flank_left') angle = baseAngle + LEVANTADO_BEHAVIOR_CONFIG.counterAngleBiasRad;
  else if (counterHabit === 'flank_right') angle = baseAngle - LEVANTADO_BEHAVIOR_CONFIG.counterAngleBiasRad;
  else if (counterHabit === 'long_kite' && dist > 200) speedMult = LEVANTADO_BEHAVIOR_CONFIG.longKiteSpeedMult;
  else if (counterHabit === 'dash_close' && dist <= LEVANTADO_BEHAVIOR_CONFIG.dashCloseRangePx) {
    attackCdSec = LEVANTADO_BEHAVIOR_CONFIG.counterAttackCooldownSec;
  } else if (counterHabit === 'melee_rush' && dist <= LEVANTADO_BEHAVIOR_CONFIG.meleeRushRangePx) {
    attackCdSec = LEVANTADO_BEHAVIOR_CONFIG.counterAttackCooldownSec;
  }
  return { angle, speedMult, attackCdSec };
}

/** The way your habit moves you, seen from the one who copies it. */
export function resolveWornHabitAngle(habit: CopiedPlayerHabit, toPlayer: number): number {
  if (habit === 'flank_left') return toPlayer - Math.PI / 2;
  if (habit === 'flank_right') return toPlayer + Math.PI / 2;
  return habit === 'long_kite' ? toPlayer + Math.PI : toPlayer;
}

/** Hit, it dodges the way you do. Always the same way, so it can be read. */
function stepWornHabit(enemy: EnemyEntity, player: PlayerEntity, loop: LevantadoLoopState, wasHit: boolean, dt: number): boolean {
  if (!loop.wearsHabit || !loop.wornHabit) return false;
  const cfg = LEVANTADO_BEHAVIOR_CONFIG;
  loop.habitCooldownSec = Math.max(0, (loop.habitCooldownSec ?? 0) - dt);
  if (wasHit && loop.habitCooldownSec <= 0) {
    loop.habitCooldownSec = cfg.habitCooldownSec;
    loop.habitStepSec = cfg.habitStepSec;
    loop.habitAngle = resolveWornHabitAngle(loop.wornHabit, Math.atan2(player.y - enemy.y, player.x - enemy.x));
  }
  if ((loop.habitStepSec ?? 0) <= 0) return false;
  loop.habitStepSec = Math.max(0, (loop.habitStepSec ?? 0) - dt);
  enemy.attackState = 'idle';
  enemy.vx = Math.cos(loop.habitAngle ?? 0) * cfg.habitStepSpeedPx;
  enemy.vy = Math.sin(loop.habitAngle ?? 0) * cfg.habitStepSpeedPx;
  return true;
}

/** Ticks a risen Levantado: loops `lastAction` until interrupted, then relentlessly pursues straight ahead. */
export function stepLevantadoBehavior(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  chillMult: number,
  storage?: RunSaveStorageLike | null,
): boolean {
  if (enemy.risenFromCorpseId === undefined) return false;
  if (enemy.attackState === 'recovery' && enemy.attackTimer > 0) {
    enemy.vx *= 0.8;
    enemy.vy *= 0.8;
    enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
    return true;
  }

  const loop =
    enemy.levantadoLoop ?? initLevantadoLoopState(world, enemy, enemy.lastAction ?? 'hold_line', storage);
  if (!loop.interrupted && Math.hypot(enemy.x - loop.anchorX, enemy.y - loop.anchorY) > 64) {
    loop.anchorX = enemy.x;
    loop.anchorY = enemy.y;
  }
  if (!loop.interrupted && shouldInterruptLoop(world, enemy, player, loop)) {
    loop.interrupted = true;
    enemy.attackState = 'idle';
  }
  const wasHit = enemy.hp < loop.lastObservedHp;
  loop.lastObservedHp = enemy.hp;

  if (!loop.interrupted) {
    stepInPlaceLastAction(enemy, loop, dt);
    return true;
  }
  if (stepWornHabit(enemy, player, loop, wasHit, dt)) return true;

  const pursuit = resolveLevantadoPursuitVector(enemy, player, loop.counterHabit);
  const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  enemy.angle = pursuit.angle;
  const moveSpeed = enemy.baseSpeed * pursuit.speedMult * chillMult;
  enemy.vx = Math.cos(pursuit.angle) * moveSpeed;
  enemy.vy = Math.sin(pursuit.angle) * moveSpeed;

  if (enemy.attackCooldown <= 0 && player.hp > 0) {
    const directAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    if (dist <= LEVANTADO_BEHAVIOR_CONFIG.directLungeRangePx) {
      enemy.vx = Math.cos(directAngle) * moveSpeed * 1.45;
      enemy.vy = Math.sin(directAngle) * moveSpeed * 1.45;
      enemy.attackState = 'active';
      enemy.attackCooldown = pursuit.attackCdSec;
      world.bus.emit('enemyAttack', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y, variant: 'levantado_lunge' });
    } else if (dist <= LEVANTADO_BEHAVIOR_CONFIG.directShotRangePx) {
      enemy.attackState = 'active';
      const isSquad = enemy.infection?.phase === 4;
      enemy.attackCooldown = pursuit.attackCdSec + (isSquad ? 0.7 : 0.25);
      // A whole squad fires what it had in hand, each to where it was looking.
      for (const spread of isSquad ? SQUAD_SHOT_SPREAD : SINGLE_SHOT) {
        const at = directAngle + spread;
        world.spawnProjectile({
          owner: 'enemy', kind: 'enemy',
          x: enemy.x + Math.cos(at) * (enemy.radius + 6),
          y: enemy.y + Math.sin(at) * (enemy.radius + 6),
          vx: Math.cos(at) * 310, vy: Math.sin(at) * 310,
          radius: 5.5, damage: 1, damageAmount: 1, maxLife: 1.4, pierceLeft: 0, color: '#f43f5e',
        });
      }
    }
  } else {
    enemy.attackState = 'idle';
  }
  return true;
}

/** Samples player combat habits deterministically during active combat. */
export function recordPlayerCombatHabitSample(world: World, player: PlayerEntity, dt: number): void {
  if (dt <= 0 || player.hp <= 0) return;
  let nearest: EnemyEntity | null = null;
  let nearestDist = Infinity;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < nearestDist) { nearestDist = d; nearest = e; }
  }
  if (!nearest) return;

  const tracker = getCombatHabitTracker(world);
  tracker.samples += 1;
  const toEx = (nearest.x - player.x) / Math.max(1, nearestDist);
  const toEy = (nearest.y - player.y) / Math.max(1, nearestDist);
  const speed = Math.hypot(player.vx, player.vy);

  if (player.dashTimer > 0 && player.dashDirX * toEx + player.dashDirY * toEy > 0.35) {
    tracker.scores.dash_close += dt * 4.2;
  }
  if (speed > 45) {
    const vxN = player.vx / speed;
    const vyN = player.vy / speed;
    const cross = toEx * vyN - toEy * vxN;
    if (cross > 0.35) tracker.scores.flank_right += dt * 1.4;
    else if (cross < -0.35) tracker.scores.flank_left += dt * 1.4;
    if (nearestDist >= 290 && toEx * vxN + toEy * vyN < 0.15) tracker.scores.long_kite += dt * 1.5;
  } else if (nearestDist >= 320 && (player.triggerHeat ?? 0) > 0.1) {
    tracker.scores.long_kite += dt * 1.1;
  }
  if (nearestDist <= 125 && (player.meleeCooldownTimer > 0 || player.meleeComboResetTimer > 0)) {
    tracker.scores.melee_rush += dt * 2.4;
  }
}

export function resolveDominantCombatHabit(tracker: CombatHabitTracker | null | undefined): CopiedPlayerHabit | null {
  if (!tracker) return null;
  let best: CopiedPlayerHabit | null = null;
  let bestScore: number = LEVANTADO_BEHAVIOR_CONFIG.minHabitThreshold;
  for (const habit of HABIT_ORDER) {
    const score = tracker.scores[habit] ?? 0;
    if (score > bestScore) { bestScore = score; best = habit; }
  }
  return best;
}

/** Replaces `NarrativeMemory.copiedHabit` on death with the single dominant run habit (never accumulates). */
export function commitCopiedHabitOnPlayerDeath(
  world: World,
  storage?: RunSaveStorageLike | null,
): CopiedPlayerHabit | null {
  const dominant = resolveDominantCombatHabit(world.runtime.combatHabitTracker);
  if (!dominant) return getNarrativeMemory(storage).copiedHabit ?? null;
  updateNarrativeMemory({ copiedHabit: dominant }, storage);
  return dominant;
}
