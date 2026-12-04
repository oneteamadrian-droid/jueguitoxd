import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../../core/World';
import { ANTI_CAMPING_BALANCE } from '../../data/balance';
import type { PointerState } from '../../engine/InputManager';
import type { SeededRng } from '../../engine/SeededRng';

interface CampingRecord {
  anchorX: number;
  anchorY: number;
  stillSec: number;
}

const campingTrackers = new WeakMap<PlayerEntity, CampingRecord>();

export function resetCampingTracker(player: PlayerEntity): void {
  campingTrackers.set(player, { anchorX: player.x, anchorY: player.y, stillSec: 0 });
}

/**
 * Tracks whether a player remains stationary/camping inside ANTI_CAMPING_BALANCE.radiusPx
 * for more than triggerSec (1.4s), allowing enemy AI to tighten lead shots and flank.
 */
export function updatePlayerCampingState(player: PlayerEntity, dt: number): void {
  if (player.hp <= 0) {
    resetCampingTracker(player);
    return;
  }
  const rec = campingTrackers.get(player);
  if (!rec) {
    campingTrackers.set(player, { anchorX: player.x, anchorY: player.y, stillSec: 0 });
    return;
  }
  const distFromAnchor = Math.hypot(player.x - rec.anchorX, player.y - rec.anchorY);
  if (distFromAnchor >= ANTI_CAMPING_BALANCE.radiusPx) {
    rec.anchorX = player.x;
    rec.anchorY = player.y;
    rec.stillSec = Math.max(0, rec.stillSec - 1.0);
  } else {
    rec.stillSec = Math.min(ANTI_CAMPING_BALANCE.triggerSec + ANTI_CAMPING_BALANCE.rampSec + 1, rec.stillSec + dt);
  }
}

/** Returns 0 when player is actively moving, ramping smoothly from 0 -> 1 after >1.4s in <45px radius. */
export function getPlayerCampingPressure(player: PlayerEntity): number {
  const rec = campingTrackers.get(player);
  if (!rec || rec.stillSec <= ANTI_CAMPING_BALANCE.triggerSec) return 0;
  return Math.min(1, (rec.stillSec - ANTI_CAMPING_BALANCE.triggerSec) / Math.max(0.1, ANTI_CAMPING_BALANCE.rampSec));
}

/**
 * Computes a soft predictive aim angle toward a moving or camping player.
 * Scales lead time with camping pressure so stationary/predictable players get punished cleanly.
 */
export function computeLeadAimAngle(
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
  const leadWeight = 0.15 + Math.max(0, Math.min(1, campPressure)) * 0.85;
  const rawLead = Math.min(ANTI_CAMPING_BALANCE.maxLeadSec, dist / Math.max(180, projSpeed)) * leadWeight;
  const tx = player.x + player.vx * rawLead;
  const ty = player.y + player.vy * rawLead;
  const leadAngle = Math.atan2(ty - ey, tx - ex);
  const diff = Math.atan2(Math.sin(leadAngle - baseAngle), Math.cos(leadAngle - baseAngle));
  return baseAngle + Math.max(-0.42, Math.min(0.42, diff));
}

export function randRange(rng: SeededRng, min: number, max: number): number {
  return rng.range(min, max);
}

/**
 * Triggers a NEURO-AIM-inspired unpredictable feint (sharp inertia break,
 * sudden brake, or reactive evade) and opens the Reflex Crit counter window.
 */
