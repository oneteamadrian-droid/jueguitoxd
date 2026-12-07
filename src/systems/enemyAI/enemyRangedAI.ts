import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import {
  computeLeadAimAngle,
  getPlayerCampingPressure,
  randRange,
  releaseAttackToken,
  tryAcquireAttackToken,
} from './enemyAITactics';
import {
  armHeavyEnemyTelegraph,
  canStartHeavyTelegraph,
  clearHeavyEnemyFlags,
  HEAVY_TELEGRAPH_PALETTE,
  spawnBlinkerStage3OriginDecoy,
  spawnMortarStageVolley,
} from './stageEscalation';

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
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.82;
    e.vy *= 0.82;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const originX = e.x;
      const originY = e.y;
      world.spawnParticles(originX, originY, '#ec4899', 12, 180, [2, 4]);
      spawnBlinkerStage3OriginDecoy(world, originX, originY, e.isElite);
      e.x = e.blinkTargetX;
      e.y = e.blinkTargetY;
      e.prevX = e.x;
      e.prevY = e.y;
      e.squashX = FEEL.squash.enemyLunge.x;
      e.squashY = FEEL.squash.enemyLunge.y;
      e.reflexWindowTimer = 0.55;
      e.feintTimestampMs = world.roomElapsedTime * 1000;
      world.spawnParticles(e.x, e.y, '#f472b6', 14, 210, [2, 4.4]);

      const spd = 355 * projSpeedMult;
      const postAngle = computeLeadAimAngle(e.x, e.y, player, spd, campPressure);
      const count = e.isElite ? 5 : 3;
      const half = (count - 1) * 0.5;
      for (let k = 0; k < count; k++) {
        const a = postAngle + (k - half) * 0.22;
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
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
      e.attackCooldown = randRange(world.rng, 2.0, 2.9) * eliteCadence * getAntiStaticCadenceMult(player);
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
        const flankAngle = angleToPlayer + (world.rng.chance(0.5) ? 1 : -1) * randRange(world.rng, 0.9, 1.8);
        const dist = randRange(world.rng, 200, 300);
        const safePt = findSafeArenaPosition(
          world.room,
          player.x + Math.cos(flankAngle) * dist,
          player.y + Math.sin(flankAngle) * dist,
          e.radius + 4,
          { x: e.x, y: e.y },
        );
        e.blinkTargetX = safePt.x;
        e.blinkTargetY = safePt.y;
        e.attackState = 'windup';
        e.telegraphDuration = 0.6;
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
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.angle = angleToPlayer;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      spawnMortarStageVolley(world, e, player, campPressure);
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
      e.attackCooldown = randRange(world.rng, 2.3, 3.2) * eliteCadence * getAntiStaticCadenceMult(player);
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
  const shotSpeed = 580 * projSpeedMult;

  if (e.attackState === 'windup') {
    e.vx *= 0.85;
    e.vy *= 0.85;
    if (e.attackTimer > e.telegraphDuration * 0.3) {
      e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, shotSpeed, campPressure);
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const spreads = e.isElite ? SNIPER_ELITE_SPREADS : SINGLE_SPREAD;
      const heavyShot = e.isHeavyTelegraph;
      const shotDmg: 1 | 2 = heavyShot ? 2 : 1;
      for (let s = 0; s < spreads.length; s++) {
        const a = e.telegraphAngle + spreads[s];
        const centerHeavy = heavyShot && spreads[s] === 0;
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 8),
          y: e.y + Math.sin(a) * (e.radius + 8),
          vx: Math.cos(a) * shotSpeed,
          vy: Math.sin(a) * shotSpeed,
          radius: centerHeavy ? 8.0 : 6.5,
          damage: centerHeavy ? shotDmg : 1,
          damageAmount: centerHeavy ? shotDmg : 1,
          isHeavyTelegraph: centerHeavy,
          maxLife: 2.0,
          pierceLeft: 0,
          color: centerHeavy ? HEAVY_TELEGRAPH_PALETTE.crimson : '#f59e0b',
        });
      }
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, heavyShot ? HEAVY_TELEGRAPH_PALETTE.gold : '#f59e0b', 8, 170);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'sniper', x: e.x, y: e.y });
      clearHeavyEnemyFlags(e);

      // Stage 2+: telegraphed double burst (follow-up 1-HP shot 0.34s after primary shot)
      if ((e.stageBurstStep ?? 0) > 0) {
        e.stageBurstStep = 0;
        e.attackState = 'windup';
        e.telegraphDuration = 0.34;
        e.attackTimer = 0.34;
        e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, shotSpeed, Math.max(0.45, campPressure));
      } else {
        releaseAttackToken(world, e);
        e.attackState = 'recovery';
        e.attackTimer = 0.45;
      }
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.9;
    e.vy *= 0.9;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.65, 2.4) * eliteCadence * getAntiStaticCadenceMult(player);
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

    if (!ambientOnly && world.roomElapsedTime > 1.5 && e.attackCooldown <= 0 && distToPlayer < 640) {
      if (tryAcquireAttackToken(world, e)) {
        const stage = world.room.floorNumber;
        e.attackState = 'windup';
        e.stageBurstStep = stage >= 2 ? 1 : 0;
        const isHeavy = stage >= 2 && canStartHeavyTelegraph(world, e);
        if (isHeavy) {
          armHeavyEnemyTelegraph(world, e, 'direct', 0.86);
        } else {
          clearHeavyEnemyFlags(e);
          e.telegraphDuration = Math.max(0.54, 0.68 - campPressure * 0.12);
          e.attackTimer = e.telegraphDuration;
        }
        e.telegraphAngle = computeLeadAimAngle(e.x, e.y, player, shotSpeed, stage >= 2 ? Math.max(0.45, campPressure) : campPressure);
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy });
      }
    }
  }
}
