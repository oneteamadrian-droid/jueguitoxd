/**
 * Deterministic Shared Seeds (`CRU-XXXX-XX`), Daily Crucible (`DAILY-YYYY-MM-DD`, UTC),
 * and Style Score calculator.
 * Pure headless TypeScript (SeededRng only, zero DOM, zero Math.random).
 */
import {
  CORRUPTIBLE_REGION1_SECTORS,
  CRUCIBLE_MUTATOR_IDS,
  getCorruptedSectorCountForPressure,
  isCrucibleMutatorId,
  RIFT_PRESSURE_MAX,
  RIFT_PRESSURE_MIN,
  type CrucibleMutatorId,
} from '../../data/crucibleMutators';
import { createRngStreams } from '../../engine/rngStreams';
import { SeededRng } from '../../engine/SeededRng';
import type { CrucibleStyleMetrics } from '../crucibleEndgameTypes';
import type { World } from '../World';

const SEED_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CRU_REGEX = /^CRU-[A-Z0-9]{4}-[A-Z0-9]{2}$/;
const DAILY_REGEX = /^DAILY-(\d{4}-\d{2}-\d{2})$/;

export const DAILY_FIXED_PRESSURE = 3 as const;
export const DAILY_FIXED_MUTATOR_COUNT = 2 as const;
export const DAILY_FIXED_CORRUPTED_SECTORS = 2 as const;

export interface ParsedRunSeed {
  readonly normalized: string;
  readonly kind: 'crucible' | 'daily' | 'custom';
  readonly dailyDateUtc: string | null;
}

export interface DerivedSeedCrucibleConfig {
  readonly seedCode: string;
  readonly isDaily: boolean;
  readonly dailyDateUtc: string | null;
  readonly activeMutators: readonly CrucibleMutatorId[];
  readonly riftPressure: number;
  readonly corruptedSectorPlan: readonly {
    readonly sectorId: string;
    readonly rotatingMutatorId: CrucibleMutatorId;
  }[];
}

