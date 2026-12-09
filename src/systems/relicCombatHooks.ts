import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import {
  dispatchDecorateProjectileRelics,
  dispatchEnemyHitRelics,
  dispatchEnemyKilledRelics,
  dispatchPlayerDamageAbsorbRelics,
  dispatchPrepareShotRelics,
  dispatchProjectileBounceRelics,
  dispatchProjectileHitEnemyRelics,
} from './relics/relicHookRegistry';
import type { ShotRelicPlan } from './relics/relicHookTypes';

export type { ShotRelicPlan };

/**
 * Evaluates pre-fire relic rules (Relics 1.0 + Relics 2.0) via RelicHookRegistry.
 */
export function prepareShotWithRelics(
  world: World,
  player: PlayerEntity,
  baseManaCost: number,
): ShotRelicPlan {
  return dispatchPrepareShotRelics(world, player, baseManaCost);
}

/**
 * Stamps visual & rule metadata onto freshly spawned player projectiles via RelicHookRegistry.
 */
export function decoratePlayerProjectile(
  player: PlayerEntity,
  proj: ProjectileEntity,
  overcharged: boolean,
): void {
  dispatchDecorateProjectileRelics(player, proj, overcharged);
}

/**
 * Wall/obstacle ricochet hook dispatched via RelicHookRegistry.
 */
export function onProjectileBounceRelics(player: PlayerEntity, proj: ProjectileEntity): void {
  dispatchProjectileBounceRelics(player, proj);
}

/**
 * Projectile-enemy impact hook dispatched via RelicHookRegistry.
 */
export function onProjectileHitEnemyRelics(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  enemy: EnemyEntity,
): void {
  dispatchProjectileHitEnemyRelics(world, player, proj, enemy);
}

/**
 * Post-hit hook (Relics 2.0 on-hit bridge + RPG affixes + crit synergies + Voltaic arcs).
 */
export function onEnemyHitRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): void {
  dispatchEnemyHitRelics(world, player, enemy, finalDamage, isCrit);
}

/**
 * Kill hook (Relics 1.0 + Relics 2.0 + tag synergies) dispatched via RelicHookRegistry.
 */
export function onEnemyKilledRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
): void {
  dispatchEnemyKilledRelics(world, player, enemy, finalDamage);
}

/**
 * Player incoming-damage absorption hook (Relics 1.0 + Relics 2.0 Anchor rules).
 */
export function onPlayerDamageAbsorbRelics(world: World, player: PlayerEntity): boolean {
  return dispatchPlayerDamageAbsorbRelics(world, player);
}
