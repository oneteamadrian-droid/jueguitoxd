import type { BiomeId } from '../core/types';
import {
  EXTRA_BOSS_CATALOG,
  type ExtraBossArchetypeId,
  type ExtraBossAttackKind,
} from './bossesExtra';

export type CoreBossArchetypeId =
  | 'iron_warden'
  | 'sigil_oracle'
  | 'necrotic_hive'
  | 'voltaic_judge'
  | 'abyss_architect';

export type BossArchetypeId = CoreBossArchetypeId | ExtraBossArchetypeId;

export type BossPhase = 1 | 2 | 3;

export type CoreBossAttackKind =
  | 'warden_charge'
  | 'warden_fan'
  | 'warden_double_charge'
  | 'warden_spin_ring'
  | 'warden_seismic_leap'
  | 'warden_frenzy_charge'
  | 'oracle_corner_blink'
  | 'oracle_cross_burst'
  | 'oracle_sigil_beams'
  | 'oracle_mortar_ring'
  | 'oracle_explosive_blink'
  | 'oracle_rotating_cross'
  | 'hive_spore_arc'
  | 'hive_summon_swarm'
  | 'hive_volatile_nodes'
  | 'hive_toxic_rain'
  | 'hive_toxic_spiral'
  | 'hive_splitting_spores'
  | 'judge_shield_pulse'
  | 'judge_sniper_bolts'
  | 'judge_lightning_grid'
  | 'judge_delayed_arcs'
  | 'judge_triangle_strike'
  | 'judge_overcharge_fan'
  | 'architect_ordered_spiral'
  | 'architect_perimeter_mortars'
  | 'architect_rotating_collapse'
  | 'architect_sigil_sentinels'
  | 'architect_finale_spiral'
  | 'architect_finale_triple_impact'
  | 'architect_finale_sigil_burst';

export type BossAttackKind = CoreBossAttackKind | ExtraBossAttackKind;

export interface BossPhaseTaunts {
  readonly intro: string;
  readonly phase2: string;
  readonly phase3: string;
}

export interface BossArchetypeConfig {
  readonly id: BossArchetypeId;
  readonly name: string;
  readonly title: string;
  readonly biomeIndex: 0 | 1 | 2 | 3 | 4;
  readonly biomeId: BiomeId;
  readonly accentColor: string;
  readonly sigilColor: string;
  readonly baseHpMult: number;
  readonly baseSpeed: number;
  readonly shieldMult: number;
  readonly phaseThresholds: readonly [0.66, 0.33];
  readonly phaseTaunts: BossPhaseTaunts;
  readonly phasePatterns: Readonly<Record<BossPhase, readonly BossAttackKind[]>>;
  readonly phaseSpeedMult: Readonly<Record<BossPhase, number>>;
  readonly phaseCooldownMult: Readonly<Record<BossPhase, number>>;
}

export const BOSS_PHASE_TRANSITION_SEC = 1.1;
export const BOSS_TAUNT_DURATION_SEC = 2.3;
export const BOSS_PHASE_FLASH_SEC = 0.65;

