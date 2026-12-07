import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getVfxRng } from '../../core/world/worldVfx';
import { ANTI_CAMPING_BALANCE, getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { FEEL } from '../../data/feel';
import type { PointerState } from '../../engine/InputManager';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import {
  computeLeadAimAngle,
  getPlayerCampingPressure,
  randRange,
  releaseAttackToken,
  triggerEnemyFeint,
  tryAcquireAttackToken,
} from './enemyAITactics';
import {
  armHeavyEnemyTelegraph,
  canStartHeavyTelegraph,
  clearHeavyEnemyFlags,
  hasIncomingProjectileNearEnemy,
  triggerBulwarkStage3SeismicWave,
  trySwarmerStage2Leap,
} from './stageEscalation';

const FEINTER_ELITE_SPREADS = [-0.18, 0, 0.18] as const;
const FEINTER_STAGE2_SPREADS = [-0.13, 0.13] as const;
const SINGLE_SPREAD = [0] as const;
export const FEINTER_ENRAGE_TIME_SEC = 18.0;
export const FEINTER_SOLO_TIME_SCALE = 1.8;

function applyWindupSquash(e: EnemyEntity): void {
  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;
}

export function updateFeinterAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  pointer: PointerState,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);

  if (!ambientOnly) {
    let livingCount = 0;
    for (let i = 0; i < world.enemies.length; i++) {
      if (!world.enemies[i].dying) livingCount += 1;
    }
    const timeScale = livingCount <= 1 ? FEINTER_SOLO_TIME_SCALE : 1;
    e.feinterEnrageTimer = (e.feinterEnrageTimer ?? 0) + dt * timeScale;
    if (!e.feinterEnraged && e.feinterEnrageTimer >= FEINTER_ENRAGE_TIME_SEC) {
      e.feinterEnraged = true;
      e.evadeCooldown = 99;
      e.speed = Math.max(e.speed, e.baseSpeed * 1.24);
      world.spawnShockwave(e.x, e.y, 68, '#f43f5e', 0.28);
      world.spawnFloatingText(e.x, e.y - e.radius - 16, '¡CACERÍA!', '#f43f5e', 1.08);
      world.spawnParticles(e.x, e.y, '#f43f5e', 10, 190, [2, 4]);
    }
  }

  const enraged = Boolean(e.feinterEnraged && !ambientOnly);
  if (enraged) {
    e.evadeCooldown = 99;
    e.angVel *= Math.max(0, 1 - dt * 8);
    const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
    e.angle += diff * Math.min(1, dt * 7.5);
    e.speed = Math.max(e.speed, e.baseSpeed * 1.24);
  } else {
    e.maneuverTimer -= dt * chillMult;
    if (!ambientOnly && e.evadeCooldown <= 0) {
      const pointerClose = pointer.inside && Math.hypot(pointer.worldX - e.x, pointer.worldY - e.y) < 118;
      if (hasIncomingProjectileNearEnemy(world, e, 118)) {
        triggerEnemyFeint(world, e, pointer, 'evade');
      } else if (pointerClose && world.rng.chance(0.08)) {
        triggerEnemyFeint(world, e, pointer, 'evade');
      }
    }
    if (e.maneuverTimer <= 0) {
      triggerEnemyFeint(world, e, pointer, 'random');
    }

    e.angVel += randRange(world.rng, -11, 11) * dt;
    e.angVel = Math.max(-6.4, Math.min(6.4, e.angVel));
    e.angle += e.angVel * dt * chillMult;

    if (!ambientOnly && campPressure > 0.1) {
      // Anti-camping tactical flank: arc tangentially around stationary player instead of running into fire line
      const flankSide = e.id % 2 === 0 ? 1 : -1;
      const flankTarget = angleToPlayer + flankSide * (distToPlayer > 170 ? 0.95 : 1.25);
      const diff = Math.atan2(Math.sin(flankTarget - e.angle), Math.cos(flankTarget - e.angle));
      e.angle += diff * dt * (2.6 + campPressure * 2.4);
    } else if (!ambientOnly && distToPlayer > 460) {
      const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
      e.angle += diff * dt * 2.2;
    }
  }

  const flankSpeedMult = (enraged ? 1.24 : 1) * (1 + campPressure * ANTI_CAMPING_BALANCE.flankSpeedBoost);
  const desiredVx = Math.cos(e.angle) * e.speed * flankSpeedMult * chillMult;
  const desiredVy = Math.sin(e.angle) * e.speed * flankSpeedMult * chillMult;
  e.vx += (desiredVx - e.vx) * Math.min(1, dt * 8);
  e.vy += (desiredVy - e.vy) * Math.min(1, dt * 8);

  const engageDist = enraged ? 640 : 450;
  if (!ambientOnly && world.roomElapsedTime > 1.7 && e.attackState === 'idle' && e.attackCooldown <= 0) {
    if (distToPlayer < engageDist && tryAcquireAttackToken(world, e)) {
      e.attackState = 'windup';
      e.telegraphDuration = enraged ? 0.38 : 0.48;
      e.attackTimer = e.telegraphDuration;
      e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, 350 * projSpeedMult, campPressure);
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
    }
  } else if (e.attackState === 'windup') {
    e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, 350 * projSpeedMult, campPressure);
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const spreads = e.isElite
        ? FEINTER_ELITE_SPREADS
        : world.room.floorNumber >= 2
          ? FEINTER_STAGE2_SPREADS
          : SINGLE_SPREAD;
      const spd = 350 * projSpeedMult;
      for (let s = 0; s < spreads.length; s++) {
        const a = e.telegraphAngle + spreads[s];
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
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
      e.attackCooldown = randRange(world.rng, 2.1, 3.1) * eliteCadence * getAntiStaticCadenceMult(player) * (enraged ? 0.72 : 1);
    }
  }
}

