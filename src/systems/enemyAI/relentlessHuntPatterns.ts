/**
 * Relentless Hunt Geometric Bullet Patterns & Aggressive Pursuit Vectors.
 * Deterministic (SeededRng-only, zero DOM) lethal yet readable bullet patterns:
 * - Staggered fans (3-5 bullets with speed cascade)
 * - Precision moving-gap walls (dense arc with deterministic dodgeable lane)
 * - Delayed radial rings (clear visual telegraph + crisp spokes)
 * - 1-bounce cover-flush bank shots (forces cover-campers >1.6s out from pillars)
 * - Cardinal/diagonal cross bursts (+ / x)
 * Plus aggressive pursuit & corner-flush vectors (zero passive hiding).
 */
import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, ObstacleRect, PlayerEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { hasClearLineOfSight } from './tacticalGeometry';

export type HuntPatternKind =
  | 'staggered_fan'
  | 'moving_gap_wall'
  | 'delayed_ring'
  | 'cover_flush_ricochet'
  | 'cross_burst';

export const HUNT_PATTERN_CONSTANTS = {
  coverFlushTriggerSec: 1.6,
  aggressiveRangedMinDistPx: 175,
  aggressiveRangedMaxDistPx: 310,
  flankerRingDistPx: 118,
  bankShotBounces: 1,
  minDodgeGapRad: 0.24,
} as const;

export function shouldFlushPlayerCover(player: PlayerEntity, hasLOS: boolean): boolean {
  return (player.coverLingerSec ?? 0) >= HUNT_PATTERN_CONSTANTS.coverFlushTriggerSec || (!hasLOS && (player.pressureLevel ?? 0) >= 0.35);
}

/**
 * 1. Staggered Fan (3-5 bullets): sweeping chevron with staggered speeds (0.88x -> 1.12x)
 * demanding diagonal movement, dash timing, or a sharp parry.
 */
export function fireStaggeredFanPattern(
  world: World,
  enemy: EnemyEntity,
  baseAngle: number,
  baseSpeed: number,
  count: number,
  totalSpreadRad: number,
  color: string,
  centerHeavy = false,
): number {
  const n = Math.max(3, Math.min(5, Math.floor(count)));
  const half = (n - 1) * 0.5;
  for (let i = 0; i < n; i++) {
    const t = half > 0 ? (i - half) / half : 0; // -1 .. +1
    const a = baseAngle + t * (totalSpreadRad * 0.5);
    const speedCascade = 1.12 - Math.abs(t) * 0.24; // center leads, wings trail tightly
    const spd = baseSpeed * speedCascade;
    const isCenter = centerHeavy && i === Math.floor(n / 2);
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 7),
      y: enemy.y + Math.sin(a) * (enemy.radius + 7),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      radius: isCenter ? 8.0 : 6.0,
      damage: isCenter ? 2 : 1,
      damageAmount: isCenter ? 2 : 1,
      isHeavyTelegraph: isCenter,
      maxLife: 2.1,
      pierceLeft: 0,
      bouncesLeft: 0,
      color,
    });
  }
  return n;
}

/**
 * 2. Precision Moving-Gap Wall: fires a tight arc wall with a deterministic narrow gap
 * that shifts position between volleys, forcing millimeter weaving or a parry.
 */
export function fireMovingGapWallPattern(
  world: World,
  enemy: EnemyEntity,
  baseAngle: number,
  speed: number,
  slots: number,
  arcRad: number,
  volleyIndex: number,
  color: string,
): number {
  const totalSlots = Math.max(5, Math.min(7, Math.floor(slots)));
  const gapIndex = 1 + ((enemy.id + Math.abs(Math.floor(volleyIndex))) % Math.max(1, totalSlots - 2));
  const half = (totalSlots - 1) * 0.5;
  let spawned = 0;

  for (let i = 0; i < totalSlots; i++) {
    if (i === gapIndex) continue; // Guaranteed precision dodge lane
    const t = (i - half) / half;
    const a = baseAngle + t * (arcRad * 0.5);
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 7),
      y: enemy.y + Math.sin(a) * (enemy.radius + 7),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 5.8,
      damage: 1,
      damageAmount: 1,
      maxLife: 2.15,
      pierceLeft: 0,
      bouncesLeft: 0,
      color,
    });
    spawned += 1;
  }
  return spawned;
}

/**
 * 3. Delayed Radial Ring: emits a telegraphed geometric ring of 6-8 projectiles with
 * staggered outer/inner speed bands so players weave through crisp lanes.
 */
