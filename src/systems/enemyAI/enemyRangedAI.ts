import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import {
  getPlayerCampingPressure,
  randRange,
  releaseAttackToken,
  tryAcquireAttackToken,
} from './enemyAITactics';
import {
  computeAdaptiveLeadAngle,
  computeZeroDeadtimeStrafeVelocity,
  hasCleanShotLine,
  tryReactiveEvasiveManeuver,
} from './reactiveEnemyBehaviors';
import type { SquadOrder } from './squadTacticsBrain';
import { dispatchRelentlessEnemyPattern, shouldFlushPlayerCover } from './relentlessHuntPatterns';
import {
  armHeavyEnemyTelegraph,
  canStartHeavyTelegraph,
  clearHeavyEnemyFlags,
  HEAVY_TELEGRAPH_PALETTE,
  spawnBlinkerStage3OriginDecoy,
  spawnMortarStageVolley,
} from './stageEscalation';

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
  order?: SquadOrder,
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

      const spd = 390 * projSpeedMult;
      const postAngle = computeAdaptiveLeadAngle(e.x, e.y, player, spd, campPressure);
      const cleanLOS = hasCleanShotLine(world, e, player, order);
      dispatchRelentlessEnemyPattern(world, e, player, postAngle, projSpeedMult, cleanLOS, Math.floor(world.roomElapsedTime * 2));
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'blinker', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.28;
    }
  } else if (e.attackState === 'recovery') {
    const strafe = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 185, 290, chillMult, 0.72);
    e.vx += (strafe.x - e.vx) * Math.min(1, dt * 5);
    e.vy += (strafe.y - e.vy) * Math.min(1, dt * 5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.15, 1.75) * eliteCadence * getAntiStaticCadenceMult(player);
    }
  } else {
    if (!ambientOnly) {
      tryReactiveEvasiveManeuver(world, e, player, chillMult, 'blink');
    }
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 220, 350, chillMult, 1.0);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 6);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 6);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0) {
      if (tryAcquireAttackToken(world, e, order?.task ?? 'cut_exit')) {
        const flankAngle = order
          ? order.pincerAngle
          : angleToPlayer + (world.rngs.ai.chance(0.5) ? 1 : -1) * randRange(world.rngs.ai, 0.9, 1.8);
        const dist = randRange(world.rngs.ai, 185, 275);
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
        e.telegraphDuration = 0.48;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = Math.atan2(e.blinkTargetY - e.y, e.blinkTargetX - e.x);
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
      }
    }
  }
}

/**
 * Artillery Bomber: shelters behind obstacles while reloading, peeks out, and lobs zone-denying strikes.
 */
export function updateMortarAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  _distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
  order?: SquadOrder,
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
      e.attackTimer = 0.36;
    }
  } else if (e.attackState === 'recovery') {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 320, 510, chillMult, 0.72);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.85, 2.65) * eliteCadence * getAntiStaticCadenceMult(player);
    }
  } else {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 310, 510, chillMult, 1.0);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 5);
    e.angle = angleToPlayer;

    if (!ambientOnly && world.roomElapsedTime > 0.8 && e.attackCooldown <= 0) {
      if (tryAcquireAttackToken(world, e, 'deny_zone')) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.42;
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
  order?: SquadOrder,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);
  const shotSpeed = 580 * projSpeedMult;

  if (e.attackState === 'windup') {
    e.vx *= 0.85;
    e.vy *= 0.85;
    if (e.attackTimer > e.telegraphDuration * 0.28) {
      e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, shotSpeed, campPressure);
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const heavyShot = e.isHeavyTelegraph;
      const cleanLOS = hasCleanShotLine(world, e, player, order);
      dispatchRelentlessEnemyPattern(world, e, player, e.telegraphAngle, projSpeedMult, cleanLOS, Math.floor(world.roomElapsedTime * 2));
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, heavyShot ? HEAVY_TELEGRAPH_PALETTE.gold : '#f59e0b', 8, 170);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'sniper', x: e.x, y: e.y });
      clearHeavyEnemyFlags(e);

      // Stage 2+: telegraphed double burst (follow-up shot 0.28s after primary shot)
      if ((e.stageBurstStep ?? 0) > 0 && (cleanLOS || shouldFlushPlayerCover(player, cleanLOS))) {
        e.stageBurstStep = 0;
        e.attackState = 'windup';
        e.telegraphDuration = 0.28;
        e.attackTimer = 0.28;
        e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, shotSpeed, Math.max(0.45, campPressure));
      } else {
        e.stageBurstStep = 0;
        releaseAttackToken(world, e);
        e.attackState = 'recovery';
        e.attackTimer = 0.28;
      }
    }
  } else if (e.attackState === 'recovery') {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 210, 340, chillMult, 0.88);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.0, 1.55) * eliteCadence * getAntiStaticCadenceMult(player);
    }
  } else {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 210, 340, chillMult, 1.05);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 5.5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 5.5);
    e.angle = angleToPlayer;

    const cleanLOS = hasCleanShotLine(world, e, player, order);
    const canFlushBank = !cleanLOS && shouldFlushPlayerCover(player, cleanLOS);
    if (!ambientOnly && world.roomElapsedTime > 0.55 && e.attackCooldown <= 0 && distToPlayer < 720 && (cleanLOS || canFlushBank)) {
      if (tryAcquireAttackToken(world, e, canFlushBank ? 'flush_cover' : (order?.task ?? 'press_hunt'))) {
        const stage = world.room.floorNumber;
        e.attackState = 'windup';
        e.stageBurstStep = stage >= 2 ? 1 : 0;
        const isHeavy = stage >= 2 && canStartHeavyTelegraph(world, e);
        if (isHeavy) {
          armHeavyEnemyTelegraph(world, e, 'direct', 0.66);
        } else {
          clearHeavyEnemyFlags(e);
          e.telegraphDuration = Math.max(0.44, 0.54 - campPressure * 0.08);
          e.attackTimer = e.telegraphDuration;
        }
        e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, shotSpeed, Math.max(0.4, campPressure));
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy });
      }
    }
  }
}
