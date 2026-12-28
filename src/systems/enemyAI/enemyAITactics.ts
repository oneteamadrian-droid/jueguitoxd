import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import { clampEntityToArena, resolveCircleVsCircle, resolveCircleVsRect, type World } from '../../core/World';
import { resolveWorldRegionActorCollision } from '../worldRegionCollision';
import { ANTI_CAMPING_BALANCE, getStageEnemyProjSpeedMultiplier } from '../../data/balance';
import { getTacticFlags } from '../../data/levantados';
import type { PointerState } from '../../engine/InputManager';
import type { SeededRng } from '../../engine/SeededRng';
import {
  ANTI_STATIC_CONFIG,
  getAntiStaticLeadSec,
  resetAntiStaticState,
  updateAntiStaticForPlayer,
} from './antiStaticPressure';
import {
  clearHeavyEnemyFlags,
  getDynamicAttackTokenCap,
  triggerBulwarkStage3SeismicWave,
} from './stageEscalation';
import {
  registerActiveTokenTask,
  type TacticalTokenTask,
  unregisterActiveTokenTask,
} from './squadTacticsBrain';
import { squadAllyTargetFor } from '../squadAllyWounds';
import { mudoPunishTargetFor } from '../mareaMorale';
import { isDuelWaiting } from '../duelState';
import { isStalkHunt } from '../stalkState';
import { isTruceScene } from '../truceState';

export function resetCampingTracker(player: PlayerEntity, world?: World): void {
  player.standaloneClockSec = 0;
  if (world) world.runtime.standaloneClock[player.slot] = 0;
  resetAntiStaticState(player);
}

/**
 * Tracks real sliding-window displacement (2.2s) and 3-level anti-static pressure.
 * When `world` is provided, also evaluates Level 2/3 spatial punishment; standalone calls
 * (e.g. headless unit tests) still advance the deterministic displacement window cleanly.
 */
export function updatePlayerCampingState(player: PlayerEntity, dt: number, world?: World): void {
  if (world) {
    world.runtime.standaloneClock[player.slot] = (world.runtime.standaloneClock[player.slot] ?? 0) + dt;
    // Standing still to watch the truce is an answer to it: no shell punishes it.
    const listening = isStalkHunt(world) || isDuelWaiting(world);
    updateAntiStaticForPlayer(world, player, dt, !isTruceScene(world) && !listening);
    // Standing still is how the hero hears a stalker: no pressure builds up, so the shield keeps recovering.
    if (listening) resetAntiStaticState(player);
    return;
  }
  const nextT = (player.standaloneClockSec ?? 0) + dt;
  player.standaloneClockSec = nextT;
  const hist = (player.displacementHistory ??= []);
  const last = hist.length > 0 ? hist[hist.length - 1] : null;
  if (!last || nextT - last.t >= ANTI_STATIC_CONFIG.sampleIntervalSec) {
    hist.push({ t: nextT, x: player.x, y: player.y });
  } else {
    last.x = player.x;
    last.y = player.y;
  }
  while (hist.length > 2 && hist[0].t < nextT - ANTI_STATIC_CONFIG.windowSec) hist.shift();
  const oldest = hist[0];
  const newest = hist[hist.length - 1];
  const netDisp = oldest && newest ? Math.hypot(newest.x - oldest.x, newest.y - oldest.y) : 0;
  let minX = oldest?.x ?? player.x, maxX = minX, minY = oldest?.y ?? player.y, maxY = minY;
  for (let i = 1; i < hist.length; i++) {
    if (hist[i].x < minX) minX = hist[i].x;
    if (hist[i].x > maxX) maxX = hist[i].x;
    if (hist[i].y < minY) minY = hist[i].y;
    if (hist[i].y > maxY) maxY = hist[i].y;
  }
  const span = Math.hypot(maxX - minX, maxY - minY);
  const req = ANTI_STATIC_CONFIG.stage1MinDispPx;
  const relocated = netDisp >= req || (span >= req * 1.15 && netDisp >= ANTI_STATIC_CONFIG.microStrafeRejectPx * 0.78);
  if (relocated) {
    player.pressureLevel = Math.max(0, (player.pressureLevel ?? 0) - dt * 0.62);
  } else if (oldest && newest && newest.t - oldest.t >= 0.75) {
    const confinement = Math.max(0, 1 - netDisp / req);
    player.pressureLevel = Math.min(1, (player.pressureLevel ?? 0) + (0.32 + confinement * 0.24) * dt);
  }
  player.lockOnProgress = +(player.pressureLevel ?? 0).toFixed(3);
  if ((player.pressureLevel ?? 0) >= ANTI_STATIC_CONFIG.level1Threshold) {
    player.shieldRegenBlockedTimer = Math.max(player.shieldRegenBlockedTimer ?? 0, 0.35);
  }
}