/** Returns UTC date string `YYYY-MM-DD`. */
export function getUtcDateString(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDailySeedCode(dateOrStr: Date | string = new Date()): string {
  if (typeof dateOrStr === 'string') {
    const clean = dateOrStr.trim().toUpperCase();
    const match = DAILY_REGEX.exec(clean);
    if (match) return `DAILY-${match[1]}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return `DAILY-${clean}`;
    return `DAILY-${getUtcDateString()}`;
  }
  return `DAILY-${getUtcDateString(dateOrStr)}`;
}

/** Deterministically generates a `CRU-XXXX-XX` shared seed code from an RNG or salt string. */
export function generateCrucibleSeedCode(saltOrRng?: string | SeededRng): string {
  const rng =
    saltOrRng instanceof SeededRng
      ? saltOrRng
      : new SeededRng(saltOrRng ?? `CRU_GEN_${Date.now()}`);
  let partA = '';
  let partB = '';
  for (let i = 0; i < 4; i++) partA += SEED_ALPHABET[rng.int(0, SEED_ALPHABET.length - 1)];
  for (let i = 0; i < 2; i++) partB += SEED_ALPHABET[rng.int(0, SEED_ALPHABET.length - 1)];
  return `CRU-${partA}-${partB}`;
}

export function parseRunSeedCode(raw: string): ParsedRunSeed {
  const trimmed = raw.trim().toUpperCase().replace(/\s+/g, '');
  const dailyMatch = DAILY_REGEX.exec(trimmed);
  if (dailyMatch) {
    return { normalized: `DAILY-${dailyMatch[1]}`, kind: 'daily', dailyDateUtc: dailyMatch[1] };
  }
  if (CRU_REGEX.test(trimmed)) {
    return { normalized: trimmed, kind: 'crucible', dailyDateUtc: null };
  }
  const clean = trimmed.slice(0, 20) || 'CRU-0001-AA';
  return { normalized: clean, kind: 'custom', dailyDateUtc: null };
}

function deterministicSampleUnique<T>(rng: SeededRng, pool: readonly T[], count: number): T[] {
  const copy = [...pool];
  const out: T[] = [];
  const target = Math.min(count, copy.length);
  for (let i = 0; i < target; i++) {
    const idx = rng.int(0, copy.length - 1);
    out.push(copy[idx]);
    copy.splice(idx, 1);
  }
  return out;
}

/**
 * Derives the exact deterministic Daily Crucible configuration for `DAILY-YYYY-MM-DD`:
 * fixed seed, 2 rotating Mutators, Pressure fixed at 3, 2 fixed Corrupted Sectors (S2–S8).
 */
export function deriveDailyCrucibleConfig(dateUtc: string = getUtcDateString()): DerivedSeedCrucibleConfig {
  const seedCode = formatDailySeedCode(dateUtc);
  const parsed = parseRunSeedCode(seedCode);
  const resolvedDate = parsed.dailyDateUtc ?? getUtcDateString();
  const rng = new SeededRng(`${seedCode}:daily_crucible`);
  const activeMutators = deterministicSampleUnique(rng, CRUCIBLE_MUTATOR_IDS, DAILY_FIXED_MUTATOR_COUNT);
  const sectorIds = deterministicSampleUnique(rng, CORRUPTIBLE_REGION1_SECTORS, DAILY_FIXED_CORRUPTED_SECTORS);
  const corruptedSectorPlan = sectorIds.map((sectorId, idx) => ({
    sectorId,
    rotatingMutatorId: activeMutators[idx % activeMutators.length],
  }));
  return {
    seedCode,
    isDaily: true,
    dailyDateUtc: resolvedDate,
    activeMutators,
    riftPressure: DAILY_FIXED_PRESSURE,
    corruptedSectorPlan,
  };
}

/**
 * Deterministically derives Mutators, Rift Pressure start, and Corrupted Sectors from any `CRU-XXXX-XX`
 * or `DAILY-YYYY-MM-DD` seed code. Same seed + inputs always yields identical outputs & RNG streams.
 */
export function deriveSeedCrucibleConfig(
  seedInput: string,
  options?: {
    selectedMutators?: readonly CrucibleMutatorId[];
    riftPressure?: number;
  },
): DerivedSeedCrucibleConfig {
  const parsed = parseRunSeedCode(seedInput);
  if (parsed.kind === 'daily') {
    return deriveDailyCrucibleConfig(parsed.dailyDateUtc ?? getUtcDateString());
  }

  const rng = new SeededRng(`${parsed.normalized}:crucible_config`);
  const clampedPressure =
    options?.riftPressure !== undefined
      ? Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(options.riftPressure)))
      : rng.int(RIFT_PRESSURE_MIN, RIFT_PRESSURE_MAX);

  const sanitizedMutators = options?.selectedMutators
    ? [...new Set(options.selectedMutators.filter((m): m is CrucibleMutatorId => isCrucibleMutatorId(m)))]
    : [];

  const sectorCount = getCorruptedSectorCountForPressure(clampedPressure);
  const sectorIds = deterministicSampleUnique(rng, CORRUPTIBLE_REGION1_SECTORS, sectorCount);
  const mutatorOrder = deterministicSampleUnique(rng, CRUCIBLE_MUTATOR_IDS, CRUCIBLE_MUTATOR_IDS.length);
  const corruptedSectorPlan = sectorIds.map((sectorId, idx) => ({
    sectorId,
    rotatingMutatorId: mutatorOrder[idx % mutatorOrder.length],
  }));

  return {
    seedCode: parsed.normalized,
    isDaily: false,
    dailyDateUtc: null,
    activeMutators: sanitizedMutators,
    riftPressure: clampedPressure,
    corruptedSectorPlan,
  };
}

/**
 * Computes Crucible Style Score:
 * `Parries×120 + T3Interrupts×150 + EnvPitKills×100 + Catalysts×250 + timeBonus`
 */
export function computeCrucibleStyleScore(metrics: Omit<CrucibleStyleMetrics, 'styleScore'>): number {
  const parries = Math.max(0, Math.floor(metrics.parries));
  const t3 = Math.max(0, Math.floor(metrics.t3Interrupts));
  const pits = Math.max(0, Math.floor(metrics.envPitKills));
  const cats = Math.max(0, Math.floor(metrics.catalysts));
  const elapsed = Math.max(0, metrics.elapsedSec);
  const timeBonus = Math.max(0, Math.round(600 - elapsed));
  return parries * 120 + t3 * 150 + pits * 100 + cats * 250 + timeBonus;
}

export function createEmptyStyleMetrics(): CrucibleStyleMetrics {
  return {
    parries: 0,
    t3Interrupts: 0,
    envPitKills: 0,
    catalysts: 0,
    elapsedSec: 0,
    styleScore: 600,
  };
}

/** Deterministically reseeds `world.seed`, `world.rng`, and all 5 `world.rngs` streams from `seedCode`. */
export function applyDeterministicSeedStreams(world: World, seedCode: string): string {
  const parsed = parseRunSeedCode(seedCode);
  world.seed = parsed.normalized;
  world.rng = new SeededRng(parsed.normalized);
  world.rngs = createRngStreams(world.rng);
  return parsed.normalized;
}
