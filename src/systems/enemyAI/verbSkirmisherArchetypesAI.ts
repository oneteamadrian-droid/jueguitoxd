/**
 * Modular AI handlers for the 3 Assassin / Suppressor / Disruptor High-Verb Archetypes:
 * - `phase_stalker` (Cazador): 0.55s phase-out with readable floor trail -> behind target T1->T2 melee combo
 * - `null_sentinel` (Supresor): expanding dash-throughable rings (0 HP dmg, drains MP, +25% trigger heat)
 * - `volatile_husk` (Disruptor): rushes player; proximity/death primes 0.75s T2 blast with real friendly fire
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { PLAYER_THREAT_HEX } from '../../data/visualPalette';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { findSafeArenaPosition } from '../../core/world/worldGeometry';
import { NEW_ARCHETYPE_PARAMS } from '../../data/enemyArchetypesNew';
import { FEEL } from '../../data/feel';
import { hitSquadAlly, hittableSquadAlly } from '../squadAllyWounds';
import { armUnifiedEnemyTelegraph, scheduleFairT2ImpactDelay } from '../telegraphSystem';
import { normalizeAngleDiff } from '../weapons/weaponBallistics';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import { randRange, releaseAttackToken, tryAcquireAttackToken } from './enemyAITactics';
import { computeZeroDeadtimeStrafeVelocity } from './reactiveEnemyBehaviors';
import { computeObstacleAwareSteerAngle, getRoomSolids, type SquadOrder } from './squadTacticsBrain';
import { detonateVolatileHuskBlast, tryParryEnemyStrike } from './verbCounterplayHooks';

function applySquash(e: EnemyEntity): void {
  const p = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  e.squashX = 1 + (FEEL.squash.enemyTelegraph.x - 1) * p;
  e.squashY = 1 - (1 - FEEL.squash.enemyTelegraph.y) * p;
}

/** 4. Cazador (`phase_stalker`): 0.55s phase-out leaving readable floor trail -> behind target T1->T2 melee combo. */
export function updatePhaseStalkerAI(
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
  const cfg = NEW_ARCHETYPE_PARAMS.phaseStalker;
  const vs = (e.verbState ??= { comboStep: 0 });
  if ((vs.exposedTimer ?? 0) > 0) {
    vs.exposedTimer = Math.max(0, (vs.exposedTimer ?? 0) - dt);
  }
  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.8;
    e.vy *= 0.8;
    vs.phasedTimer = 0;
    return;
  }

  if ((vs.phasedTimer ?? 0) > 0) {
    vs.phasedTimer = Math.max(0, (vs.phasedTimer ?? 0) - dt);
    e.vx = 0;
    e.vy = 0;
    if (vs.phasedTimer <= 0) {
      e.x = e.blinkTargetX;
      e.y = e.blinkTargetY;
      e.prevX = e.x;
      e.prevY = e.y;
      vs.phaseTrail = undefined;
      e.contactDamageGraceTimer = 0.25;
      e.telegraphAngle = Math.atan2(player.y - e.y, player.x - e.x);
      e.angle = e.telegraphAngle;
      vs.comboStep = 1;
      world.spawnParticles(e.x, e.y, '#38bdf8', 10, 180, [2, 3.8]);
      armUnifiedEnemyTelegraph(world, e, 'T1', cfg.slash1WindupSec);
    }
    return;
  }

  if (e.attackState === 'windup') {
    e.vx *= 0.78;
    e.vy *= 0.78;
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * chillMult;
    applySquash(e);
    if (e.attackTimer <= 0) {
      const isSecondT2 = vs.comboStep === 2;
      const slashDmg: 1 | 2 = isSecondT2 ? 2 : 1;
      world.spawnSlashEffect(e.x, e.y, e.telegraphAngle, cfg.slashRangePx, cfg.slashArcHalfRad * 2, isSecondT2 ? PLAYER_THREAT_HEX : '#f59e0b', true);
      if (isSecondT2) {
        vs.lastT2Attack = {
          kind: 'slash',
          angle: e.telegraphAngle,
          targetX: e.x + Math.cos(e.telegraphAngle) * 60,
          targetY: e.y + Math.sin(e.telegraphAngle) * 60,
          radius: cfg.slashRangePx,
        };
      }

      const inSlash = (body: { readonly x: number; readonly y: number; readonly radius: number }): boolean => {
        const d = Math.hypot(body.x - e.x, body.y - e.y);
        if (d > cfg.slashRangePx + body.radius) return false;
        const ang = Math.atan2(body.y - e.y, body.x - e.x);
        return d <= body.radius + e.radius + 14 || Math.abs(normalizeAngleDiff(ang, e.telegraphAngle)) <= cfg.slashArcHalfRad;
      };
      let parried = false;
      for (let pi = 0; pi < world.players.length; pi++) {
        const victim = world.players[pi];
        if (victim.hp <= 0 || !inSlash(victim)) continue;
        if (isSecondT2 && tryParryEnemyStrike(world, victim, e, 'phase_stalker_t2', e.x, e.y)) {
          parried = true;
          break;
        }
        world.withPlayer(victim, () => world.damagePlayer(slashDmg, isSecondT2 ? 'Tajo Pesado del Cazador' : 'Tajo del Cazador'));
      }
      if (parried) return;
      const ally = hittableSquadAlly(world);
      if (ally && inSlash(ally)) hitSquadAlly(world, { source: 'enemy', heavy: isSecondT2 });

      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'phase_stalker', x: e.x, y: e.y, variant: isSecondT2 ? 'slash_t2' : 'slash_t1' });
      if (!isSecondT2) {
        vs.comboStep = 2;
        e.telegraphAngle = Math.atan2(player.y - e.y, player.x - e.x);
        armUnifiedEnemyTelegraph(world, e, 'T2', cfg.slash2WindupSec);
      } else {
        vs.comboStep = 0;
        e.isHeavyTelegraph = false;
        e.telegraphTier = undefined;
        releaseAttackToken(world, e);
        e.attackState = 'recovery';
        e.attackTimer = 0.56;
      }
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.85;
    e.vy *= 0.85;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = randRange(world.rngs.ai, 1.5, 2.2) * eliteCadence * getAntiStaticCadenceMult(player);
    }
    return;
  }

  const solids = getRoomSolids(world);
  const goalX = order ? order.desiredX : player.x;
  const goalY = order ? order.desiredY : player.y;
  const moveAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, goalX, goalY, e.radius, order?.pillarSplitSide ?? 0);
  const spd = e.baseSpeed * chillMult;
  e.vx += (Math.cos(moveAng) * spd - e.vx) * Math.min(1, dt * 6.5);
  e.vy += (Math.sin(moveAng) * spd - e.vy) * Math.min(1, dt * 6.5);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0 && distToPlayer < 460) {
    if (tryAcquireAttackToken(world, e, 'cut_exit')) {
      const behindAng = player.aimAngle + Math.PI;
      const dest = findSafeArenaPosition(
        world.room,
        player.x + Math.cos(behindAng) * cfg.reappearOffsetPx,
        player.y + Math.sin(behindAng) * cfg.reappearOffsetPx,
        e.radius + 8,
        { x: e.x, y: e.y },
      );
      e.blinkTargetX = dest.x;
      e.blinkTargetY = dest.y;
      vs.phasedTimer = cfg.phaseDurationSec;
      vs.phaseTrail = [];
      for (let s = 0; s <= 4; s++) {
        const t = s / 4;
        vs.phaseTrail.push({ x: e.x + (dest.x - e.x) * t, y: e.y + (dest.y - e.y) * t });
      }
      world.spawnParticles(e.x, e.y, '#e11d48', 10, 165, [2, 3.8]);
      world.bus.emit('enemyTelegraph', { enemyId: e.id, archetype: 'phase_stalker', x: e.x, y: e.y, isHeavy: false, tier: 'T1' });
    }
  }
}

