import assert from 'node:assert/strict';
import test from 'node:test';
import { DESCENT_RULES } from './descent';
import { FURNACE_AFTER, FURNACE_RULES } from './furnace';
import { BOSS_BALANCE, PLAYER_DAMAGE_SOFT_CAP } from './balance';
import { CRUCIBLE_CODEX_UNLOCK_THRESHOLD, CRUCIBLE_ENEMY_HP_MULT, CRUCIBLE_MAX_LEVEL, CRUCIBLE_PRECONQUEST_MAX_LEVEL, RIFT_PRESSURE_MAX, RIFT_PRESSURE_MIN } from './crucibleMutators';
import { computeDoorGoldReward, DOOR_REWARD_BALANCE } from './doorRewards';
import { ENCOUNTER_CONSTANTS } from './encounters';
import { FEEL } from './feel';
import { MATERIAL_DROP_BONUS, MAX_RULE_AFFIXES_PER_ELITE, REINFORCEMENT_THRESHOLD_MAX, RIFT_PRESSURE_RULES } from './riftPressureRules';
import { VISUAL_PALETTE_BALANCE } from './visualPalette';
import { CATALYST_REQUIRED_TIER, PEAK_MOMENT_CONFIG, SYNERGY_PROC_ICDS, SYNERGY_SOURCE_CAPS, SYNERGY_TIER_THRESHOLDS, SYNERGY_VFX_POLICY } from './synergyBalance';
import { ATMOSPHERE_CONFIG } from '../systems/atmosphereAndCamera';
import { WEATHER_BUDGET_CONFIG } from '../systems/atmosphereWeather';
import { FACTION_ALLY_HUB_DISCOUNT_PCT, FACTION_ALLY_THRESHOLD, FACTION_FAVORITE_THRESHOLD, FACTION_RIVAL_HUNTER_CHANCE, FACTION_RIVAL_THRESHOLD } from '../systems/factionWorldState';

