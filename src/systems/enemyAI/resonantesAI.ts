/**
 * AI of the Resonantes:
 * 1. `resonante_repetidor`: closes to 150-210px, whispers a phrase and channels a 1.6s T3 sonic blast (125px, 1 HP).
 *    28 damage during the channel breaks it through the shared T3 interrupt path and leaves it exposed for 1.8s.
 * 2. `resonante_portavoz`: lures with an ally's voice until a player comes within 135px or hurts it, then reveals
 *    itself and lunges 190px (T1, 0.50s, 1 HP by body contact). It may lure again after 8.5s, 220px away from players.
 *
 * Lure state: `verbState.phasedTimer > 0`. The field already travels to guests, and every gameplay rule that makes a
 * phased enemy intangible checks `archetype === 'phase_stalker'`, so a luring Portavoz stays targetable and damageable.
 * It works as a flag here: it never counts down.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { emitCombatPresentationFx } from '../../core/net/combatPresentationFx';
import type { EnemyEntity, PlayerEntity, ResonanteRuntimeState } from '../../core/types';
import type { World } from '../../core/World';
import { RESONANTE_PARAMS, RESONANTE_PHRASES, type ResonanteArchetypeId } from '../../data/resonanteEntities';
import { hitSquadAllyInCircle } from '../squadAllyWounds';
import { armUnifiedEnemyTelegraph, isEnemyChannelingT3, tryInterruptEnemyChannel } from '../telegraphSystem';
import { getAntiStaticCadenceMult } from './antiStaticPressure';
import { randRange, releaseAttackToken, tryAcquireAttackToken } from './enemyAITactics';
import { computeZeroDeadtimeStrafeVelocity } from './reactiveEnemyBehaviors';
import { computeObstacleAwareSteerAngle, getRoomSolids } from './squadTacticsBrain';

/** Absorbs the rounding left after subtracting many frame steps from a timer. */
const TIMER_EPSILON = 1e-6;

function getRuntime(e: EnemyEntity): ResonanteRuntimeState {
  const vs = (e.verbState ??= {});
  return (vs.resonante ??= {
    vitality: Math.max(e.hp, e.maxHp) + e.shield,
    channeling: false,
    channelDamage: 0,
    lureCooldown: 0,
    phraseTimer: 0.8,
    phraseCount: e.id,
  });
}

/** Damage taken (HP + shield) since the previous AI tick; healing never hides later damage. */
function consumeDamageTaken(e: EnemyEntity, rt: ResonanteRuntimeState): number {
  const vitality = e.hp + e.shield;
  const taken = Math.max(0, rt.vitality - vitality);
  rt.vitality = vitality;
  return taken;
}

function speakPhrase(world: World, e: EnemyEntity, rt: ResonanteRuntimeState, id: ResonanteArchetypeId): void {
  const value = rt.phraseCount % RESONANTE_PHRASES[id].length;
  rt.phraseCount += 1;
  emitCombatPresentationFx(world, {
    type: id === 'resonante_repetidor' ? 'repetidor_phrase' : 'portavoz_phrase',
    x: e.x,
    y: e.y,
    value,
  });
}

function brake(e: EnemyEntity, factor: number): void {
  e.vx *= factor;
  e.vy *= factor;
}

function steerToward(world: World, e: EnemyEntity, goalX: number, goalY: number, speed: number, dt: number): void {
  const ang = computeObstacleAwareSteerAngle(getRoomSolids(world), e.x, e.y, goalX, goalY, e.radius, 0);
  e.vx += (Math.cos(ang) * speed - e.vx) * Math.min(1, dt * 5.2);
  e.vy += (Math.sin(ang) * speed - e.vy) * Math.min(1, dt * 5.2);
}

/** Returns true while the enemy is still recovering from its last attack. */
function tickRecovery(e: EnemyEntity, dt: number): boolean {
  if (e.attackState !== 'recovery') return false;
  brake(e, 0.84);
  e.attackTimer -= dt;
  if (e.attackTimer <= 0) e.attackState = 'idle';
  return true;
}

function enterRecovery(world: World, e: EnemyEntity, seconds: number): void {
  e.telegraphTier = undefined;
  e.attackState = 'recovery';
  e.attackTimer = seconds;
  releaseAttackToken(world, e);
}

function stopChannel(world: World, e: EnemyEntity, rt: ResonanteRuntimeState): void {
  const vs = (e.verbState ??= {});
  vs.channelTimer = 0;
  vs.channelDuration = 0;
  rt.channeling = false;
  e.attackCooldown = RESONANTE_PARAMS.repetidor.cooldownSec;
  enterRecovery(world, e, 0.55);
}

