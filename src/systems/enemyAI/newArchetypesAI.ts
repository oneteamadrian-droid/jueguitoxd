/**
 * AI Policies for 3 New Hostile Mid/Late-Game Enemy Archetypes:
 * - aegis_warden (Anchor/Support, Stage 2+): Directional frontal phalanx shield + telegraphed seismic slam.
 * - rift_weaver (Disruptor/Control, Stage 2+): Paired void-rift anchor firing lane-cutting laser corridors.
 * - harrier (Hunter/Skirmisher, Stage 3+): Curved orbital dive interceptor punishing straight-line retreats.
 * Pure headless simulation (SeededRng only, zero DOM).
 */
import { ARENA_CONFIG } from '../../core/config';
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
  HEAVY_TELEGRAPH_FLOORS,
  HEAVY_TELEGRAPH_PALETTE,
} from './stageEscalation';

function applyWindupSquash(e: EnemyEntity): void {
  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * progress;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * progress;
}

/**
 * Guardián Égida (`aegis_warden`):
 * Projects a frontal kinetic barrier while advancing (vulnerable to flanks, melee, [Q]/[C]).
 * Protects nearby artillery allies and triggers a telegraphed ground shockwave slam when closed on.
 */
export function updateAegisWardenAI(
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
    e.vx *= 0.78;
    e.vy *= 0.78;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const heavy = e.isHeavyTelegraph;
      const slamRadius = heavy ? 132 : 112;
      const slamDmg: 1 | 2 = heavy ? 2 : 1;
      world.spawnShockwave(e.x, e.y, slamRadius, heavy ? HEAVY_TELEGRAPH_PALETTE.crimson : '#0ea5e9', 0.34);
      world.spawnParticles(e.x, e.y, heavy ? HEAVY_TELEGRAPH_PALETTE.gold : '#38bdf8', 14, 210, [2.2, 4.8]);
      for (const victim of world.playersInCircle(e.x, e.y, slamRadius)) {
        world.withPlayer(victim, () => world.damagePlayer(slamDmg, 'Golpe Sísmico del Guardián'));
      }
      const spokes = heavy ? 8 : 6;
      const spd = 280 * projSpeedMult;
      for (let k = 0; k < spokes; k++) {
        const a = e.telegraphAngle + (k * Math.PI * 2) / spokes;
        world.spawnProjectile({
          owner: 'enemy',
          kind: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          radius: 6,
          damage: 1,
          damageAmount: 1,
          maxLife: 1.5,
          pierceLeft: 0,
          color: '#38bdf8',
        });
      }
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'aegis_warden', x: e.x, y: e.y, variant: 'slam' });
      clearHeavyEnemyFlags(e);
      releaseAttackToken(world, e);
      e.reflexWindowTimer = Math.max(e.reflexWindowTimer, 0.7);
      e.feintTimestampMs = world.roomElapsedTime * 1000;
      e.attackState = 'recovery';
      e.attackTimer = 0.48;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.86;
    e.vy *= 0.86;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.75, 2.45) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  // Slow rotation toward player so active flanking reliably beats the frontal shield
  const diff = Math.atan2(Math.sin(angleToPlayer - e.angle), Math.cos(angleToPlayer - e.angle));
  e.angle += Math.max(-1.8 * dt, Math.min(1.8 * dt, diff));

  // Prioritize SquadBrain interposition between player and artillery; fallback to direct screen
  let targetX = order ? order.desiredX : player.x;
  let targetY = order ? order.desiredY : player.y;
  if (!order) {
    for (let i = 0; i < world.enemies.length; i++) {
      const ally = world.enemies[i];
      if (ally.dying || ally.id === e.id) continue;
      if (ally.archetype === 'sniper' || ally.archetype === 'mortar' || ally.archetype === 'rift_weaver') {
        const toPlayerAng = Math.atan2(player.y - ally.y, player.x - ally.x);
        targetX = ally.x + Math.cos(toPlayerAng) * 96;
        targetY = ally.y + Math.sin(toPlayerAng) * 96;
        break;
      }
    }
  }
  const moveAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, targetX, targetY, e.radius, 0);
  const moveDist = Math.hypot(targetX - e.x, targetY - e.y);
  const speed = moveDist > 20 ? e.baseSpeed * chillMult : 0;
  e.vx += (Math.cos(moveAng) * speed - e.vx) * Math.min(1, dt * 5);
  e.vy += (Math.sin(moveAng) * speed - e.vy) * Math.min(1, dt * 5);

  if (!ambientOnly && world.roomElapsedTime > 0.75 && e.attackCooldown <= 0 && (distToPlayer < 255 || campPressure > 0.5)) {
    if (tryAcquireAttackToken(world, e, 'protect')) {
      e.attackState = 'windup';
      e.telegraphAngle = angleToPlayer;
      const isHeavy = (world.room.floorNumber >= 3 || e.isElite) && canStartHeavyTelegraph(world, e);
      if (isHeavy) {
        armHeavyEnemyTelegraph(world, e, 'direct', 0.66);
      } else {
        clearHeavyEnemyFlags(e);
        e.telegraphDuration = 0.54;
        e.attackTimer = e.telegraphDuration;
      }
      world.bus.emit('enemyTelegraph', {
        enemyId: e.id,
        archetype: 'aegis_warden',
        x: e.x,
        y: e.y,
        isHeavy,
      });
    }
  }
}

