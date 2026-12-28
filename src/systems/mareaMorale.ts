/**
 * Living Marea morale, unison rhythm, hesitation, surrender, and Anudado ancestor callouts
 * (`docs/design/HISTORIA.md`, `docs/design/JUGABILIDAD.md`).
 *
 * Host/solo authoritative. Deterministic via SeededRng only (zero Math.random, zero DOM).
 */
import type { EnemyEntity, ObstacleRect, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { recordStoryFact } from '../core/narrative/storyFacts';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import {
  ANUDADO_CALLOUTS,
  assignMareaRanksDeterministic,
  isEligibleForMareaRank,
  isValidMareaRank,
  MAREA_MORALE_RULES as RULES,
  type MareaMoralePhase,
  type MareaMoraleRunState,
} from '../data/mareaRanks';
import { FIGURE_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { getScreenTextOwner } from './screenClarity';
import { isTruceHeld } from './truceState';
import type { SquadOrder } from './enemyAI/squadTacticsBrain';
import { consumeMudoPunishKill } from './mareaMudoPunish';

export { findMudoPunishVictim, mudoPunishTargetFor, stepMudoPunishment } from './mareaMudoPunish';

const TIMER_EPSILON = 1e-6;
const DEFENSIVE_STANDOFF_PX = 315;

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isEnemySurrendered(e: EnemyEntity): boolean {
  return !e.dying && e.mareaMorale?.phase === 'surrendered';
}

export function isEnemyHesitating(e: EnemyEntity): boolean {
  return !e.dying && e.mareaMorale?.phase === 'hesitating' && (e.mareaMorale.hesitationTimer ?? 0) > 0;
}

function isActiveHostileMarea(e: EnemyEntity): boolean {
  return !e.dying && e.hp > 0 && e.faction === 'marea' && !isTruceHeld(e) && !isEnemySurrendered(e);
}

function countActiveHostileMarea(world: World): number {
  let count = 0;
  for (let i = 0; i < world.enemies.length; i++) {
    if (isActiveHostileMarea(world.enemies[i])) count += 1;
  }
  return count;
}

function hasLivingAcompasador(world: World, excludeId = -1): boolean {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.id === excludeId || e.dying || e.hp <= 0 || isTruceHeld(e)) continue;
    if (e.faction === 'marea' && e.mareaRank === 'acompasador') return true;
  }
  return false;
}

/** True while a living Acompasador anchors unison rhythm in this room (works on host, solo, and co-op guests). */
export function isMareaUnisonActive(world: World): boolean {
  if (world.netRole !== 'client' && world.runtime.mareaMorale?.roomNumber === world.room.roomNumber) {
    return world.runtime.mareaMorale.unisonActive;
  }
  return hasLivingAcompasador(world);
}

/** True when the Acompasador lives and >= 50% of the room's living Marea have fallen. */
export function isMareaDefensiveOrderActive(world: World): boolean {
  const st = world.runtime.mareaMorale;
  return Boolean(st && st.roomNumber === world.room.roomNumber && st.unisonActive && st.defensiveOrderActive);
}

function createRoomMoraleState(world: World): MareaMoraleRunState {
  const living = countActiveHostileMarea(world);
  const hasAcomp = hasLivingAcompasador(world);
  return {
    roomNumber: world.room.roomNumber,
    initialLivingCount: living,
    unisonActive: hasAcomp,
    hadAcompasador: hasAcomp,
    surrenderCheckAccum: 0,
    anudadoCalloutCooldown: 0,
    calloutIndex: 0,
    defensiveOrderActive: false,
  };
}

function ensureRoomMoraleState(world: World): MareaMoraleRunState | null {
  const existing = world.runtime.mareaMorale;
  if (existing && existing.roomNumber === world.room.roomNumber) return existing;
  if (!world.enemies.some((e) => !e.dying && e.mareaRank !== undefined)) return null;
  const created = createRoomMoraleState(world);
  world.runtime.mareaMorale = created;
  return created;
}

