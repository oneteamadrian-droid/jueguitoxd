/**
 * Rift Pressure combat tiers (P1–P5): cumulative rules that change how packs attack, how elites
 * behave and how enemies die. ZERO enemy HP inflation at any tier.
 * Pure static data & pure helpers (zero DOM, zero simulation imports).
 */
import { RIFT_PRESSURE_MAX, RIFT_PRESSURE_MIN } from './crucibleMutators';

export const RIFT_PRESSURE_RULES = {
  /** P1: extra simultaneous attack tokens. */
  attackTokenBonus: 1,
  /** P2: extra unique rule affixes per elite. */
  extraEliteAffixes: 1,
  /** P3: corpse detonation. */
  detonation: {
    regularDeathChance: 0.25,
    telegraphSec: 0.85,
    radiusPx: 96,
    playerDamage: 1,
    enemyMaxHpFraction: 0.25,
  },
  /** P4: earlier reinforcements and richer slag. */
  reinforcementThresholdBonus: 0.1,
  slagMultiplier: 1.25,
} as const;

/** Hard cap of rule affixes on a single elite, whatever the source. */
export const MAX_RULE_AFFIXES_PER_ELITE = 3 as const;
/** Upper clamp of the living-enemy fraction that calls the next reinforcement wave. */
export const REINFORCEMENT_THRESHOLD_MAX = 0.65 as const;

export const MATERIAL_DROP_BONUS = {
  slagPerPoint: 3,
  maxPoints: 4,
} as const;

export interface RiftPressureTierDef {
  readonly level: number;
  readonly name: string;
  /** Short rule text added by this tier. */
  readonly rule: string;
}

export const RIFT_PRESSURE_TIERS: readonly RiftPressureTierDef[] = [
  { level: 1, name: 'Acecho', rule: '+1 atacante a la vez' },
  { level: 2, name: 'Linaje', rule: 'Élites +1 afijo' },
  { level: 3, name: 'Detonante', rule: 'Cadáveres detonan' },
  { level: 4, name: 'Asedio', rule: 'Refuerzos antes · Escoria +25%' },
  { level: 5, name: 'Colapso', rule: 'Heraldo con 3 afijos' },
];

export interface RiftPressureHudView {
  readonly level: number;
  readonly name: string | null;
  readonly rules: readonly string[];
}

/** Current tier name plus every rule active at this pressure (rules are cumulative). */
export function describeRiftPressure(pressure: number): RiftPressureHudView {
  const level = Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(pressure)));
  const active = RIFT_PRESSURE_TIERS.filter((t) => t.level <= level);
  return { level, name: active.at(-1)?.name ?? null, rules: active.map((t) => t.rule) };
}

/**
 * Final slag of a blacksmith drop: +3 per material point (max 4 points), then the P4 multiplier.
 */
export function computeBlacksmithSlag(baseSlag: number, extraMaterialDrop: number, pressure: number): number {
  const points = Math.max(0, Math.min(MATERIAL_DROP_BONUS.maxPoints, Math.floor(extraMaterialDrop)));
  const withPoints = baseSlag + points * MATERIAL_DROP_BONUS.slagPerPoint;
  return Math.round(withPoints * (pressure >= 4 ? RIFT_PRESSURE_RULES.slagMultiplier : 1));
}