/**
 * Tejedor de Grietas (`rift_weaver`):
 * Anchors a void tether point across the player's corridor and fires a telegraphed 1.02s slicing laser line,
 * dividing the arena into tactical lanes and flushing cover-huggers.
 */
export function updateRiftWeaverAI(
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
  const campPressure = getPlayerCampingPressure(player);

  if (e.attackState === 'windup') {
    e.vx *= 0.82;
    e.vy *= 0.82;
    e.angle = angleToPlayer;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      const wall = ARENA_CONFIG.wallThickness + 28;
      const clampX = (v: number): number => Math.max(wall, Math.min(world.room.width - wall, v));
      const clampY = (v: number): number => Math.max(wall, Math.min(world.room.height - wall, v));
      const perp = e.telegraphAngle + Math.PI * 0.5;
      const span = e.isElite ? 260 : 210;
      const cx = e.riftNodeX ?? player.x;
      const cy = e.riftNodeY ?? player.y;

      if (world.bossBeams.length < 12) {
        world.bossBeams.push({
          id: world.allocId(),
          x1: clampX(cx - Math.cos(perp) * span),
          y1: clampY(cy - Math.sin(perp) * span),
          x2: clampX(cx + Math.cos(perp) * span),
          y2: clampY(cy + Math.sin(perp) * span),
          width: 22,
          timer: HEAVY_TELEGRAPH_FLOORS.aoeImpactSec,
          maxTimer: HEAVY_TELEGRAPH_FLOORS.aoeImpactSec,
          damage: 1,
          color: '#a855f7',
          label: 'Grieta Cortante',
          spawnZoneKind: world.room.floorNumber >= 3 ? 'fire' : undefined,
        });
      }
      if (e.isElite && world.bossBeams.length < 12) {
        world.bossBeams.push({
          id: world.allocId(),
          x1: clampX(cx - Math.cos(e.telegraphAngle) * 180),
          y1: clampY(cy - Math.sin(e.telegraphAngle) * 180),
          x2: clampX(cx + Math.cos(e.telegraphAngle) * 180),
          y2: clampY(cy + Math.sin(e.telegraphAngle) * 180),
          width: 20,
          timer: HEAVY_TELEGRAPH_FLOORS.aoeImpactSec + 0.16,
          maxTimer: HEAVY_TELEGRAPH_FLOORS.aoeImpactSec + 0.16,
          damage: 1,
          color: '#f43f5e',
          label: 'Cruce de Grieta',
        });
      }
      world.spawnParticles(cx, cy, '#a855f7', 12, 180, [2, 4]);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'rift_weaver', x: e.x, y: e.y });
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.38;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 260, 440, chillMult, 0.72);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.85, 2.65) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 260, 440, chillMult, 1.0);
  e.vx += (desired.x - e.vx) * Math.min(1, dt * 5);
  e.vy += (desired.y - e.vy) * Math.min(1, dt * 5);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 0.75 && e.attackCooldown <= 0 && distToPlayer < 640) {
    if (tryAcquireAttackToken(world, e, 'deny_zone')) {
      e.attackState = 'windup';
      e.telegraphDuration = 0.44;
      e.attackTimer = e.telegraphDuration;
      e.telegraphAngle = angleToPlayer;
      const lead = 0.32 + campPressure * 0.2;
      e.riftNodeX = player.x + player.vx * lead;
      e.riftNodeY = player.y + player.vy * lead;
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'rift_weaver', x: e.x, y: e.y });
    }
  }
}

