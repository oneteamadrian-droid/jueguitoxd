/**
 * Qualitative Endgame: 6 Combinable Crucible Mutators (ZERO flat HP bloat)
 * & Region 1 Corrupted Sector table (`S2–S8` of `crucibleRegion1.ldtk.json`).
 * Pure static data (zero DOM, zero simulation imports).
 */

export type CrucibleMutatorId =
  | 'shattered_horizon'
  | 'thermal_pressure'
  | 'elite_vanguard'
  | 'blood_economy'
  | 'mirror_protocol'
  | 'faction_warfare';

export type CrucibleRelicId =
  | 'crucible_prisma_astillado'
  | 'crucible_valvula_crisol'
  | 'crucible_sello_vanguardia'
  | 'crucible_caliz_hambriento'
  | 'crucible_espejo_roto'
  | 'crucible_estandarte_saqueado';

export interface CrucibleMutatorDef {
  readonly id: CrucibleMutatorId;
  readonly name: string;
  readonly shortName: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly hostileRule: string;
  readonly payoff: string;
  readonly relicId: CrucibleRelicId;
  readonly relicName: string;
}

/** Strict zero-HP-bloat contract for Crucible endgame scaling. */
export const CRUCIBLE_ENEMY_HP_MULT = 1.0 as const;

export const CRUCIBLE_MAX_LEVEL = 6 as const;
export const CRUCIBLE_PRECONQUEST_MAX_LEVEL = 2 as const;
export const CRUCIBLE_CODEX_UNLOCK_THRESHOLD = 14 as const;
export const RIFT_PRESSURE_MIN = 0 as const;
export const RIFT_PRESSURE_MAX = 5 as const;

/** Non-safe Region 1 sectors eligible for Rift Corruption (S2–S8; excludes S1 safe outpost & S9 world boss arena). */
export const CORRUPTIBLE_REGION1_SECTORS: readonly string[] = [
  'ruined_courtyard',
  'sunken_aqueduct',
  'foundry_watch',
  'slag_crossroads',
  'flooded_catacomb_entry',
  'obsidian_bridge',
  'crucible_sanctum',
] as const;

/** Non-safe Region 2 sectors eligible for Rift Corruption (V2–V7; excludes V1 safe threshold & V8 boss arena). */
export const CORRUPTIBLE_REGION2_SECTORS: readonly string[] = [
  'capacitor_nave',
  'phase_cloister',
  'relay_overlook',
  'static_promenade',
  'clockwork_vault_entry',
  'resonator_causeway',
] as const;

export const CRUCIBLE_MUTATORS: readonly CrucibleMutatorDef[] = [
  {
    id: 'shattered_horizon',
    name: 'Horizonte Astillado',
    shortName: 'Horizonte',
    glyph: '❖',
    accentColor: '#38bdf8',
    hostileRule: '-1 cobertura destructible por sector/sala; disparos enemigos T1 rebotan 1× en muros.',
    payoff: '+25% esquirlas de forja y +25% peso de Catalizador en drafts.',
    relicId: 'crucible_prisma_astillado',
    relicName: 'Prisma Astillado',
  },
  {
    id: 'thermal_pressure',
    name: 'Presión Térmica',
    shortName: 'Térmica',
    glyph: '♨',
    accentColor: '#f97316',
    hostileRule: '+20% acumulación de calor; sin enfriamiento pasivo al caminar (enfría pausando, Dash o Parry).',
    payoff: 'Venteos Térmicos y Parries aplican Fractura.',
    relicId: 'crucible_valvula_crisol',
    relicName: 'Válvula de Crisol',
  },
  {
    id: 'elite_vanguard',
    name: 'Vanguardia de Élite',
    shortName: 'Vanguardia',
    glyph: '♛',
    accentColor: '#c084fc',
    hostileRule: 'Cada escuadrón del Director incluye ≥ 1 Élite con afijo de regla.',
    payoff: 'Cada Élite garantiza +1 Reliquia dirigida o Runa.',
    relicId: 'crucible_sello_vanguardia',
    relicName: 'Sello de Vanguardia',
  },
  {
    id: 'blood_economy',
    name: 'Economía de Sangre',
    shortName: 'Sangre',
    glyph: '🩸',
    accentColor: '#e11d48',
    hostileRule: 'Sin curación pasiva entre etapas/sectores (cura con Voto del Duelista, Sangre, Santuarios o Jefes).',
    payoff: '+1 ranura de Santuario de Sacrificio sin penalización de HP máx.',
    relicId: 'crucible_caliz_hambriento',
    relicName: 'Cáliz Hambriento',
  },
  {
    id: 'mirror_protocol',
    name: 'Protocolo Espejo',
    shortName: 'Espejo',
    glyph: '◈',
    accentColor: '#e879f9',
    hostileRule: '25% de enemigos no-jefe dejan un Eco de Muerte parryable tras 0.9 s.',
    payoff: 'Parryar un Eco reinicia Dash y otorga +15 MP.',
    relicId: 'crucible_espejo_roto',
    relicName: 'Espejo Roto',
  },
  {
    id: 'faction_warfare',
    name: 'Guerra de Facciones',
    shortName: 'Facciones',
    glyph: '⚑',
    accentColor: '#fbbf24',
    hostileRule: '2× patrullas de Cazador Rival en Región 1 y Etapas 2–4 sin importar reputación.',
    payoff: 'Reliquia de Contrabando garantizada y 2× reputación de facción.',
    relicId: 'crucible_estandarte_saqueado',
    relicName: 'Estandarte Saqueado',
  },
] as const;

export const CRUCIBLE_MUTATOR_IDS: readonly CrucibleMutatorId[] = CRUCIBLE_MUTATORS.map((m) => m.id);

export const CRUCIBLE_MUTATOR_MAP: Readonly<Record<CrucibleMutatorId, CrucibleMutatorDef>> = {
  shattered_horizon: CRUCIBLE_MUTATORS[0],
  thermal_pressure: CRUCIBLE_MUTATORS[1],
  elite_vanguard: CRUCIBLE_MUTATORS[2],
  blood_economy: CRUCIBLE_MUTATORS[3],
  mirror_protocol: CRUCIBLE_MUTATORS[4],
  faction_warfare: CRUCIBLE_MUTATORS[5],
};

export const CRUCIBLE_RELIC_IDS: readonly CrucibleRelicId[] = CRUCIBLE_MUTATORS.map((m) => m.relicId);

export function isCrucibleMutatorId(value: string): value is CrucibleMutatorId {
  return Object.prototype.hasOwnProperty.call(CRUCIBLE_MUTATOR_MAP, value);
}

export function isCrucibleRelicId(value: string): value is CrucibleRelicId {
  return (CRUCIBLE_RELIC_IDS as readonly string[]).includes(value);
}

export function getCrucibleRelicForMutator(mutatorId: CrucibleMutatorId): CrucibleRelicId {
  return CRUCIBLE_MUTATOR_MAP[mutatorId].relicId;
}

/** Corrupted Sector count table driven strictly by Rift Pressure (0–5). */
export function getCorruptedSectorCountForPressure(pressure: number): number {
  const p = Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(pressure)));
  if (p <= 1) return 2;
  if (p <= 3) return 3;
  return 4;
}
