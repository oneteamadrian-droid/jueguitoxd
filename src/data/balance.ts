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
  /** Base HP multiplier at Stage 1 (2.6x) scaling +0.25/stage up to a 4.6x hard cap. */
  stage1HpMult: 2.6,
  stageHpStepPerStage: 0.25,
  maxStageHpMult: 4.6,
  /** Additional per-stage factor applied on top of stage boss multiplier in createEnemy. */
  bossExtraStageFactor: 0.1,
  /** Hard single-hit ceiling on bosses (~14% of max HP) so no build deletes a boss in 1 hit. */
  singleHitMaxHpRatio: 0.14,
  /** Rolling 1-second DPS window above which extreme burst damage is softly dampened. */
  dpsWindowSec: 1.0,
  dpsSoftThresholdRatio: 0.28,
  dpsExcessScale: 0.42,
} as const;

export const STAGE_SCALING = {
  /** +16% enemy HP per stage plus gentle room-in-stage step (tense TTK without HP sponges). */
  enemyHpPerStage: 0.16,
  enemyHpPerRoomInStage: 0.04,
  /** +20% base enemy projectile speed from Stage 1, scaling +7%/stage up to 1.48x readable cap. */
  enemyProjSpeedBase: 1.2,
  enemyProjSpeedPerStage: 0.07,
  enemyProjSpeedCap: 1.48,
  /** Shorter enemy attack cooldowns each stage (capped for fairness). */
  enemyCadencePerStage: 0.06,
  enemyCadenceMinMult: 0.68,
  /** Progressive squad density bonus per stage. */
  extraEnemiesPerStage: 0.65,
  maxStageExtraEnemies: 5,
} as const;

export const PLAYER_DAMAGE_SOFT_CAP = {
  /** Linear up to 1.8x base damage; smooth logarithmic diminishing returns capped at 4.2x. */
  threshold: 1.8,
  slope: 0.95,
  hardMax: 4.2,
} as const;

export const ANTI_CAMPING_BALANCE = {
  /** Stage 1 minimum net displacement (px) over sliding 2.2s window to avoid anti-static lock. */
  radiusPx: 135,
  /** Sliding displacement tracking window (s). */
  windowSec: 2.2,
  /** Seconds before anti-static pressure ramps up. */
  triggerSec: 1.1,
  /** Seconds after trigger to reach full tactical pressure (1.0). */
  rampSec: 1.5,
  /** Max predictive lead-shot time (s) applied by ranged enemies under anti-static Level 1+. */
  maxLeadSec: 0.48,
  /** Angular flanking acceleration boost for skirmishers when player is static. */
  flankSpeedBoost: 0.28,
  /** Cooldown tightening factor under anti-static Level 1+ pressure. */
  cadenceTightenMult: 0.72,
} as const;

export const ECONOMY_BALANCE = {
  /** Tight starting gold calibrated so Stage 1 Rooms 1-4 accumulate ~55-85 AU before Boss 1. */
  startingGold: 10,
  sandboxStartingGold: 120,
  /** Stage 1 normal enemy yields 2 AU (~14 AU per denser combat room), scaling cleanly in Stages 2-5. */
  normalBaseGold: 1.35,
  normalGoldPerStage: 0.95,
  normalGoldPerRoom: 0.06,
  /** Focused gold payouts on elites, risk mutators, and bosses. */
  eliteDropCount: 2,
  eliteBaseGoldPerShard: 3,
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
  baseDamage: 22,
  baseCooldown: 0.16,
  projectileSpeed: 920,
  stacksToDetonate: 5,
  upgradedStacksToDetonate: 4,
  stackDurationSec: 3.8,
  detonationRadius: 88,
  detonationDamage: 64,
} as const;

/** Boss effective HP multiplier across stages (2.6 + 0.25/stage, capped at 4.6x). */
export function getBossHpStageMultiplier(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  return Math.min(
    BOSS_BALANCE.maxStageHpMult,
    +(BOSS_BALANCE.stage1HpMult + (s - 1) * BOSS_BALANCE.stageHpStepPerStage).toFixed(3),
  );
}

