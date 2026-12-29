/**
 * Silent per-weapon history stored inside `NarrativeMemory.weaponMemory`.
 * Records landmarks passed and major Act moments witnessed (Tregua, Compuerta, Centinela)
 * while a weapon is equipped. Surfaces ONLY through `describeWeaponMemory(weaponId)` for an
 * inspection drawer (at most 2 short canon-clean Spanish lines; never on the combat HUD).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type {
  NarrativeMemory,
  WeaponMemoryEntry,
  WeaponMemoryMap,
} from '../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { WeaponId } from '../core/types';
import type { World } from '../core/World';

export const WEAPON_WITNESS_IDS = ['tregua', 'compuerta', 'centinela'] as const;
export type WeaponWitnessId = (typeof WEAPON_WITNESS_IDS)[number];

/** Canonical Spanish labels for Act 1 Bastión landmarks (aligned with `bastionAct1Loader` IDs). */
export const ACT1_WEAPON_LANDMARK_LABELS: Readonly<Record<string, string>> = {
  bastion_b1_puerta_dique: 'la Puerta del Dique',
  bastion_b2_patio_municion: 'el Patio de Munición',
  bastion_b3_galeria_pistones: 'la Galería de Pistones',
  bastion_b4_antesala_monolito: 'la Antesala del Monolito',
  bastion_b4_nucleo_monolito: 'el Núcleo del Monolito',
  puerta_dique: 'la Puerta del Dique',
  patio_municion: 'el Patio de Munición',
  galeria_pistones: 'la Galería de Pistones',
  nucleo_monolito: 'el Núcleo del Monolito',
};

/** Short canon-clean Spanish lines for witnessed moments (no gendered Tres, no vosotros, no jargon). */
export const WEAPON_WITNESS_LINES: Readonly<Record<WeaponWitnessId, string>> = {
  tregua: 'Estuvo en tu mano durante la tregua del muro.',
  compuerta: 'Aguantó contigo frente a la compuerta del Bastión.',
  centinela: 'Cruzó fuego contra el Centinela de Hierro.',
};

const WITNESS_PRIORITY: readonly WeaponWitnessId[] = ['centinela', 'compuerta', 'tregua'];

export type WeaponMemorySource =
  | RunSaveStorageLike
  | Pick<NarrativeMemory, 'weaponMemory'>
  | null
  | undefined;

function isMemorySnapshot(source: WeaponMemorySource): source is Pick<NarrativeMemory, 'weaponMemory'> {
  return typeof source === 'object' && source !== null && !('getItem' in source);
}

function readWeaponMemoryMap(source?: WeaponMemorySource): WeaponMemoryMap {
  if (isMemorySnapshot(source)) return source.weaponMemory ?? {};
  return getNarrativeMemory(source).weaponMemory ?? {};
}

function cloneMapWithUpdate(
  existing: WeaponMemoryMap | undefined,
  weaponId: WeaponId,
  nextEntry: WeaponMemoryEntry,
): WeaponMemoryMap {
  return {
    ...(existing ?? {}),
    [weaponId]: {
      landmarks: [...nextEntry.landmarks],
      witnessed: [...nextEntry.witnessed],
    },
  };
}

/** Returns a defensive copy of the recorded landmarks and witnessed events for `weaponId`. */
export function getWeaponMemoryEntry(
  weaponId: WeaponId,
  source?: WeaponMemorySource,
): WeaponMemoryEntry {
  const entry = readWeaponMemoryMap(source)[weaponId];
  return {
    landmarks: entry ? [...entry.landmarks] : [],
    witnessed: entry ? [...entry.witnessed] : [],
  };
}

/** Silently records that `weaponId` (defaults to equipped weapon) passed `landmarkId`. Solo/host only. */
export function recordWeaponLandmark(
  world: Pick<World, 'netRole' | 'player'>,
  landmarkId: string,
  storage?: RunSaveStorageLike | null,
  weaponId?: WeaponId,
): boolean {
  if (world.netRole === 'client') return false;
  const cleanId = landmarkId.trim();
  if (!cleanId) return false;
  const weapon = weaponId ?? world.player.activeWeapon;
  const mem = getNarrativeMemory(storage);
  const current = mem.weaponMemory?.[weapon] ?? { landmarks: [], witnessed: [] };
  if (current.landmarks.includes(cleanId)) return false;

  const nextMap = cloneMapWithUpdate(mem.weaponMemory, weapon, {
    landmarks: [...current.landmarks, cleanId],
    witnessed: current.witnessed,
  });
  updateNarrativeMemory({ weaponMemory: nextMap }, storage);
  return true;
}

/** Silently records that `weaponId` (defaults to equipped weapon) witnessed a key Act moment. Solo/host only. */
export function recordWeaponWitness(
  world: Pick<World, 'netRole' | 'player'>,
  witnessId: WeaponWitnessId,
  storage?: RunSaveStorageLike | null,
  weaponId?: WeaponId,
): boolean {
  if (world.netRole === 'client') return false;
  const weapon = weaponId ?? world.player.activeWeapon;
  const mem = getNarrativeMemory(storage);
  const current = mem.weaponMemory?.[weapon] ?? { landmarks: [], witnessed: [] };
  if (current.witnessed.includes(witnessId)) return false;

  const nextMap = cloneMapWithUpdate(mem.weaponMemory, weapon, {
    landmarks: current.landmarks,
    witnessed: [...current.witnessed, witnessId],
  });
  updateNarrativeMemory({ weaponMemory: nextMap }, storage);
  return true;
}

function formatLandmarkLabel(landmarkId: string): string {
  return ACT1_WEAPON_LANDMARK_LABELS[landmarkId] ?? landmarkId;
}

function formatLandmarksLine(landmarks: readonly string[]): string {
  if (landmarks.length === 1) {
    return `Pasó por ${formatLandmarkLabel(landmarks[0])}.`;
  }
  const first = formatLandmarkLabel(landmarks[0]);
  const last = formatLandmarkLabel(landmarks[landmarks.length - 1]);
  return `Pasó por ${first} y ${last}.`;
}

function isWeaponWitnessId(value: string): value is WeaponWitnessId {
  return value === 'tregua' || value === 'compuerta' || value === 'centinela';
}

/**
 * Returns at most 2 short canon-clean Spanish lines describing a weapon's silent history
 * for an inspection drawer. Returns `[]` when the weapon has no recorded history.
 */
export function describeWeaponMemory(
  weaponId: WeaponId,
  source?: WeaponMemorySource,
): readonly string[] {
  const entry = getWeaponMemoryEntry(weaponId, source);
  const lines: string[] = [];

  if (entry.landmarks.length > 0) {
    lines.push(formatLandmarksLine(entry.landmarks));
  }

  const orderedWitnesses = WITNESS_PRIORITY.filter((w) => entry.witnessed.includes(w));
  for (const w of entry.witnessed) {
    if (isWeaponWitnessId(w) && !orderedWitnesses.includes(w)) orderedWitnesses.push(w);
  }

  for (const witness of orderedWitnesses) {
    if (lines.length >= 2) break;
    lines.push(WEAPON_WITNESS_LINES[witness]);
  }

  return lines.slice(0, 2);
}