/**
 * Resolves the damage dealt to a channel. A single 55+ hit, a melee finisher or Fracture has already closed it inside
 * `damageEnemy`; otherwise the accumulated damage closes it here, through the same function (one text, one bus cue).
 * The 12 MP refund goes to the nearest living player because the enemy does not store who dealt each point of damage.
 */
function resolveChannelDamage(
  world: World,
  e: EnemyEntity,
  rt: ResonanteRuntimeState,
  nearest: PlayerEntity,
  damage: number,
): void {
  const cfg = RESONANTE_PARAMS.repetidor;
  rt.channelDamage += damage;
  const broken = rt.channelDamage >= cfg.interruptDamage;
  if (broken) {
    tryInterruptEnemyChannel(world, e, nearest, 'heavy_hit');
    (e.verbState ??= {}).exposedTimer = cfg.exposedSec;
  }
  if (!isEnemyChannelingT3(e)) {
    rt.channeling = false;
    e.attackCooldown = cfg.cooldownSec;
  }
}

function detonateSonicBlast(world: World, e: EnemyEntity): void {
  const cfg = RESONANTE_PARAMS.repetidor;
  emitCombatPresentationFx(world, { type: 'repetidor_blast', x: e.x, y: e.y });
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'resonante_repetidor', x: e.x, y: e.y, variant: 'sonic_blast' });
  for (const victim of world.playersInCircle(e.x, e.y, cfg.blastRadiusPx)) {
    world.withPlayer(victim, () => world.damagePlayer(cfg.blastDamage, 'Estallido del Repetidor'));
  }
  hitSquadAllyInCircle(world, e.x, e.y, cfg.blastRadiusPx, { source: 'enemy', blast: true });
}

/** Repetidor (`resonante_repetidor`): mid-range T3 channel that ends in a sonic blast unless it takes 28 damage. */
export function updateRepetidorAI(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  dt: number,
  ambientOnly: boolean,
  distToPlayer: number,
  angleToPlayer: number,
  chillMult: number,
): void {
  const cfg = RESONANTE_PARAMS.repetidor;
  const rt = getRuntime(e);
  const vs = (e.verbState ??= {});
  if ((vs.exposedTimer ?? 0) > 0) vs.exposedTimer = Math.max(0, (vs.exposedTimer ?? 0) - dt);

  const damage = consumeDamageTaken(e, rt);
  // The enemy may be after the squad ally: the refund is still for a player.
  if (rt.channeling) resolveChannelDamage(world, e, rt, world.nearestLivingPlayer(e.x, e.y) ?? player, damage);

  if ((e.stunTimer ?? 0) > 0) {
    if (rt.channeling) stopChannel(world, e, rt);
    brake(e, 0.8);
    return;
  }

  if (rt.channeling) {
    brake(e, 0.78);
    e.angle = angleToPlayer;
    // Freezing slows the channel; haste never makes it shorter than the 1.6s players learn.
    vs.channelTimer = Math.max(0, (vs.channelTimer ?? 0) - dt * Math.min(1, chillMult));
    e.attackTimer = vs.channelTimer;
    if (vs.channelTimer <= TIMER_EPSILON) {
      detonateSonicBlast(world, e);
      stopChannel(world, e, rt);
    }
    return;
  }

  if (tickRecovery(e, dt)) return;

  e.angle = angleToPlayer;
  const speed = e.baseSpeed * chillMult;
  if (distToPlayer > cfg.preferredMaxPx) {
    steerToward(world, e, player.x, player.y, speed, dt);
  } else if (distToPlayer < cfg.preferredMinPx) {
    steerToward(world, e, e.x * 2 - player.x, e.y * 2 - player.y, speed * 0.7, dt);
  } else {
    brake(e, 0.86);
  }

  const canChannel = !ambientOnly && player.hp > 0 && world.roomElapsedTime > 0.65 && e.attackCooldown <= 0;
  if (canChannel && distToPlayer <= cfg.preferredMaxPx && tryAcquireAttackToken(world, e, 'deny_zone')) {
    speakPhrase(world, e, rt, 'resonante_repetidor');
    armUnifiedEnemyTelegraph(world, e, 'T3', cfg.channelSec);
    e.telegraphAngle = angleToPlayer;
    rt.channeling = true;
    rt.channelDamage = 0;
  }
}