/** Returns 0 -> 1 anti-static pressure derived from real sliding-window displacement. */
export function getPlayerCampingPressure(player: PlayerEntity): number {
  return Math.max(0, Math.min(1, player.pressureLevel ?? 0));
}

/**
 * Computes predictive aim angle toward a moving or static player.
 * Scales lead time up to 0.48s at anti-static Level 1+ so static/predictable targets get punished cleanly.
 */
export function computeLeadAimAngle(
  ex: number,
  ey: number,
  player: PlayerEntity,
  projSpeed: number,
  campPressure: number,
): number {
  const dx = player.x - ex;
  const dy = player.y - ey;
  const dist = Math.hypot(dx, dy) || 1;
  const baseAngle = Math.atan2(dy, dx);
  const maxLead = Math.max(ANTI_CAMPING_BALANCE.maxLeadSec, getAntiStaticLeadSec(player));
  const leadWeight = 0.48 + Math.max(0, Math.min(1, campPressure)) * 0.52;
  const rawLead = Math.min(maxLead, dist / Math.max(180, projSpeed)) * leadWeight;
  const tx = player.x + player.vx * rawLead;
  const ty = player.y + player.vy * rawLead;
  const leadAngle = Math.atan2(ty - ey, tx - ex);
  const diff = Math.atan2(Math.sin(leadAngle - baseAngle), Math.cos(leadAngle - baseAngle));
  return baseAngle + Math.max(-0.52, Math.min(0.52, diff));
}

export function randRange(rng: SeededRng, min: number, max: number): number {
  return rng.range(min, max);
}

/**
 * Triggers a NEURO-AIM-inspired unpredictable feint (sharp inertia break,
 * sudden brake, or reactive evade) and opens the Reflex Crit counter window.
 */
export function triggerEnemyFeint(
  world: World,
  enemy: EnemyEntity,
  pointer: PointerState,
  reason: 'random' | 'evade',
): void {
  if (!getTacticFlags(enemy).dodge) {
    enemy.speed = enemy.baseSpeed;
    enemy.maneuverTimer = 1;
    return;
  }
  const aiRng = world.rngs.ai;
  const roll = aiRng.next();
  enemy.feintFlash = 1.0;
  enemy.reflexWindowTimer = 0.52;
  enemy.feintTimestampMs = world.roomElapsedTime * 1000;

  if (reason === 'evade') {
    const away = Math.atan2(enemy.y - pointer.worldY, enemy.x - pointer.worldX);
    const side = aiRng.chance(0.5) ? 1 : -1;
    enemy.angle = away + side * randRange(aiRng, 0.45, 1.2);
    enemy.speed = enemy.baseSpeed * randRange(aiRng, 1.22, 1.48);
    enemy.angVel = side * randRange(aiRng, 2.4, 5.4);
    enemy.evadeCooldown = 1.65;
  } else if (roll < 0.42) {
    const turn = (aiRng.chance(0.5) ? 1 : -1) * randRange(aiRng, 1.6, 2.85);
    enemy.angle += turn;
    enemy.speed = enemy.baseSpeed * randRange(aiRng, 0.95, 1.25);
    enemy.angVel = randRange(aiRng, -4.8, 4.8);
    enemy.maneuverTimer = randRange(aiRng, 0.5, 1.1);
  } else if (roll < 0.72) {
    enemy.speed = enemy.baseSpeed * 0.25;
    enemy.angVel = (aiRng.chance(0.5) ? 1 : -1) * randRange(aiRng, 4.5, 7.2);
    enemy.maneuverTimer = randRange(aiRng, 0.22, 0.36);
  } else {
    enemy.angle += randRange(aiRng, -0.85, 0.85);
    enemy.speed = enemy.baseSpeed * randRange(aiRng, 1.15, 1.38);
    enemy.angVel = randRange(aiRng, -2.2, 2.2);
    enemy.maneuverTimer = randRange(aiRng, 0.45, 0.95);
  }

  world.spawnParticles(enemy.x, enemy.y, '#f43f5e', 6, 145, [2, 3.6]);
  world.bus.emit('enemyFeint', { enemyId: enemy.id, archetype: enemy.archetype, x: enemy.x, y: enemy.y });
}

export function tryAcquireAttackToken(
  world: World,
  enemy: EnemyEntity,
  task?: TacticalTokenTask,
): boolean {
  if (enemy.isBoss) return true;
  if (enemy.hasAttackToken) {
    registerActiveTokenTask(world, enemy, task);
    return true;
  }
  if (world.activeAttackTokens >= getDynamicAttackTokenCap(world)) return false;
  enemy.hasAttackToken = true;
  world.activeAttackTokens += 1;
  registerActiveTokenTask(world, enemy, task);
  return true;
}

