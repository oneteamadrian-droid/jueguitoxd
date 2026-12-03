import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../../core/World';
import type { PointerState } from '../../engine/InputManager';

export function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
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
  const roll = Math.random();
  enemy.feintFlash = 1.0;
  enemy.reflexWindowTimer = 0.52;
  enemy.feintTimestampMs = performance.now();

  if (reason === 'evade') {
    const away = Math.atan2(enemy.y - pointer.worldY, enemy.x - pointer.worldX);
    const side = Math.random() < 0.5 ? 1 : -1;
    enemy.angle = away + side * randRange(0.45, 1.2);
    enemy.speed = enemy.baseSpeed * randRange(1.2, 1.45);
    enemy.angVel = side * randRange(2.4, 5.4);
    enemy.evadeCooldown = 0.72;
  } else if (roll < 0.42) {
    const turn = (Math.random() < 0.5 ? 1 : -1) * randRange(1.6, 2.85);
    enemy.angle += turn;
    enemy.speed = enemy.baseSpeed * randRange(0.95, 1.25);
    enemy.angVel = randRange(-4.8, 4.8);
    enemy.maneuverTimer = randRange(0.5, 1.1);
  } else if (roll < 0.72) {
    enemy.speed = enemy.baseSpeed * 0.25;
    enemy.angVel = (Math.random() < 0.5 ? 1 : -1) * randRange(4.5, 7.2);
    enemy.maneuverTimer = randRange(0.22, 0.36);
  } else {
    enemy.angle += randRange(-0.85, 0.85);
    enemy.speed = enemy.baseSpeed * randRange(1.15, 1.38);
    enemy.angVel = randRange(-2.2, 2.2);
    enemy.maneuverTimer = randRange(0.45, 0.95);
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
      e.angle = toCenter + randRange(-0.6, 0.6);
    } else if (
      (e.archetype === 'bulwark' || (e.archetype === 'boss' && e.bossTelegraphKind === 'charge')) &&
      e.attackState === 'active'
    ) {
      releaseAttackToken(world, e);
      e.vx *= -0.2;
      e.vy *= -0.2;
      world.spawnParticles(e.x, e.y, e.isBoss ? '#ef4444' : '#c084fc', 14, 210);
      if (e.isBoss && e.bossSubStep > 0) {
        e.attackTimer = 0;
      } else {
        e.attackState = 'recovery';
        e.attackTimer = 0.55;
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
    ((e.archetype === 'bulwark' || e.archetype === 'boss') && e.attackState === 'active')
  ) {
    e.trail.push({ x: e.x, y: e.y, r: e.radius });
    if (e.trail.length > 9) e.trail.shift();
  } else if (e.trail.length > 0) {
    e.trail.shift();
  }
}