/**
 * Zig-Zag Dasher: rapid alternating diagonal bursts toward the player,
 * escalating angular flanking speed when the player camps in one spot.
 */
export function updateZigZagAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
): void {
  const campPressure = getPlayerCampingPressure(player);
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  e.maneuverTimer -= dt * chillMult * (1 + campPressure * 0.25);
  if (e.maneuverTimer <= 0) {
    e.zigzagSign *= -1;
    e.maneuverTimer = randRange(world.rng, 0.34, 0.54);
    e.feintFlash = 0.85;
    e.reflexWindowTimer = 0.42;
    e.feintTimestampMs = world.roomElapsedTime * 1000;

    const flankArc = distToPlayer > 170 ? 0.78 + campPressure * 0.34 : 0.42 + campPressure * 0.28;
    const targetAngle = ambientOnly
      ? e.angle + e.zigzagSign * 1.15
      : angleToPlayer + e.zigzagSign * flankArc;
    e.angle = targetAngle;
    const flankBoost = 1 + campPressure * ANTI_CAMPING_BALANCE.flankSpeedBoost;
    const burst = e.baseSpeed * (e.isElite ? 1.72 : 1.52) * flankBoost * chillMult;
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
  if (!ambientOnly && e.isElite && world.roomElapsedTime > 1.8 && e.attackCooldown <= 0 && distToPlayer < 400) {
    const spd = 390 * projSpeedMult;
    const aim = computeLeadAimAngle(e.x, e.y, player, spd, campPressure);
    world.spawnProjectile({
      owner: 'enemy',
      x: e.x + Math.cos(aim) * (e.radius + 6),
      y: e.y + Math.sin(aim) * (e.radius + 6),
      vx: Math.cos(aim) * spd,
      vy: Math.sin(aim) * spd,
      radius: 5.5,
      damage: 1,
      maxLife: 1.8,
      pierceLeft: 0,
      color: '#34d399',
    });
    e.squashX = FEEL.squash.enemyFire.x;
    e.squashY = FEEL.squash.enemyFire.y;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
    e.attackCooldown = 1.85 * (1 - (1 - ANTI_CAMPING_BALANCE.cadenceTightenMult) * campPressure);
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
  if (!trySwarmerStage2Leap(world, e, distToPlayer, angleToPlayer, chillMult)) {
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6);
  }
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
    if (getVfxRng(world).chance(0.6)) {
      world.spawnParticles(e.x, e.y, '#a855f7', 1, 90, [2.5, 4.5]);
    }
    if (e.attackTimer <= 0) {
      releaseAttackToken(world, e);
      triggerBulwarkStage3SeismicWave(world, e, getStageEnemyProjSpeedMultiplier(world.room.floorNumber));
      clearHeavyEnemyFlags(e);
      e.attackState = 'recovery';
      e.attackTimer = 0.55;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.8, 2.8) * eliteCadence;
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
        e.telegraphAngle = angleToPlayer;
        const isHeavy = canStartHeavyTelegraph(world, e);
        if (isHeavy) {
          armHeavyEnemyTelegraph(world, e, 'direct', 0.84);
        } else {
          clearHeavyEnemyFlags(e);
          e.telegraphDuration = 0.64;
          e.attackTimer = e.telegraphDuration;
        }
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy });
      }
    }
  }
}
