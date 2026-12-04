import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { FEEL } from '../../data/feel';
import {
  computeLeadAimAngle,
  getPlayerCampingPressure,
  randRange,
  releaseAttackToken,
  tryAcquireAttackToken,
} from './enemyAITactics';
import { spawnStatusZoneCapped } from '../RelicSystem';

function applyWindupSquash(e: EnemyEntity): void {
  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;
}

/**
 * Incensario Inquisitorial (`censor`):
 * Mid-range area-denial priest swinging a chained brass censer. Lobs burning ash orbs that
 * force repositioning and leave brief fire-ember zones where players try to camp.
 */
export function updateCensorAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, 290 * projSpeedMult, campPressure);
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const fan = e.isElite ? [-0.3, 0, 0.3] : [-0.18, 0.18];
      const spd = 290 * projSpeedMult;
      for (let k = 0; k < fan.length; k++) {
        const a = e.telegraphAngle + fan[k];
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 8),
          y: e.y + Math.sin(a) * (e.radius + 8),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: 7,
          damage: 1,
          maxLife: 2.3,
          pierceLeft: 0,
          color: '#f97316',
        });
      }
      // Drop a small burning ash zone near stationary/camping targets to force dash
      if (campPressure > 0.35 || e.isElite) {
        const wall = ARENA_CONFIG.wallThickness + 46;
        const zx = Math.max(wall, Math.min(world.room.width - wall, player.x));
        const zy = Math.max(wall, Math.min(world.room.height - wall, player.y));
        spawnStatusZoneCapped(world, {
          kind: 'fire',
          x: zx,
          y: zy,
          radius: 44,
          life: 2.4,
          maxLife: 2.4,
          dps: 14,
          tickAccum: 0,
        });
      }
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, '#c9973e', 10, 175, [2, 4.2]);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'censor', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.48;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 2.0, 2.9) * eliteCadence * (1 - campPressure * 0.22);
    }
  } else {
    let dir = 0;
    if (distToPlayer < 210) dir = -1;
    else if (distToPlayer > 380) dir = 1;
    const strafe = angleToPlayer + (e.id % 2 === 0 ? 1.35 : -1.35);
    const desiredVx = (Math.cos(angleToPlayer) * dir * e.baseSpeed + Math.cos(strafe) * e.baseSpeed * 0.55) * chillMult;
    const desiredVy = (Math.sin(angleToPlayer) * dir * e.baseSpeed + Math.sin(strafe) * e.baseSpeed * 0.55) * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4.5);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4.5);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.5 && e.attackCooldown <= 0 && distToPlayer < 520) {
      if (tryAcquireAttackToken(world, e)) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.56;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = angleToPlayer;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'censor', x: e.x, y: e.y });
      }
    }
  }
}

/**
 * Lancero de Hierro (`lancer`):
 * Aggressive angular flanker with a pneumatic shock-lance. Orbits sharply to flank campers,
 * locks its lance line during windup, then lunges forward while firing a crisp shock tip.
 */
export function updateLancerAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.attackTimer > e.telegraphDuration * 0.35) {
      e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, 520 * projSpeedMult, campPressure);
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = 0.28;
      const lungeSpeed = e.baseSpeed * 3.1 * chillMult;
      e.vx = Math.cos(e.telegraphAngle) * lungeSpeed;
      e.vy = Math.sin(e.telegraphAngle) * lungeSpeed;
      e.squashX = FEEL.squash.enemyLunge.x;
      e.squashY = FEEL.squash.enemyLunge.y;
      const boltSpd = 500 * projSpeedMult;
      world.spawnProjectile({
        owner: 'enemy',
        x: e.x + Math.cos(e.telegraphAngle) * (e.radius + 10),
        y: e.y + Math.sin(e.telegraphAngle) * (e.radius + 10),
        vx: Math.cos(e.telegraphAngle) * boltSpd,
        vy: Math.sin(e.telegraphAngle) * boltSpd,
        radius: 6,
        damage: 1,
        maxLife: 1.5,
        pierceLeft: 0,
        color: '#e11d48',
      });
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'lancer', x: e.x, y: e.y });
    }
  } else if (e.attackState === 'active') {
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.42;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.6, 2.4) * eliteCadence * (1 - campPressure * 0.2);
    }
  } else {
    const flankSide = e.id % 2 === 0 ? 1 : -1;
    const flankAngle = angleToPlayer + flankSide * (0.62 + campPressure * 0.45);
    const speed = e.baseSpeed * (1 + campPressure * 0.22) * chillMult;
    const desiredVx = Math.cos(flankAngle) * speed;
    const desiredVy = Math.sin(flankAngle) * speed;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.4 && e.attackCooldown <= 0 && distToPlayer < 410) {
      if (tryAcquireAttackToken(world, e)) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.54;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = angleToPlayer;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'lancer', x: e.x, y: e.y });
      }
    }
  }
}
