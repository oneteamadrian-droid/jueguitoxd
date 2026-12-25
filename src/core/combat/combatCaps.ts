/**
 * Unified Combat Caps, Anti-Snowball Curves & 6-HP Punitive Sustain Economy.
 * Single source of truth for damage soft caps, forge diminishing returns,
 * projectile bounce/pierce ceilings, crit bounds, proc/cadence ceilings,
 * mana-return caps, shared per-room combat heal budgets, and regenerative shields.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { HEAL_HEX } from '../../data/visualPalette';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../types';
import type { World } from '../World';

export const COMBAT_DAMAGE_CAPS = {
  /** Linear up to 1.8x, smooth logarithmic taper strictly bounded at 4.2x. */
  linearThreshold: 1.8,
  slope: 0.95,
  hardMax: 4.2,
} as const;

export const CRIT_CAPS = {
  maxChance: 0.7,
  multSoftThreshold: 2.4,
  multHardMax: 3.25,
} as const;

export const FORGE_CAPS = {
  /** Full per-level gains for levels 1..3; diminishing returns from level 4 onward. */
  linearLevels: 3,
  postLinearDecay: 0.52,
  exoticSoftMult: 1.65,
  exoticHardMult: 2.25,
  /** Core weapon forge diminishing schedule: +18% (Lv 1-3) -> +9% (Lv 4-5) -> +4% (Lv 6+), hard cap 2.10x. */
  coreTier1Bonus: 0.18,
  coreTier2Bonus: 0.09,
  coreTier3Bonus: 0.04,
  coreHardMult: 2.1,
} as const;

export const PROJECTILE_CAPS = {
  /** Accumulated bounce + pierce damage multiplier ceiling relative to initial shot damage. */
  maxAmplifyMult: 1.85,
} as const;

export const PROC_AND_CADENCE_CAPS = {
  minFireCooldownSec: 0.105,
  maxRelicProcsPerTick: 5,
  minOffensiveRelicIcdSec: 0.18,
  maxRelicProjectilesCap: 140,
  maxChainArcs: 14,
} as const;

export const MANA_RETURN_CAPS = {
  /** Hit mana return never exceeds 75% of shot mana cost (unless crit/reflex off ICD). */
  maxHitRefundRatio: 0.75,
  critReflexIcdSec: 0.35,
} as const;

export const SUSTAIN_CAPS = {
  normalEnemyVitalityDropChance: 0,
  crateVitalityDropChance: 0.08,
  eliteVitalityDropChance: 0.35,
  eliteVitalityMaxHpRatio: 0.5,
  bossVitalityHealValue: 1,
  postHitInvulnSec: 0.62,
  roomCombatHealBudgetStages1To2: 1,
  roomCombatHealBudgetStage3Plus: 2,
  regenShieldCooldownMult: 1.5,
  regenShieldPausePressureThreshold: 0.45,
} as const;

/** Monotonic soft-cap helper: linear up to `soft`, smooth exponential taper to `hard`. */
export function applyMonotonicMultCap(raw: number, soft: number, hard: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  if (raw <= soft) return +raw.toFixed(4);
  const headroom = Math.max(0.01, hard - soft);
  const excess = raw - soft;
  const damped = soft + headroom * (1 - Math.exp(-excess / Math.max(0.25, headroom * 1.25)));
  return Math.min(hard, +damped.toFixed(4));
}

/** Diminishing-return forge multiplier: full step for levels 1..3, decaying step beyond level 3. */
export function computeDiminishingForgeMultiplier(level: number, stepPerLevel: number): number {
  const safeLvl = Math.max(0, Number.isFinite(level) ? Math.floor(level) : 0);
  if (safeLvl <= 0 || stepPerLevel <= 0) return 1;
  let totalBonus = 0;
  let step = stepPerLevel;
  for (let i = 1; i <= safeLvl; i++) {
    if (i > FORGE_CAPS.linearLevels) {
      step *= FORGE_CAPS.postLinearDecay;
    }
    totalBonus += step;
  }
  return +(1 + totalBonus).toFixed(4);
}

