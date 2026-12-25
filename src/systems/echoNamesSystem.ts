/**
 * Echo Names: name plates, which Resonante carries a name, and the save ledger of known and rested names.
 * The wavering state those echoes enter at 0 HP lives in `echoWavering.ts`.
 * Only the solo/host simulation decides and writes (a co-op guest never writes its own save), and every roll
 * uses its own `SeededRng` string, so the simulation RNG streams stay untouched.
 */
import type { EchoNamesRunState, NamePlate } from '../core/narrative/echoNameTypes';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { ECHO_NAME_RULES, isEchoNameId, RESONANTE_NAME_IDS, type EchoNameId } from '../data/echoNames';
import { isResonanteArchetype } from '../data/resonanteEntities';
import { SeededRng } from '../engine/SeededRng';

export function createEchoNamesRunState(): EchoNamesRunState {
  return { plateDroppedThisRun: false, resonanteNamedThisRun: false, plate: null, heldSlots: [] };
}

function sanitizePlate(raw: Partial<NamePlate> | null | undefined): NamePlate | null {
  if (!raw || !isEchoNameId(raw.nameId) || !Number.isFinite(raw.x) || !Number.isFinite(raw.y)) return null;
  return { nameId: raw.nameId, x: Number(raw.x), y: Number(raw.y) };
}

/** Runs saved before Echo Names have no state: they simply start without one. */
export function sanitizeEchoNamesRunState(raw: unknown): EchoNamesRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<EchoNamesRunState>;
  return {
    plateDroppedThisRun: Boolean(r.plateDroppedThisRun),
    resonanteNamedThisRun: Boolean(r.resonanteNamedThisRun),
    plate: sanitizePlate(r.plate),
    heldSlots: [],
  };
}

export function ensureEchoNamesRunState(world: World): EchoNamesRunState {
  return (world.runtime.echoNames ??= createEchoNamesRunState());
}

function localRng(world: World, key: string): SeededRng {
  return new SeededRng(`${world.seed.trim().toUpperCase()}:echo_names:${key}`);
}

function recordName(
  list: 'knownNames' | 'restedNames',
  nameId: EchoNameId,
  storage?: RunSaveStorageLike | null,
): void {
  const names = getNarrativeMemory(storage)[list];
  if (!names.includes(nameId)) updateNarrativeMemory({ [list]: [...names, nameId] }, storage);
}

/** The name is at peace for good: it never spawns again in this save. */
export function recordRestedName(world: World, nameId: EchoNameId, storage?: RunSaveStorageLike | null): void {
  if (world.netRole !== 'client') recordName('restedNames', nameId, storage);
}

/** Known Resonante names that still wander. */
export function listCarriableNames(memory: Pick<NarrativeMemory, 'knownNames' | 'restedNames'>): EchoNameId[] {
  return RESONANTE_NAME_IDS.filter((id) => memory.knownNames.includes(id) && !memory.restedNames.includes(id));
}

/** Gives a known, unrested name to the first Resonante of the run. Call right after creating the enemy. */
export function maybeNameResonante(world: World, enemy: EnemyEntity, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client' || !isResonanteArchetype(enemy.archetype)) return;
  if (world.runtime.echoNames?.resonanteNamedThisRun) return;
  const names = listCarriableNames(getNarrativeMemory(storage));
  if (names.length === 0) return;
  ensureEchoNamesRunState(world).resonanteNamedThisRun = true;
  enemy.echoName = {
    nameId: localRng(world, 'carrier').pick(names),
    waverRemaining: 0,
    recognizeSec: 0,
    wavered: false,
    anchorX: enemy.x,
    anchorY: enemy.y,
  };
}

/** Rolls the plate of a cleared combat room. `clearKey` identifies the room or region zone within the run. */
export function maybeDropNamePlate(
  world: World,
  clearKey: string,
  x: number,
  y: number,
  storage?: RunSaveStorageLike | null,
): void {
  if (world.netRole === 'client' || world.runtime.echoNames?.plateDroppedThisRun) return;
  const { knownNames } = getNarrativeMemory(storage);
  const unknown = RESONANTE_NAME_IDS.filter((id) => !knownNames.includes(id));
  if (unknown.length === 0) return;
  const rng = localRng(world, `plate:${clearKey}`);
  if (!rng.chance(ECHO_NAME_RULES.plateDropChance)) return;
  const state = ensureEchoNamesRunState(world);
  state.plateDroppedThisRun = true;
  state.plate = { nameId: rng.pick(unknown), x, y };
}

/** Any living squad member picks the plate up by walking over it. */
export function updateNamePlatePickup(world: World, storage?: RunSaveStorageLike | null): void {
  const state = world.runtime.echoNames;
  const plate = state?.plate;
  if (world.netRole === 'client' || !plate) return;
  if (world.playersInCircle(plate.x, plate.y, ECHO_NAME_RULES.platePickupPx).length === 0) return;
  state.plate = null;
  recordName('knownNames', plate.nameId, storage);
  emitCombatPresentationFx(world, { type: 'name_plate', x: plate.x, y: plate.y, kind: plate.nameId });
}
