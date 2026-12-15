/**
 * Modular AI handlers for Frontline / Support / Artillery High-Verb Archetypes:
 * 1. `aegis_lancer` (Baluarte): 140° frontal shield + T2 straight-line charge
 * 2. `rift_siphon` (Canalizador): backline T3 1.4s channel tethering up to 2 allies (haste + 30% DR)
 * 3. `cinder_mortar` (Artillero): predictive parabolic T2 shell leaving 3.5s burning embers (parryable back)
 * Re-exports `phase_stalker`, `null_sentinel`, and `volatile_husk` from `verbSkirmisherArchetypesAI.ts`.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { NEW_ARCHETYPE_PARAMS } from '../../data/enemyArchetypesNew';
import { FEEL } from '../../data/feel';
import { armUnifiedEnemyTelegraph, scheduleFairT2ImpactDelay } from '../telegraphSystem';
import { normalizeAngleDiff } from '../weapons/weaponBallistics';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import { randRange, releaseAttackToken, tryAcquireAttackToken } from './enemyAITactics';
import { computeZeroDeadtimeStrafeVelocity } from './reactiveEnemyBehaviors';
import { computeObstacleAwareSteerAngle, getRoomSolids, type SquadOrder } from './squadTacticsBrain';
import { tryParryEnemyStrike } from './verbCounterplayHooks';

export {
  primeVolatileHuskBlast,
  updateNullSentinelAI,
  updatePhaseStalkerAI,
  updateVolatileHuskAI,
} from './verbSkirmisherArchetypesAI';

function recordLastT2(
  e: EnemyEntity,
  kind: 'charge' | 'slash' | 'mortar' | 'radial',
  angle: number,
  targetX: number,
  targetY: number,
  radius: number,
): void {
  const vs = (e.verbState ??= {});
  vs.lastT2Attack = { kind, angle, targetX, targetY, radius };
}

function applySquash(e: EnemyEntity): void {
  const p = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * p;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * p;
}

/** 1. Baluarte (`aegis_lancer`): 140° frontal shield + T2 straight-line charge. */
export function updateAegisLancerAI(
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
  const cfg = NEW_ARCHETYPE_PARAMS.aegisLancer;
  const vs = (e.verbState ??= { shieldFacingAngle: angleToPlayer });
  if (vs.shieldFacingAngle === undefined) vs.shieldFacingAngle = angleToPlayer;
  if ((vs.shieldBrokenTimer ?? 0) > 0) {
    vs.shieldBrokenTimer = Math.max(0, (vs.shieldBrokenTimer ?? 0) - dt);
  }
  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.82;
    e.vy *= 0.82;
    return;
  }

  if (e.attackState === 'windup') {
    e.vx *= 0.78;
    e.vy *= 0.78;
    e.attackTimer -= dt * chillMult;
    applySquash(e);
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = cfg.chargeDurationSec;
      const spd = e.baseSpeed * cfg.chargeSpeedMult * chillMult;
      e.vx = Math.cos(e.telegraphAngle) * spd;
      e.vy = Math.sin(e.telegraphAngle) * spd;
      vs.shieldFacingAngle = e.telegraphAngle;
      e.angle = e.telegraphAngle;
      recordLastT2(e, 'charge', e.telegraphAngle, e.x + Math.cos(e.telegraphAngle) * 260, e.y + Math.sin(e.telegraphAngle) * 260, 48);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'aegis_lancer', x: e.x, y: e.y, variant: 'charge' });
    }
    return;
  }

  if (e.attackState === 'active') {
    e.attackTimer -= dt;
    for (let pi = 0; pi < world.players.length; pi++) {
      const victim = world.players[pi];
      if (victim.hp <= 0) continue;
      if (Math.hypot(victim.x - e.x, victim.y - e.y) <= victim.radius + e.radius + 26) {
        if (tryParryEnemyStrike(world, victim, e, 'aegis_charge', e.x, e.y)) return;
      }
    }
    if (e.attackTimer <= 0) {
      releaseAttackToken(world, e);
      e.isHeavyTelegraph = false;
      e.telegraphTier = undefined;
      e.damageAmount = 1;
      e.attackState = 'recovery';
      e.attackTimer = 0.52;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.5, 2.2) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  const diff = normalizeAngleDiff(angleToPlayer, vs.shieldFacingAngle);
  vs.shieldFacingAngle += Math.max(-cfg.turnRateRadPerSec * dt, Math.min(cfg.turnRateRadPerSec * dt, diff));
  e.angle = vs.shieldFacingAngle;

  const solids = getRoomSolids(world);
  const goalX = order ? order.desiredX : player.x;
  const goalY = order ? order.desiredY : player.y;
  const moveAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, goalX, goalY, e.radius, 0);
  const spd = e.baseSpeed * chillMult;
  e.vx += (Math.cos(moveAng) * spd - e.vx) * Math.min(1, dt * 5.2);
  e.vy += (Math.sin(moveAng) * spd - e.vy) * Math.min(1, dt * 5.2);

  if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0 && distToPlayer < 420) {
    if (tryAcquireAttackToken(world, e, 'protect')) {
      e.telegraphAngle = angleToPlayer;
      vs.shieldFacingAngle = angleToPlayer;
      armUnifiedEnemyTelegraph(world, e, 'T2', cfg.chargeWindupSec);
    }
  }
}