/** Tiered core weapon forge bonus per level: +18% (Lv 1-3), +9% (Lv 4-5), +4% (Lv 6+). */
export function getCoreForgeTierBonus(currentLevel: number): number {
  const safeLvl = Math.max(0, Number.isFinite(currentLevel) ? Math.floor(currentLevel) : 0);
  if (safeLvl < 3) return FORGE_CAPS.coreTier1Bonus;
  if (safeLvl < 5) return FORGE_CAPS.coreTier2Bonus;
  return FORGE_CAPS.coreTier3Bonus;
}

/** Effective forged step multiplier when applying an incremental core-weapon forge upgrade (+18%/+9%/+4%). */
export function getCoreForgeIncrementalStep(currentLevel: number, baseFactor?: number): number {
  const tierBonus = getCoreForgeTierBonus(currentLevel);
  if (baseFactor === undefined) return +(1 + tierBonus).toFixed(4);
  const requested = Math.max(0, baseFactor - 1);
  return +(1 + Math.min(requested, tierBonus)).toFixed(4);
}

/** Diminishing-return incremental step for exotic weapon Blacksmith paths (tapers after level 3). */
export function getExoticForgeIncrementalStep(currentLevel: number, baseFactor: number): number {
  const bonus = Math.max(0, baseFactor - 1);
  if (currentLevel < FORGE_CAPS.linearLevels) return +(1 + bonus).toFixed(4);
  const over = currentLevel - FORGE_CAPS.linearLevels + 1;
  return +(1 + bonus * Math.pow(FORGE_CAPS.postLinearDecay, over)).toFixed(4);
}

/** Soft/hard caps `exoticDamageMult` (soft 1.65x / hard 2.25x). */
export function capExoticDamageMult(rawMult: number): number {
  return applyMonotonicMultCap(rawMult, FORGE_CAPS.exoticSoftMult, FORGE_CAPS.exoticHardMult);
}

/** Bounds effective core-weapon base damage strictly at the 2.10x hard forge ceiling. */
export function capCoreWeaponDamage(currentDamage: number, baseWeaponDamage: number): number {
  const safeBase = Math.max(1, baseWeaponDamage);
  const hardCeiling = Math.max(1, Math.round(safeBase * FORGE_CAPS.coreHardMult));
  return Math.min(hardCeiling, Math.max(1, Math.round(currentDamage)));
}

/** Hard caps player crit chance at 70%. */
export function capCritChance(rawChance: number): number {
  if (!Number.isFinite(rawChance) || rawChance <= 0) return 0;
  return Math.min(CRIT_CAPS.maxChance, +rawChance.toFixed(4));
}

/** Soft caps player crit multiplier from 2.4x toward a 3.25x hard ceiling. */
export function capCritMultiplier(rawMultiplier: number): number {
  if (!Number.isFinite(rawMultiplier) || rawMultiplier <= 1) return 1;
  return applyMonotonicMultCap(rawMultiplier, CRIT_CAPS.multSoftThreshold, CRIT_CAPS.multHardMax);
}

/**
 * Caps accumulated projectile or hitscan pierce/bounce damage amplification at <= 1.85x
 * of the initial shot damage.
 */
export function clampProjectileAmplifiedDamage(
  projOrInitialDamage: ProjectileEntity | number,
  candidateDamage: number,
): number {
  let initial: number;
  if (typeof projOrInitialDamage === 'number') {
    initial = Math.max(1, Number.isFinite(projOrInitialDamage) ? projOrInitialDamage : 1);
  } else {
    initial = Math.max(1, projOrInitialDamage.initialDamage > 0 ? projOrInitialDamage.initialDamage : projOrInitialDamage.damage);
    if (projOrInitialDamage.initialDamage <= 0) projOrInitialDamage.initialDamage = initial;
  }
  const ceiling = Math.max(1, Math.round(initial * PROJECTILE_CAPS.maxAmplifyMult));
  return Math.min(ceiling, Math.max(1, Math.round(candidateDamage)));
}

