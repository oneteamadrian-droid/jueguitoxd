/**
 * Persistent Act 1 Bastión Dynamic Front (`act1Front`) and "Memoria del Barro" (`siegeScars`)
 * save contracts & strict sanitizers.
 * All fields on `WorldSaveV2` are OPTIONAL so pre-PR saves load losslessly.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */

export type FrontOwner = 'pacto' | 'marea' | 'grieta';

export const FRONT_OWNERS: readonly FrontOwner[] = ['pacto', 'marea', 'grieta'] as const;

export interface Act1FrontSaveState {
  /** Monotonic counter incremented by 1 each time the front advances on death/wake. */
  step: number;
  /** Per-sector faction ownership map (`sectorId -> 'pacto' | 'marea' | 'grieta'`). */
  owners: Record<string, FrontOwner>;
}

export interface SiegeScarDeathMarker {
  x: number;
  y: number;
  /** Front step when this death marker was left. */
  step: number;
}

/** Per-sector "Memoria del Barro" persistent ground memory. */
export interface SectorSiegeScars {
  /** Flat tile indices (`row * cols + col`) of permanently broken cover cells. */
  brokenCovers: number[];
  /** Shortcut gate keys permanently opened from this sector. */
  openedShortcuts: string[];
  /** Lamp / lamp-panel IDs cut during previous visits. */
  cutLamps: string[];
  /** Deterministic seeds for persistent ground scars/decals (scorch, shell marks, mud ruts). */
  decalSeeds: number[];
  /** Last player death marker left in this sector (if any). */
  deathMarker?: SiegeScarDeathMarker;
}

const MAX_BROKEN_COVERS_PER_SECTOR = 512;
const MAX_DECAL_SEEDS_PER_SECTOR = 64;

type UnknownRecord = Record<string, unknown>;
const isRecord = (v: unknown): v is UnknownRecord => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function isFrontOwner(value: unknown): value is FrontOwner {
  return value === 'pacto' || value === 'marea' || value === 'grieta';
}

export function createEmptySectorSiegeScars(): SectorSiegeScars {
  return {
    brokenCovers: [],
    openedShortcuts: [],
    cutLamps: [],
    decalSeeds: [],
  };
}

function uniqueNonNegativeInts(raw: unknown, maxCount: number): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i < raw.length && out.length < maxCount; i++) {
    const item = raw[i];
    if (isFiniteNum(item) && item >= 0) {
      const n = Math.floor(item);
      if (!seen.has(n)) {
        seen.add(n);
        out.push(n);
      }
    }
  }
  return out;
}

function uniqueCleanStrings(raw: unknown, maxCount: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < raw.length && out.length < maxCount; i++) {
    const item = raw[i];
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

function sanitizeDeathMarker(raw: unknown): SiegeScarDeathMarker | undefined {
  if (!isRecord(raw)) return undefined;
  if (!isFiniteNum(raw.x) || !isFiniteNum(raw.y)) return undefined;
  const step = isFiniteNum(raw.step) ? Math.max(0, Math.floor(raw.step)) : 0;
  return {
    x: Math.round(raw.x),
    y: Math.round(raw.y),
    step,
  };
}

/** Validates and sanitizes an optional `act1Front` save payload. Returns undefined if absent or malformed. */
export function sanitizeAct1FrontSave(raw: unknown): Act1FrontSaveState | undefined {
  if (!isRecord(raw)) return undefined;
  const step = isFiniteNum(raw.step) ? Math.max(0, Math.floor(raw.step)) : 0;
  if (!isRecord(raw.owners)) return undefined;
  const owners: Record<string, FrontOwner> = {};
  let validCount = 0;
  for (const [sectorId, owner] of Object.entries(raw.owners)) {
    const key = sectorId.trim();
    if (key.length > 0 && isFrontOwner(owner)) {
      owners[key] = owner;
      validCount += 1;
    }
  }
  if (validCount === 0) return undefined;
  return { step, owners };
}

/** Validates and sanitizes one sector's "Memoria del Barro" scar record. */
export function sanitizeSectorSiegeScars(raw: unknown): SectorSiegeScars | null {
  if (!isRecord(raw)) return null;
  const brokenCovers = uniqueNonNegativeInts(raw.brokenCovers, MAX_BROKEN_COVERS_PER_SECTOR);
  const openedShortcuts = uniqueCleanStrings(raw.openedShortcuts, 64);
  const cutLamps = uniqueCleanStrings(raw.cutLamps, 64);
  const decalSeeds = uniqueNonNegativeInts(raw.decalSeeds, MAX_DECAL_SEEDS_PER_SECTOR);
  const deathMarker = sanitizeDeathMarker(raw.deathMarker);
  return {
    brokenCovers,
    openedShortcuts,
    cutLamps,
    decalSeeds,
    ...(deathMarker ? { deathMarker } : {}),
  };
}

/** Validates and sanitizes the per-sector `siegeScars` map. Returns `{}` for absent/legacy saves. */
export function sanitizeSiegeScarsMap(raw: unknown): Record<string, SectorSiegeScars> {
  if (!isRecord(raw)) return {};
  const out: Record<string, SectorSiegeScars> = {};
  for (const [sectorId, entry] of Object.entries(raw)) {
    const key = sectorId.trim();
    if (!key) continue;
    const clean = sanitizeSectorSiegeScars(entry);
    if (clean) out[key] = clean;
  }
  return out;
}

/** Merges live sector scars (broken covers, shortcuts, cut lamps, decals, optional death marker) immutably. */
export function mergeSectorSiegeScars(
  prev: SectorSiegeScars | undefined,
  patch: {
    brokenCovers?: readonly number[];
    openedShortcuts?: readonly string[];
    cutLamps?: readonly string[];
    decalSeeds?: readonly number[];
    deathMarker?: SiegeScarDeathMarker;
  },
): SectorSiegeScars {
  const base = prev ?? createEmptySectorSiegeScars();
  const brokenCovers = [...new Set([...base.brokenCovers, ...(patch.brokenCovers ?? [])])].slice(
    0,
    MAX_BROKEN_COVERS_PER_SECTOR,
  );
  const openedShortcuts = [...new Set([...base.openedShortcuts, ...(patch.openedShortcuts ?? [])])].slice(0, 64);
  const cutLamps = [...new Set([...base.cutLamps, ...(patch.cutLamps ?? [])])].slice(0, 64);
  const decalSeeds = [...new Set([...base.decalSeeds, ...(patch.decalSeeds ?? [])])].slice(0, MAX_DECAL_SEEDS_PER_SECTOR);
  const deathMarker = patch.deathMarker ?? base.deathMarker;
  return {
    brokenCovers,
    openedShortcuts,
    cutLamps,
    decalSeeds,
    ...(deathMarker ? { deathMarker } : {}),
  };
}