/** Assigns deterministic Marea ranks to eligible living humanoid `'marea'` enemies in the current combat room. */
export function assignRoomMareaRanks(world: World, options?: { isEliteEncounter?: boolean }): number {
  if (world.netRole === 'client' || world.room.isBossRoom || world.room.isBonusRoom) return 0;
  const rng = new SeededRng(`${world.seed}:marea_ranks:${world.room.roomNumber}`);
  const isEliteEncounter =
    options?.isEliteEncounter ??
    (world.room.isEliteRoom || world.enemies.some((e) => !e.dying && e.isElite));
  const assigned = assignMareaRanksDeterministic(world.enemies, rng, {
    roomNumber: world.room.roomNumber,
    isEliteEncounter,
  });
  world.runtime.mareaMorale = assigned > 0 ? createRoomMoraleState(world) : null;
  return assigned;
}

/** Reinforcements arriving in a room that already formed a Marea squad join as Orilleros. */
export function assignReinforcementMareaRank(world: World, enemy: EnemyEntity): void {
  if (world.netRole === 'client' || enemy.mareaRank !== undefined || !isEligibleForMareaRank(enemy)) return;
  const st = world.runtime.mareaMorale;
  if (!st || st.roomNumber !== world.room.roomNumber) return;
  enemy.mareaRank = 'orillero';
  enemy.mareaMorale = { phase: 'steady', hesitationTimer: 0 };
  st.initialLivingCount += 1;
}

export function clearEnemyAttackCommit(world: World, e: EnemyEntity): void {
  if (e.hasAttackToken) {
    e.hasAttackToken = false;
    world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
    delete world.runtime.squadBrain.activeTokenTasks[e.id];
  }
  e.attackState = 'idle';
  e.attackTimer = 0;
  e.isHeavyTelegraph = false;
  e.telegraphTier = undefined;
}

function breakMareaUnison(world: World, state: MareaMoraleRunState): void {
  state.unisonActive = false;
  state.defensiveOrderActive = false;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0 || e.faction !== 'marea' || isTruceHeld(e)) continue;
    if (e.mareaRank !== 'orillero') continue;
    const morale = (e.mareaMorale ??= { phase: 'steady', hesitationTimer: 0 });
    if (morale.phase === 'surrendered') continue;
    morale.phase = 'hesitating';
    morale.hesitationTimer = RULES.hesitationSec;
    clearEnemyAttackCommit(world, e);
  }
}

/** Called from `finalizeEnemyDeath` before drops/events settle. */
export function onMareaEnemyKilled(world: World, enemy: EnemyEntity): void {
  if (world.netRole === 'client') return;
  const killedByMudo = consumeMudoPunishKill(enemy);
  if (enemy.mareaMorale?.phase === 'surrendered' && !killedByMudo) {
    // Silent conduct fact: zero HUD banner, zero toast, zero moral bar.
    recordStoryFact(world, 'marea.surrender.shot');
  }
  if (enemy.mareaRank === 'acompasador' && enemy.faction === 'marea') {
    const st = ensureRoomMoraleState(world);
    if (st && st.unisonActive && !hasLivingAcompasador(world, enemy.id)) {
      breakMareaUnison(world, st);
    }
  }
}

function triggerSurrender(world: World, e: EnemyEntity): void {
  const morale = (e.mareaMorale ??= { phase: 'steady', hesitationTimer: 0 });
  morale.phase = 'surrendered';
  morale.hesitationTimer = 0;
  clearEnemyAttackCommit(world, e);
  e.vx = 0;
  e.vy = 0;
}

