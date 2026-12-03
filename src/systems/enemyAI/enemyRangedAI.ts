import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { randRange, releaseAttackToken, tryAcquireAttackToken } from './enemyAITactics';

const SNIPER_ELITE_SPREADS = [-0.1, 0, 0.1] as const;
const SINGLE_SPREAD = [0] as const;

function applyWindupSquash(e: EnemyEntity): void {
  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;
}

/**
 * Phase Blinker: telegraphs destination ring, teleports there, then fires a 3-shot fan.
 */
export function updateBlinkerAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  if (e.attackState === 'windup') {
    e.vx *= 0.82;
    e.vy *= 0.82;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      world.spawnParticles(e.x, e.y, '#ec4899', 12, 180, [2, 4]);
      e.x = e.blinkTargetX;
      e.y = e.blinkTargetY;
      e.prevX = e.x;
      e.prevY = e.y;
      e.squashX = FEEL.squash.enemyLunge.x;
      e.squashY = FEEL.squash.enemyLunge.y;
      e.reflexWindowTimer = 0.55;
      e.feintTimestampMs = performance.now();
      world.spawnParticles(e.x, e.y, '#f472b6', 14, 210, [2, 4.4]);

      const postAngle = Math.atan2(player.y - e.y, player.x - e.x);
      const count = e.isElite ? 5 : 3;
      const half = (count - 1) * 0.5;
      for (let k = 0; k < count; k++) {
        const a = postAngle + (k - half) * 0.22;
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * 355,
          vy: Math.sin(a) * 355,
          radius: 6,
          damage: 1,
          maxLife: 2.1,
          pierceLeft: 0,
          color: '#ec4899',
        });
      }
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'blinker', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(2.1, 3.0) * eliteCadence;
    }
  } else {
    const orbitAngle = angleToPlayer + (e.id % 2 === 0 ? 1.25 : -1.25);
    const desiredVx = Math.cos(orbitAngle) * e.baseSpeed * chillMult;
    const desiredVy = Math.sin(orbitAngle) * e.baseSpeed * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 5);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 5);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.6 && e.attackCooldown <= 0) {
      if (tryAcquireAttackToken(world, e)) {
        const flankAngle = angleToPlayer + (Math.random() < 0.5 ? 1 : -1) * randRange(0.9, 1.8);
        const dist = randRange(210, 310);
        const wall = ARENA_CONFIG.wallThickness + 56;
        e.blinkTargetX = Math.max(wall, Math.min(world.room.width - wall, player.x + Math.cos(flankAngle) * dist));
        e.blinkTargetY = Math.max(wall, Math.min(world.room.height - wall, player.y + Math.sin(flankAngle) * dist));
        e.attackState = 'windup';
        e.telegraphDuration = 0.62;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = Math.atan2(e.blinkTargetY - e.y, e.blinkTargetX - e.x);
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      }
    }
  }
}

/**
 * Artillery Bomber: maintains long range and lobs telegraphed AoE ground strikes.
 */
export function updateMortarAI(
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
  if (e.attackState === 'windup') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.angle = angleToPlayer;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const leadX = player.x + player.vx * 0.32;
      const leadY = player.y + player.vy * 0.32;
      const wall = ARENA_CONFIG.wallThickness + 44;
      const tx = Math.max(wall, Math.min(world.room.width - wall, leadX));
      const ty = Math.max(wall, Math.min(world.room.height - wall, leadY));
      world.spawnMortarTelegraph(tx, ty, 68, 0.95, 1, '#f97316');
      if (e.isElite) {
        world.spawnMortarTelegraph(
          Math.max(wall, Math.min(world.room.width - wall, player.x + randRange(-85, 85))),
          Math.max(wall, Math.min(world.room.height - wall, player.y + randRange(-85, 85))),
          62,
          1.1,
          1,
          '#fb923c',
        );
      }
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, '#fb923c', 10, 170);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'mortar', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.9;
    e.vy *= 0.9;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(2.4, 3.4) * eliteCadence;
    }
  } else {
    let dir = 0;
    if (distToPlayer < 310) dir = -1;
    else if (distToPlayer > 520) dir = 1;
    const desiredVx = Math.cos(angleToPlayer) * dir * e.baseSpeed * chillMult;
    const desiredVy = Math.sin(angleToPlayer) * dir * e.baseSpeed * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0) {
      if (tryAcquireAttackToken(world, e)) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.52;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = angleToPlayer;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      }
    }
  }
}

export function updateSniperAI(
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
    e.vx *= 0.85;
    e.vy *= 0.85;
    if (e.attackTimer > e.telegraphDuration * 0.3) {
      e.telegraphAngle = angleToPlayer;
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const spreads = e.isElite ? SNIPER_ELITE_SPREADS : SINGLE_SPREAD;
      for (let s = 0; s < spreads.length; s++) {
        const a = e.telegraphAngle + spreads[s];
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 8),
          y: e.y + Math.sin(a) * (e.radius + 8),
          vx: Math.cos(a) * 580,
          vy: Math.sin(a) * 580,
          radius: 6.5,
          damage: 1,
          maxLife: 2.0,
          pierceLeft: 0,
          color: '#f59e0b',
        });
      }
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, '#f59e0b', 8, 170);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'sniper', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.45;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.9;
    e.vy *= 0.9;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(1.7, 2.5) * eliteCadence;
    }
  } else {
    let dir = 0;
    if (distToPlayer < 270) dir = -1;
    else if (distToPlayer > 460) dir = 1;
    const strafeDir = e.id % 2 === 0 ? 1 : -1;
    const strafeAngle = angleToPlayer + Math.PI * 0.5 * strafeDir;
    const desiredVx =
      (Math.cos(angleToPlayer) * dir * e.baseSpeed + Math.cos(strafeAngle) * e.baseSpeed * 0.65) * chillMult;
    const desiredVy =
      (Math.sin(angleToPlayer) * dir * e.baseSpeed + Math.sin(strafeAngle) * e.baseSpeed * 0.65) * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 5);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 5);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 1.5 && e.attackCooldown <= 0 && distToPlayer < 620) {
      if (tryAcquireAttackToken(world, e)) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.65;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = angleToPlayer;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      }
    }
  }
}