/** 5. Supresor (`null_sentinel`): emits expanding dash-throughable rings (0 HP dmg, drains MP, +25% trigger heat). */
export function updateNullSentinelAI(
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
  const cfg = NEW_ARCHETYPE_PARAMS.nullSentinel;
  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.8;
    e.vy *= 0.8;
    return;
  }

  if (e.attackState === 'windup') {
    e.vx *= 0.8;
    e.vy *= 0.8;
    e.attackTimer -= dt * chillMult;
    applySquash(e);
    if (e.attackTimer <= 0) {
      if (world.runtime.nullRings.length < 10) {
        world.runtime.nullRings.push({
          id: world.allocId(),
          enemyId: e.id,
          x: e.x,
          y: e.y,
          radius: e.radius + 6,
          maxRadius: cfg.ringMaxRadiusPx,
          speed: cfg.ringSpeedPxPerSec,
          thickness: cfg.ringThicknessPx,
          hitSlots: [],
        });
      }
      world.spawnParticles(e.x, e.y, '#22d3ee', 10, 175, [2, 4]);
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'null_sentinel', x: e.x, y: e.y, variant: 'null_ring' });
      releaseAttackToken(world, e);
      e.telegraphTier = undefined;
      e.attackState = 'recovery';
      e.attackTimer = 0.45;
    }
    return;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.86;
    e.vy *= 0.86;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = cfg.cooldownSec * eliteCadence;
    }
    return;
  }

  const desired = computeZeroDeadtimeStrafeVelocity(world, e, player, order, 200, 340, chillMult, 0.92);
  e.vx += (desired.x - e.vx) * Math.min(1, dt * 4.5);
  e.vy += (desired.y - e.vy) * Math.min(1, dt * 4.5);
  e.angle = angleToPlayer;

  if (!ambientOnly && world.roomElapsedTime > 0.6 && e.attackCooldown <= 0 && distToPlayer < 420) {
    if (tryAcquireAttackToken(world, e, 'deny_zone')) {
      e.telegraphAngle = angleToPlayer;
      armUnifiedEnemyTelegraph(world, e, 'T1', cfg.windupSec);
    }
  }
}

