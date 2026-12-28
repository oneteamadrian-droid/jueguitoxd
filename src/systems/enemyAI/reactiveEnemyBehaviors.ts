/**
 * Individual Reactive Enemy Intelligence (Active from Stage 1 Room 1, Deterministic, Headless).
 * - Incoming ranged projectile & sustained-aim detection (NEVER unfairly dodges melee or class skills)
 * - Evasive sidesteps, angled counter-feints & defensive blinks with strict cooldown >= 1.6s
 * - Predictive chord trajectory interception (cutting angles instead of chasing the player's tail)
 * - Adaptive lead-shot aim active from Room 1
 * - Zero dead-time strafing & cover/peek movement during attack cooldowns
 */
import { ARENA_CONFIG } from '../../core/config';
import { pointInsideObstacles } from '../../core/room/roomGeometry';
import type { EnemyEntity, PlayerEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { FEEL } from '../../data/feel';
import { getTacticFlags } from '../../data/levantados';
import {
  computeObstacleAwareSteerAngle,
  getRoomSolids,
  hasClearLineOfSight,
  type SquadOrder,
} from './squadTacticsBrain';

export const REACTIVE_AI_CONSTANTS = {
  minReactiveDodgeCdSec: 1.6,
  feinterDodgeCdSec: 1.65,
  zigzagDodgeCdSec: 1.7,
  harrierDodgeCdSec: 1.75,
  blinkerDodgeCdSec: 2.2,
  minMeleeSafeDistPx: 96,
  projectileDetectRadiusPx: 148,
  sustainedAimTriggerSec: 0.42,
  sustainedAimConeRad: 0.24,
  sustainedAimMaxDistPx: 520,
} as const;

export interface IncomingRangedThreat {
  threatened: boolean;
  threatAngle: number;
  isProjectile: boolean;
  isSustainedAim: boolean;
}

export interface ReactiveDodgeResult {
  dodged: boolean;
  side: 1 | -1;
  counterAngle: number;
}

function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/**
 * Detects incoming player ranged projectiles heading toward `enemy` OR sustained aim lock.
 * Strictly ignores melee range (< 96px) and melee/skill projectiles (`slash_wave`, `singularity_orb`).
 */
export function detectIncomingRangedThreat(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  detectRadius = REACTIVE_AI_CONSTANTS.projectileDetectRadiusPx,
): IncomingRangedThreat {
  const dxP = enemy.x - player.x;
  const dyP = enemy.y - player.y;
  const distToPlayer = Math.hypot(dxP, dyP);
  if (distToPlayer < REACTIVE_AI_CONSTANTS.minMeleeSafeDistPx) {
    return { threatened: false, threatAngle: 0, isProjectile: false, isSustainedAim: false };
  }

  const detectSq = detectRadius * detectRadius;
  let projThreat = false;
  let projAngle = 0;
  let nearestSq = detectSq;

  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'player') return;
    if (proj.kind === 'slash_wave' || proj.kind === 'singularity_orb') return;
    const dx = enemy.x - proj.x;
    const dy = enemy.y - proj.y;
    const dSq = dx * dx + dy * dy;
    if (dSq >= nearestSq || dSq < 9) return;
    const pSpdSq = proj.vx * proj.vx + proj.vy * proj.vy;
    if (pSpdSq < 100) return;
    const dot = dx * proj.vx + dy * proj.vy;
    if (dot <= 0) return;
    // Perpendicular closest-approach distance along projectile line
    const pSpd = Math.sqrt(pSpdSq);
    const perpDist = Math.abs(dx * proj.vy - dy * proj.vx) / pSpd;
    if (perpDist <= enemy.radius + proj.radius + 34) {
      nearestSq = dSq;
      projThreat = true;
      projAngle = Math.atan2(proj.vy, proj.vx);
    }
  });

  if (projThreat) {
    return { threatened: true, threatAngle: projAngle, isProjectile: true, isSustainedAim: false };
  }

  // Sustained player aim cone directly locked on this enemy
  const sustained = player.sustainedFireSec ?? 0;
  if (
    sustained >= REACTIVE_AI_CONSTANTS.sustainedAimTriggerSec &&
    distToPlayer <= REACTIVE_AI_CONSTANTS.sustainedAimMaxDistPx
  ) {
    const playerToEnemy = Math.atan2(dyP, dxP);
    if (Math.abs(angleDiff(player.aimAngle, playerToEnemy)) <= REACTIVE_AI_CONSTANTS.sustainedAimConeRad) {
      return { threatened: true, threatAngle: playerToEnemy, isProjectile: false, isSustainedAim: true };
    }
  }

  return { threatened: false, threatAngle: 0, isProjectile: false, isSustainedAim: false };
}

