import { clampProjectileAmplifiedDamage } from '../../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  getHeroVisualTraits,
  type CoreRelicId,
  type RelicDefinition,
  type RelicId,
} from '../../data/relics';
import { recordPlayerShotHabit } from '../enemyAI/antiStaticPressure';
import { applyExpandedRelicOnAcquire } from '../relicExpandedHooks';
import {
  BRITTLE_FROST_HOOKS,
  CRIMSON_FANG_HOOKS,
  fireVoltaicArcs,
  GLASS_CANNON_HOOKS,
  NECROTIC_SPORES_HOOKS,
  VOLATILE_CORPSE_HOOKS,
  VOLTAIC_COIL_HOOKS,
} from './relicElementalAndKillHooks';
import {
  applyBounceSynergyBridge,
  applyCryoPlagueKillSynergy,
  applyDashSynergyAndExpandedBridge,
  applyEnemyHitExpandedAndAffixBridge,
  applyExpandedKillBlastBridge,
  applyPlayerDamageAbsorbExpandedBridge,
  applyPrepareShotExpandedBridge,
} from './relicExpandedBridge';
import type {
  RelicBounceContext,
  RelicDashContext,
  RelicEnemyHitContext,
  RelicEnemyKilledContext,
  RelicGoldPickupContext,
  RelicHooks,
  RelicKillStage,
  RelicMeleeDeflectContext,
  RelicPlayerDamageAbsorbContext,
  RelicPrepareShotContext,
  RelicProjectileHitContext,
  RelicProjectileHitStage,
  RelicStatModifierAccumulator,
  RelicTickContext,
  ShotRelicPlan,
} from './relicHookTypes';
import {
  MIDAS_SPARK_HOOKS,
  NAPALM_TRAIL_HOOKS,
  ORBITAL_AEGIS_HOOKS,
  OVERCHARGED_PARRY_HOOKS,
  SPECTRAL_STEP_HOOKS,
} from './relicMobilityAndOrbitHooks';
import { getRelicCount } from './relicPrimitives';
import {
  detonateOverchargedProjectile,
  FRACTURED_PRISM_HOOKS,
  KINETIC_RICOCHET_HOOKS,
  OVERLOAD_BATTERY_HOOKS,
  PIERCING_CORE_HOOKS,
  ROOM_ECHO_HOOKS,
} from './relicProjectileHooks';

/**
 * Exhaustive, immutable, stateless registry for all 16 Relics 1.0 core hook modules.
 * Relics 2.0 (data-driven expanded relics, Anchor rules, and Tier 2/3 synergies)
 * are unified behind the same dispatch facade below via `relicExpandedBridge`.
 */
export const RELIC_HOOK_REGISTRY: Readonly<Record<CoreRelicId, RelicHooks>> = Object.freeze({
  voltaic_coil: VOLTAIC_COIL_HOOKS,
  volatile_corpse: VOLATILE_CORPSE_HOOKS,
  necrotic_spores: NECROTIC_SPORES_HOOKS,
  brittle_frost: BRITTLE_FROST_HOOKS,
  overload_battery: OVERLOAD_BATTERY_HOOKS,
  fractured_prism: FRACTURED_PRISM_HOOKS,
  piercing_core: PIERCING_CORE_HOOKS,
  kinetic_ricochet: KINETIC_RICOCHET_HOOKS,
  crimson_fang: CRIMSON_FANG_HOOKS,
  glass_cannon: GLASS_CANNON_HOOKS,
  room_echo: ROOM_ECHO_HOOKS,
  orbital_aegis: ORBITAL_AEGIS_HOOKS,
  napalm_trail: NAPALM_TRAIL_HOOKS,
  spectral_step: SPECTRAL_STEP_HOOKS,
  overcharged_parry: OVERCHARGED_PARRY_HOOKS,
  midas_spark: MIDAS_SPARK_HOOKS,
});

/** Canonical deterministic dispatch order preserving exact simulation & RNG parity. */
export const ORDERED_RELIC_HOOKS: readonly RelicHooks[] = Object.freeze(
  Object.values(RELIC_HOOK_REGISTRY),
);

export function getRegisteredRelicIds(): readonly RelicId[] {
  return ORDERED_RELIC_HOOKS.map((entry) => entry.id);
}