export function releaseAttackToken(world: World, enemy: EnemyEntity): void {
  if (!enemy.hasAttackToken) return;
  enemy.hasAttackToken = false;
  world.activeAttackTokens = Math.max(0, world.activeAttackTokens - 1);
  unregisterActiveTokenTask(world, enemy.id);
}

/**
 * Pact modifiers (cursed pacts) live on whichever squad member took them:
 * the strongest one applies to the room.
 */
export function getRoomPactSpeedStat(world: World): number {
  let pactStat = 1;
  for (let k = 0; k < world.players.length; k++) {
    pactStat = Math.max(pactStat, world.players[k].stats.enemySpeedModifier);
  }
  return pactStat;
}

/**
 * Every enemy hunts the closest living player, or the squad ally when that one is clearly closer. With every player
 * down it falls back to the acting one.
 */
export function resolveEnemyTarget(world: World, enemy: EnemyEntity): PlayerEntity {
  return (
    mudoPunishTargetFor(world, enemy) ??
    squadAllyTargetFor(world, enemy) ??
    world.nearestLivingPlayer(enemy.x, enemy.y) ??
    world.player
  );
}

/**
 * Integrates velocity, resolves collisions against wallBlocks/obstacles/hazards/arena bounds,
 * handles wall bounces and charge slams, and updates the motion trail.
 */
export function integrateAndResolveEnemyMotion(world: World, e: EnemyEntity, dt: number): void {
  e.x += e.vx * dt;
  e.y += e.vy * dt;

  // Non-square wallBlocks, interior pillars, intact hazards, and outer bounds resolution
  let hitWall = false;
  for (let w = 0; w < world.room.wallBlocks.length; w++) {
    if (resolveCircleVsRect(e, world.room.wallBlocks[w])) hitWall = true;
  }
  for (let o = 0; o < world.room.obstacles.length; o++) {
    if (resolveCircleVsRect(e, world.room.obstacles[o])) hitWall = true;
  }
  for (let h = 0; h < world.hazards.length; h++) {
    const haz = world.hazards[h];
    if (!haz.detonated) {
      resolveCircleVsCircle(e, haz);
    }
  }
  if (resolveWorldRegionActorCollision(world, e, false)) {
    hitWall = true;
  }
  if (clampEntityToArena(e, world.room)) {
    hitWall = true;
  }

  if (hitWall) {
    if (e.archetype === 'feinter' || e.archetype === 'zigzag') {
      const toCenter = Math.atan2(world.room.height * 0.5 - e.y, world.room.width * 0.5 - e.x);
      e.angle = toCenter + randRange(world.rngs.ai, -0.6, 0.6);
    } else if (
      (e.archetype === 'bulwark' ||
        e.archetype === 'lancer' ||
        e.archetype === 'aegis_lancer' ||
        (e.archetype === 'boss' && e.bossTelegraphKind === 'charge')) &&
      e.attackState === 'active'
    ) {
      releaseAttackToken(world, e);
      if (e.archetype === 'bulwark') {
        triggerBulwarkStage3SeismicWave(world, e, getStageEnemyProjSpeedMultiplier(world.room.floorNumber));
        clearHeavyEnemyFlags(e);
      } else if (e.archetype === 'aegis_lancer') {
        clearHeavyEnemyFlags(e);
        e.telegraphTier = undefined;
      }
      e.vx *= -0.2;
      e.vy *= -0.2;
      world.spawnParticles(e.x, e.y, e.isBoss ? '#ef4444' : e.archetype === 'lancer' ? '#e11d48' : '#c084fc', 14, 210);
      if (e.isBoss && e.bossSubStep > 0) {
        e.attackTimer = 0;
      } else {
        e.attackState = 'recovery';
        e.attackTimer = e.archetype === 'lancer' ? 0.42 : 0.55;
        world.bus.emit('enemyAttack', {
          enemyId: e.id,
          archetype: e.archetype,
          x: e.x,
          y: e.y,
          variant: e.isBoss ? 'slam' : 'wall_slam',
        });
      }
    }
  }

  // Visual trail for fast movers & charging bosses
  if (
    e.archetype === 'feinter' ||
    e.archetype === 'zigzag' ||
    ((e.archetype === 'bulwark' || e.archetype === 'lancer' || e.archetype === 'aegis_lancer' || e.archetype === 'boss') && e.attackState === 'active')
  ) {
    e.trail.push({ x: e.x, y: e.y, r: e.radius });
    if (e.trail.length > 9) e.trail.shift();
  } else if (e.trail.length > 0) {
    e.trail.shift();
  }
}