/**
 * Executes a deterministic reactive sidestep or defensive phase-blink with strict cooldown >= 1.6s.
 * Opens a Reflex Crit window so skilled tracking players are rewarded for punishing the evade.
 */
export function tryReactiveEvasiveManeuver(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  chillMult: number,
  mode: 'sidestep' | 'blink' = 'sidestep',
): ReactiveDodgeResult | null {
  if (
    enemy.dying ||
    !getTacticFlags(enemy).dodge ||
    enemy.evadeCooldown > 0 ||
    enemy.feinterEnraged ||
    (enemy.stunTimer ?? 0) > 0 ||
    enemy.attackState === 'windup' ||
    enemy.attackState === 'active'
  ) {
    return null;
  }

  const threat = detectIncomingRangedThreat(world, enemy, player);
  if (!threat.threatened) return null;

  const solids = getRoomSolids(world);
  const wall = ARENA_CONFIG.wallThickness + enemy.radius + 14;
  const checkOpen = (side: 1 | -1, probeDist: number): boolean => {
    const a = threat.threatAngle + side * (Math.PI * 0.5);
    const tx = enemy.x + Math.cos(a) * probeDist;
    const ty = enemy.y + Math.sin(a) * probeDist;
    if (tx < wall || tx > world.room.width - wall || ty < wall || ty > world.room.height - wall) return false;
    return !pointInsideObstacles(tx, ty, enemy.radius + 4, solids);
  };

  const preferSide: 1 | -1 = (enemy.id + Math.floor(world.roomElapsedTime * 2)) % 2 === 0 ? 1 : -1;
  const probe = mode === 'blink' ? 128 : 88;
  let chosenSide: 1 | -1 = preferSide;
  if (!checkOpen(preferSide, probe) && checkOpen((-preferSide) as 1 | -1, probe)) {
    chosenSide = (-preferSide) as 1 | -1;
  } else if (checkOpen(preferSide, probe) && checkOpen((-preferSide) as 1 | -1, probe) && world.rngs.ai.chance(0.35)) {
    chosenSide = (-preferSide) as 1 | -1;
  }

  const evadeAngle = threat.threatAngle + chosenSide * (Math.PI * 0.52);
  enemy.feintFlash = 0.95;
  enemy.reflexWindowTimer = Math.max(enemy.reflexWindowTimer, 0.48);
  enemy.feintTimestampMs = world.roomElapsedTime * 1000;

  if (mode === 'blink') {
    const blinkDist = world.rngs.ai.range(115, 152);
    const dest = findSafeArenaPosition(
      world.room,
      enemy.x + Math.cos(evadeAngle) * blinkDist,
      enemy.y + Math.sin(evadeAngle) * blinkDist,
      enemy.radius + 6,
      { x: enemy.x, y: enemy.y },
    );
    world.spawnParticles(enemy.x, enemy.y, '#ec4899', 8, 165, [1.8, 3.6]);
    enemy.x = dest.x;
    enemy.y = dest.y;
    enemy.prevX = dest.x;
    enemy.prevY = dest.y;
    enemy.evadeCooldown = REACTIVE_AI_CONSTANTS.blinkerDodgeCdSec;
    world.spawnParticles(enemy.x, enemy.y, '#f472b6', 10, 180, [2, 3.8]);
  } else {
    const burst = enemy.baseSpeed * 1.66 * chillMult;
    enemy.angle = evadeAngle;
    enemy.vx = Math.cos(evadeAngle) * burst;
    enemy.vy = Math.sin(evadeAngle) * burst;
    enemy.angVel = chosenSide * 3.1;
    enemy.squashX = FEEL.squash.enemyLunge.y;
    enemy.squashY = FEEL.squash.enemyLunge.x;
    enemy.evadeCooldown =
      enemy.archetype === 'zigzag'
        ? REACTIVE_AI_CONSTANTS.zigzagDodgeCdSec
        : enemy.archetype === 'harrier'
          ? REACTIVE_AI_CONSTANTS.harrierDodgeCdSec
          : REACTIVE_AI_CONSTANTS.feinterDodgeCdSec;
    world.spawnParticles(enemy.x, enemy.y, '#f43f5e', 6, 150, [1.8, 3.4]);
  }

  world.bus.emit('enemyFeint', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
  const counterAngle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  return { dodged: true, side: chosenSide, counterAngle };
}

/**
 * Predictive trajectory interception: cuts across the player's future chord instead of chasing their tail.
 */
export function computePredictiveInterceptPoint(
  ex: number,
  ey: number,
  enemySpeed: number,
  player: PlayerEntity,
  maxLeadSec = 0.65,
): Vec2 {
  const dist = Math.hypot(player.x - ex, player.y - ey);
  const t1 = Math.min(maxLeadSec, dist / Math.max(175, enemySpeed * 1.25));
  const px1 = player.x + player.vx * t1;
  const py1 = player.y + player.vy * t1;
  const dist2 = Math.hypot(px1 - ex, py1 - ey);
  const t2 = Math.min(maxLeadSec, dist2 / Math.max(175, enemySpeed * 1.25));
  return {
    x: player.x + player.vx * t2,
    y: player.y + player.vy * t2,
  };
}

/**
 * Adaptive lead-shot angle active from Stage 1 Room 1 (scales smoothly with distance, target velocity, and pressure).
 */
export function computeAdaptiveLeadAngle(
  ex: number,
  ey: number,
  player: PlayerEntity,
  projSpeed: number,
  campPressure: number,
): number {
  const dx = player.x - ex;
  const dy = player.y - ey;
  const dist = Math.hypot(dx, dy) || 1;
  const baseAngle = Math.atan2(dy, dx);
  const spd = Math.max(220, projSpeed);
  const maxLead = 0.44 + Math.max(0, Math.min(1, campPressure)) * 0.14;
  const weight = 0.54 + Math.max(0, Math.min(1, campPressure)) * 0.46;

  const t1 = Math.min(maxLead, dist / spd);
  const estX = player.x + player.vx * t1 * weight;
  const estY = player.y + player.vy * t1 * weight;
  const dist2 = Math.hypot(estX - ex, estY - ey);
  const t2 = Math.min(maxLead, dist2 / spd) * weight;

  const tx = player.x + player.vx * t2;
  const ty = player.y + player.vy * t2;
  const leadAngle = Math.atan2(ty - ey, tx - ex);
  const diff = angleDiff(leadAngle, baseAngle);
  return baseAngle + Math.max(-0.56, Math.min(0.56, diff));
}

/** Fast LOS check preferring cached squad order LOS to avoid duplicate raycasts. */
export function hasCleanShotLine(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  order?: SquadOrder,
): boolean {
  if (order) return order.hasLineOfSight;
  return hasClearLineOfSight(getRoomSolids(world), enemy.x, enemy.y, player.x, player.y, 4);
}

/**
 * Zero dead-time movement for ranged & artillery units during cooldowns:
 * actively takes cover while reloading, peeks around obstacle corners to get clean LOS,
 * or strafes toward complementary squad firing angles without standing still.
 */
export function computeZeroDeadtimeStrafeVelocity(
  world: World,
  enemy: EnemyEntity,
  player: PlayerEntity,
  order: SquadOrder | undefined,
  idealMinDist: number,
  idealMaxDist: number,
  chillMult: number,
  speedScale = 1.0,
): Vec2 {
  const solids = getRoomSolids(world);
  const moveSpeed = enemy.baseSpeed * speedScale * chillMult;

  if (!getTacticFlags(enemy).cover) {
    const ahead = computeObstacleAwareSteerAngle(solids, enemy.x, enemy.y, player.x, player.y, enemy.radius, 0);
    return { x: Math.cos(ahead) * moveSpeed, y: Math.sin(ahead) * moveSpeed };
  }

  if (order && (order.coverState === 'seeking' || order.coverState === 'sheltered' || order.coverState === 'peeking')) {
    const goalX = order.coverState === 'peeking' ? order.peekX : order.desiredX;
    const goalY = order.coverState === 'peeking' ? order.peekY : order.desiredY;
    const distGoal = Math.hypot(goalX - enemy.x, goalY - enemy.y);
    if (distGoal > 18) {
      const steerAng = computeObstacleAwareSteerAngle(solids, enemy.x, enemy.y, goalX, goalY, enemy.radius, 0);
      return {
        x: Math.cos(steerAng) * moveSpeed * (order.coverState === 'peeking' ? 1.08 : 0.96),
        y: Math.sin(steerAng) * moveSpeed * (order.coverState === 'peeking' ? 1.08 : 0.96),
      };
    }
    // Slight micro-strafe while anchored at peek/cover so enemy never looks frozen
    const sway = Math.atan2(player.y - enemy.y, player.x - enemy.x) + (enemy.id % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    return {
      x: Math.cos(sway) * moveSpeed * 0.34,
      y: Math.sin(sway) * moveSpeed * 0.34,
    };
  }

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const angToPlayer = Math.atan2(dy, dx);

  // If LOS is obstructed by an obstacle, actively flank around it to restore a clean shot angle
  if (!hasCleanShotLine(world, enemy, player, order)) {
    const side: 1 | -1 = enemy.id % 2 === 0 ? 1 : -1;
    const steerAng = computeObstacleAwareSteerAngle(solids, enemy.x, enemy.y, player.x, player.y, enemy.radius, side);
    return {
      x: Math.cos(steerAng) * moveSpeed * 1.05,
      y: Math.sin(steerAng) * moveSpeed * 1.05,
    };
  }

  // Aggressive mid-range hunting: close distance swiftly, never flee passively across the room
  const aggressiveMin = Math.max(135, idealMinDist * 0.68);
  const aggressiveMax = Math.max(aggressiveMin + 80, idealMaxDist * 0.78);
  let radial = 0;
  if (dist < aggressiveMin) radial = -0.35;
  else if (dist > aggressiveMax) radial = 0.95;

  const targetArcAng = order ? order.pincerAngle : angToPlayer + Math.PI + (enemy.id % 2 === 0 ? 1.15 : -1.15);
  const currentArcAng = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  const arcDelta = angleDiff(targetArcAng, currentArcAng);
  const strafeSign = Math.abs(arcDelta) > 0.14 ? (arcDelta > 0 ? 1 : -1) : enemy.id % 2 === 0 ? 1 : -1;
  const strafeAng = angToPlayer + Math.PI * 0.5 * strafeSign;

  const rawVx = Math.cos(angToPlayer) * radial * moveSpeed + Math.cos(strafeAng) * moveSpeed * 0.85;
  const rawVy = Math.sin(angToPlayer) * radial * moveSpeed + Math.sin(strafeAng) * moveSpeed * 0.85;
  const rawMag = Math.hypot(rawVx, rawVy) || 1;
  const clampedMag = Math.min(moveSpeed * 1.1, rawMag);
  return {
    x: (rawVx / rawMag) * clampedMag,
    y: (rawVy / rawMag) * clampedMag,
  };
}