/** 2. Canalizador (`rift_siphon`): backline T3 1.4s channel tethering up to 2 allies with haste + 30% DR. */
export function updateRiftSiphonAI(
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
  const cfg = NEW_ARCHETYPE_PARAMS.riftSiphon;
  const vs = (e.verbState ??= { tetherTargetIds: [] });
  if (!vs.tetherTargetIds) vs.tetherTargetIds = [];

  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.8;
    e.vy *= 0.8;
    vs.tetherTargetIds.length = 0;
    vs.channelTimer = 0;
    return;
  }

  if (e.attackState === 'windup' && (vs.channelTimer ?? 0) > 0) {
    e.vx *= 0.78;
    e.vy *= 0.78;
    e.angle = angleToPlayer;
    vs.channelTimer = Math.max(0, (vs.channelTimer ?? 0) - dt * chillMult);
    e.attackTimer = vs.channelTimer;

    const liveIds: number[] = [];
    for (let i = 0; i < vs.tetherTargetIds.length; i++) {
      const ally = world.enemies.find((cand) => cand.id === vs.tetherTargetIds![i] && !cand.dying && cand.hp > 0);
      if (ally && Math.hypot(ally.x - e.x, ally.y - e.y) <= cfg.tetherRangePx + 60) {
        liveIds.push(ally.id);
        const avs = (ally.verbState ??= {});
        avs.siphonBuffTimer = Math.max(avs.siphonBuffTimer ?? 0, 0.35);
        avs.siphonSourceId = e.id;
      }
    }
    vs.tetherTargetIds = liveIds;

    if (vs.channelTimer <= 0) {
      for (let i = 0; i < vs.tetherTargetIds.length; i++) {
        const ally = world.enemies.find((cand) => cand.id === vs.tetherTargetIds![i] && !cand.dying);
        if (ally) {
          const avs = (ally.verbState ??= {});
          avs.siphonBuffTimer = 2.8;
          avs.siphonSourceId = e.id;
          world.spawnShockwave(ally.x, ally.y, ally.radius + 28, '#22d3ee', 0.28);
        }
      }
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'rift_siphon', x: e.x, y: e.y, variant: 'siphon_complete' });
      releaseAttackToken(world, e);
      e.telegraphTier = undefined;
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 310, 480, chillMult, 0.72);
    e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
    e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.8, 2.5) * eliteCadence;
    }
    return;
  }

  const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 310, 480, chillMult, 1.0);
  e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.8);
  e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.8);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 0.6 && e.attackCooldown <= 0) {
    const candidates: Array<{ id: number; d: number }> = [];
    for (let i = 0; i < world.enemies.length; i++) {
      const ally = world.enemies[i];
      if (ally.id === e.id || ally.dying || ally.hp <= 0 || ally.archetype === 'rift_siphon') continue;
      const d = Math.hypot(ally.x - e.x, ally.y - e.y);
      if (d <= cfg.tetherRangePx) candidates.push({ id: ally.id, d });
    }
    candidates.sort((a, b) => a.d - b.d);
    if (candidates.length > 0 && tryAcquireAttackToken(world, e, 'protect')) {
      vs.tetherTargetIds = candidates.slice(0, cfg.maxTethers).map((c) => c.id);
      for (let i = 0; i < vs.tetherTargetIds.length; i++) {
        const ally = world.enemies.find((cand) => cand.id === vs.tetherTargetIds![i]);
        if (ally) {
          const avs = (ally.verbState ??= {});
          avs.siphonBuffTimer = Math.max(avs.siphonBuffTimer ?? 0, 0.45);
          avs.siphonSourceId = e.id;
        }
      }
      armUnifiedEnemyTelegraph(world, e, 'T3', cfg.channelDurationSec);
    }
  }
}