/** Stage enemy HP multiplier (+22% per stage + light room progression). */
export function getStageEnemyHpMultiplier(stageNumber: number, roomInStage = 1): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  const r = Math.max(1, Number.isFinite(roomInStage) ? Math.floor(roomInStage) : 1);
  return +(1 + (s - 1) * STAGE_SCALING.enemyHpPerStage + (r - 1) * STAGE_SCALING.enemyHpPerRoomInStage).toFixed(3);
}

/** Stage enemy projectile speed multiplier (1.20x at Stage 1, +7%/stage, capped at 1.48x). */
export function getStageEnemyProjSpeedMultiplier(stageNumber: number): number {
  const s = Math.max(1, Number.isFinite(stageNumber) ? Math.floor(stageNumber) : 1);
  return Math.min(
    STAGE_SCALING.enemyProjSpeedCap,
    +(STAGE_SCALING.enemyProjSpeedBase + (s - 1) * STAGE_SCALING.enemyProjSpeedPerStage).toFixed(3),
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

/**
 * Anti-snowball RPG attribute, weapon mastery, and Luck diminishing-return curves.
 * Linear for the first few points, then smooth logarithmic tapering toward strict ceilings
 * so Stage 1 stays tense and high-level profiles enhance builds without trivializing combat.
 */
export const RPG_BALANCE = {
  maxLevel: 50,
  attributePointsPerLevel: 2,
  maxAttributePointsPerStat: 30,
  factionMin: -100,
  factionMax: 100,
  luckMaxRarityShift: 0.42,
  maxItemDamageMult: 1.55,
  maxItemFireRateBonus: 0.42,
  maxItemCritBonus: 0.28,
  maxMasteryRank: 5,
  masteryXpThresholds: [0, 110, 290, 580, 1020, 1650] as readonly number[],
  attributes: {
    strength: {
      baseDamagePerPt: 0.016,
      baseDamageSoftPt: 6,
      baseDamageCap: 0.22,
      meleeDamagePerPt: 0.032,
      meleeDamageSoftPt: 6,
      meleeDamageCap: 0.44,
      knockbackPerPt: 0.025,
      knockbackSoftPt: 6,
      knockbackCap: 0.32,
    },
    dexterity: {
      fireRatePerPt: 0.02,
      fireRateSoftPt: 6,
      fireRateCap: 0.26,
      moveSpeedPerPt: 0.014,
      moveSpeedSoftPt: 6,
      moveSpeedCap: 0.18,
      dashCdPerPt: 0.018,
      dashCdSoftPt: 6,
      dashCdCap: 0.22,
      critChancePerPt: 0.0085,
      critChanceSoftPt: 8,
      critChanceCap: 0.14,
    },
    intellect: {
      maxManaPerPt: 4.5,
      maxManaSoftPt: 8,
      maxManaCap: 65,
      manaRegenPerPt: 0.24,
      manaRegenSoftPt: 8,
      manaRegenCap: 3.4,
      elementalPotencyPerPt: 0.026,
      elementalPotencySoftPt: 6,
      elementalPotencyCap: 0.35,
    },
    vigor: {
      maxHpPerPt: 0.28,
      maxHpSoftPt: 8,
      maxHpCap: 4,
      healEfficiencyPerPt: 0.03,
      healEfficiencySoftPt: 6,
      healEfficiencyCap: 0.36,
      invulnSecPerPt: 0.028,
      invulnSecSoftPt: 6,
      invulnSecCap: 0.34,
    },
    luck: {
      rarityShiftPerPt: 0.035,
      rarityShiftSoftPt: 6,
      rarityShiftCap: 0.42,
      critChancePerPt: 0.0045,
      critChanceSoftPt: 8,
      critChanceCap: 0.08,
      goldBonusPerPt: 0.02,
      goldBonusSoftPt: 6,
      goldBonusCap: 0.26,
      secretChancePerPt: 0.016,
      secretChanceSoftPt: 6,
      secretChanceCap: 0.2,
    },
  },
} as const;

/**
 * Monotonic diminishing-return curve for RPG attributes:
 * linear up to `softThreshold` points, then logarithmic tapering bounded strictly by `hardCap`.
 */
export function computeAttributeCurve(
  points: number,
  ratePerPoint: number,
  softThreshold: number,
  hardCap: number,
): number {
  const safePts = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  if (safePts <= 0 || ratePerPoint <= 0 || hardCap <= 0) return 0;
  if (safePts <= softThreshold) {
    return Math.min(hardCap, +(safePts * ratePerPoint).toFixed(4));
  }
  const linearBase = softThreshold * ratePerPoint;
  const remainingHeadroom = Math.max(0, hardCap - linearBase);
  const excess = safePts - softThreshold;
  const tail = remainingHeadroom * (1 - Math.exp(-excess / Math.max(4, softThreshold * 1.45)));
  return Math.min(hardCap, +(linearBase + tail).toFixed(4));
}

/** Diminishing-return Luck shift for loot rarity weighting; never reaches 1.0 or guarantees top tier. */
export function computeLuckRarityShift(luckPoints: number, factionBonus = 0): number {
  const cfg = RPG_BALANCE.attributes.luck;
  const raw = computeAttributeCurve(luckPoints, cfg.rarityShiftPerPt, cfg.rarityShiftSoftPt, cfg.rarityShiftCap);
  const safeFaction = Number.isFinite(factionBonus) ? Math.max(0, factionBonus) : 0;
  return Math.min(RPG_BALANCE.luckMaxRarityShift + 0.12, +(raw + safeFaction).toFixed(4));
}

/**
 * Explicit soft caps and anti-inflation limits for the Persistent 8-Slot Equipment System.
 * Keeps base 6 HP, self-damage, and 14% boss single-hit cap intact while giving tactical depth.
 */
export const EQUIPMENT_BALANCE = {
  maxInventorySize: 48,
  maxGearShieldCharges: 1,
  minTriggerCooldownSec: 0.45,
  maxGearProcsPerTick: 4,
  softCaps: {
    damagePct: { soft: 0.16, hard: 0.28 },
    fireRatePct: { soft: 0.14, hard: 0.24 },
    critChance: { soft: 0.1, hard: 0.18 },
    cdrPct: { soft: 0.14, hard: 0.24 },
    mitigationPct: { soft: 0.12, hard: 0.22 },
    moveSpeedPct: { soft: 0.1, hard: 0.18 },
  },
} as const;

/**
 * Smooth monotonic soft cap for equipment contributions:
 * linear up to `soft`, logarithmic taper strictly bounded by `hard`.
 * Negative trade-off values pass through safely bounded below 0.
 */
export function applyEquipmentSoftCap(raw: number, soft: number, hard: number): number {
  if (!Number.isFinite(raw) || raw === 0) return 0;
  if (raw < 0) return Math.max(-hard, +raw.toFixed(4));
  if (raw <= soft) return +raw.toFixed(4);
  const headroom = Math.max(0.001, hard - soft);
  const excess = raw - soft;
  const damped = soft + headroom * (1 - Math.exp(-excess / Math.max(0.04, soft * 1.15)));
  return Math.min(hard, +damped.toFixed(4));
}

export const BLACKSMITH_BALANCE = {
  maxUpgradeLevel: 5,
  maxSocketsHardCap: 3,
  upgradeStatScaleByLevel: [0, 0.08, 0.15, 0.21, 0.26, 0.3] as readonly number[],
  upgradeSlagBaseCost: [12, 22, 36, 56, 84] as readonly number[],
  upgradeEssenceBaseCost: [0, 0, 2, 4, 7] as readonly number[],
  dismantleRefundRatio: 0.5,
  unsocketSlagCost: 8,
  doctrineThresholds: [3, 5, 7] as readonly [number, number, number],
  doctrineMinSources: [2, 2, 3] as readonly [number, number, number],
} as const;


