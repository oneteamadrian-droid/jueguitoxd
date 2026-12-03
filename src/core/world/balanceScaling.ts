import {
  applyPlayerDamageSoftCap,
  computeBossClampedDamage,
  computeEnemyGoldDrop,
  ECONOMY_BALANCE,
  STINGER_WEAPON_BALANCE,
} from '../../data/balance';
import type { EnemyEntity, PlayerEntity } from '../types';
import type { World } from '../World';
import { createPickup } from '../../entities/Pickup';
import { getRoomGoldDropMultiplier } from '../../systems/encounterHooks';
import { getRelicDamageMultiplier } from '../../systems/RelicSystem';
import { getExpandedGoldKillBonus, getExpandedRelicStats } from '../../systems/relicExpandedHooks';
import { recordCodexSecretRoom } from '../codex';

/**
 * Computes effective player outgoing damage multiplier with smooth soft cap above ~2.5x
 * so extreme relic + crit stacks stay powerful through synergies/chaos without 1-shotting bosses.
 */
export function computeEffectivePlayerDamageMultiplier(player: PlayerEntity): number {
  const coreRelicMult = getRelicDamageMultiplier(player);
  const expanded = getExpandedRelicStats(player);
  const rawCombined = Math.max(0.4, coreRelicMult * (1 + expanded.damagePct));
  return applyPlayerDamageSoftCap(rawCombined);
}

/**
 * Applies boss single-hit damage ceiling (~14% maxHp) + rolling extreme DPS dampening.
 * Returns the clamped HP damage and updates the boss's rolling DPS accumulator.
 */
export function clampIncomingBossDamage(enemy: EnemyEntity, incomingDamage: number): number {
  if (!enemy.isBoss) return Math.max(0, Math.round(incomingDamage));
  const clamped = computeBossClampedDamage(incomingDamage, enemy.maxHp, enemy.bossRecentDamage);
  enemy.bossRecentDamage += clamped;
  return clamped;
}

/**
 * Spawns enemy death gold shards calibrated by the new tense economy:
 * - Normal enemies in Stage 1 drop small amounts (~3-5 AU each -> 12-20 AU in Room 1)
 * - Big payouts concentrated in Elites, cursed_bounty mutator, and Bosses.
 */
export function spawnBalancedEnemyGoldDrops(world: World, enemy: EnemyEntity, dropAngle: number): void {
  const curseGoldMult = (1 + world.curses * 0.35) * getRoomGoldDropMultiplier(world);
  const kind: 'normal' | 'elite' | 'boss' = enemy.isBoss ? 'boss' : enemy.isElite ? 'elite' : 'normal';
  const drop = computeEnemyGoldDrop(kind, world.room.floorNumber, world.room.roomNumber, curseGoldMult);
  const killBonus = getExpandedGoldKillBonus(world.player);

  for (let s = 0; s < drop.shardCount; s++) {
    const a = dropAngle + (s * Math.PI * 2) / drop.shardCount;
    const val = s === 0 ? drop.valuePerShard + killBonus : drop.valuePerShard;
    world.pickups.push(
      createPickup(
        world.allocId(),
        'shard',
        enemy.x,
        enemy.y,
        Math.cos(a) * 125,
        Math.sin(a) * 125,
        val,
      ),
    );
  }
}

/**
 * Triggers Stinger weapon Supercombine detonation when embedded stinger stacks reach threshold.
 * Combines directly with existing Cryo/Venom/Chain elemental reactions!
 */
export function applyStingerNeedleHit(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  extraStacks = 0,
): boolean {
  if (enemy.dying) return false;
  const expanded = getExpandedRelicStats(player);
  enemy.stingerStacks += 1 + extraStacks + expanded.stingerBonusStacks;
  enemy.stingerTimer = STINGER_WEAPON_BALANCE.stackDurationSec;

  const threshold = Math.max(3, player.stats.stingerThreshold);
  if (enemy.stingerStacks < threshold) {
    return false;
  }

  enemy.stingerStacks = 0;
  enemy.stingerTimer = 0;
  const blastDmg = Math.max(24, Math.round(player.stats.stingerDetonationDamage));
  const blastRadius = STINGER_WEAPON_BALANCE.detonationRadius;

  world.spawnShockwave(enemy.x, enemy.y, blastRadius, '#e879f9', 0.32);
  world.spawnParticles(enemy.x, enemy.y, '#e879f9', 18, 280, [2.2, 4.8]);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 20, '¡SUPERCOMBINACIÓN!', '#f0abfc', 1.14);
  world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDmg, 0, 'explosive', true);

  // Elemental reaction synergies with existing Cryo / Venom states!
  if (!enemy.dying && enemy.freezeTimer > 0) {
    enemy.freezeTimer = 0;
    world.triggerElementalReaction(enemy, 'thermal_shock');
  } else if (!enemy.dying && enemy.poisonTimer > 0) {
    enemy.poisonTimer = 0;
    world.triggerElementalReaction(enemy, 'acid_burst');
  }
  return true;
}

/**
 * Checks whether an explosion or charged dash breaks open a cracked Secret Wall in the room.
 */
export function tryOpenSecretWallAt(
  world: World,
  x: number,
  y: number,
  reachRadius: number,
): boolean {
  const sw = world.room.secretWall;
  if (!sw || sw.opened) return false;

  const nearX = Math.max(sw.x, Math.min(x, sw.x + sw.w));
  const nearY = Math.max(sw.y, Math.min(y, sw.y + sw.h));
  const dist = Math.hypot(x - nearX, y - nearY);
  if (dist > reachRadius + 18) return false;

  sw.opened = true;
  sw.rewardClaimed = true;
  recordCodexSecretRoom();

  const cx = sw.x + sw.w * 0.5;
  const cy = sw.y + sw.h * 0.5;
  const inwardX = sw.side === 'west' ? sw.x + sw.w + 34 : sw.side === 'east' ? sw.x - 34 : cx;
  const inwardY = sw.side === 'north' ? sw.y + sw.h + 34 : sw.side === 'south' ? sw.y - 34 : cy;

  const bonusGold = ECONOMY_BALANCE.secretRoomBaseGold + (world.room.floorNumber - 1) * ECONOMY_BALANCE.secretRoomGoldPerStage;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    world.pickups.push(
      createPickup(
        world.allocId(),
        'shard',
        inwardX,
        inwardY,
        Math.cos(a) * 80,
        Math.sin(a) * 80,
        Math.max(6, Math.round(bonusGold / 3)),
      ),
    );
  }
  world.pickups.push(createPickup(world.allocId(), 'vitality', inwardX, inwardY, 0, 45, 1));
  world.pendingRelicDraft = true;

  world.spawnShockwave(cx, cy, 130, '#c9973e', 0.42);
  world.spawnParticles(cx, cy, '#dad5c7', 24, 260, [2.4, 5.4]);
  world.spawnParticles(cx, cy, '#c9973e', 16, 220, [2.2, 4.6]);
  world.spawnFloatingText(inwardX, inwardY - 28, '¡SALA SECRETA DESCUBIERTA!', '#fde047', 1.24);
  return true;
}
