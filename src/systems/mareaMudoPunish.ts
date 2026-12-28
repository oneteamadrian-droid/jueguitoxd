/**
 * Mudo punishment and pre-lunge silent telegraph (`docs/design/HISTORIA.md`, `docs/design/JUGABILIDAD.md`).
 * A Mudo holds its breath for 0.35s before lunging and prioritizes punishing any surrendered Orillero within 220px.
 * Host/solo authoritative, deterministic, headless-safe.
 */
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { MAREA_MORALE_RULES as RULES } from '../data/mareaRanks';
import { FIGURE_HEX } from '../data/visualPalette';
import { ENEMY_CONFIGS } from '../entities/Enemy';
import { createPlayer } from '../entities/Player';
import { tryLeaveBeatingCorpse } from './corpseRising';
import { clearAfflictions } from './echoWavering';
import { computeObstacleAwareSteerAngle, getRoomSolids } from './enemyAI/squadTacticsBrain';
import { clearEnemyAttackCommit } from './mareaMorale';
import { isTruceHeld } from './truceState';

const TIMER_EPSILON = 1e-6;

/** Decoy PlayerEntity per surrendered victim so `resolveEnemyTarget` can return a PlayerEntity for Mudo AI. */
const punishDecoys = new WeakMap<EnemyEntity, PlayerEntity>();

/** Non-player death for a Mudo-punished Orillero: zero score, loot, mastery, procs, or player blame. */
function resolveMudoPunishKill(world: World, victim: EnemyEntity, dirX: number, dirY: number): void {
  if (victim.dying) return;
  clearAfflictions(victim);
  clearEnemyAttackCommit(world, victim);
  victim.lastHitDirX = dirX;
  victim.lastHitDirY = dirY;
  victim.hp = 0;
  victim.dying = true;
  victim.deathTimer = victim.maxDeathTimer;
  tryLeaveBeatingCorpse(world, victim);
  const cfg = ENEMY_CONFIGS[victim.archetype];
  world.addFloorDecal(victim.x, victim.y, 'splatter', cfg.color, victim.radius * 1.18, 0.38);
  world.spawnParticles(victim.x, victim.y, cfg.color, 8, 220, [2.2, 4.8]);
  world.spawnDirectionalParticles(victim.x, victim.y, dirX, dirY, FIGURE_HEX.sahriFreckle, 6, 220, 0.7);
}

/** Closest living surrendered Orillero within 220px of a Mudo, or null. */
export function findMudoPunishVictim(world: World, enemy: EnemyEntity): EnemyEntity | null {
  if (enemy.mareaRank !== 'mudo' || enemy.dying || enemy.hp <= 0 || enemy.faction !== 'marea' || isTruceHeld(enemy)) {
    return null;
  }
  let best: EnemyEntity | null = null;
  let bestDist = RULES.mudoPunishRangePx + TIMER_EPSILON;
  for (let i = 0; i < world.enemies.length; i++) {
    const cand = world.enemies[i];
    if (cand.id === enemy.id || cand.dying || cand.mareaMorale?.phase !== 'surrendered' || cand.mareaRank !== 'orillero') {
      continue;
    }
    const d = Math.hypot(cand.x - enemy.x, cand.y - enemy.y);
    if (d < bestDist - 1e-4 || (Math.abs(d - bestDist) <= 1e-4 && best && cand.id < best.id)) {
      bestDist = d;
      best = cand;
    }
  }
  return best;
}

/** Target decoy for `resolveEnemyTarget` when a Mudo prioritizes punishing a nearby surrendered Orillero. */
export function mudoPunishTargetFor(world: World, enemy: EnemyEntity): PlayerEntity | null {
  const victim = findMudoPunishVictim(world, enemy);
  if (!victim) return null;
  let decoy = punishDecoys.get(victim);
  if (!decoy) {
    decoy = createPlayer({ x: victim.x, y: victim.y });
    decoy.slot = -1;
    punishDecoys.set(victim, decoy);
  }
  decoy.x = victim.x;
  decoy.y = victim.y;
  decoy.prevX = victim.prevX;
  decoy.prevY = victim.prevY;
  decoy.vx = victim.vx;
  decoy.vy = victim.vy;
  decoy.radius = victim.radius;
  decoy.aimAngle = victim.angle;
  decoy.hp = victim.hp;
  return decoy;
}