const LOCKED_NUMBERS: ReadonlyArray<readonly [string, unknown, unknown]> = [
  ['synergy.tierThresholds', SYNERGY_TIER_THRESHOLDS, [2, 3, 5]],
  ['synergy.catalystRequiredTier', CATALYST_REQUIRED_TIER, 2],
  ['synergy.maxTagsPerRelicId', SYNERGY_SOURCE_CAPS.maxTagsPerRelicId, 2],
  ['synergy.icd.catalystGlobalSec', SYNERGY_PROC_ICDS.catalystGlobalSec, 0.55],
  ['synergy.icd.parryEchoSec', SYNERGY_PROC_ICDS.parryEchoSec, 0.55],
  ['synergy.icd.overheatVentSec', SYNERGY_PROC_ICDS.overheatVentSec, 0.85],
  ['synergy.peak.cooldownSec', PEAK_MOMENT_CONFIG.cooldownSec, 12.0],
  ['synergy.peak.defaultDurationSec', PEAK_MOMENT_CONFIG.defaultDurationSec, 4.5],
  ['synergy.peak.extendedDurationSec', PEAK_MOMENT_CONFIG.extendedDurationSec, 5.0],
  ['synergy.peak.guardDomeMaxAbsorbs', PEAK_MOMENT_CONFIG.guardDomeMaxAbsorbs, 12],
  ['synergy.vfx.maxContinuousAreaOpacity', SYNERGY_VFX_POLICY.maxContinuousAreaOpacity, 0.45],
  ['synergy.vfx.lowHpThreshold', SYNERGY_VFX_POLICY.lowHpThreshold, 2],
  ['crucible.enemyHpMult', CRUCIBLE_ENEMY_HP_MULT, 1.0],
  ['crucible.maxLevel', CRUCIBLE_MAX_LEVEL, 6],
  ['crucible.preconquestMaxLevel', CRUCIBLE_PRECONQUEST_MAX_LEVEL, 2],
  ['crucible.codexUnlockThreshold', CRUCIBLE_CODEX_UNLOCK_THRESHOLD, 14],
  ['crucible.riftPressureMin', RIFT_PRESSURE_MIN, 0],
  ['crucible.riftPressureMax', RIFT_PRESSURE_MAX, 5],
  ['riftPressure.p1AttackTokenBonus', RIFT_PRESSURE_RULES.attackTokenBonus, 1],
  ['riftPressure.p2ExtraEliteAffixes', RIFT_PRESSURE_RULES.extraEliteAffixes, 1],
  ['riftPressure.p3RegularDeathChance', RIFT_PRESSURE_RULES.detonation.regularDeathChance, 0.25],
  ['riftPressure.p3TelegraphSec', RIFT_PRESSURE_RULES.detonation.telegraphSec, 0.85],
  ['riftPressure.p3RadiusPx', RIFT_PRESSURE_RULES.detonation.radiusPx, 96],
  ['riftPressure.p3PlayerDamage', RIFT_PRESSURE_RULES.detonation.playerDamage, 1],
  ['riftPressure.p3EnemyMaxHpFraction', RIFT_PRESSURE_RULES.detonation.enemyMaxHpFraction, 0.25],
  ['riftPressure.p4ReinforcementThresholdBonus', RIFT_PRESSURE_RULES.reinforcementThresholdBonus, 0.1],
  ['riftPressure.p4SlagMultiplier', RIFT_PRESSURE_RULES.slagMultiplier, 1.25],
  ['encounters.reinforcementThresholdMax', REINFORCEMENT_THRESHOLD_MAX, 0.65],
  ['elites.maxRuleAffixes', MAX_RULE_AFFIXES_PER_ELITE, 3],
  ['materials.slagPerPoint', MATERIAL_DROP_BONUS.slagPerPoint, 3],
  ['materials.maxPoints', MATERIAL_DROP_BONUS.maxPoints, 4],
  ['faction.allyThreshold', FACTION_ALLY_THRESHOLD, 40],
  ['faction.favoriteThreshold', FACTION_FAVORITE_THRESHOLD, 80],
  ['faction.rivalThreshold', FACTION_RIVAL_THRESHOLD, -25],
  ['faction.allyHubDiscountPct', FACTION_ALLY_HUB_DISCOUNT_PCT, 0.2],
  ['faction.rivalHunterChance', FACTION_RIVAL_HUNTER_CHANCE, 0.35],
  ['balance.damageSoftCapThreshold', PLAYER_DAMAGE_SOFT_CAP.threshold, 1.8],
  ['balance.damageSoftCapHardMax', PLAYER_DAMAGE_SOFT_CAP.hardMax, 4.2],
  ['balance.bossSingleHitMaxHpRatio', BOSS_BALANCE.singleHitMaxHpRatio, 0.14],
  ['encounters.roomMutatorChance', ENCOUNTER_CONSTANTS.roomMutatorChance, 0.45],
  ['encounters.cursedBountyGoldMult', ENCOUNTER_CONSTANTS.cursedBountyGoldMult, 1.8],
  ['doorRewards.goldBase', DOOR_REWARD_BALANCE.goldBase, 40],
  ['doorRewards.goldPerStage', DOOR_REWARD_BALANCE.goldPerStage, 12],
  ['doorRewards.mutatedGoldMult', DOOR_REWARD_BALANCE.mutatedGoldMult, 1.35],
  ['doorRewards.goldByStage', [1, 2, 3, 4, 5].map((s) => computeDoorGoldReward(s, false)), [52, 64, 76, 88, 100]],
  ['doorRewards.mutatedGoldByStage', [1, 2, 3, 4, 5].map((s) => computeDoorGoldReward(s, true)), [70, 86, 103, 119, 135]],
  ['doorRewards.forgeUses', DOOR_REWARD_BALANCE.forgeUses, 1],
  ['doorRewards.mutatedForgeUses', DOOR_REWARD_BALANCE.mutatedForgeUses, 2],
  ['doorRewards.mutatedWeaponRarityShift', DOOR_REWARD_BALANCE.mutatedWeaponRarityShift, 1],
  ['doorRewards.mutatedRelicTier', DOOR_REWARD_BALANCE.mutatedRelicTier, 'rare_epic'],
  ['camera.baseZoom', FEEL.camera.baseZoom, 1.32],
  ['camera.bossZoom', FEEL.camera.bossZoom, 1.28],
  ['camera.maxLookaheadPx', FEEL.camera.maxLookaheadPx, 92],
  ['camera.lookAheadCapPcPx', ATMOSPHERE_CONFIG.lookAheadCapPcPx, 55],
  ['camera.lookAheadCapMobilePx', ATMOSPHERE_CONFIG.lookAheadCapMobilePx, 30],
  ['camera.bossPlayerWeight', ATMOSPHERE_CONFIG.bossPlayerWeight, 0.72],
  ['shake.maxOffsetPxPc', FEEL.shake.maxOffsetPxPc, 10],
  ['shake.maxOffsetPxMobile', FEEL.shake.maxOffsetPxMobile, 6],
  ['hitstop.maxDurationSec', FEEL.hitstop.maxDurationSec, 0.12],
  ['hitstop.globalIcdSec', FEEL.hitstop.globalIcdSec, 0.18],
  ['hitstop.killBoss', FEEL.hitstop.killBoss, 0.11],
  ['hitstop.perfectParry', FEEL.hitstop.perfectParry, 0.075],
  ['weather.poolCapPc', WEATHER_BUDGET_CONFIG.weatherPoolCapPc, 72],
  ['weather.poolCapMobile', WEATHER_BUDGET_CONFIG.weatherPoolCapMobile, 28],
  ['weather.maxOpacity', WEATHER_BUDGET_CONFIG.weatherMaxOpacity, 0.35],
  ['descent.doorClearPx', DESCENT_RULES.doorClearPx, 230],
  ['descent.lastDoorSec', DESCENT_RULES.doorClearSec[4], 8],
  ['descent.cageSec', DESCENT_RULES.cageSec, 50],
  ['descent.scalePool', DESCENT_RULES.scalePool, 56],
  ['descent.breathPx', [DESCENT_RULES.breath.calmPx, DESCENT_RULES.breath.pantPx], [88, 330]],
  ['descent.ammoMult', DESCENT_RULES.ammoMult, { 1: 1, 2: 0.5, 3: 0, 4: 0, 5: 0 }],
  ['furnace.weaponMult', [FURNACE_RULES.burning.weaponMult, FURNACE_RULES.doused.weaponMult, FURNACE_RULES.rekindled.weaponMult], [1.1, 1, 1]],
  ['furnace.forgeCostMult', [FURNACE_RULES.burning.forgeCostMult, FURNACE_RULES.doused.forgeCostMult, FURNACE_RULES.rekindled.forgeCostMult], [1, 1.5, 1.14]],
  ['furnace.unburntShare', FURNACE_AFTER.unburntShare, 0.55],
  ['visualPalette.minHeroConstructHueDeg', VISUAL_PALETTE_BALANCE.minHeroConstructHueDeg, 60],
];

test('Locked approved balance constants match canonical values', () => {
  for (const [label, actual, expected] of LOCKED_NUMBERS) assert.deepEqual(actual, expected, `${label} drifted`);
});