export function fireDelayedRingPattern(
  world: World,
  enemy: EnemyEntity,
  speed: number,
  spokes: number,
  phaseOffsetRad: number,
  color: string,
): number {
  const n = Math.max(6, Math.min(10, Math.floor(spokes)));
  world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 44, color, 0.24);
  for (let k = 0; k < n; k++) {
    const a = phaseOffsetRad + (k * Math.PI * 2) / n;
    const spd = speed * (k % 2 === 0 ? 1.06 : 0.86);
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 6),
      y: enemy.y + Math.sin(a) * (enemy.radius + 6),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      radius: 6.0,
      damage: 1,
      damageAmount: 1,
      maxLife: 1.9,
      pierceLeft: 0,
      bouncesLeft: 0,
      color,
    });
  }
  return n;
}

/**
 * 4. Cover-Flush Ricochet (1 wall/obstacle bounce):
 * Fires 2-3 bank shots with `bouncesLeft = 1` angled to ricochet off arena walls or pillars
 * right behind a player hiding in cover (>1.6s).
 */
export function fireCoverFlushRicochetPattern(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  speed: number,
  color: string,
): number {
  const baseAng = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  const wall = ARENA_CONFIG.wallThickness;
  const distLeft = player.x - wall;
  const distRight = world.room.width - wall - player.x;
  const distTop = player.y - wall;
  const distBottom = world.room.height - wall - player.y;

  // Compute true mirror-wall bank angle toward the nearest arena wall behind/beside player
  let bankTargetX = player.x;
  let bankTargetY = player.y;
  const minWall = Math.min(distLeft, distRight, distTop, distBottom);
  if (minWall === distLeft) bankTargetX = wall * 2 - player.x;
  else if (minWall === distRight) bankTargetX = (world.room.width - wall) * 2 - player.x;
  else if (minWall === distTop) bankTargetY = wall * 2 - player.y;
  else bankTargetY = (world.room.height - wall) * 2 - player.y;

  const bankAng = Math.atan2(bankTargetY - enemy.y, bankTargetX - enemy.x);
  const angles = [bankAng, baseAng + 0.44, baseAng - 0.44];
  const count = enemy.isElite ? 3 : 2;

  for (let i = 0; i < count; i++) {
    const a = angles[i];
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 7),
      y: enemy.y + Math.sin(a) * (enemy.radius + 7),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 6.2,
      damage: 1,
      damageAmount: 1,
      maxLife: 2.6,
      pierceLeft: 0,
      bouncesLeft: HUNT_PATTERN_CONSTANTS.bankShotBounces,
      color,
    });
  }
  world.spawnParticles(enemy.x, enemy.y, '#fbbf24', 6, 160, [2, 3.6]);
  return count;
}

/**
 * 5. Cross Burst (+ / x): fires 4 cardinal (or 8 elite) geometric bolts aligned to player angle,
 * pinning straight-line retreats while leaving crisp diagonal dodge pockets.
 */
export function fireCrossBurstPattern(
  world: World,
  enemy: EnemyEntity,
  baseAngle: number,
  speed: number,
  diagonalOffset: boolean,
  color: string,
): number {
  const spokes = enemy.isElite ? 8 : 4;
  const start = baseAngle + (diagonalOffset ? Math.PI * 0.25 : 0);
  for (let k = 0; k < spokes; k++) {
    const a = start + (k * Math.PI * 2) / spokes;
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: enemy.x + Math.cos(a) * (enemy.radius + 7),
      y: enemy.y + Math.sin(a) * (enemy.radius + 7),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      radius: 6.0,
      damage: 1,
      damageAmount: 1,
      maxLife: 2.0,
      pierceLeft: 0,
      bouncesLeft: 0,
      color,
    });
  }
  return spokes;
}

/**
 * Computes an aggressive mid-range hunting or cover-flushing position (NEVER flees passively).
 * When the player hides behind cover or blocks LOS, routes to an aggressive flanking sightline.
 */