/** Executes a Mudo's silent lunge punishment against a nearby surrendered Orillero. Returns true when active. */
export function stepMudoPunishment(world: World, e: EnemyEntity, dt: number, chillMult: number): boolean {
  const victim = findMudoPunishVictim(world, e);
  if (!victim) {
    const morale = e.mareaMorale;
    if (morale?.punishTargetId !== undefined) {
      delete morale.punishTargetId;
      morale.mudoSilenceTimer = 0;
      clearEnemyAttackCommit(world, e);
    }
    return false;
  }
  const morale = (e.mareaMorale ??= { phase: 'steady', hesitationTimer: 0 });
  morale.punishTargetId = victim.id;
  const dx = victim.x - e.x;
  const dy = victim.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);

  if (e.attackState === 'windup') {
    e.vx *= 0.78;
    e.vy *= 0.78;
    e.telegraphAngle = ang;
    e.angle = ang;
    e.attackTimer -= dt * chillMult;
    if (e.attackTimer <= 0) {
      e.attackState = 'active';
      e.attackTimer = RULES.mudoPunishLungeSec;
      const spd = e.baseSpeed * 2.75 * chillMult;
      e.vx = Math.cos(ang) * spd;
      e.vy = Math.sin(ang) * spd;
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, variant: 'mudo_punish' });
    }
    return true;
  }

  if (e.attackState === 'active') {
    e.attackTimer -= dt;
    if (dist <= e.radius + victim.radius + 14) {
      const dmg = Math.max(25, Math.ceil(victim.maxHp * 0.55));
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.hitFlashTimer = 0.14;
      victim.vx += (dx / dist) * 160;
      victim.vy += (dy / dist) * 160;
      world.spawnDirectionalParticles(victim.x, victim.y, dx / dist, dy / dist, FIGURE_HEX.sahriFreckle, 8, 200, 0.7);
      if (victim.hp <= 0) {
        resolveMudoPunishKill(world, victim, dx / dist, dy / dist);
        e.attackCooldown = Math.max(e.attackCooldown, RULES.mudoPunishCooldownSec);
      }
      e.attackState = 'recovery';
      e.attackTimer = RULES.mudoPunishRecoverySec;
      return true;
    }
    if (e.attackTimer <= 0) {
      e.attackState = 'recovery';
      e.attackTimer = RULES.mudoPunishRecoverySec;
    }
    return true;
  }

  if (e.attackState === 'recovery') {
    e.vx *= 0.84;
    e.vy *= 0.84;
    e.attackTimer -= dt;
    if (e.attackTimer <= 0) {
      e.attackState = 'idle';
      e.attackCooldown = RULES.mudoPunishCooldownSec;
    }
    return true;
  }

  const solids = getRoomSolids(world);
  const steer = computeObstacleAwareSteerAngle(solids, e.x, e.y, victim.x, victim.y, e.radius, 0);
  const spd = e.baseSpeed * 1.15 * chillMult;
  e.vx += (Math.cos(steer) * spd - e.vx) * Math.min(1, dt * 6);
  e.vy += (Math.sin(steer) * spd - e.vy) * Math.min(1, dt * 6);
  e.angle = ang;

  if (dist <= RULES.mudoPunishStrikeRangePx && e.attackCooldown <= 0) {
    e.attackState = 'windup';
    e.telegraphDuration = RULES.mudoSilenceSec;
    e.attackTimer = RULES.mudoSilenceSec;
    e.telegraphAngle = ang;
    morale.mudoSilenceTimer = RULES.mudoSilenceSec;
  }
  return true;
}