export function getRelicHooks(id: RelicId): RelicHooks | undefined {
  return Object.prototype.hasOwnProperty.call(RELIC_HOOK_REGISTRY, id)
    ? RELIC_HOOK_REGISTRY[id as CoreRelicId]
    : undefined;
}

function forEachOwnedHook(
  player: PlayerEntity,
  visitor: (entry: RelicHooks, stacks: number) => void,
): void {
  for (let i = 0; i < ORDERED_RELIC_HOOKS.length; i++) {
    const entry = ORDERED_RELIC_HOOKS[i];
    const stacks = getRelicCount(player, entry.id);
    if (stacks > 0) {
      visitor(entry, stacks);
    }
  }
}

export function queryRelicStatModifiers(player: PlayerEntity): RelicStatModifierAccumulator {
  const out: RelicStatModifierAccumulator = {
    damageBonus: 0,
    extraDamageTaken: 0,
    critChanceBonus: 0,
    extraBounces: 0,
    extraPierce: 0,
    goldBonus: 0,
  };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.accumulateStats?.(player, stacks, out);
  });
  return out;
}

export function queryRelicCritMultiplierBonus(player: PlayerEntity, enemy: EnemyEntity): number {
  let bonus = 0;
  forEachOwnedHook(player, (entry, stacks) => {
    if (entry.getCritMultiplierBonus) {
      bonus += entry.getCritMultiplierBonus(player, enemy, stacks);
    }
  });
  return bonus;
}

export function dispatchRelicAcquire(player: PlayerEntity, def: RelicDefinition): void {
  getRelicHooks(def.id)?.onAcquire?.(player, def);
  applyExpandedRelicOnAcquire(player, def);
}

export function dispatchRelicTick(world: World, player: PlayerEntity, dt: number): void {
  const ctx: RelicTickContext = { world, player, dt };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onTick?.(ctx, stacks);
  });
}

export function dispatchPrepareShotRelics(
  world: World,
  player: PlayerEntity,
  baseManaCost: number,
): ShotRelicPlan {
  player.relicShots += 1;
  recordPlayerShotHabit(player, player.x, player.y);
  const plan: ShotRelicPlan = {
    overcharged: false,
    manaCost: baseManaCost,
    free: false,
    extraParallel: false,
    damageMult: 1,
    radiusMult: 1,
  };
  const ctx: RelicPrepareShotContext = { world, player, baseManaCost, plan };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onPrepareShot?.(ctx, stacks);
  });
  applyPrepareShotExpandedBridge(ctx);
  return plan;
}

export function dispatchDecorateProjectileRelics(
  player: PlayerEntity,
  proj: ProjectileEntity,
  overcharged: boolean,
): void {
  if (overcharged) {
    proj.overcharged = true;
    proj.explosiveOnHit = true;
    proj.relicTint = '#fbbf24';
    return;
  }
  let bestPriority = Number.POSITIVE_INFINITY;
  let bestColor: string | null = null;
  forEachOwnedHook(player, (entry) => {
    const tint = entry.projectileTint;
    if (tint && tint.priority < bestPriority) {
      bestPriority = tint.priority;
      bestColor = tint.color;
    }
  });
  if (bestColor) {
    proj.relicTint = bestColor;
    return;
  }
  const visualTint = getHeroVisualTraits(player.relics).bulletTint;
  if (visualTint) proj.relicTint = visualTint;
}

export function dispatchProjectileBounceRelics(player: PlayerEntity, proj: ProjectileEntity): void {
  const ctx: RelicBounceContext = { player, proj, damageMult: 1.25 };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onProjectileBounce?.(ctx, stacks);
  });
  applyBounceSynergyBridge(ctx);
  proj.damage = clampProjectileAmplifiedDamage(proj, Math.round(proj.damage * ctx.damageMult));
}

function runProjectileHitStage(ctx: RelicProjectileHitContext, stage: RelicProjectileHitStage): void {
  forEachOwnedHook(ctx.player, (entry, stacks) => {
    if (entry.onProjectileHitEnemy && (entry.projectileHitStage ?? 'split_and_pierce') === stage) {
      entry.onProjectileHitEnemy(ctx, stacks);
    }
  });
}

