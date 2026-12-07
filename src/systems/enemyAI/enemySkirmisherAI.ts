import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getVfxRng } from '../../core/world/worldVfx';
import { ANTI_CAMPING_BALANCE, getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { FEEL } from '../../data/feel';
import type { PointerState } from '../../engine/InputManager';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import {
  getPlayerCampingPressure,
  randRange,
  releaseAttackToken,
  triggerEnemyFeint,
  tryAcquireAttackToken,
} from './enemyAITactics';
import {
  computeAdaptiveLeadAngle,
  computePredictiveInterceptPoint,
  hasCleanShotLine,
  tryReactiveEvasiveManeuver,
} from './reactiveEnemyBehaviors';
import {
  computeObstacleAwareSteerAngle,
  getRoomSolids,
  type SquadOrder,
} from './squadTacticsBrain';
import {
  armHeavyEnemyTelegraph,
  canStartHeavyTelegraph,
  clearHeavyEnemyFlags,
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
  order?: SquadOrder,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);
  const solids = getRoomSolids(world);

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
  let counterTriggered = false;
  if (enraged) {
    e.evadeCooldown = 99;
    e.angVel *= Math.max(0, 1 - dt * 8);
    const chaseAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, player.x, player.y, e.radius, 0);
    const diff = Math.atan2(Math.sin(chaseAng - e.angle), Math.cos(chaseAng - e.angle));
    e.angle += diff * Math.min(1, dt * 8.5);
    e.speed = Math.max(e.speed, e.baseSpeed * 1.24);
  } else {
    e.maneuverTimer -= dt * chillMult;
    if (!ambientOnly && e.evadeCooldown <= 0) {
      const dodge = tryReactiveEvasiveManeuver(world, e, player, chillMult, 'sidestep');
      if (dodge?.dodged) {
        counterTriggered = true;
      } else if (pointer.inside && Math.hypot(pointer.worldX - e.x, pointer.worldY - e.y) < 110 && world.rng.chance(0.06)) {
        triggerEnemyFeint(world, e, pointer, 'evade');
      }
    }
    if (!counterTriggered && e.maneuverTimer <= 0) {
      triggerEnemyFeint(world, e, pointer, 'random');
    }

    e.angVel += randRange(world.rng, -9, 9) * dt;
    e.angVel = Math.max(-5.8, Math.min(5.8, e.angVel));
    e.angle += e.angVel * dt * chillMult;

    if (!ambientOnly && order) {
      const goalAng = computeObstacleAwareSteerAngle(
        solids,
        e.x,
        e.y,
        order.desiredX,
        order.desiredY,
        e.radius,
        order.pillarSplitSide,
      );
      const diff = Math.atan2(Math.sin(goalAng - e.angle), Math.cos(goalAng - e.angle));
      e.angle += diff * dt * (3.6 + campPressure * 2.2);
    } else if (!ambientOnly && distToPlayer > 380) {
      const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
      e.angle += diff * dt * 2.8;
    }
  }

  const flankSpeedMult = (enraged ? 1.24 : 1.04) * (1 + campPressure * ANTI_CAMPING_BALANCE.flankSpeedBoost);
  if (!counterTriggered) {
    const desiredVx = Math.cos(e.angle) * e.speed * flankSpeedMult * chillMult;
    const desiredVy = Math.sin(e.angle) * e.speed * flankSpeedMult * chillMult;
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 8);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 8);
  }

  const engageDist = enraged ? 640 : 490;
  const cleanLOS = hasCleanShotLine(world, e, player, order);
  const readyToFire = (counterTriggered && e.attackCooldown <= 0.45) || e.attackCooldown <= 0;
  if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackState === 'idle' && readyToFire && cleanLOS) {
    if (distToPlayer < engageDist && tryAcquireAttackToken(world, e, order?.task ?? 'flank')) {
      e.attackState = 'windup';
      e.telegraphDuration = enraged ? 0.3 : counterTriggered ? 0.32 : 0.38;
      e.attackTimer = e.telegraphDuration;
      e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 360 * projSpeedMult, campPressure);
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y });
    }
  } else if (e.attackState === 'windup') {
    e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 360 * projSpeedMult, campPressure);
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const spreads = e.isElite
        ? FEINTER_ELITE_SPREADS
        : world.room.floorNumber >= 2
          ? FEINTER_STAGE2_SPREADS
          : SINGLE_SPREAD;
      const spd = 360 * projSpeedMult;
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
      e.attackCooldown = randRange(world.rng, 1.55, 2.35) * eliteCadence * getAntiStaticCadenceMult(player) * (enraged ? 0.7 : 1);
    }
  }
}