export function triggerEnemyFeint(
  world: World,
  enemy: EnemyEntity,
  pointer: PointerState,
  reason: 'random' | 'evade',
): void {
  const roll = world.rng.next();
  enemy.feintFlash = 1.0;
  enemy.reflexWindowTimer = 0.52;
  enemy.feintTimestampMs = world.roomElapsedTime * 1000;

  if (reason === 'evade') {
    const away = Math.atan2(enemy.y - pointer.worldY, enemy.x - pointer.worldX);
    const side = world.rng.chance(0.5) ? 1 : -1;
    enemy.angle = away + side * randRange(world.rng, 0.45, 1.2);
    enemy.speed = enemy.baseSpeed * randRange(world.rng, 1.2, 1.45);
    enemy.angVel = side * randRange(world.rng, 2.4, 5.4);
    enemy.evadeCooldown = 0.72;
  } else if (roll < 0.42) {
    const turn = (world.rng.chance(0.5) ? 1 : -1) * randRange(world.rng, 1.6, 2.85);
    enemy.angle += turn;
    enemy.speed = enemy.baseSpeed * randRange(world.rng, 0.95, 1.25);
    enemy.angVel = randRange(world.rng, -4.8, 4.8);
    enemy.maneuverTimer = randRange(world.rng, 0.5, 1.1);
  } else if (roll < 0.72) {
    enemy.speed = enemy.baseSpeed * 0.25;
    enemy.angVel = (world.rng.chance(0.5) ? 1 : -1) * randRange(world.rng, 4.5, 7.2);
    enemy.maneuverTimer = randRange(world.rng, 0.22, 0.36);
  } else {
    enemy.angle += randRange(world.rng, -0.85, 0.85);
    enemy.speed = enemy.baseSpeed * randRange(world.rng, 1.15, 1.38);
    enemy.angVel = randRange(world.rng, -2.2, 2.2);
    enemy.maneuverTimer = randRange(world.rng, 0.45, 0.95);
  }

  world.spawnParticles(enemy.x, enemy.y, '#f43f5e', 6, 145, [2, 3.6]);
  world.bus.emit('enemyFeint', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
}

export function tryAcquireAttackToken(world: World, enemy: EnemyEntity): boolean {
  if (enemy.isBoss) return true;
  if (enemy.hasAttackToken) return true;
  if (world.activeAttackTokens >= ARENA_CONFIG.maxAttackTokens + world.getCoop().attackTokensBonus) return false;
  enemy.hasAttackToken = true;
  world.activeAttackTokens += 1;
  return true;
}

export function releaseAttackToken(world: World, enemy: EnemyEntity): void {
  if (!enemy.hasAttackToken) return;
  enemy.hasAttackToken = false;
  world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
}

/**
 * Pact modifiers (cursed pacts) live on whichever squad member took them:
 * the strongest one applies to the room.
 */
export function getRoomPactSpeedStat(world: World): number {
  let pactStat = 1;
  for (let k = 0; k < world.players.length; k++) {
    pactStat = Math.max(pactStat, world.players[k].stats.enemySpeedModifier);
  }
  return pactStat;
}

/**
 * Every enemy hunts the closest living squad member (falls back to the acting player when all are down).
 */
export function resolveEnemyTarget(world: World, enemy: EnemyEntity): PlayerEntity {
  return world.nearestLivingPlayer(enemy.x, enemy.y) ?? world.player;
}

/**
 * Integrates velocity, resolves collisions against wallBlocks/obstacles/hazards/arena bounds,
 * handles wall bounces and charge slams, and updates the motion trail.
 */
export function integrateAndResolveEnemyMotion(world: World, e: EnemyEntity, dt: number): void {
  e.x += e.vx * dt;
  e.y += e.vy * dt;

  // Non-square wallBlocks, interior pillars, intact hazards, and outer bounds resolution
  let hitWall = false;
  for (let w = 0; w < world.room.wallBlocks.length; w++) {
    if (resolveCircleVsRect(e, world.room.wallBlocks[w])) hitWall = true;
  }
  for (let o = 0; o < world.room.obstacles.length; o++) {
    if (resolveCircleVsRect(e, world.room.obstacles[o])) hitWall = true;
  }
  for (let h = 0; h < world.hazards.length; h++) {
    const haz = world.hazards[h];
    if (!haz.detonated) {
      resolveCircleVsCircle(e, haz);
    }
  }
  if (clampEntityToArena(e, world.room)) {
    hitWall = true;
  }

  if (hitWall) {
    if (e.archetype === 'feinter' || e.archetype === 'zigzag') {
      const toCenter = Math.atan2(world.room.height * 0.5 - e.y, world.room.width * 0.5 - e.x);
      e.angle = toCenter + randRange(world.rng, -0.6, 0.6);
    } else if (
      (e.archetype === 'bulwark' ||
        e.archetype === 'lancer' ||
        (e.archetype === 'boss' && e.bossTelegraphKind === 'charge')) &&
      e.attackState === 'active'
    ) {
      releaseAttackToken(world, e);
      e.vx *= -0.2;
      e.vy *= -0.2;
      world.spawnParticles(e.x, e.y, e.isBoss ? '#ef4444' : e.archetype === 'lancer' ? '#e11d48' : '#c084fc', 14, 210);
      if (e.isBoss && e.bossSubStep > 0) {
        e.attackTimer = 0;
      } else {
        e.attackState = 'recovery';
        e.attackTimer = e.archetype === 'lancer' ? 0.42 : 0.55;
        world.bus.emit('enemyAttack', {
          enemyId: e.id,
          archetype: e.archetype,
          x: e.x,
          y: e.y,
          variant: e.isBoss ? 'slam' : 'wall_slam',
        });
      }
    }
  }

  // Visual trail for fast movers & charging bosses
  if (
    e.archetype === 'feinter' ||
    e.archetype === 'zigzag' ||
    ((e.archetype === 'bulwark' || e.archetype === 'lancer' || e.archetype === 'boss') && e.attackState === 'active')
  ) {
    e.trail.push({ x: e.x, y: e.y, r: e.radius });
    if (e.trail.length > 9) e.trail.shift();
  } else if (e.trail.length > 0) {
    e.trail.shift();
  }
}
