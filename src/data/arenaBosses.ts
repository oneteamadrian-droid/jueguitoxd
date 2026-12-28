/**
 * 2 Golden-Standard 3-Phase Dynamic Arena Bosses:
 * 1. `crucible_architect` (El Maestro de Hornada — World Boss in Sector C / Stage 3-5 pool)
 * 2. `rift_weaver` (La Tejedora de Mareas — Incursion / Expedition Boss)
 *
 * Both obey PR #49's < 350ms max-2 T2 fairness cap, emit unified T1/T2/T3 telegraphs,
 * physically transform their arena every phase (100-65% / 65-30% / < 30%), and on defeat grant
 * 110ms hitstop + immediate Weapon Mastery (WorldSaveV2) + 1 Smuggled Relic + Codex entry.
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { BiomeId } from '../core/types';
import { FEEL } from './feel';
import type { RpgFactionId } from './rpgCore';
import type { RunFantasyId } from './runFantasies';
import { AETHER_SOVEREIGN_BOSS_DEF, AETHER_SOVEREIGN_PARAMS } from './voltaicEntities';

export type ArenaBossId = 'crucible_architect' | 'rift_weaver' | 'aether_sovereign';
export type ArenaBossPool = 'sector_c_world_boss' | 'incursion_expedition' | 'voltaic_act2_world_boss';

export interface ArenaBossDef {
  readonly id: ArenaBossId;
  readonly name: string;
  readonly title: string;
  readonly pool: ArenaBossPool;
  readonly biomeId: BiomeId;
  readonly biomeIndex: 0 | 1 | 2 | 3 | 4;
  readonly accentColor: string;
  readonly sigilColor: string;
  readonly baseHp: number;
  readonly baseSpeed: number;
  readonly radius: number;
  /** Exact 3-phase thresholds: P1 (100-65%), P2 (65-30%), P3 (<30%). */
  readonly phaseThresholds: readonly [0.65, 0.30];
  readonly defeatHitstopMs: number;
  readonly smuggledPair: readonly [RunFantasyId, RunFantasyId];
  readonly sourceFactionId: RpgFactionId;
  readonly t3ChannelName: string;
  readonly t3ChannelDurationSec: number;
  readonly phaseTaunts: {
    readonly intro: string;
    readonly phase2: string;
    readonly phase3: string;
  };
  readonly codexSummary: string;
  readonly codexCounterplay: string;
}

export const ARENA_BOSS_PARAMS = {
  defeatHitstopMs: Math.round(FEEL.hitstop.killBoss * 1000),
  crucible: {
    slagPillarCount: 4,
    slagPillarHp: 90,
    slagPillarRadius: 24,
    t1ArcWindupSec: 0.42,
    t2BeamWindupSec: 0.78,
    perimeterFlameMarginPx: 72,
    t3FurnaceDurationSec: 1.5,
    t3InterruptFlameClearSec: 4.0,
    t3InterruptExposeSec: 3.0,
    t3InterruptExposeMult: 1.4,
    p3DeathEchoSec: 0.9,
    p3ParryHitstopMs: Math.round(FEEL.hitstop.perfectParry * 1000),
    p3ParryStaggerSec: 3.0,
    p3ParryPartyMana: 25,
  },
  riftWeaver: {
    floodSwapIntervalSec: 6.5,
    t1OrbWindupSec: 0.42,
    pylonCount: 2,
    pylonHp: 110,
    pylonRadius: 22,
    pylonBossDamageMult: 0.5,
    t3CollapseDurationSec: 1.4,
    overloadBacklashHpRatio: 0.12,
    vortexCooldownSec: 5.5,
    vortexPullDurationSec: 1.2,
    vortexRadiusPx: 260,
    vortexPullSpeedPx: 235,
    t2LanceWindupSec: 0.72,
  },
  aetherSovereign: AETHER_SOVEREIGN_PARAMS,
} as const;

