/**
 * Centralized difficulty, combat, boss durability, soft-cap, and economy curves.
 * Pure static data + deterministic math helpers (zero DOM or runtime side effects).
 */

export interface RunEconomyState {
  blacksmithUses: number;
  healerUses: number;
  gashaponSpins: number;
  runRerolls: number;
  sealedRelicPurchases: number;
}

export function createInitialEconomyState(): RunEconomyState {
  return {
    blacksmithUses: 0,
    healerUses: 0,
    gashaponSpins: 0,
    runRerolls: 0,
    sealedRelicPurchases: 0,
  };
}

export const BOSS_BALANCE = {
  /** Base HP multiplier at Stage 1 (~2.8x) scaling cleanly up to ~4.2x at Stage 5+. */
  stage1HpMult: 2.8,
  stage5HpMult: 4.2,
  postStage5Step: 0.28,
  maxStageHpMult: 6.5,
  /** Hard single-hit ceiling on bosses (~14% of max HP) so no build deletes a boss in 1 hit. */
  singleHitMaxHpRatio: 0.14,
  /** Rolling 1-second DPS window above which extreme burst damage is softly dampened. */
  dpsWindowSec: 1.0,
  dpsSoftThresholdRatio: 0.28,
  dpsExcessScale: 0.42,
} as const;

export const STAGE_SCALING = {
  /** +22% enemy HP per stage plus gentle room-in-stage step. */
  enemyHpPerStage: 0.22,
  enemyHpPerRoomInStage: 0.06,
  /** +8% enemy projectile speed per stage, fairly capped so patterns stay readable. */
  enemyProjSpeedPerStage: 0.08,
  enemyProjSpeedCap: 1.48,
  /** Shorter enemy attack cooldowns each stage (capped for fairness). */
  enemyCadencePerStage: 0.055,
  enemyCadenceMinMult: 0.72,
  /** Progressive squad density bonus per stage. */
  extraEnemiesPerStage: 0.65,
  maxStageExtraEnemies: 5,
} as const;

export const PLAYER_DAMAGE_SOFT_CAP = {
  /** Linear up to 2.5x base damage; smooth logarithmic diminishing returns past 2.5x. */
  threshold: 2.5,
  slope: 1.35,
  hardMax: 7.5,
} as const;

export const ANTI_CAMPING_BALANCE = {
  /** Radius (px) considered "staying still / camping". */
  radiusPx: 45,
  /** Seconds inside radius before anti-camping pressure ramps up. */
  triggerSec: 1.4,
  /** Seconds after trigger to reach full tactical pressure (1.0). */
  rampSec: 1.6,
  /** Max soft lead-shot time (s) applied by ranged enemies against stationary/predictable players. */
  maxLeadSec: 0.34,
  /** Angular flanking acceleration boost for skirmishers when player camps. */
  flankSpeedBoost: 0.24,
  /** Cooldown tightening factor under max camping pressure. */
  cadenceTightenMult: 0.76,
} as const;

export const ECONOMY_BALANCE = {
  /** Tight starting gold calibrated so Stage 1 Rooms 1-4 accumulate ~55-85 AU before Boss 1. */
  startingGold: 10,
  sandboxStartingGold: 120,
  /** Stage 1 normal enemy yields 2 AU (~10-14 AU per combat room), scaling cleanly in Stages 2-5. */
  normalBaseGold: 2,
  normalGoldPerStage: 0.9,
  normalGoldPerRoom: 0.08,
  /** Focused gold payouts on elites, risk mutators, and bosses. */
  eliteDropCount: 2,
  eliteBaseGoldPerShard: 5,
  eliteGoldPerStage: 2.5,
  bossDropCount: 5,
  bossBaseGoldPerShard: 10,
  bossGoldPerStage: 4,
  crateGoldMin: 2,
  crateGoldMax: 4,
  /** Deep Weapon Forge (+55% per weapon level) + per-use Blacksmith inflation. */
  blacksmithBaseCost: 48,
  blacksmithLevelStep: 22,
  blacksmithLevelInflation: 0.55,
  blacksmithOverclockBase: 58,
  blacksmithInflationPerUse: 0.22,
  /** Paid Sealed Rare/Epic Relic gold sink (85-145 AU across Stages 1-5 + repeat inflation). */
  sealedRelicBaseCost: 85,
  sealedRelicPerStage: 15,
  sealedRelicInflationPerPurchase: 0.35,
  healerBaseCosts: {
    mend: 38,
    manaTonic: 52,
    purify: 82,
    vitality: 78,
  },
  healerInflationPerUse: 0.42,
  gashaponBaseCost: 45,
  gashaponInflationPerSpin: 0.38,
  rerollBaseCost: 35,
  rerollModalInflation: 0.5,
  rerollRunInflation: 0.18,
  /** Balanced "Skip for gold" reward (18-32 AU across stages 1-4+). */
  skipRewardBase: 18,
  skipRewardPerStage: 4,
  skipRewardMax: 32,
  /** Secret room cache bonus gold. */
  secretRoomBaseGold: 22,
  secretRoomGoldPerStage: 5,
} as const;

