/**
 * Three canonical difficulty modes for Atem: Echoes (`Relevo`, `Asedio`, `Sin relevo`).
 * Adjusts enemy aggression/telegraph cadence, starting/max medkits, ammo drops, and parry/reaction timing margins.
 * NEVER applies raw HP-sponge scaling (`enemyHpMult` is always 1.0) and NEVER alters story or narrative facts.
 * Static catalog only: zero runtime simulation dependencies.
 */

export type DifficultyModeId = 'relevo' | 'asedio' | 'sin_relevo';

export const DEFAULT_DIFFICULTY_MODE: DifficultyModeId = 'asedio';

export interface DifficultyModeDef {
  readonly id: DifficultyModeId;
  readonly label: string;
  readonly shortDesc: string;
  /** Multiplier on enemy attack cooldowns (>1 calmer cadence, <1 more aggressive). */
  readonly enemyCadenceMult: number;
  /** Multiplier on enemy telegraph windup duration (>1 more reaction margin, <1 tighter). */
  readonly enemyTelegraphMult: number;
  /** Additive adjustment to simultaneous room attack token budget. */
  readonly attackTokenDelta: number;
  /** Multiplier on the parry timing window (`PARRY_CONFIG.windowSec`). */
  readonly parryWindowMult: number;
  /** Multiplier on reflex/reaction timing windows. */
  readonly reactionMarginMult: number;
  /** Starting manual medkit charges at run start. */
  readonly startingMedkits: number;
  /** Maximum manual medkit charges carried. */
  readonly maxMedkits: number;
  /** Multiplier on enemy ammo drop chance. */
  readonly ammoDropChanceMult: number;
  /** Multiplier on enemy ammo drop quantity. */
  readonly ammoDropAmountMult: number;
  /** Canonical invariant: enemy HP never scales as a sponge across difficulties. */
  readonly enemyHpMult: 1;
  /** Canonical invariant: story branches, dialogue and recorded facts never depend on difficulty. */
  readonly altersStoryFacts: false;
}

export const DIFFICULTY_MODES: Readonly<Record<DifficultyModeId, DifficultyModeDef>> = {
  relevo: {
    id: 'relevo',
    label: 'Relevo',
    shortDesc: 'Más margen para desviar y respirar. Mismos enemigos, misma historia.',
    enemyCadenceMult: 1.18,
    enemyTelegraphMult: 1.16,
    attackTokenDelta: -1,
    parryWindowMult: 1.25,
    reactionMarginMult: 1.2,
    startingMedkits: 3,
    maxMedkits: 3,
    ammoDropChanceMult: 1.25,
    ammoDropAmountMult: 1.2,
    enemyHpMult: 1,
    altersStoryFacts: false,
  },
  asedio: {
    id: 'asedio',
    label: 'Asedio',
    shortDesc: 'El ritmo previsto del Bastión. Cada golpe y cada botiquín cuentan.',
    enemyCadenceMult: 1.0,
    enemyTelegraphMult: 1.0,
    attackTokenDelta: 0,
    parryWindowMult: 1.0,
    reactionMarginMult: 1.0,
    startingMedkits: 2,
    maxMedkits: 3,
    ammoDropChanceMult: 1.0,
    ammoDropAmountMult: 1.0,
    enemyHpMult: 1,
    altersStoryFacts: false,
  },
  sin_relevo: {
    id: 'sin_relevo',
    label: 'Sin relevo',
    shortDesc: 'Enemigos más decididos, menos margen y menos suministros.',
    enemyCadenceMult: 0.86,
    enemyTelegraphMult: 0.88,
    attackTokenDelta: 1,
    parryWindowMult: 0.85,
    reactionMarginMult: 0.88,
    startingMedkits: 1,
    maxMedkits: 2,
    ammoDropChanceMult: 0.82,
    ammoDropAmountMult: 0.85,
    enemyHpMult: 1,
    altersStoryFacts: false,
  },
};

export const DIFFICULTY_MODE_LIST: readonly DifficultyModeDef[] = [
  DIFFICULTY_MODES.relevo,
  DIFFICULTY_MODES.asedio,
  DIFFICULTY_MODES.sin_relevo,
];

export function isDifficultyModeId(raw: unknown): raw is DifficultyModeId {
  return raw === 'relevo' || raw === 'asedio' || raw === 'sin_relevo';
}

export function sanitizeDifficultyMode(raw: unknown): DifficultyModeId {
  return isDifficultyModeId(raw) ? raw : DEFAULT_DIFFICULTY_MODE;
}

export function getDifficultyModeDef(id: DifficultyModeId | unknown): DifficultyModeDef {
  return DIFFICULTY_MODES[sanitizeDifficultyMode(id)];
}