export function computeRelentlessHuntPoint(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  solids: readonly ObstacleRect[],
  spreadAngle: number,
  idealDist: number,
  flushCover: boolean,
): Vec2 {
  const distToPlayer = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const clampedDist = flushCover
    ? Math.min(idealDist * 0.78, Math.max(155, distToPlayer * 0.8))
    : Math.max(HUNT_PATTERN_CONSTANTS.aggressiveRangedMinDistPx, Math.min(idealDist, HUNT_PATTERN_CONSTANTS.aggressiveRangedMaxDistPx));

  // Try direct opposing hunt arc first, then alternate flanking angles to establish clean sightline
  const candidates = [0, 0.58, -0.58, 1.05, -1.05];
  for (let i = 0; i < candidates.length; i++) {
    const ang = spreadAngle + candidates[i];
    const tx = player.x + Math.cos(ang) * clampedDist;
    const ty = player.y + Math.sin(ang) * clampedDist;
    const safe = findSafeArenaPosition(world.room, tx, ty, enemy.radius + 6, { x: enemy.x, y: enemy.y });
    if (hasClearLineOfSight(solids, safe.x, safe.y, player.x, player.y, 4)) {
      return safe;
    }
  }
  return findSafeArenaPosition(
    world.room,
    player.x + Math.cos(spreadAngle) * clampedDist,
    player.y + Math.sin(spreadAngle) * clampedDist,
    enemy.radius + 6,
    { x: enemy.x, y: enemy.y },
  );
}

/**
 * High-level deterministic volley dispatcher so ranged/skirmisher archetypes unleash
 * varied geometric patterns (staggered fans, moving-gap walls, cover-flush bounces,
 * cross bursts, and rings) cleanly from Stage 1 Room 1 onward.
 */
export function dispatchRelentlessEnemyPattern(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  aimAngle: number,
  projSpeedMult: number,
  hasLOS: boolean,
  volleyIndex: number,
): { pattern: HuntPatternKind; count: number } {
  const stage = Math.max(1, world.room.floorNumber);
  const flushCover = shouldFlushPlayerCover(player, hasLOS);

  if (flushCover) {
    const count = fireCoverFlushRicochetPattern(world, enemy, player, 415 * projSpeedMult, '#fbbf24');
    return { pattern: 'cover_flush_ricochet', count };
  }

  if (enemy.archetype === 'feinter') {
    const fanCount = enemy.isElite || stage >= 2 ? 5 : 3;
    const count = fireStaggeredFanPattern(world, enemy, aimAngle, 395 * projSpeedMult, fanCount, fanCount === 5 ? 0.62 : 0.44, '#f43f5e');
    return { pattern: 'staggered_fan', count };
  }

  if (enemy.archetype === 'blinker') {
    if (volleyIndex % 2 === 0) {
      const count = fireMovingGapWallPattern(world, enemy, aimAngle, 390 * projSpeedMult, enemy.isElite ? 7 : 5, 0.92, volleyIndex, '#ec4899');
      return { pattern: 'moving_gap_wall', count };
    }
    const count = fireCrossBurstPattern(world, enemy, aimAngle, 385 * projSpeedMult, volleyIndex % 4 === 1, '#ec4899');
    return { pattern: 'cross_burst', count };
  }

  if (enemy.archetype === 'censor') {
    const count = fireCrossBurstPattern(world, enemy, aimAngle, 355 * projSpeedMult, volleyIndex % 2 === 1, '#f97316');
    return { pattern: 'cross_burst', count };
  }

  if (enemy.archetype === 'harrier') {
    const count = fireStaggeredFanPattern(world, enemy, aimAngle, 460 * projSpeedMult, enemy.isElite ? 5 : 3, 0.5, '#f43f5e');
    return { pattern: 'staggered_fan', count };
  }

  if (enemy.archetype === 'sniper') {
    if (volleyIndex % 3 === 2 && !enemy.isHeavyTelegraph) {
      const count = fireMovingGapWallPattern(world, enemy, aimAngle, 470 * projSpeedMult, 5, 0.64, volleyIndex, '#f59e0b');
      return { pattern: 'moving_gap_wall', count };
    }
    const count = fireStaggeredFanPattern(world, enemy, aimAngle, 595 * projSpeedMult, enemy.isElite ? 5 : 3, 0.34, enemy.isHeavyTelegraph ? '#d92638' : '#f59e0b', enemy.isHeavyTelegraph);
    return { pattern: 'staggered_fan', count };
  }

  if (enemy.archetype === 'aegis_warden') {
    const count = fireDelayedRingPattern(world, enemy, 315 * projSpeedMult, enemy.isHeavyTelegraph ? 8 : 6, aimAngle, '#38bdf8');
    return { pattern: 'delayed_ring', count };
  }

  const count = fireStaggeredFanPattern(world, enemy, aimAngle, 420 * projSpeedMult, 3, 0.38, '#e11d48');
  return { pattern: 'staggered_fan', count };
}