export const ARENA_BOSS_CATALOG: readonly ArenaBossDef[] = [
  {
    id: 'crucible_architect',
    name: 'EL MAESTRO DE HORNADA',
    title: 'Jefe de Región · Corona del Crisol',
    pool: 'sector_c_world_boss',
    biomeId: 'lava',
    biomeIndex: 1,
    accentColor: '#f97316',
    sigilColor: '#fde047',
    baseHp: 920,
    baseSpeed: 146,
    radius: 42,
    phaseThresholds: [0.65, 0.30],
    defeatHitstopMs: Math.round(FEEL.hitstop.killBoss * 1000),
    smuggledPair: ['overheat_vent', 'parry_riposte'],
    sourceFactionId: 'iron_forge',
    t3ChannelName: 'Recarga de Horno',
    t3ChannelDurationSec: 1.5,
    phaseTaunts: {
      intro: 'A los pilares. Que yo no miro dónde vierto.',
      phase2: 'Hornada abierta. No me la enfríen.',
      phase3: 'Tres golpes y al agua. ¿Quién te enseñó a ti?',
    },
    codexSummary: 'Alza 4 pilares de escoria que bloquean su rayo fundido T2, enciende el perímetro con Recarga de Horno (T3) y culmina en combos T1→T2→T2 con Eco de Muerte.',
    codexCounterplay: 'Usa los pilares contra su rayo T2, interrumpe Recarga de Horno (T3) para apagar el perímetro 4.0s y exponerlo (+40%), y haz Parry en F3 para +25 MP grupal.',
  },
  {
    id: 'rift_weaver',
    name: 'LA TEJEDORA DE MAREAS',
    title: 'Jefa de Incursión · Expedición',
    pool: 'incursion_expedition',
    biomeId: 'ice',
    biomeIndex: 2,
    accentColor: '#38bdf8',
    sigilColor: '#c084fc',
    baseHp: 880,
    baseSpeed: 156,
    radius: 40,
    phaseThresholds: [0.65, 0.30],
    defeatHitstopMs: Math.round(FEEL.hitstop.killBoss * 1000),
    smuggledPair: ['status_conduit', 'mp_cycle'],
    sourceFactionId: 'sigil_conclave',
    t3ChannelName: 'Colapso de Red',
    t3ChannelDurationSec: 1.4,
    phaseTaunts: {
      intro: 'Tira. Ya pesa menos.',
      phase2: 'No sueltes. Hay alguien al otro lado.',
      phase3: 'Era nuestro propio peso.',
    },
    codexSummary: 'Inunda cuadrantes alternos con agua somera (Vapor Conductor), lanza orbes prismáticos y anillos drenadores, enlaza 2 Pilones de Conducto (50% mitigación) y abre un vórtice central.',
    codexCounterplay: 'Aprovecha el agua con brasas para Vapor Conductor, destruye ambos Pilones o interrumpe Colapso de Red (T3) para sobrecargarla por 12% de su HP máximo.',
  },
  AETHER_SOVEREIGN_BOSS_DEF,
] as const;

export const ARENA_BOSS_MAP: Readonly<Record<ArenaBossId, ArenaBossDef>> = {
  crucible_architect: ARENA_BOSS_CATALOG[0],
  rift_weaver: ARENA_BOSS_CATALOG[1],
  aether_sovereign: ARENA_BOSS_CATALOG[2],
};

/** Deterministic selector for Stage 3-5 / Sector C / Incursion boss encounters. */
export function pickArenaBossForContext(context: 'sector_c' | 'incursion' | 'stage_3_5', seed: string): ArenaBossDef {
  if (context === 'sector_c') return ARENA_BOSS_MAP.crucible_architect;
  if (context === 'incursion') return ARENA_BOSS_MAP.rift_weaver;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? ARENA_BOSS_MAP.crucible_architect : ARENA_BOSS_MAP.rift_weaver;
}
