import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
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
  computePredictiveInterceptPoint,
  computeZeroDeadtimeStrafeVelocity,
  hasCleanShotLine,
} from './reactiveEnemyBehaviors';
import {
  computeObstacleAwareSteerAngle,
  getRoomSolids,
  type SquadOrder,
} from './squadTacticsBrain';
import { spawnCensorStage3FireCorridor } from './stageEscalation';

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
  order?: SquadOrder,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 305 * projSpeedMult, campPressure);
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const fan = e.isElite ? [-0.3, 0, 0.3] : [-0.18, 0.18];
      const spd = 305 * projSpeedMult;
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
      // Stage 3+: fire corridor; Stage 1-2: ember patch on pressured/elite targets
      spawnCensorStage3FireCorridor(world, e, player, Math.max(0.4, campPressure));
      e.squashX = FEEL.squash.enemyFire.x;
      e.squashY = FEEL.squash.enemyFire.y;
      world.spawnParticles(e.x, e.y, '#c9973e', 10, 175, [2, 4.2]);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'censor', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.36;
    }
  } else if (e.attackState === 'recovery') {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 220, 380, chillMult, 0.72);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.6, 2.35) * eliteCadence * getAntiStaticCadenceMult(player);
    }
  } else {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 215, 385, chillMult, 1.0);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 5);
    e.angle = angleToPlayer;

    const cleanLOS = hasCleanShotLine(world, e, player, order);
    if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0 && distToPlayer < 560 && cleanLOS) {
      if (tryAcquireAttackToken(world, e, 'deny_zone')) {
        e.attackState = 'windup';
        e.telegraphDuration = 0.46;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 305 * projSpeedMult, campPressure);
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'censor', x: e.x, y: e.y });
      }
    }
  }
}

/**
 * Lancero de Hierro (`lancer`):
 * Aggressive exit-cutter and angular flanker with predictive interception & crisp shock-lance thrusts.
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
  order?: SquadOrder,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);
  const solids = getRoomSolids(world);

  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    if (e.attackTimer > e.telegraphDuration * 0.3) {
      e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 520 * projSpeedMult, campPressure);
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = 0.28;
      const lungeSpeed = e.baseSpeed * 3.15 * chillMult;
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
      if ((e.stageBurstStep ?? 0) > 0 && hasCleanShotLine(world, e, player, order)) {
        // Stage 2+: double angular thrust — chain a 2nd angled lunge after a crisp windup
        e.stageBurstStep = 0;
        e.vx *= 0.25;
        e.vy *= 0.25;
        e.attackState = 'windup';
        e.telegraphDuration = 0.3;
        e.attackTimer = 0.3;
        const side = e.id % 2 === 0 ? 0.26 : -0.26;
        e.telegraphAngle = angleToPlayer + side;
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'lancer', x: e.x, y: e.y });
      } else {
        e.stageBurstStep = 0;
        releaseAttackToken(world, e);
        e.attackState = 'recovery';
        e.attackTimer = 0.34;
      }
    }
  } else if (e.attackState === 'recovery') {
    e.vx *= 0.88;
    e.vy *= 0.88;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.3, 1.95) * eliteCadence * getAntiStaticCadenceMult(player);
    }
  } else {
    const goal = order
      ? { x: order.desiredX, y: order.desiredY }
      : computePredictiveInterceptPoint(e.x, e.y, e.baseSpeed * 1.15, player, 0.55);
    const steerAng = computeObstacleAwareSteerAngle(
      solids,
      e.x,
      e.y,
      goal.x,
      goal.y,
      e.radius,
      order?.pillarSplitSide ?? 0,
    );
    const speed = e.baseSpeed * (1 + campPressure * 0.24) * chillMult;
    e.vx += (Math.cos(steerAng) * speed - e.vx) * Math.min(1, dt * 6.5);
    e.vy += (Math.sin(steerAng) * speed - e.vy) * Math.min(1, dt * 6.5);
    e.angle = angleToPlayer;

    const cleanLOS = hasCleanShotLine(world, e, player, order);
    if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0 && distToPlayer < 450 && cleanLOS) {
      if (tryAcquireAttackToken(world, e, order?.task ?? 'cut_exit')) {
        e.attackState = 'windup';
        e.stageBurstStep = world.room.floorNumber >= 2 ? 1 : 0;
        e.telegraphDuration = 0.44;
        e.attackTimer = e.telegraphDuration;
        e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 520 * projSpeedMult, campPressure);
        world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'lancer', x: e.x, y: e.y });
      }
    }
  }
}