/** 3. Artillero (`cinder_mortar`): low HP, fires predictive parabolic T2 shells leaving 3.5s burning embers (parryable). */
export function updateCinderMortarAI(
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
  const cfg = NEW_ARCHETYPE_PARAMS.cinderMortar;
  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.8;
    e.vy *= 0.8;
    return;
  }

  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    e.angle = angleToPlayer;
    e.attackTimer -= dt * chillMult;
    applySquash(e);
    if (e.attackTimer <= 0) {
      const wall = ARENA_CONFIG.wallThickness + 48;
      const leadSec = 0.42;
      const tx = Math.max(wall, Math.min(world.room.width - wall, player.x + player.vx * leadSec));
      const ty = Math.max(wall, Math.min(world.room.height - wall, player.y + player.vy * leadSec));
      const flightSec = scheduleFairT2ImpactDelay(world, cfg.windupSec, e.id);
      const mortarId = world.allocId();

      world.mortarTelegraphs.push({
        id: mortarId, x: tx, y: ty, radius: cfg.shellRadius,
        timer: flightSec, maxTimer: flightSec, damage: 2, color: '#d92638',
        spawnZoneKind: 'fire', emberDurationSec: cfg.emberDurationSec,
        isHeavyTelegraph: true, telegraphTier: 'T2', parryableShell: true, sourceEnemyId: e.id,
      });

      const shell = world.spawnProjectile({
        owner: 'enemy', kind: 'enemy', x: e.x, y: e.y,
        vx: (tx - e.x) / Math.max(0.2, flightSec), vy: (ty - e.y) / Math.max(0.2, flightSec),
        radius: 8.5, damage: 2, damageAmount: 2, isHeavyTelegraph: true,
        maxLife: flightSec + 0.05, pierceLeft: 0, color: '#ea580c',
      });
      shell.cinderShell = { targetX: tx, targetY: ty, radius: cfg.shellRadius, embersSec: cfg.emberDurationSec, mortarId };
      recordLastT2(e, 'mortar', angleToPlayer, tx, ty, cfg.shellRadius);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'cinder_mortar', x: e.x, y: e.y, variant: 'mortar_shell' });
      releaseAttackToken(world, e);
      e.isHeavyTelegraph = false;
      e.telegraphTier = undefined;
      e.attackState = 'recovery';
      e.attackTimer = 0.55;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.85;
    e.vy *= 0.85;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 2.1, 2.8) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 320, 520, chillMult, 0.9);
  e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
  e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 0.7 && e.attackCooldown <= 0 && distToPlayer < 720) {
    if (tryAcquireAttackToken(world, e, 'deny_zone')) {
      e.telegraphAngle = angleToPlayer;
      armUnifiedEnemyTelegraph(world, e, 'T1', 0.42);
    }
  }
}