/** Enforces minimum offensive relic internal cooldown (>= 0.18s). */
export function clampOffensiveRelicIcd(cooldownSec: number): number {
  return Math.max(PROC_AND_CADENCE_CAPS.minOffensiveRelicIcdSec, cooldownSec);
}

/**
 * Enforces the anti-infinite-fire mana return ceiling:
 * Normal hits never refund more than 75% of the weapon's mana cost.
 * Crit/reflex bonuses may exceed 75% only when the 0.35s ICD is ready.
 */
export function computeCappedHitManaRefund(
  player: PlayerEntity,
  rawRefund: number,
  shotManaCost: number,
  isCritOrReflex = false,
): number {
  if (!Number.isFinite(rawRefund) || rawRefund <= 0) return 0;
  const safeCost = Math.max(0, Number.isFinite(shotManaCost) ? shotManaCost : 0);
  if (safeCost <= 0) return Math.round(rawRefund);

  const normalCap = Math.floor(safeCost * MANA_RETURN_CAPS.maxHitRefundRatio);
  if (isCritOrReflex) {
    const icd = player.critManaRefundIcdTimer ?? 0;
    if (icd <= 0) {
      player.critManaRefundIcdTimer = MANA_RETURN_CAPS.critReflexIcdSec;
      return Math.min(Math.round(rawRefund), Math.max(normalCap, Math.round(safeCost * 1.05)));
    }
  }
  return Math.min(Math.round(rawRefund), normalCap);
}

/** Shared per-room combat heal cap across relics, weapons, active skills, and pets. */
export function getRoomCombatHealBudget(stageNumber: number): number {
  return stageNumber >= 3
    ? SUSTAIN_CAPS.roomCombatHealBudgetStage3Plus
    : SUSTAIN_CAPS.roomCombatHealBudgetStages1To2;
}

/**
 * Attempts to grant in-combat HP healing while enforcing the shared per-room hard budget
 * (1 heal in Stages 1-2, 2 heals in Stage 3+). Returns actual HP healed (0 if capped/full).
 */
export function tryConsumeRoomCombatHeal(
  world: World,
  player: PlayerEntity,
  amount = 1,
  floatingLabel?: string,
  color: string = HEAL_HEX,
): number {
  if (amount <= 0 || player.hp <= 0 || player.hp >= player.maxHp) return 0;
  const budget = getRoomCombatHealBudget(world.room.floorNumber);
  const used = player.roomCombatHealsUsed ?? 0;
  const remaining = Math.max(0, budget - used);
  if (remaining <= 0) return 0;

  const missing = player.maxHp - player.hp;
  const grant = Math.min(amount, remaining, missing);
  if (grant <= 0) return 0;

  player.roomCombatHealsUsed = used + grant;
  player.hp = Math.min(player.maxHp, player.hp + grant);
  player.trailHp = Math.max(player.trailHp, player.hp);
  if (floatingLabel) {
    world.spawnFloatingText(player.x, player.y - 34, floatingLabel, color, 'reward', 1.04);
  }
  return grant;
}

/** Evaluates punitive 6-HP vitality drop rules for defeated enemies. */
export function resolveEnemyVitalityDrop(world: World, enemy: EnemyEntity): number {
  if (enemy.isBoss) return SUSTAIN_CAPS.bossVitalityHealValue;
  if (enemy.isElite) {
    const hurtPlayer = world.players.some(
      (p) => p.hp > 0 && p.hp / Math.max(1, p.maxHp) <= SUSTAIN_CAPS.eliteVitalityMaxHpRatio,
    );
    if (hurtPlayer && world.rngs.loot.chance(SUSTAIN_CAPS.eliteVitalityDropChance)) {
      return 1;
    }
    return 0;
  }
  return 0;
}

/** Returns true when a player's regenerative shield recharge must pause due to anti-static pressure. */
export function isPlayerRegenShieldPaused(player: PlayerEntity): boolean {
  return (
    (player.pressureLevel ?? 0) >= SUSTAIN_CAPS.regenShieldPausePressureThreshold ||
    (player.shieldRegenBlockedTimer ?? 0) > 0
  );
}