/**
 * Zig-Zag Dasher: rapid alternating diagonal bursts with reactive dodging & angled counter-shots from Room 1.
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
  order?: SquadOrder,
): void {
  const campPressure = getPlayerCampingPressure(player);
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const solids = getRoomSolids(world);

  // Reactive sidestep + angled counter-shard from Stage 1 Room 1 (CD >= 1.7s)
  if (!ambientOnly && e.evadeCooldown <= 0) {
    const dodge = tryReactiveEvasiveManeuver(world, e, player, chillMult, 'sidestep');
    if (dodge?.dodged) {
      e.maneuverTimer = 0.28;
      if (e.attackCooldown <= 0 && distToPlayer < 460 && hasCleanShotLine(world, e, player, order)) {
        const spd = 400 * projSpeedMult;
        const aim = computeAdaptiveLeadAngle(e.x, e.y, player, spd, campPressure);
        world.spawnProjectile({
          owner: 'enemy',
          x: e.x + Math.cos(aim) * (e.radius + 6),
          y: e.y + Math.sin(aim) * (e.radius + 6),
          vx: Math.cos(aim) * spd,
          vy: Math.sin(aim) * spd,
          radius: 5.5,
          damage: 1,
          maxLife: 1.7,
          pierceLeft: 0,
          color: '#34d399',
        });
        world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'zigzag', x: e.x, y: e.y });
        e.attackCooldown = 1.65 * getAntiStaticCadenceMult(player);
      }
      return;
    }
  }

  e.maneuverTimer -= dt * chillMult * (1 + campPressure * 0.28);
  if (e.maneuverTimer <= 0) {
    e.zigzagSign *= -1;
    e.maneuverTimer = randRange(world.rng, 0.3, 0.48);
    e.feintFlash = 0.85;
    e.reflexWindowTimer = 0.42;
    e.feintTimestampMs = world.roomElapsedTime * 1000;

    let baseSteer = angleToPlayer;
    if (!ambientOnly) {
      const targetPt = order
        ? { x: order.desiredX, y: order.desiredY }
        : computePredictiveInterceptPoint(e.x, e.y, e.baseSpeed * 1.4, player, 0.55);
      baseSteer = computeObstacleAwareSteerAngle(
        solids,
        e.x,
        e.y,
        targetPt.x,
        targetPt.y,
        e.radius,
        order?.pillarSplitSide ?? 0,
      );
    }
    const flankArc = distToPlayer > 165 ? 0.68 + campPressure * 0.28 : 0.36 + campPressure * 0.22;
    const targetAngle = ambientOnly
      ? e.angle + e.zigzagSign * 1.15
      : baseSteer + e.zigzagSign * flankArc;
    e.angle = targetAngle;
    const flankBoost = 1 + campPressure * ANTI_CAMPING_BALANCE.flankSpeedBoost;
    const burst = e.baseSpeed * (e.isElite ? 1.75 : 1.56) * flankBoost * chillMult;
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

  // Elite Zig-Zag fires a quick flanking shard mid-dash when LOS is clean
  if (!ambientOnly && e.isElite && world.roomElapsedTime > 0.8 && e.attackCooldown <= 0 && distToPlayer < 430 && hasCleanShotLine(world, e, player, order)) {
    const spd = 400 * projSpeedMult;
    const aim = computeAdaptiveLeadAngle(e.x, e.y, player, spd, campPressure);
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
    e.attackCooldown = 1.65 * (1 - (1 - ANTI_CAMPING_BALANCE.cadenceTightenMult) * campPressure);
  }
}

export function updateSwarmerAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  order?: SquadOrder,
): void {
  const solids = getRoomSolids(world);
  const intercept = order && (order.pillarSplitSide !== 0 || order.cutExitActive)
    ? { x: order.desiredX, y: order.desiredY }
    : computePredictiveInterceptPoint(e.x, e.y, e.baseSpeed, player, 0.58);
  const steerAng = computeObstacleAwareSteerAngle(
    solids,
    e.x,
    e.y,
    intercept.x,
    intercept.y,
    e.radius,
    order?.pillarSplitSide ?? 0,
  );
  const flankOffset = distToPlayer > 145 ? Math.sin(world.roomElapsedTime * 3.2 + e.id) * 0.28 : 0;
  const moveAngle = steerAng + flankOffset;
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
  const canLeap = hasCleanShotLine(world, e, player, order) && trySwarmerStage2Leap(world, e, distToPlayer, angleToPlayer, chillMult, player);
  if (!canLeap) {
    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 7);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 7);
  }
  e.angle = Math.atan2(e.vy, e.vx);
}

export function updateBulwarkAI(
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
  const solids = getRoomSolids(world);
  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.attackTimer > e.telegraphDuration * 0.36) {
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
      e.attackTimer = 0.42;
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.5, 2.3) * eliteCadence;
    }
  } else {
    const goalX = order && order.task === 'protect' ? order.desiredX : player.x;
    const goalY = order && order.task === 'protect' ? order.desiredY : player.y;
    const goalDist = Math.hypot(goalX - e.x, goalY - e.y);
    const steerAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, goalX, goalY, e.radius, order?.pillarSplitSide ?? 0);
    const moveSpd = goalDist > 22 ? e.baseSpeed * chillMult : 0;
    e.vx += (Math.cos(steerAng) * moveSpd - e.vx) * Math.min(1, dt * 5);
    e.vy += (Math.sin(steerAng) * moveSpd - e.vy) * Math.min(1, dt * 5);
    e.angle = angleToPlayer;

    const cleanLOS = hasCleanShotLine(world, e, player, order);
    if (!ambientOnly && world.roomElapsedTime > 0.8 && e.attackCooldown <= 0 && distToPlayer < 430 && cleanLOS) {
      if (tryAcquireAttackToken(world, e, order?.task ?? 'protect')) {
        e.attackState = 'windup';
        e.telegraphAngle = angleToPlayer;
        const isHeavy = canStartHeavyTelegraph(world, e);
        if (isHeavy) {
          armHeavyEnemyTelegraph(world, e, 'direct', 0.66);
        } else {
          clearHeavyEnemyFlags(e);
          e.telegraphDuration = 0.5;
          e.attackTimer = e.telegraphDuration;
        }
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy });
      }
    }
  }
}