function armLunge(world: World, e: EnemyEntity, angle: number): void {
  e.telegraphAngle = angle;
  e.angle = angle;
  armUnifiedEnemyTelegraph(world, e, 'T1', RESONANTE_PARAMS.portavoz.lungeWindupSec);
}

/** Moves exactly 190px along the locked angle; the damage is the regular body contact of an active attack. */
function tickLunge(world: World, e: EnemyEntity, player: PlayerEntity, dt: number, eliteCadence: number): void {
  const cfg = RESONANTE_PARAMS.portavoz;
  if (e.attackTimer <= TIMER_EPSILON) {
    e.attackCooldown = randRange(world.rngs.ai, 2.2, 3.0) * eliteCadence * getAntiStaticCadenceMult(player);
    enterRecovery(world, e, 0.45);
    return;
  }
  const speed = (cfg.lungeDistancePx / cfg.lungeDurationSec) * (Math.min(dt, e.attackTimer) / Math.max(dt, TIMER_EPSILON));
  e.vx = Math.cos(e.telegraphAngle) * speed;
  e.vy = Math.sin(e.telegraphAngle) * speed;
  e.attackTimer -= dt;
}

/** Portavoz (`resonante_portavoz`): persistent lure -> reveal -> locked T1 lunge -> skirmish -> lure again. */
export function updatePortavozAI(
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
  const cfg = RESONANTE_PARAMS.portavoz;
  const rt = getRuntime(e);
  const vs = (e.verbState ??= {});
  const damaged = consumeDamageTaken(e, rt) > 0;
  const luring = (vs.phasedTimer ?? 0) > 0;

  if (luring && !ambientOnly && player.hp > 0 && (damaged || distToPlayer < cfg.revealRangePx)) {
    vs.phasedTimer = 0;
    rt.lureCooldown = cfg.relureCooldownSec;
    emitCombatPresentationFx(world, { type: 'portavoz_reveal', x: e.x, y: e.y });
    // The ambush answers the player's own move, so it never waits for a free attack token.
    tryAcquireAttackToken(world, e, 'cut_exit');
    armLunge(world, e, angleToPlayer);
  } else if (!luring) {
    rt.lureCooldown = Math.max(0, rt.lureCooldown - dt);
  }

  if ((e.stunTimer ?? 0) > 0) {
    brake(e, 0.8);
    return;
  }

  if ((vs.phasedTimer ?? 0) > 0) {
    e.angle = angleToPlayer;
    if (distToPlayer > cfg.lureHoldPx) {
      steerToward(world, e, player.x, player.y, e.baseSpeed * cfg.lureSpeedMult * chillMult, dt);
    } else {
      brake(e, 0.86);
    }
    rt.phraseTimer -= dt;
    if (!ambientOnly && rt.phraseTimer <= 0) {
      rt.phraseTimer = cfg.lurePhraseIntervalSec;
      speakPhrase(world, e, rt, 'resonante_portavoz');
    }
    return;
  }

  if (e.attackState === 'windup') {
    brake(e, 0.78);
    e.angle = e.telegraphAngle;
    e.attackTimer -= dt * Math.min(1, chillMult);
    if (e.attackTimer > TIMER_EPSILON) return;
    e.attackState = 'active';
    e.attackTimer = cfg.lungeDurationSec;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'resonante_portavoz', x: e.x, y: e.y, variant: 'lunge' });
  }
  if (e.attackState === 'active') {
    tickLunge(world, e, player, dt, eliteCadence);
    return;
  }
  if (tickRecovery(e, dt)) return;

  const wantsLure = rt.lureCooldown <= 0;
  if (wantsLure && distToPlayer > cfg.relureMinDistPx) {
    vs.phasedTimer = 1;
    rt.phraseTimer = 0;
    return;
  }

  // Skirmish at mid range; once the lure is ready it drifts outward to earn the distance it needs.
  e.angle = angleToPlayer;
  const vel = computeZeroDeadtimeStrafeVelocity(
    world, e, player, undefined, wantsLure ? 360 : 230, wantsLure ? 480 : 300, chillMult,
  );
  e.vx += (vel.x - e.vx) * Math.min(1, dt * 6);
  e.vy += (vel.y - e.vy) * Math.min(1, dt * 6);

  const canLunge = !ambientOnly && player.hp > 0 && e.attackCooldown <= 0 && distToPlayer < cfg.lungeDistancePx;
  if (canLunge && tryAcquireAttackToken(world, e, 'cut_exit')) armLunge(world, e, angleToPlayer);
}
