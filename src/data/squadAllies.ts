/**
 * Act 1 Squad Allies static catalog & closed balance parameters.
 * Pure static data (imports only types from `src/core/types.ts`).
 */

export const SQUAD_ALLY_IDS = ['ilsa', 'teo'] as const;
export type SquadAllyId = (typeof SQUAD_ALLY_IDS)[number];

export function isSquadAllyId(value: unknown): value is SquadAllyId {
  return value === 'ilsa' || value === 'teo';
}

/** Everybody of yours who can be lost for good. Whoever is, comes back. */
export const FALLEN_ALLY_IDS = [...SQUAD_ALLY_IDS, 'nadir', 'anhel'] as const;
export type FallenAllyId = (typeof FALLEN_ALLY_IDS)[number];

export const isFallenAllyId = (value: unknown): value is FallenAllyId => (FALLEN_ALLY_IDS as readonly unknown[]).includes(value);

export interface SquadAllyDef {
  readonly id: SquadAllyId;
  readonly name: string;
  readonly role: string;
  readonly callsign: string;
  readonly followOffsetPx: number;
  readonly abilityCooldownSec: number;
  readonly radius: number;
  readonly accentColor: string;
  readonly rimTint: 'cyan' | 'amber';
}

export const SQUAD_ALLIES: readonly SquadAllyDef[] = [
  {
    id: 'ilsa',
    name: 'Ilsa',
    role: 'Escudera',
    callsign: 'ILSA',
    followOffsetPx: 56,
    abilityCooldownSec: 6.5,
    radius: 14,
    accentColor: '#22d3ee',
    rimTint: 'cyan',
  },
  {
    id: 'teo',
    name: 'Teo',
    role: 'Zapador',
    callsign: 'TEO',
    followOffsetPx: 64,
    abilityCooldownSec: 7.0,
    radius: 14,
    accentColor: '#f59e0b',
    rimTint: 'amber',
  },
] as const;

export const SQUAD_ALLY_MAP: Readonly<Record<SquadAllyId, SquadAllyDef>> = {
  ilsa: SQUAD_ALLIES[0],
  teo: SQUAD_ALLIES[1],
};

/** Nameplate of each ally once the Rift sends it back as a Fallen Echo. */
export const FALLEN_ECHO_NAMES: Readonly<Record<FallenAllyId, string>> = {
  ilsa: 'ECO DE ILSA',
  teo: 'ECO DE TEO',
  nadir: 'ECO DE NADIR',
  anhel: 'ECO DE ANHEL',
} as const;

export const ILSA_SHIELD_PULSE = {
  cooldownSec: 6.5,
  radius: 72,
  durationSec: 1.2,
} as const;

export const TEO_SATCHEL_CHARGE = {
  cooldownSec: 7.0,
  fuseSec: 0.7,
  radius: 76,
  damage: 28,
  stunSec: 0.6,
} as const;

/** How much an ally takes, and how long there is to get to it once it falls. */
export const SQUAD_ALLY_WOUND_RULES = {
  maxAguante: 6,
  reviveAguante: 3,
  hitInvulnSec: 0.8,
  /** An enemy goes for the ally only below this share of its distance to the nearest player. */
  targetDistanceRatio: 0.7,
  retireSec: 8,
  coverSec: 2.5,
  coverRadiusPx: 90,
  /** How long a hit stops the one who covers. */
  coverHitPauseSec: 0.5,
  /** The radio opens the run first: a line said earlier would push the briefing out of the queue. */
  returnLineDelaySec: 1,
} as const;

export const SQUAD_BREACH_DECISION = {
  nodeId: 'act1_bastion_gate_breach',
  title: 'La Puerta del Bastión',
  preserveOptionId: 'preserve',
  preserveLabel: 'Aguantar la puerta',
  preserveSummary: 'Tu aliado sigue combatiendo contigo el resto del Acto I (-30% enfriamiento de habilidad).',
  sacrificeOptionId: 'sacrifice',
  sacrificeLabel: 'Cerrar la compuerta',
  sacrificeSummary: 'Pierdes a tu aliado. Antes de que cierres te lanza su botiquín y su munición: curación completa y +25% de daño de arma en el Acto I.',
  preserveCooldownMult: 0.7,
  sacrificeDamageBonusPct: 0.25,
} as const;