export const PRIMARY_BIOME_BOSSES: readonly BossArchetypeConfig[] = [
  {
    id: 'iron_warden',
    name: 'CENTINELA DE HIERRO',
    title: 'Verdugo Blindado del Monolito',
    biomeIndex: 0,
    biomeId: 'tech',
    accentColor: '#f59e0b',
    sigilColor: '#ef4444',
    baseHpMult: 1.12,
    baseSpeed: 148,
    shieldMult: 0.34,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Ningún intruso sobrevive al monolito.',
      phase2: '¡ACERO AL ROJO! ¡DOBLE EMBESTIDA!',
      phase3: '¡QUE SE QUIEBRE LA ARENA BAJO MI MARTILLO!',
    },
    phasePatterns: {
      1: ['warden_charge', 'warden_fan'],
      2: ['warden_double_charge', 'warden_spin_ring'],
      3: ['warden_seismic_leap', 'warden_frenzy_charge'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.16, 3: 1.32 },
    phaseCooldownMult: { 1: 1.0, 2: 0.84, 3: 0.72 },
  },
  {
    id: 'sigil_oracle',
    name: 'ORÁCULO SIGILISTA',
    title: 'Tejedor de Runas de la Fragua',
    biomeIndex: 1,
    biomeId: 'lava',
    accentColor: '#fb923c',
    sigilColor: '#fde047',
    baseHpMult: 0.98,
    baseSpeed: 156,
    shieldMult: 0.3,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Tu muerte ya está grabada en el sigilo.',
      phase2: '¡ARDE LA GEOMETRÍA! ¡HACES SIGILISTAS!',
      phase3: '¡LAS CUATRO ESQUINAS RESPONDEN A MI VOZ!',
    },
    phasePatterns: {
      1: ['oracle_corner_blink', 'oracle_cross_burst'],
      2: ['oracle_sigil_beams', 'oracle_mortar_ring'],
      3: ['oracle_explosive_blink', 'oracle_rotating_cross'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.14, 3: 1.28 },
    phaseCooldownMult: { 1: 1.0, 2: 0.86, 3: 0.74 },
  },
  {
    id: 'necrotic_hive',
    name: 'MADRE NECRÓTICA',
    title: 'Colmena Viviente de la Cripta',
    biomeIndex: 2,
    biomeId: 'ice',
    accentColor: '#84cc16',
    sigilColor: '#38bdf8',
    baseHpMult: 1.08,
    baseSpeed: 136,
    shieldMult: 0.28,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'La colmena despierta y reclama tu carne.',
      phase2: '¡BROTAD, NODOS VOLÁTILES! ¡INUNDAD EL SUELO!',
      phase3: '¡ESPORAS SIN FIN! ¡RESPIRA LA PLAGA!',
    },
    phasePatterns: {
      1: ['hive_spore_arc', 'hive_summon_swarm'],
      2: ['hive_volatile_nodes', 'hive_toxic_rain'],
      3: ['hive_toxic_spiral', 'hive_splitting_spores'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.12, 3: 1.26 },
    phaseCooldownMult: { 1: 1.0, 2: 0.86, 3: 0.74 },
  },
  {
    id: 'voltaic_judge',
    name: 'JUEZ VOLTAICO',
    title: 'Tribunal de Alta Tensión',
    biomeIndex: 3,
    biomeId: 'toxic',
    accentColor: '#22d3ee',
    sigilColor: '#34d399',
    baseHpMult: 1.04,
    baseSpeed: 152,
    shieldMult: 0.44,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Sentencia preliminar: ejecución voltaica.',
      phase2: '¡REJILLA DE JUICIO! ¡CERO ESCAPATORIA!',
      phase3: '¡ESCUDO PURGADO! ¡SOBRECARGA PERMANENTE!',
    },
    phasePatterns: {
      1: ['judge_shield_pulse', 'judge_sniper_bolts'],
      2: ['judge_lightning_grid', 'judge_delayed_arcs'],
      3: ['judge_triangle_strike', 'judge_overcharge_fan'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.15, 3: 1.42 },
    phaseCooldownMult: { 1: 1.0, 2: 0.84, 3: 0.7 },
  },
  {
    id: 'abyss_architect',
    name: 'ARQUITECTO DEL ABISMO',
    title: 'Geómetra Supremo del Vacío',
    biomeIndex: 4,
    biomeId: 'void',
    accentColor: '#f43f5e',
    sigilColor: '#c084fc',
    baseHpMult: 1.18,
    baseSpeed: 158,
    shieldMult: 0.36,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Tu silueta es imperfecta. La rediseñaré.',
      phase2: '¡COLAPSO GEOMÉTRICO! ¡CENTINELAS, ALINEAOS!',
      phase3: '¡TRES COMPASES PARA BORRARTE DEL PLANO!',
    },
    phasePatterns: {
      1: ['architect_ordered_spiral', 'architect_perimeter_mortars'],
      2: ['architect_rotating_collapse', 'architect_sigil_sentinels'],
      3: ['architect_finale_spiral', 'architect_finale_triple_impact', 'architect_finale_sigil_burst'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.16, 3: 1.3 },
    phaseCooldownMult: { 1: 1.0, 2: 0.85, 3: 0.72 },
  },
];

export const BOSS_CATALOG: readonly BossArchetypeConfig[] = [
  ...PRIMARY_BIOME_BOSSES,
  ...EXTRA_BOSS_CATALOG,
];

export const BOSS_MAP: Readonly<Record<BossArchetypeId, BossArchetypeConfig>> = BOSS_CATALOG.reduce(
  (acc, cfg) => {
    acc[cfg.id] = cfg;
    return acc;
  },
  {} as Record<BossArchetypeId, BossArchetypeConfig>,
);

const BOSS_BY_BIOME_ID: Readonly<Record<BiomeId, BossArchetypeConfig>> = {
  tech: PRIMARY_BIOME_BOSSES[0],
  lava: PRIMARY_BIOME_BOSSES[1],
  ice: PRIMARY_BIOME_BOSSES[2],
  toxic: PRIMARY_BIOME_BOSSES[3],
  void: PRIMARY_BIOME_BOSSES[4],
};

/** Maps any stage/biome index (including > 4) safely onto the 5 primary biome bosses. */
export function getBossForBiomeIndex(biomeIndex: number): BossArchetypeConfig {
  const count = PRIMARY_BIOME_BOSSES.length;
  const safe = Number.isFinite(biomeIndex) ? Math.floor(biomeIndex) : 0;
  const normalized = ((safe % count) + count) % count;
  return PRIMARY_BIOME_BOSSES[normalized];
}

export function getBossForBiomeId(biomeId: BiomeId): BossArchetypeConfig {
  return BOSS_BY_BIOME_ID[biomeId] ?? PRIMARY_BIOME_BOSSES[0];
}

export function getBossesForBiome(biomeId: BiomeId): BossArchetypeConfig[] {
  return BOSS_CATALOG.filter((b) => b.biomeId === biomeId);
}

/** Deterministic run-varied boss selector across all 11 bosses for a given biome & seed/stage. */
export function pickBossForStage(biomeIndex: number, seed: string, stageNumber: number): BossArchetypeConfig {
  const primary = getBossForBiomeIndex(biomeIndex);
  const pool = getBossesForBiome(primary.biomeId);
  if (pool.length <= 1) return primary;
  let hash = 2166136261;
  const key = `${seed}:boss:${primary.biomeId}:${stageNumber}`;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % pool.length;
  return pool[idx] ?? primary;
}

export function getBossConfig(id?: BossArchetypeId, biomeIndex = 0): BossArchetypeConfig {
  if (id && BOSS_MAP[id]) {
    return BOSS_MAP[id];
  }
  return getBossForBiomeIndex(biomeIndex);
}
