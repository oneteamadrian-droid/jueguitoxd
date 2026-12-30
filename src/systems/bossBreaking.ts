/**
 * Bosses that break in pieces (`src/data/bossParts.ts`). A blow goes to the first whole piece on its way; when the
 * piece has taken its share it comes off: the boss loses the attacks that needed it, falls on its knee and stays worse.
 */
import type { EnemyEntity } from '../core/types';
import type { StrikeInfo } from '../core/woundTypes';
import type { World } from '../core/World';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { TelegraphTier } from '../core/enemyVerbTypes';
import { ARENA_BOSS_MAP } from '../data/arenaBosses';
import type { BossAttackKind } from '../data/bosses';
import { BOSS_BODIES, BOSS_PART_RULES, placeBossPart, type BossBodyId, type BossPartLoss } from '../data/bossParts';
import { armUnifiedEnemyTelegraph } from './telegraphSystem';

const ARENA_IDS = ['crucible_architect', 'aether_sovereign', 'rift_weaver'] as const;

/** Which body a boss has. The arena bosses go by name, because they borrow the archetype of another. */
export function bossBodyIdOf(e: Pick<EnemyEntity, 'isBoss' | 'bossName' | 'bossArchetype'>): BossBodyId | null {
  if (!e.isBoss) return null;
  for (const id of ARENA_IDS) {
    if (e.bossName === ARENA_BOSS_MAP[id].name || e.bossName === id || String(e.bossArchetype ?? '') === id) return id;
  }
  return e.bossArchetype && e.bossArchetype in BOSS_BODIES ? e.bossArchetype : null;
}

export function brokenPartsOf(e: EnemyEntity): number {
  return e.isBoss ? e.wounds?.mask ?? 0 : 0;
}

export function isKneeling(e: EnemyEntity): boolean {
  return (e.wounds?.kneelSec ?? 0) > 0;
}

const looksLeft = (e: EnemyEntity): boolean => Math.cos(e.angle) < 0;

/**
 * Whole piece that a blow reaches, or -1. A shot is stopped by the first one on its line, so what is in front covers
 * what is behind; a blast or a blade takes the nearest.
 */
export function findStruckPart(e: EnemyEntity, strike: StrikeInfo): number {
  const id = bossBodyIdOf(e);
  if (!id) return -1;
  const body = BOSS_BODIES[id];
  const mask = brokenPartsOf(e);
  let best = -1;
  let bestAt = Infinity;
  body.parts.forEach((part, i) => {
    if (mask & (1 << i)) return;
    const place = placeBossPart(body, part, e.radius, looksLeft(e));
    const dx = e.x + place.x - strike.x;
    const dy = e.y + place.y - strike.y;
    const along = dx * strike.dirX + dy * strike.dirY;
    const off = Math.abs(dx * strike.dirY - dy * strike.dirX);
    if (strike.kind === 'shot') {
      if (off > place.reach || along < -place.reach) return;
      if (along < bestAt) { bestAt = along; best = i; }
      return;
    }
    const d = Math.hypot(dx, dy) - place.reach;
    if (d < bestAt) { bestAt = d; best = i; }
  });
  return best;
}

/** A shot also hits what sticks out of the round body: a wing, a horn, a head. */
export function shotTouchesBossPart(e: EnemyEntity, x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
  const id = bossBodyIdOf(e);
  if (!id) return false;
  const body = BOSS_BODIES[id];
  const mask = brokenPartsOf(e);
  const lx = x1 - x0;
  const ly = y1 - y0;
  const len = lx * lx + ly * ly || 1;
  return body.parts.some((part, i) => {
    if (mask & (1 << i)) return false;
    const place = placeBossPart(body, part, e.radius, looksLeft(e));
    const px = e.x + place.x;
    const py = e.y + place.y;
    const t = Math.max(0, Math.min(1, ((px - x0) * lx + (py - y0) * ly) / len));
    return Math.hypot(px - x0 - lx * t, py - y0 - ly * t) <= place.reach * 0.8 + radius;
  });
}

/** Leaves the attack at once and forgets what it had announced. */
export function dropBossAttack(e: EnemyEntity): void {
  e.attackState = 'idle';
  e.attackTimer = 0;
  e.bossSubStep = 0;
  e.bossPatternIndex += 1;
  e.bossTelegraphKind = undefined;
  e.telegraphTier = undefined;
  e.isHeavyTelegraph = false;
  e.damageAmount = 1;
  if (e.verbState) e.verbState.channelTimer = 0;
}

