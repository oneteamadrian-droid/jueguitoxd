import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import type { PointerState } from '../../engine/InputManager';
import { randRange, releaseAttackToken, triggerEnemyFeint, tryAcquireAttackToken } from './enemyAITactics';

const FEINTER_ELITE_SPREADS = [-0.18, 0, 0.18] as const;
const SINGLE_SPREAD = [0] as const;

function applyWindupSquash(e: EnemyEntity): void {
  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;
}

export function updateFeinterAI(
  world: World,
  e: EnemyEntity,
  pointer: PointerState,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  e.maneuverTimer -= dt * chillMult;
  if (!ambientOnly && pointer.inside && e.evadeCooldown <= 0) {
    const dMouse = Math.hypot(pointer.worldX - e.x, pointer.worldY - e.y);
    if (dMouse < 118 && dMouse > e.radius * 0.8 && Math.random() < 0.08) {
      triggerEnemyFeint(world, e, pointer, 'evade');
    }
  }
  if (e.maneuverTimer <= 0) {
    triggerEnemyFeint(world, e, pointer, 'random');
  }

  e.angVel += randRange(-11, 11) * dt;
  e.angVel = Math.max(-6.4, Math.min(6.4, e.angVel));
  e.angle += e.angVel * dt * chillMult;

  if (!ambientOnly && distToPlayer > 460) {
    const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
    e.angle += diff * dt * 2.2;
  }

  const desiredVx = Math.cos(e.angle) * e.speed * chillMult;
  const desiredVy = Math.sin(e.angle) * e.speed * chillMult;
  e.vx += (desiredVx - e.vx) * Math.min(1, dt * 8);
  e.vy += (desiredVy - e.vy) * Math.min(1, dt * 8);

  if (!ambientOnly && world.roomElapsedTime > 1.7 && e.attackState === 'idle' && e.attackCooldown <= 0) {
    if (distToPlayer < 430 && tryAcquireAttackToken(world, e)) {
      e.attackState = 'windup';
      e.telegraphDuration = 0.48;
      e.attackTimer = e.telegraphDuration;
      e.telegraphAngle = angleToPlayer;
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
    }
  } else if (e.attackState === 'windup') {
    e.telegraphAngle = angleToPlayer;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const spreads = e.isElite ? FEINTER_ELITE_SPREADS : SINGLE_SPREAD;
      for (let s = 0; s < spreads.length; s++) {
        const a = e.telegraphAngle + spreads[s];
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * 350,
          vy: Math.sin(a) * 350,
          radius: 6,
          damage: 1,
          maxLife: 2.2,
          pierceLeft: 0,
          color: '#f43f5e',
        });
      }
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'idle';
      e.attackCooldown = randRange(2.2, 3.3) * eliteCadence;
    }
  }
}

/**
 * Zig-Zag Dasher: rapid alternating diagonal bursts toward the player.
 */
export function updateZigZagAI(
  world: World,
  e: EnemyEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
): void {
  e.maneuverTimer -= dt * chillMult;
  if (e.maneuverTimer <= 0) {
    e.zigzagSign *= -1;
    e.maneuverTimer = randRange(0.36, 0.56);
    e.feintFlash = 0.85;
    e.reflexWindowTimer = 0.42;
    e.feintTimestampMs = performance.now();

    const targetAngle = ambientOnly
      ? e.angle + e.zigzagSign * 1.15
      : angleToPlayer + e.zigzagSign * (distToPlayer > 170 ? 0.78 : 0.42);
    e.angle = targetAngle;
    const burst = e.baseSpeed * (e.isElite ? 1.72 : 1.52) * chillMult;
    e.vx = Math.cos(targetAngle) * burst;
    e.vy = Math.sin(targetAngle) * burst;
    e.squashX = FEEL.squash.enemyLunge.y;
    e.squashY = FEEL.squash.enemyLunge.x;
    world.spawnParticles(e.x, e.y, '#10b981', 5, 130, [1.8, 3.4]);
    if (!ambientOnly) {
      world.bus.emit('enemyFeint', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
    }
  } else {
    e.vx *= Math.pow(0.95, dt * 60);
    e.vy *= Math.pow(0.95, dt * 60);
  }

  // Elite Zig-Zag occasionally fires a quick flanking shard mid-dash
  if (!ambientOnly && e.isElite && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0 && distToPlayer < 380) {
    world.spawnProjectile({
      owner: 'enemy',
      x: e.x + Math.cos(angleToPlayer) * (e.radius + 6),
      y: e.y + Math.sin(angleToPlayer) * (e.radius + 6),
      vx: Math.cos(angleToPlayer) * 390,
      vy: Math.sin(angleToPlayer) * 390,
      radius: 5.5,
      damage: 1,
      maxLife: 1.8,
      pierceLeft: 0,
      color: '#34d399',
    });
    e.squashX = FEEL.squash.enemyFire.x;
    e.squashY = FEEL.squash.enemyFire.y;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
    e.attackCooldown = 1.9;
  }
}

export function updateSwarmerAI(
  world: World,
  e: EnemyEntity,
  dt: number,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
): void {
  const flankOffset = Math.sin(world.roomElapsedTime * 3.1 + e.id) * 0.45;
  const moveAngle = angleToPlayer + (distToPlayer > 130 ? flankOffset : 0);
  let sepX = 0;
  let sepY = 0;
  for (let j = 0; j < world.enemies.length; j++) {
    const other = world.enemies[j];
    if (other.id === e.id || other.dying) continue;
    const sdx = e.x - other.x;
    const sdy = e.y - other.y;
    const sdist = Math.hypot(sdx, sdy);
    if (sdist > 0.1 && sdist < 54) {
      sepX += (sdx / sdist) * (54 - sdist) * 4;
      sepY += (sdy / sdist) * (54 - sdist) * 4;
    }
  }

  const desiredVx = (Math.cos(moveAngle) * e.baseSpeed + sepX) * chillMult;
  const desiredVy = (Math.sin(moveAngle) * e.baseSpeed + sepY) * chillMult;
  e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6);
  e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6);
  e.angle = Math.atan2(e.vy, e.vx);
}

export function updateBulwarkAI(
  world: World,
  e: EnemyEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.attackTimer > e.telegraphDuration * 0.4) {
      e.telegraphAngle = angleToPlayer;
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = 0.42;
      e.vx = Math.cos(e.telegraphAngle) * (e.baseSpeed * 4.4 * chillMult);
      e.vy = Math.sin(e.telegraphAngle) * (e.baseSpeed * 4.4 * chillMult);
      e.squashX = FEEL.squash.enemyLunge.x;
      e.squashY = FEEL.squash.enemyLunge.y;
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'bulwark', x: e.x, y: e.y });
    }
  } else if (e.attackState === 'active') {
    e.attackTimer -= dt;
    if (Math.random() < 0.6) {
      world.spawnParticles(e.x, e.y, '#a855f7', 1, 90, [2.5, 4.5]);
    }
    if (e.attackTimer <= 0) {
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.55;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(1.8, 2.8) * eliteCadence;
    }
  } else {
    const desiredVx = Math.cos(angleToPlayer) * e.baseSpeed * chillMult;
    const desiredVy = Math.sin(angleToPlayer) * e.baseSpeed * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0 && distToPlayer < 410) {
      if (tryAcquireAttackToken(world, e)) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.58;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = angleToPlayer;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      }
    }
  }
}
