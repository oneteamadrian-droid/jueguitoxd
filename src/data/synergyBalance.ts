/**
 * Centralized balance constants for Run Fantasies (2/4/6 tiers + Peak Moment),
 * Cross-Fantasy Catalysts (tier 2+2 hybrid reactions), and proc ICDs.
 * Pure static data (zero DOM, zero simulation imports).
 */

export const SYNERGY_TIER_THRESHOLDS = [2, 4, 6] as const;

export const CATALYST_REQUIRED_TIER = 2 as const;

export const SYNERGY_SOURCE_CAPS = {
  /** Max tag contribution per distinct relic ID so stacking one common cannot trivialize Tier 6. */
  maxTagsPerRelicId: 2,
  /** Equipped weapon contribution per fantasy tag (active + secondary weapons). */
  tagsPerWeaponTag: 1,
  /** Class + active branch contribution per matching fantasy tag. */
  tagsPerClassSource: 1,
  /** Active doctrine contribution per matching fantasy tag. */
  tagsPerActiveDoctrine: 1,
  /** Socketed rune contribution per matching fantasy tag. */
  tagsPerSocketedRune: 1,
} as const;

export const SYNERGY_PROC_ICDS = {
  parryEchoSec: 0.55,
  overheatIgniteSec: 0.45,
  overheatVentSec: 0.85,
  mpCycleArcSec: 0.6,
  ricochetSalvoSec: 0.5,
  dashPhantomNeedlesSec: 0.55,
  guardAvengerPulseSec: 0.65,
  statusContagionSec: 0.5,
  bloodNovaSec: 0.7,
  critVerdictEchoSec: 0.45,
  zoneNodePulseSec: 0.75,
  catalystGlobalSec: 0.55,
} as const;

export const PEAK_MOMENT_CONFIG = {
  /** Minimum cooldown between Peak Moment activations per player slot. */
  cooldownSec: 12.0,
  /** Default active window duration in seconds. */
  defaultDurationSec: 4.5,
  /** Extended duration for aura-centric Peak Moments. */
  extendedDurationSec: 5.0,
  /** Charge thresholds required to ignite each Peak Moment in combat. */
  chargesRequired: {
    parry_riposte: 3,
    overheat_vent: 3,
    mp_cycle: 2,
    ricochet_artillery: 6,
    dash_assassin: 3,
    guard_counter: 2,
    status_conduit: 3,
    blood_vampiric: 4,
    crit_execute: 4,
    zone_deployable: 3,
  },
  /** Periodic pulse interval while a Peak Moment state is active. */
  pulseIntervalSec: 0.85,
} as const;

export const SYNERGY_COMBAT_VALUES = {
  /** Tier 2 rule-change parameters (no flat % stat bloat). */
  parryRiposteWindowSec: 1.8,
  overheatVentMinHeat: 0.55,
  overheatVentRadius: 132,
  overheatVentDamage: 30,
  mpCycleLowRatio: 0.38,
  mpCycleHighRatio: 0.68,
  dashAmbushWindowSec: 1.4,
  guardFractureRadius: 144,
  guardFractureSec: 3.5,
  bloodBleedSec: 3.6,
  critExecuteNonBossRatio: 0.25,
  critExecuteManaGain: 12,
  zoneLinkMaxDist: 340,
  zoneLinkDps: 24,
  /** Tier 4 ProcExecutionContext proc payloads. */
  tier4BaseProcDamage: 28,
  tier4HeavyProcDamage: 38,
  /** Catalyst hybrid payoff values. */
  catalystThermalWaveRadius: 170,
  catalystThermalWaveDamage: 46,
  catalystArcaneDetonateRadius: 260,
  catalystArcaneManaRefund: 14,
  catalystPhaseSplitMaxProjectiles: 4,
} as const;
