import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSS_BALANCE, PLAYER_DAMAGE_SOFT_CAP } from './balance';
import {
  CRUCIBLE_CODEX_UNLOCK_THRESHOLD,
  CRUCIBLE_ENEMY_HP_MULT,
  CRUCIBLE_MAX_LEVEL,
  CRUCIBLE_PRECONQUEST_MAX_LEVEL,
  RIFT_PRESSURE_MAX,
  RIFT_PRESSURE_MIN,
} from './crucibleMutators';
import { computeDoorGoldReward, DOOR_REWARD_BALANCE } from './doorRewards';
import { ENCOUNTER_CONSTANTS } from './encounters';
import { FEEL } from './feel';
import {
  MATERIAL_DROP_BONUS,
  MAX_RULE_AFFIXES_PER_ELITE,
  REINFORCEMENT_THRESHOLD_MAX,
  RIFT_PRESSURE_RULES,
} from './riftPressureRules';
import { VISUAL_PALETTE_BALANCE } from './visualPalette';
import {
  CATALYST_REQUIRED_TIER,
  PEAK_MOMENT_CONFIG,
  SYNERGY_PROC_ICDS,
  SYNERGY_SOURCE_CAPS,
  SYNERGY_TIER_THRESHOLDS,
  SYNERGY_VFX_POLICY,
} from './synergyBalance';
import { ATMOSPHERE_CONFIG } from '../systems/atmosphereAndCamera';
import { WEATHER_BUDGET_CONFIG } from '../systems/atmosphereWeather';
import {
  FACTION_ALLY_HUB_DISCOUNT_PCT,
  FACTION_ALLY_THRESHOLD,
  FACTION_FAVORITE_THRESHOLD,
  FACTION_RIVAL_HUNTER_CHANCE,
  FACTION_RIVAL_THRESHOLD,
} from '../systems/factionWorldState';

/**
 * Structural balance invariants (ranges, ordering and safety caps).
 * Tuning numbers may evolve freely during playtesting without breaking CI,
 * as long as core gameplay and readability invariants remain intact.
 */
test('Combat, damage and anti-HP-bloat invariants hold', () => {
  assert.equal(CRUCIBLE_ENEMY_HP_MULT, 1.0, 'Crucible pressure must not bloat enemy HP');
  assert.ok(PLAYER_DAMAGE_SOFT_CAP.threshold > 1 && PLAYER_DAMAGE_SOFT_CAP.threshold < PLAYER_DAMAGE_SOFT_CAP.hardMax);
  assert.ok(PLAYER_DAMAGE_SOFT_CAP.hardMax <= 6.0, 'Damage hard cap must stay bounded');
  assert.ok(BOSS_BALANCE.singleHitMaxHpRatio > 0 && BOSS_BALANCE.singleHitMaxHpRatio <= 0.25);
});

test('Synergy, catalyst and Peak Moment progression invariants hold', () => {
  assert.equal(SYNERGY_TIER_THRESHOLDS.length, 3);
  assert.ok(SYNERGY_TIER_THRESHOLDS[0] > 0);
  assert.ok(SYNERGY_TIER_THRESHOLDS[0] < SYNERGY_TIER_THRESHOLDS[1]);
  assert.ok(SYNERGY_TIER_THRESHOLDS[1] < SYNERGY_TIER_THRESHOLDS[2]);
  assert.ok(CATALYST_REQUIRED_TIER >= 1 && CATALYST_REQUIRED_TIER <= SYNERGY_TIER_THRESHOLDS[1]);
  assert.ok(SYNERGY_SOURCE_CAPS.maxTagsPerRelicId >= 1 && SYNERGY_SOURCE_CAPS.maxTagsPerRelicId <= 4);

  assert.ok(SYNERGY_PROC_ICDS.catalystGlobalSec > 0 && SYNERGY_PROC_ICDS.catalystGlobalSec <= 2);
  assert.ok(SYNERGY_PROC_ICDS.parryEchoSec > 0 && SYNERGY_PROC_ICDS.parryEchoSec <= 2);
  assert.ok(SYNERGY_PROC_ICDS.overheatVentSec > 0 && SYNERGY_PROC_ICDS.overheatVentSec <= 3);

  assert.ok(PEAK_MOMENT_CONFIG.defaultDurationSec > 0);
  assert.ok(PEAK_MOMENT_CONFIG.extendedDurationSec >= PEAK_MOMENT_CONFIG.defaultDurationSec);
  assert.ok(PEAK_MOMENT_CONFIG.cooldownSec > PEAK_MOMENT_CONFIG.extendedDurationSec);
  assert.ok(PEAK_MOMENT_CONFIG.guardDomeMaxAbsorbs >= 1);
  assert.ok(SYNERGY_VFX_POLICY.maxContinuousAreaOpacity > 0 && SYNERGY_VFX_POLICY.maxContinuousAreaOpacity <= 0.6);
  assert.ok(SYNERGY_VFX_POLICY.lowHpThreshold >= 1);
});