export function dispatchProjectileHitEnemyRelics(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  enemy: EnemyEntity,
): void {
  const isPlayerShot = proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost';
  if (!isPlayerShot) return;

  const ctx: RelicProjectileHitContext = { world, player, proj, enemy };
  runProjectileHitStage(ctx, 'status');
  runProjectileHitStage(ctx, 'blast');
  if (proj.explosiveOnHit) {
    detonateOverchargedProjectile(world, player, proj, enemy);
  }
  runProjectileHitStage(ctx, 'split_and_pierce');
}

export function dispatchEnemyHitRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): void {
  if (!applyEnemyHitExpandedAndAffixBridge(world, player, enemy, finalDamage, isCrit)) {
    return;
  }
  const ctx: RelicEnemyHitContext = { world, player, enemy, finalDamage, isCrit, voltaicArcsFired: false };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onEnemyHit?.(ctx, stacks);
  });
  if (!ctx.voltaicArcsFired) {
    fireVoltaicArcs(world, player, enemy, finalDamage, 'voltaic_crit', 0);
  }
}

function runKillStage(ctx: RelicEnemyKilledContext, stage: RelicKillStage): void {
  forEachOwnedHook(ctx.player, (entry, stacks) => {
    if (entry.onEnemyKilled && (entry.killStage ?? 'status') === stage) {
      entry.onEnemyKilled(ctx, stacks);
    }
  });
}

export function dispatchEnemyKilledRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
): void {
  const ctx: RelicEnemyKilledContext = {
    world,
    player,
    enemy,
    finalDamage,
    voltaicArcsFired: false,
    volatileCorpseProcced: false,
  };

  runKillStage(ctx, 'chain');
  if (!ctx.voltaicArcsFired) {
    fireVoltaicArcs(world, player, enemy, Math.max(24, finalDamage), 'voltaic_kill', 0);
  }

  runKillStage(ctx, 'explosion');
  if (!ctx.volatileCorpseProcced) {
    applyExpandedKillBlastBridge(world, player, enemy);
  }

  runKillStage(ctx, 'status');
  applyCryoPlagueKillSynergy(world, player, enemy);

  runKillStage(ctx, 'sustain');
}

export function dispatchPlayerDamageAbsorbRelics(world: World, player: PlayerEntity): boolean {
  const ctx: RelicPlayerDamageAbsorbContext = { world, player };
  for (let i = 0; i < ORDERED_RELIC_HOOKS.length; i++) {
    const entry = ORDERED_RELIC_HOOKS[i];
    if (!entry.onPlayerDamageAbsorb) continue;
    const stacks = getRelicCount(player, entry.id);
    if (stacks > 0 && entry.onPlayerDamageAbsorb(ctx, stacks)) {
      return true;
    }
  }
  return applyPlayerDamageAbsorbExpandedBridge(world, player);
}

export function dispatchPlayerDashRelics(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const ctx: RelicDashContext = { world, player, dirX, dirY, nx: dirX / len, ny: dirY / len };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onDash?.(ctx, stacks);
  });
  applyDashSynergyAndExpandedBridge(ctx);
}

export function dispatchMeleeDeflectRelics(
  world: World,
  player: PlayerEntity,
  deflectedCount: number,
): void {
  if (deflectedCount <= 0) return;
  const ctx: RelicMeleeDeflectContext = { world, player, deflectedCount };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onMeleeDeflect?.(ctx, stacks);
  });
}

export function dispatchGoldPickupRelics(
  world: World,
  player: PlayerEntity,
  originX: number,
  originY: number,
): void {
  const ctx: RelicGoldPickupContext = { world, player, originX, originY };
  forEachOwnedHook(player, (entry, stacks) => {
    entry.onGoldPickup?.(ctx, stacks);
  });
}

export function dispatchRoomClearedRelics(world: World): void {
  for (let i = 0; i < world.players.length; i++) {
    const player = world.players[i];
    forEachOwnedHook(player, (entry, stacks) => {
      entry.onRoomCleared?.(world, player, stacks);
    });
  }
}

export function dispatchRoomEnterRelics(world: World): void {
  for (let i = 0; i < world.players.length; i++) {
    const player = world.players[i];
    forEachOwnedHook(player, (entry, stacks) => {
      entry.onRoomEnter?.(world, player, stacks);
    });
  }
}