/** Host/solo tick for Marea unison, hesitation decay, defensive shift, and 0.5s surrender checks. */
export function updateMareaMoraleSystem(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  const st = ensureRoomMoraleState(world);
  if (!st) return;

  if (st.anudadoCalloutCooldown > 0) {
    st.anudadoCalloutCooldown = Math.max(0, st.anudadoCalloutCooldown - dt);
  }

  const acompAlive = hasLivingAcompasador(world);
  if (st.unisonActive && !acompAlive) {
    breakMareaUnison(world, st);
  } else if (acompAlive) {
    st.unisonActive = true;
    st.hadAcompasador = true;
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || !e.mareaMorale) continue;
    if (e.mareaMorale.phase === 'hesitating') {
      e.mareaMorale.hesitationTimer = Math.max(0, e.mareaMorale.hesitationTimer - dt);
      if (e.mareaMorale.hesitationTimer <= TIMER_EPSILON) {
        e.mareaMorale.hesitationTimer = 0;
        e.mareaMorale.phase = 'steady';
      }
    }
    if ((e.mareaMorale.mudoSilenceTimer ?? 0) > 0) {
      e.mareaMorale.mudoSilenceTimer = Math.max(0, (e.mareaMorale.mudoSilenceTimer ?? 0) - dt);
    }
  }

  const activeHostiles = countActiveHostileMarea(world);
  if (st.unisonActive && st.initialLivingCount >= RULES.minSquadSizeForRanks) {
    const fallen = Math.max(0, st.initialLivingCount - activeHostiles);
    st.defensiveOrderActive = fallen / st.initialLivingCount >= RULES.defensiveLossFraction - TIMER_EPSILON;
  } else {
    st.defensiveOrderActive = false;
  }

  st.surrenderCheckAccum += dt;
  while (st.surrenderCheckAccum >= RULES.surrenderCheckIntervalSec - TIMER_EPSILON) {
    st.surrenderCheckAccum -= RULES.surrenderCheckIntervalSec;
    if (st.unisonActive) continue;
    const hostilesAtCheck = countActiveHostileMarea(world);
    const orilleros = world.enemies
      .filter((e) => !e.dying && e.hp > 0 && e.faction === 'marea' && !isTruceHeld(e) && e.mareaRank === 'orillero')
      .sort((a, b) => a.id - b.id);
    for (const e of orilleros) {
      const morale = (e.mareaMorale ??= { phase: 'steady', hesitationTimer: 0 });
      if (morale.phase !== 'steady') continue;
      const lowHp = e.hp / Math.max(1, e.maxHp) <= RULES.surrenderHpFraction + TIMER_EPSILON;
      const isolated = hostilesAtCheck <= RULES.surrenderMaxActiveHostiles;
      if (lowHp || isolated) {
        triggerSurrender(world, e);
      }
    }
  }
}

/** Handles surrendered kneeling stasis and 0.6s Orillero hesitation stutter. Returns true to skip normal AI. */
export function stepSurrenderedOrHesitatingMarea(e: EnemyEntity, dt: number): boolean {
  if (isEnemySurrendered(e)) {
    const damp = Math.pow(0.68, dt * 60);
    e.vx *= damp;
    e.vy *= damp;
    e.attackState = 'idle';
    e.attackTimer = 0;
    return true;
  }
  if (isEnemyHesitating(e)) {
    const damp = Math.pow(0.76, dt * 60);
    e.vx *= damp;
    e.vy *= damp;
    return true;
  }
  return false;
}

/** Shifts an Orillero's tactical destination toward defensive cover/retreat spacing when Acompasador holds >= 50% losses. */
export function applyDefensiveOrilleroSpacing(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  order: SquadOrder,
  solids: readonly ObstacleRect[],
): void {
  if (e.mareaRank !== 'orillero' || !isMareaDefensiveOrderActive(world)) return;
  const awayAng = Math.atan2(e.y - player.y, e.x - player.x);
  let targetX = player.x + Math.cos(awayAng) * DEFENSIVE_STANDOFF_PX;
  let targetY = player.y + Math.sin(awayAng) * DEFENSIVE_STANDOFF_PX;

  let bestDist = 260;
  for (let i = 0; i < solids.length; i++) {
    const ob = solids[i];
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const d = Math.hypot(cx - e.x, cy - e.y);
    if (d < bestDist && Math.hypot(cx - player.x, cy - player.y) > 120) {
      bestDist = d;
      const behindAng = Math.atan2(cy - player.y, cx - player.x);
      const pad = Math.max(ob.w, ob.h) * 0.5 + e.radius + 16;
      targetX = cx + Math.cos(behindAng) * pad;
      targetY = cy + Math.sin(behindAng) * pad;
    }
  }
  const safe = findSafeArenaPosition(world.room, targetX, targetY, e.radius + 4, { x: e.x, y: e.y });
  order.desiredX = safe.x;
  order.desiredY = safe.y;
  order.peekX = safe.x;
  order.peekY = safe.y;
  order.coverState = 'seeking';
}