/**
 * Hostigador Orbital (`harrier`):
 * High-speed interceptor that curves aggressively across straight-line retreats and sustained ranged fire,
 * diving tangentially while firing twin criss-cross pincer darts.
 */
export function updateHarrierAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  _angleToPlayer: number,
  chillMult: number,
  eliteCadence: number,
  order?: SquadOrder,
): void {
  const projSpeedMult = getStageEnemyProjSpeedMultiplier(world.room.floorNumber);
  const campPressure = getPlayerCampingPressure(player);
  const solids = getRoomSolids(world);

  if (e.attackState === 'windup') {
    e.vx *= 0.85;
    e.vy *= 0.85;
    if (e.attackTimer > e.telegraphDuration * 0.3) {
      e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 460 * projSpeedMult, campPressure);
    }
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applyWindupSquash(e);
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = 0.32;
      const diveAng = e.telegraphAngle + (e.zigzagSign > 0 ? 0.32 : -0.32);
      const diveSpeed = e.baseSpeed * 2.28 * chillMult;
      e.vx = Math.cos(diveAng) * diveSpeed;
      e.vy = Math.sin(diveAng) * diveSpeed;
      e.squashX = FEEL.squash.enemyLunge.x;
      e.squashY = FEEL.squash.enemyLunge.y;
      const dartSpd = 435 * projSpeedMult;
      const spreads = e.isElite ? [-0.26, 0, 0.26] : [-0.2, 0.2];
      for (let i = 0; i < spreads.length; i++) {
        const a = e.telegraphAngle + spreads[i];
        world.spawnProjectile({
          owner: 'enemy',
          kind: 'enemy',
          x: e.x + Math.cos(a) * (e.radius + 6),
          y: e.y + Math.sin(a) * (e.radius + 6),
          vx: Math.cos(a) * dartSpd,
          vy: Math.sin(a) * dartSpd,
          radius: 5.5,
          damage: 1,
          damageAmount: 1,
          maxLife: 1.8,
          pierceLeft: 0,
          color: '#f43f5e',
        });
      }
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'harrier', x: e.x, y: e.y });
    }
    return;
  }

  if (e.attackState === 'active') {
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.zigzagSign *= -1;
      releaseAttackToken(world, e);
      e.attackState = 'recovery';
      e.attackTimer = 0.28;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.9;
    e.vy *= 0.9;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rng, 1.15, 1.8) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  if (!ambientOnly && e.evadeCooldown <= 0) {
    tryReactiveEvasiveManeuver(world, e, player, chillMult, 'sidestep');
  }

  // Cut escape lanes & orbit aggressively around obstacles
  const sustainedBoost = (player.sustainedFireSec ?? 0) > 0.65 ? 1.2 : 1.04;
  const goal = order
    ? { x: order.desiredX, y: order.desiredY }
    : computePredictiveInterceptPoint(e.x, e.y, e.baseSpeed * 1.25, player, 0.6);
  const moveAng = computeObstacleAwareSteerAngle(
    solids,
    e.x,
    e.y,
    goal.x,
    goal.y,
    e.radius,
    order?.pillarSplitSide ?? 0,
  );
  const spd = e.baseSpeed * sustainedBoost * (1 + campPressure * 0.24) * chillMult;
  e.vx += (Math.cos(moveAng) * spd - e.vx) * Math.min(1, dt * 7.5);
  e.vy += (Math.sin(moveAng) * spd - e.vy) * Math.min(1, dt * 7.5);
  e.angle = Math.atan2(e.vy, e.vx);

  const cleanLOS = hasCleanShotLine(world, e, player, order);
  if (!ambientOnly && world.roomElapsedTime > 0.6 && e.attackCooldown <= 0 && distToPlayer < 490 && cleanLOS) {
    if (tryAcquireAttackToken(world, e, order?.task ?? 'cut_exit')) {
      e.attackState = 'windup';
      e.telegraphDuration = 0.4;
      e.attackTimer = e.telegraphDuration;
      e.telegraphAngle = computeAdaptiveLeadAngle(e.x, e.y, player, 460 * projSpeedMult, campPressure);
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'harrier', x: e.x, y: e.y });
    }
  }
}