export const STINGER_WEAPON_BALANCE = {
  baseDamage: 14,
  baseCooldown: 0.16,
  projectileSpeed: 920,
  stacksToDetonate: 5,
  upgradedStacksToDetonate: 4,
  stackDurationSec: 3.8,
  detonationRadius: 88,
  detonationDamage: 64,
} as const;

/** Boss effective HP multiplier across stages (~2.8x Stage 1 -> ~4.2x Stage 5+). */
export function getBossHpStageMultiplier(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  if (s <= 5) {
    const t = (s - 1) / 4;
    return +(BOSS_BALANCE.stage1HpMult + (BOSS_BALANCE.stage5HpMult - BOSS_BALANCE.stage1HpMult) * t).toFixed(3);
  }
  const extra = (s - 5) * BOSS_BALANCE.postStage5Step;
  return Math.min(BOSS_BALANCE.maxStageHpMult, +(BOSS_BALANCE.stage5HpMult + extra).toFixed(3));
}

/** Stage enemy HP multiplier (+22% per stage + light room progression). */
export function getStageEnemyHpMultiplier(stageNumber: number, roomInStage = 1): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  const r = Math.max(1, Number.isFinite(roomInStage) ? Math.floor(roomInStage) : 1);
  return +(1 + (s - 1) * STAGE_SCALING.enemyHpPerStage + (r - 1) * STAGE_SCALING.enemyHpPerRoomInStage).toFixed(3);
}

/** Stage enemy projectile speed multiplier (+8% per stage, fairly capped). */
export function getStageEnemyProjSpeedMultiplier(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  return Math.min(
    STAGE_SCALING.enemyProjSpeedCap,
    +(1 + (s - 1) * STAGE_SCALING.enemyProjSpeedPerStage).toFixed(3),
  );
}

/** Stage enemy cooldown multiplier (shorter cadence on deeper stages, capped). */
export function getStageEnemyCadenceMultiplier(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  return Math.max(
    STAGE_SCALING.enemyCadenceMinMult,
    +(1 - (s - 1) * STAGE_SCALING.enemyCadencePerStage).toFixed(3),
  );
}

/** Stage tactical squad density bonus (extra enemies per room on deeper stages). */
export function getStageExtraEnemyCount(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  return Math.min(STAGE_SCALING.maxStageExtraEnemies, Math.floor((s - 1) * STAGE_SCALING.extraEnemiesPerStage));
}

/**
 * Smooth soft cap for extreme player damage multipliers.
 * Preserves linear scaling up to 2.5x, then applies monotonic logarithmic diminishing returns.
 * Never returns NaN, Infinity, or <= 0.
 */
export function applyPlayerDamageSoftCap(rawMultiplier: number): number {
  if (!Number.isFinite(rawMultiplier) || rawMultiplier <= 0) return 1;
  const { threshold, slope, hardMax } = PLAYER_DAMAGE_SOFT_CAP;
  if (rawMultiplier <= threshold) {
    return rawMultiplier;
  }
  const excess = rawMultiplier - threshold;
  const damped = threshold + slope * Math.log1p(excess / slope);
  return Math.min(hardMax, +damped.toFixed(4));
}

/**
 * Computes capped boss damage for a single hit considering both the ~14% single-hit HP cap
 * and rolling 1-second extreme DPS dampening.
 */
export function computeBossClampedDamage(
  rawDamage: number,
  bossMaxHp: number,
  recentDamageInWindow: number,
): number {
  if (!Number.isFinite(rawDamage) || rawDamage <= 0) return 0;
  const safeMaxHp = Math.max(1, Number.isFinite(bossMaxHp) ? bossMaxHp : 1);
  const singleHitCap = Math.max(1, Math.floor(safeMaxHp * BOSS_BALANCE.singleHitMaxHpRatio));
  let dmg = Math.min(rawDamage, singleHitCap);

  const softWindowCap = safeMaxHp * BOSS_BALANCE.dpsSoftThresholdRatio;
  const recent = Math.max(0, Number.isFinite(recentDamageInWindow) ? recentDamageInWindow : 0);
  if (recent + dmg > softWindowCap) {
    const freeAllowance = Math.max(0, softWindowCap - recent);
    const excess = Math.max(0, dmg - freeAllowance);
    dmg = Math.max(1, Math.round(freeAllowance + excess * BOSS_BALANCE.dpsExcessScale));
  }
  return Math.min(singleHitCap, Math.max(1, Math.round(dmg)));
}