/** Emits Anudado ancestor callout (8s room cooldown, screen text free) or arms Mudo 0.35s silent telegraph. */
export function onMareaEnemyActionTransition(
  world: World,
  e: EnemyEntity,
  prevAttackState: EnemyEntity['attackState'],
): void {
  if (world.netRole === 'client' || e.dying || e.faction !== 'marea' || isTruceHeld(e)) return;
  const enteredWindup = prevAttackState !== 'windup' && e.attackState === 'windup';

  if (e.mareaRank === 'anudado' && enteredWindup) {
    const st = ensureRoomMoraleState(world);
    if (!st || st.anudadoCalloutCooldown > 0 || getScreenTextOwner() !== null) return;
    const idx = (hashString(world.seed) + world.room.roomNumber + st.calloutIndex) % ANUDADO_CALLOUTS.length;
    const line = ANUDADO_CALLOUTS[idx];
    world.spawnFloatingText(e.x, e.y - e.radius - 18, line, FIGURE_HEX.sahriFreckle, 'voice', 1.05);
    st.anudadoCalloutCooldown = RULES.anudadoCalloutCooldownSec;
    st.calloutIndex += 1;
    return;
  }

  if (e.mareaRank === 'mudo') {
    const zigzagPreDash =
      e.archetype === 'zigzag' &&
      e.maneuverTimer > 0 &&
      e.maneuverTimer <= RULES.mudoSilenceSec &&
      (e.mareaMorale?.mudoSilenceTimer ?? 0) <= 0;
    if (enteredWindup || zigzagPreDash) {
      const morale = (e.mareaMorale ??= { phase: 'steady', hesitationTimer: 0 });
      morale.mudoSilenceTimer = RULES.mudoSilenceSec;
    }
  }
}

const VALID_PHASES: ReadonlySet<string> = new Set<MareaMoralePhase>(['steady', 'hesitating', 'surrendered']);

/** Sanitizes enemy ranks, morale states, and room morale runtime when resuming a save (pre-PR saves default cleanly). */
export function sanitizeMareaMoraleOnResume(world: World): void {
  let hasRanked = false;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!isValidMareaRank(e.mareaRank) || !isEligibleForMareaRank(e)) {
      delete e.mareaRank;
      delete e.mareaMorale;
      continue;
    }
    hasRanked = true;
    const raw = e.mareaMorale;
    const phase: MareaMoralePhase = raw && VALID_PHASES.has(raw.phase) ? raw.phase : 'steady';
    const safePhase: MareaMoralePhase = e.mareaRank === 'orillero' ? phase : 'steady';
    e.mareaMorale = {
      phase: safePhase,
      hesitationTimer:
        safePhase === 'hesitating' && typeof raw?.hesitationTimer === 'number' && Number.isFinite(raw.hesitationTimer)
          ? Math.max(0, Math.min(RULES.hesitationSec, raw.hesitationTimer))
          : 0,
      ...(e.mareaRank === 'mudo' && typeof raw?.mudoSilenceTimer === 'number' && Number.isFinite(raw.mudoSilenceTimer) && raw.mudoSilenceTimer > 0
        ? { mudoSilenceTimer: Math.min(RULES.mudoSilenceSec, raw.mudoSilenceTimer) }
        : {}),
    };
  }
  const st = world.runtime.mareaMorale;
  if (!hasRanked || !st || typeof st !== 'object') {
    world.runtime.mareaMorale = hasRanked ? createRoomMoraleState(world) : null;
    return;
  }
  const finite = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  world.runtime.mareaMorale = {
    roomNumber: world.room.roomNumber,
    initialLivingCount: Math.max(0, Math.floor(finite(st.initialLivingCount, countActiveHostileMarea(world)))),
    unisonActive: hasLivingAcompasador(world),
    hadAcompasador: st.hadAcompasador === true || hasLivingAcompasador(world),
    surrenderCheckAccum: Math.max(0, Math.min(RULES.surrenderCheckIntervalSec, finite(st.surrenderCheckAccum, 0))),
    anudadoCalloutCooldown: Math.max(0, Math.min(RULES.anudadoCalloutCooldownSec, finite(st.anudadoCalloutCooldown, 0))),
    calloutIndex: Math.max(0, Math.floor(finite(st.calloutIndex, 0))),
    defensiveOrderActive: st.defensiveOrderActive === true && hasLivingAcompasador(world),
  };
}
