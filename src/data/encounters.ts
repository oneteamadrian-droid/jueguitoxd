export type EliteAffixId = 'voltaic' | 'berserker' | 'splitter' | 'bastion';

export type RoomMutatorId =
  | 'none'
  | 'ambush_waves'
  | 'cursed_bounty'
  | 'volatile_arena'
  | 'elite_hunt';

export interface EliteAffixConfig {
  readonly id: EliteAffixId;
  readonly name: string;
  readonly shortTag: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly description: string;
}

export interface RoomMutatorConfig {
  readonly id: RoomMutatorId;
  readonly name: string;
  readonly shortDesc: string;
  readonly rewardLabel: string;
  readonly accentColor: string;
  readonly icon: string;
  /** Short danger tag printed on the door of a mutated room. */
  readonly doorTag: string;
}

export interface EncounterRngLike {
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
}

export const ELITE_AFFIX_CATALOG: readonly EliteAffixConfig[] = [
  {
    id: 'voltaic',
    name: 'Voltaico',
    shortTag: 'VOLT',
    glyph: '⚡',
    accentColor: '#38bdf8',
    description: 'Al morir libera 6 chispas radiales lentas.',
  },
  {
    id: 'berserker',
    name: 'Berserker',
    shortTag: 'FURIA',
    glyph: '▲',
    accentColor: '#ef4444',
    description: 'Bajo 50% HP entra en furia (+35% velocidad/cadencia).',
  },
  {
    id: 'splitter',
    name: 'Divisor',
    shortTag: 'SPLIT',
    glyph: '❖',
    accentColor: '#a3e635',
    description: 'Al morir libera 2 enjambres reducidos.',
  },
  {
    id: 'bastion',
    name: 'Bastión',
    shortTag: 'ESCUDO',
    glyph: '◈',
    accentColor: '#60a5fa',
    description: 'Escudo energético reforzado que se regenera tras 4 s sin daño.',
  },
];

export const ELITE_AFFIX_MAP: Readonly<Record<EliteAffixId, EliteAffixConfig>> = {
  voltaic: ELITE_AFFIX_CATALOG[0],
  berserker: ELITE_AFFIX_CATALOG[1],
  splitter: ELITE_AFFIX_CATALOG[2],
  bastion: ELITE_AFFIX_CATALOG[3],
};

export const ACTIVE_ROOM_MUTATORS: readonly Exclude<RoomMutatorId, 'none'>[] = [
  'ambush_waves',
  'cursed_bounty',
  'volatile_arena',
  'elite_hunt',
];

export const ROOM_MUTATOR_MAP: Readonly<Record<RoomMutatorId, RoomMutatorConfig>> = {
  none: {
    id: 'none',
    name: 'Estándar',
    shortDesc: 'Combate regular sin alteraciones.',
    rewardLabel: '',
    accentColor: '#94a3b8',
    icon: '',
    doorTag: '',
  },
  ambush_waves: {
    id: 'ambush_waves',
    name: 'Oleadas de Emboscada',
    shortDesc: '2 oleadas cortas consecutivas.',
    rewardLabel: '',
    accentColor: '#f59e0b',
    icon: '⚔',
    doorTag: 'EMBOSCADA',
  },
  cursed_bounty: {
    id: 'cursed_bounty',
    name: 'Botín Maldito',
    shortDesc: 'Hostiles +20% más agresivos.',
    rewardLabel: '+80% Oro por baja',
    accentColor: '#c084fc',
    icon: '◈',
    doorTag: 'MALDITA',
  },
  volatile_arena: {
    id: 'volatile_arena',
    name: 'Arena Volátil',
    shortDesc: 'Barriles explosivos extra (dañan a todos).',
    rewardLabel: '',
    accentColor: '#f97316',
    icon: '✦',
    doorTag: 'VOLÁTIL',
  },
  elite_hunt: {
    id: 'elite_hunt',
    name: 'Caza de Élites',
    shortDesc: '2 Élites con afijo activos.',
    rewardLabel: '',
    accentColor: '#f43f5e',
    icon: '★',
    doorTag: 'CAZA ÉLITE',
  },
};

export const ENCOUNTER_CONSTANTS = {
  roomMutatorChance: 0.45,
  cursedBountySpeedMult: 1.2,
  cursedBountyCadenceMult: 0.83,
  cursedBountyGoldMult: 1.8,
  berserkerSpeedMult: 1.35,
  berserkerCadenceMult: 0.74,
  bastionRegenDelaySec: 4.0,
  bastionRegenRatePerSec: 0.35,
  bastionShieldHpRatio: 0.7,
  voltaicSparkCount: 6,
  voltaicSparkSpeed: 175,
  maxRoomEnemiesCap: 26,
  maxBossAddsAlive: 4,
  mutatorBannerDurationSec: 3.2,
  ambushWaveDelaySec: 0.75,
} as const;

/** Deterministically rolls an elite affix from room 2 onward. */
export function rollEliteAffix(rng: EncounterRngLike, roomNumber: number): EliteAffixId | undefined {
  if (roomNumber < 2) return undefined;
  return rng.pick(ELITE_AFFIX_CATALOG).id;
}

/** Rolls a mutator (45%) for a room already known to be eligible. */
export function rollEligibleRoomMutator(rng: EncounterRngLike): RoomMutatorId {
  return rng.chance(ENCOUNTER_CONSTANTS.roomMutatorChance) ? rng.pick(ACTIVE_ROOM_MUTATORS) : 'none';
}

/** Deterministically rolls a combat room mutator (~45% from room 2+, never on room 1 / boss / bonus). */
export function rollRoomMutator(
  rng: EncounterRngLike,
  roomNumber: number,
  isBossRoom: boolean,
  isBonusRoom: boolean,
): RoomMutatorId {
  if (roomNumber <= 1 || isBossRoom || isBonusRoom) {
    return 'none';
  }
  return rollEligibleRoomMutator(rng);
}