/** Computes gold drop value per shard pickup for normal, elite, or boss enemies. */
export function computeEnemyGoldDrop(
  kind: 'normal' | 'elite' | 'boss',
  stageNumber: number,
  roomNumber: number,
  bonusMultiplier = 1,
): { shardCount: number; valuePerShard: number } {
  const s = Math.max(1, Math.floor(stageNumber));
  const r = Math.max(1, Math.floor(roomNumber));
  const mult = Math.max(0.25, Number.isFinite(bonusMultiplier) ? bonusMultiplier : 1);

  if (kind === 'boss') {
    const base = ECONOMY_BALANCE.bossBaseGoldPerShard + (s - 1) * ECONOMY_BALANCE.bossGoldPerStage;
    return {
      shardCount: ECONOMY_BALANCE.bossDropCount,
      valuePerShard: Math.max(1, Math.round(base * mult)),
    };
  }
  if (kind === 'elite') {
    const base = ECONOMY_BALANCE.eliteBaseGoldPerShard + (s - 1) * ECONOMY_BALANCE.eliteGoldPerStage;
    return {
      shardCount: ECONOMY_BALANCE.eliteDropCount,
      valuePerShard: Math.max(1, Math.round(base * mult)),
    };
  }
  const base =
    ECONOMY_BALANCE.normalBaseGold +
    (s - 1) * ECONOMY_BALANCE.normalGoldPerStage +
    (r - 1) * ECONOMY_BALANCE.normalGoldPerRoom;
  return {
    shardCount: 1,
    valuePerShard: Math.max(2, Math.round(base * mult)),
  };
}

/** Computes progressive inflated price for Blacksmith, Healer, Gashapon, or Reroll. */
export function computeInflatedCost(baseCost: number, usesCount: number, inflationStep: number): number {
  const safeBase = Math.max(1, baseCost);
  const safeUses = Math.max(0, Math.floor(usesCount));
  return Math.round(safeBase * Math.pow(1 + inflationStep, safeUses));
}

export function computeRerollCost(rerollCountInModal: number, runRerolls = 0): number {
  const modalFactor = Math.pow(1 + ECONOMY_BALANCE.rerollModalInflation, Math.max(0, rerollCountInModal));
  const runFactor = 1 + Math.max(0, runRerolls) * ECONOMY_BALANCE.rerollRunInflation;
  return Math.round(ECONOMY_BALANCE.rerollBaseCost * modalFactor * runFactor);
}

export function computeSkipGoldReward(stageNumber: number): number {
  const s = Math.max(1, Math.floor(stageNumber));
  return Math.min(
    ECONOMY_BALANCE.skipRewardMax,
    ECONOMY_BALANCE.skipRewardBase + (s - 1) * ECONOMY_BALANCE.skipRewardPerStage,
  );
}

/**
 * Deep Weapon Forge gold sink: aggressive +55% exponential scaling per weapon level
 * plus Blacksmith per-use inflation so late-run excess gold has a deep high-value sink.
 */
export function computeDeepForgeCost(
  baseCost: number,
  weaponLevel: number,
  blacksmithUses = 0,
): number {
  const safeBase = Math.max(1, baseCost);
  const safeLvl = Math.max(0, Math.floor(weaponLevel));
  const safeUses = Math.max(0, Math.floor(blacksmithUses));
  const levelFactor = Math.pow(1 + ECONOMY_BALANCE.blacksmithLevelInflation, safeLvl);
  const useFactor = Math.pow(1 + ECONOMY_BALANCE.blacksmithInflationPerUse, safeUses);
  return Math.round(safeBase * levelFactor * useFactor);
}

/**
 * Paid Sealed Relic gold sink (85-145 AU scaled by stage + repeat purchase inflation),
 * opening a guaranteed Rare/Epic relic draft.
 */
export function computeSealedRelicCost(stageNumber: number, sealedRelicPurchases = 0): number {
  const s = Math.max(1, Math.floor(stageNumber));
  const stageBase = ECONOMY_BALANCE.sealedRelicBaseCost + (s - 1) * ECONOMY_BALANCE.sealedRelicPerStage;
  return computeInflatedCost(
    stageBase,
    sealedRelicPurchases,
    ECONOMY_BALANCE.sealedRelicInflationPerPurchase,
  );
}