/** 6. Disruptor (`volatile_husk`): rushes player; proximity/death primes 0.75s T2 blast with real friendly fire. */
export function updateVolatileHuskAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
  _order?: SquadOrder,
): void {
  const cfg = NEW_ARCHETYPE_PARAMS.volatileHusk;
  const vs = (e.verbState ??= {});

  if ((vs.primedBlastTimer ?? 0) > 0) {
    const crawl = e.baseSpeed * 0.25 * chillMult;
    e.vx += (Math.cos(angleToPlayer) * crawl - e.vx) * Math.min(1, dt * 4);
    e.vy += (Math.sin(angleToPlayer) * crawl - e.vy) * Math.min(1, dt * 4);
    vs.primedBlastTimer = Math.max(0, (vs.primedBlastTimer ?? 0) - dt);
    if (vs.primedBlastTimer <= 0) {
      detonateVolatileHuskBlast(world, e);
    }
    return;
  }

  if ((e.stunTimer ?? 0) > 0) {
    e.vx *= 0.8;
    e.vy *= 0.8;
    return;
  }

  const solids = getRoomSolids(world);
  const moveAng = computeObstacleAwareSteerAngle(solids, e.x, e.y, player.x, player.y, e.radius, 0);
  const spd = e.baseSpeed * chillMult;
  e.vx += (Math.cos(moveAng) * spd - e.vx) * Math.min(1, dt * 6.5);
  e.vy += (Math.sin(moveAng) * spd - e.vy) * Math.min(1, dt * 6.5);
  e.angle = angleToPlayer;

  if (!ambientOnly && distToPlayer <= cfg.proximityTriggerPx) {
    primeVolatileHuskBlast(world, e);
  }
}

/** Primes a Volatile Husk's 0.75s T2 friendly-fire countdown (called on proximity OR lethal hit). */
export function primeVolatileHuskBlast(world: World, husk: EnemyEntity): boolean {
  const vs = (husk.verbState ??= {});
  if ((vs.primedBlastTimer ?? 0) > 0) return false;
  const cfg = NEW_ARCHETYPE_PARAMS.volatileHusk;
  const dur = scheduleFairT2ImpactDelay(world, cfg.blastWindupSec, husk.id);
  vs.primedBlastTimer = dur;
  vs.primedBlastMax = dur;
  vs.lockInFired = false;
  husk.telegraphTier = 'T2';
  husk.isHeavyTelegraph = true;
  husk.damageAmount = 2;
  husk.contactDamageGraceTimer = dur;
  world.spawnFloatingText(husk.x, husk.y - husk.radius - 16, '¡VOLÁTIL 0.75s!', '#d92638', 'warning', 1.05);
  world.bus.emit('enemyTelegraph', {
    enemyId: husk.id, archetype: 'volatile_husk', x: husk.x, y: husk.y, isHeavy: true, tier: 'T2', lockIn: false,
  });
  return true;
}
