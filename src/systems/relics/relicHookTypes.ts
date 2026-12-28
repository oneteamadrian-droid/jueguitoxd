import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { RelicDefinition, RelicId } from '../../data/relics';

export interface ShotRelicPlan {
  overcharged: boolean;
  manaCost: number;
  /** The shot costs nothing at all because of a relic (not a mere MP discount). */
  free: boolean;
  extraParallel: boolean;
  damageMult: number;
  radiusMult: number;
}

export interface RelicStatModifierAccumulator {
  damageBonus: number;
  extraDamageTaken: number;
  critChanceBonus: number;
  extraBounces: number;
  extraPierce: number;
  goldBonus: number;
}

export interface RelicProjectileTintSpec {
  readonly color: string;
  readonly priority: number;
}

export type RelicProjectileHitStage = 'status' | 'blast' | 'split_and_pierce';
export type RelicKillStage = 'chain' | 'explosion' | 'status' | 'sustain';

export interface RelicTickContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly dt: number;
}

export interface RelicPrepareShotContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly baseManaCost: number;
  readonly plan: ShotRelicPlan;
}

export interface RelicBounceContext {
  readonly player: PlayerEntity;
  readonly proj: ProjectileEntity;
  damageMult: number;
}

export interface RelicProjectileHitContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly proj: ProjectileEntity;
  readonly enemy: EnemyEntity;
}

export interface RelicEnemyHitContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly enemy: EnemyEntity;
  readonly finalDamage: number;
  readonly isCrit: boolean;
  voltaicArcsFired: boolean;
}

export interface RelicEnemyKilledContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly enemy: EnemyEntity;
  readonly finalDamage: number;
  voltaicArcsFired: boolean;
  volatileCorpseProcced: boolean;
}

export interface RelicPlayerDamageAbsorbContext {
  readonly world: World;
  readonly player: PlayerEntity;
}

export interface RelicDashContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly dirX: number;
  readonly dirY: number;
  readonly nx: number;
  readonly ny: number;
}

export interface RelicMeleeDeflectContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly deflectedCount: number;
}

export interface RelicGoldPickupContext {
  readonly world: World;
  readonly player: PlayerEntity;
  readonly originX: number;
  readonly originY: number;
}

/**
 * Declarative lifecycle contract for registered relics.
 * Covers strictly the existing relic lifecycle points in simulation:
 * stat queries, tick, shot prep/decoration, projectile bounce/hit,
 * enemy hit, enemy death, player damage absorption, and mobility/room hooks.
 */
export interface RelicHooks {
  readonly id: RelicId;
  readonly projectileTint?: RelicProjectileTintSpec;
  readonly projectileHitStage?: RelicProjectileHitStage;
  readonly killStage?: RelicKillStage;
  readonly onAcquire?: (player: PlayerEntity, def: RelicDefinition) => void;
  readonly accumulateStats?: (player: PlayerEntity, stacks: number, out: RelicStatModifierAccumulator) => void;
  readonly getCritMultiplierBonus?: (player: PlayerEntity, enemy: EnemyEntity, stacks: number) => number;
  readonly onTick?: (ctx: RelicTickContext, stacks: number) => void;
  readonly onPrepareShot?: (ctx: RelicPrepareShotContext, stacks: number) => void;
  readonly onProjectileBounce?: (ctx: RelicBounceContext, stacks: number) => void;
  readonly onProjectileHitEnemy?: (ctx: RelicProjectileHitContext, stacks: number) => void;
  readonly onEnemyHit?: (ctx: RelicEnemyHitContext, stacks: number) => void;
  readonly onEnemyKilled?: (ctx: RelicEnemyKilledContext, stacks: number) => void;
  readonly onPlayerDamageAbsorb?: (ctx: RelicPlayerDamageAbsorbContext, stacks: number) => boolean;
  readonly onDash?: (ctx: RelicDashContext, stacks: number) => void;
  readonly onMeleeDeflect?: (ctx: RelicMeleeDeflectContext, stacks: number) => void;
  readonly onGoldPickup?: (ctx: RelicGoldPickupContext, stacks: number) => void;
  readonly onRoomCleared?: (world: World, player: PlayerEntity, stacks: number) => void;
  readonly onRoomEnter?: (world: World, player: PlayerEntity, stacks: number) => void;
}

export function defineRelicHooks(hooks: RelicHooks): RelicHooks {
  return Object.freeze(hooks);
}