/** Counts a blow on the piece it reached. Returns the piece that has just come off, or -1. */
export function strikeBossPart(world: World, e: EnemyEntity, damage: number, strike: StrikeInfo): number {
  const id = bossBodyIdOf(e);
  if (!id || damage <= 0) return -1;
  const i = findStruckPart(e, strike);
  if (i < 0) return -1;
  const wounds = (e.wounds ??= { mask: 0, kneelSec: 0 });
  const taken = (wounds.taken ??= [0, 0, 0]);
  taken[i] += damage;
  if (taken[i] < e.maxHp * BOSS_PART_RULES.hpShare) return -1;
  // While it changes phase, or already on its knee, the piece holds by a thread until the next blow.
  if (e.phaseTransitionTimer > 0 || wounds.kneelSec > 0) return -1;
  breakBossPart(world, e, id, i);
  return i;
}

export function breakBossPart(world: World, e: EnemyEntity, id: BossBodyId, i: number): void {
  const body = BOSS_BODIES[id];
  const part = body.parts[i];
  const wounds = (e.wounds ??= { mask: 0, kneelSec: 0 });
  wounds.mask |= 1 << i;
  wounds.kneelSec = BOSS_PART_RULES.kneelSec;
  dropBossAttack(e);
  e.attackCooldown = Math.max(e.attackCooldown, BOSS_PART_RULES.kneelSec + BOSS_PART_RULES.riseCooldownSec);
  e.vx = 0;
  e.vy = 0;
  const place = placeBossPart(body, part, e.radius, looksLeft(e));
  if (part.spills) {
    world.statusZones.push({
      id: world.allocId(), kind: part.spills, x: e.x + place.x, y: e.y + e.radius * 0.9,
      radius: BOSS_PART_RULES.spillRadius, life: BOSS_PART_RULES.spillSec, maxLife: BOSS_PART_RULES.spillSec,
    });
  }
  emitCombatPresentationFx(world, { type: 'boss_piece', x: e.x + place.x, y: e.y + place.y, value: i });
}

export function isBossAttackLost(e: EnemyEntity, attack: BossAttackKind): boolean {
  const mask = brokenPartsOf(e);
  if (!mask) return false;
  const id = bossBodyIdOf(e);
  return id !== null && BOSS_BODIES[id].parts.some((p, i) => (mask & (1 << i)) !== 0 && p.stops.includes(attack));
}

const HELD_TIER_WINDUP_SEC = 0.45;

/** Announces the attack an arena boss wanted, or its simplest one if it has lost the piece for it. */
export function armHeldBossTelegraph(world: World, e: EnemyEntity, wanted: TelegraphTier, sec: number): void {
  const tier = heldBossTier(e, wanted);
  armUnifiedEnemyTelegraph(world, e, tier, tier === wanted ? sec : HELD_TIER_WINDUP_SEC);
}

/** Tier an arena boss can still use instead of the one it wanted. */
export function heldBossTier(e: EnemyEntity, wanted: TelegraphTier): TelegraphTier {
  const mask = brokenPartsOf(e);
  const id = bossBodyIdOf(e);
  if (!mask || !id) return wanted;
  const lost = (tier: TelegraphTier): boolean => BOSS_BODIES[id].parts.some((p, i) => (mask & (1 << i)) !== 0 && p.stopsTier === tier);
  return lost(wanted) ? 'T1' : wanted;
}

export function hasBossLost(e: EnemyEntity, loss: BossPartLoss): boolean {
  const mask = brokenPartsOf(e);
  if (!mask) return false;
  const id = bossBodyIdOf(e);
  return id !== null && BOSS_BODIES[id].parts.some((p, i) => (mask & (1 << i)) !== 0 && p.loss === loss);
}

export const bossSpeedLeft = (e: EnemyEntity): number => (hasBossLost(e, 'slow') ? BOSS_PART_RULES.slowMult : 1);
export const bossRestMult = (e: EnemyEntity): number => (hasBossLost(e, 'tired') ? BOSS_PART_RULES.tiredMult : 1);
