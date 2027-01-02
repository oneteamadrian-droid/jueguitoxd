import {
  applyPlayerDamageSoftCap,
  computeBossClampedDamage,
  computeEnemyGoldDrop,
  STINGER_WEAPON_BALANCE,
} from '../../data/balance';
import type { EnemyEntity, PlayerEntity } from '../types';
import type { World } from '../World';
import { createPickup } from '../../entities/Pickup';
import { getFurnaceWeaponMult } from '../../systems/furnace';
import { getRoomGoldDropMultiplier } from '../../systems/encounterHooks';
import { getRelicDamageMultiplier } from '../../systems/RelicSystem';
import { getExpandedGoldKillBonus } from '../../systems/relicExpandedHooks';
import { getCachedExpandedRelicStats } from '../combat/playerStatCache';
import { computeItemizationCombatBonuses } from '../rpg/rpgItemization';
import { tryBreachSecretWall, type SecretBreachSource } from './secretRooms';

/**
 * Computes effective player outgoing damage multiplier combining cached Relics + RPG/build additive
 * bonuses + itemization multipliers, strictly governed by `applyPlayerDamageSoftCap` (<= 4.2x).
 */
export function computeEffectivePlayerDamageMultiplier(player: PlayerEntity, extraAdditivePct = 0): number {
  const coreRelicBonus = getRelicDamageMultiplier(player) - 1;
  const expanded = getCachedExpandedRelicStats(player);
  const snap = player.buildSnapshot;
  const buildAdditivePct = snap
    ? (snap.additiveDamagePct ?? Math.max(-0.5, snap.damageMult - 1))
    : (player.rpgBonuses?.baseDamagePct ?? 0);
  const additiveMult = Math.max(0.4, 1 + coreRelicBonus + expanded.damagePct + buildAdditivePct + extraAdditivePct);
  const itemMult = snap ? snap.itemBonuses.damageMult : computeItemizationCombatBonuses(player).damageMult;
  return applyPlayerDamageSoftCap(Math.max(0.4, additiveMult * itemMult));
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
 * Spawns enemy death gold shards calibrated by tense economy curves,
 * boosted mildly by Luck, Itemization, and Room Mutators / Risk Skulls.
 */
export function spawnBalancedEnemyGoldDrops(world: World, enemy: EnemyEntity, dropAngle: number): void {
  const luckGold = world.player.buildSnapshot?.goldBonusPct ?? world.player.rpgBonuses?.goldBonusPct ?? 0;
  const curseGoldMult = (1 + world.curses * 0.35) * getRoomGoldDropMultiplier(world) * (1 + luckGold);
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
  const expanded = getCachedExpandedRelicStats(player);
  enemy.stingerStacks += 1 + extraStacks + expanded.stingerBonusStacks;
  enemy.stingerTimer = STINGER_WEAPON_BALANCE.stackDurationSec;

  const threshold = Math.max(3, player.stats.stingerThreshold);
  if (enemy.stingerStacks < threshold) {
    return false;
  }

  enemy.stingerStacks = 0;
  enemy.stingerTimer = 0;
  const elementalBoost = 1 + (player.buildSnapshot?.elementalPotencyPct ?? player.rpgBonuses?.elementalPotencyPct ?? 0);
  const blastDmg = Math.max(24, Math.round(player.stats.stingerDetonationDamage * elementalBoost * getFurnaceWeaponMult(world)));
  const blastRadius = STINGER_WEAPON_BALANCE.detonationRadius;

  world.spawnShockwave(enemy.x, enemy.y, blastRadius, '#e879f9', 0.32);
  world.spawnParticles(enemy.x, enemy.y, '#e879f9', 18, 280, [2.2, 4.8]);
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 20, '¡SUPERCOMBINACIÓN!', '#f0abfc', 'callout', 1.14);
  world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDmg, 0, 'explosive', true);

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
 * Checks whether an explosion, Pulso [C], or charged dash breaks open a cracked Secret Wall.
 * Delegates authoritatively to `secretRooms.ts` (rejecting normal bullets).
 */
export function tryOpenSecretWallAt(
  world: World,
  x: number,
  y: number,
  reachRadius: number,
  source: SecretBreachSource = 'explosion',
): boolean {
  return tryBreachSecretWall(world, x, y, reachRadius, source);
}