test('Crucible, Rift Pressure, faction and economy ordering invariants hold', () => {
  assert.ok(CRUCIBLE_PRECONQUEST_MAX_LEVEL >= 1 && CRUCIBLE_PRECONQUEST_MAX_LEVEL < CRUCIBLE_MAX_LEVEL);
  assert.ok(CRUCIBLE_CODEX_UNLOCK_THRESHOLD >= 1);
  assert.ok(RIFT_PRESSURE_MIN >= 0 && RIFT_PRESSURE_MIN < RIFT_PRESSURE_MAX);
  assert.ok(RIFT_PRESSURE_RULES.attackTokenBonus >= 1);
  assert.ok(RIFT_PRESSURE_RULES.extraEliteAffixes >= 1 && MAX_RULE_AFFIXES_PER_ELITE >= RIFT_PRESSURE_RULES.extraEliteAffixes);
  assert.ok(RIFT_PRESSURE_RULES.detonation.regularDeathChance > 0 && RIFT_PRESSURE_RULES.detonation.regularDeathChance <= 1);
  assert.ok(RIFT_PRESSURE_RULES.detonation.telegraphSec >= 0.4 && RIFT_PRESSURE_RULES.detonation.radiusPx > 0);
  assert.ok(RIFT_PRESSURE_RULES.detonation.playerDamage >= 1);
  assert.ok(RIFT_PRESSURE_RULES.detonation.enemyMaxHpFraction > 0 && RIFT_PRESSURE_RULES.detonation.enemyMaxHpFraction <= 0.5);
  assert.ok(RIFT_PRESSURE_RULES.reinforcementThresholdBonus > 0 && REINFORCEMENT_THRESHOLD_MAX <= 0.9);
  assert.ok(RIFT_PRESSURE_RULES.slagMultiplier >= 1 && MATERIAL_DROP_BONUS.slagPerPoint >= 1 && MATERIAL_DROP_BONUS.maxPoints >= 1);

  assert.ok(FACTION_RIVAL_THRESHOLD < 0);
  assert.ok(0 < FACTION_ALLY_THRESHOLD && FACTION_ALLY_THRESHOLD < FACTION_FAVORITE_THRESHOLD);
  assert.ok(FACTION_ALLY_HUB_DISCOUNT_PCT > 0 && FACTION_ALLY_HUB_DISCOUNT_PCT < 0.6);
  assert.ok(FACTION_RIVAL_HUNTER_CHANCE > 0 && FACTION_RIVAL_HUNTER_CHANCE <= 1);

  assert.ok(ENCOUNTER_CONSTANTS.roomMutatorChance > 0 && ENCOUNTER_CONSTANTS.roomMutatorChance <= 1);
  assert.ok(ENCOUNTER_CONSTANTS.cursedBountyGoldMult > 1);
  assert.ok(DOOR_REWARD_BALANCE.goldBase > 0 && DOOR_REWARD_BALANCE.goldPerStage > 0);
  assert.ok(DOOR_REWARD_BALANCE.mutatedGoldMult > 1);
  assert.ok(DOOR_REWARD_BALANCE.mutatedForgeUses >= DOOR_REWARD_BALANCE.forgeUses);
  assert.ok(DOOR_REWARD_BALANCE.mutatedWeaponRarityShift >= 0);

  for (let stage = 1; stage <= 5; stage += 1) {
    const base = computeDoorGoldReward(stage, false);
    const mutated = computeDoorGoldReward(stage, true);
    assert.ok(mutated > base, `Stage ${stage} mutated reward must exceed normal reward`);
    if (stage > 1) {
      assert.ok(base > computeDoorGoldReward(stage - 1, false), `Stage ${stage} gold must grow with depth`);
    }
  }
});

test('Camera, feel, weather and visual readability safety bounds hold', () => {
  assert.ok(FEEL.camera.baseZoom > 0.5 && FEEL.camera.baseZoom <= 2.5);
  assert.ok(FEEL.camera.bossZoom > 0.5 && FEEL.camera.bossZoom <= FEEL.camera.baseZoom);
  assert.ok(FEEL.camera.maxLookaheadPx > 0);
  assert.ok(ATMOSPHERE_CONFIG.lookAheadCapMobilePx > 0 && ATMOSPHERE_CONFIG.lookAheadCapMobilePx <= ATMOSPHERE_CONFIG.lookAheadCapPcPx);
  assert.ok(ATMOSPHERE_CONFIG.bossPlayerWeight > 0.5 && ATMOSPHERE_CONFIG.bossPlayerWeight < 1);

  assert.ok(FEEL.shake.maxOffsetPxMobile > 0 && FEEL.shake.maxOffsetPxMobile <= FEEL.shake.maxOffsetPxPc);
  assert.ok(FEEL.hitstop.maxDurationSec > 0 && FEEL.hitstop.maxDurationSec <= 0.2);
  assert.ok(FEEL.hitstop.globalIcdSec >= FEEL.hitstop.maxDurationSec);
  assert.ok(FEEL.hitstop.killBoss <= FEEL.hitstop.maxDurationSec);
  assert.ok(FEEL.hitstop.perfectParry <= FEEL.hitstop.maxDurationSec);

  assert.ok(WEATHER_BUDGET_CONFIG.weatherPoolCapMobile > 0 && WEATHER_BUDGET_CONFIG.weatherPoolCapMobile <= WEATHER_BUDGET_CONFIG.weatherPoolCapPc);
  assert.ok(WEATHER_BUDGET_CONFIG.weatherMaxOpacity > 0 && WEATHER_BUDGET_CONFIG.weatherMaxOpacity <= 0.6);
  assert.ok(VISUAL_PALETTE_BALANCE.minHeroConstructHueDeg >= 30);
});
