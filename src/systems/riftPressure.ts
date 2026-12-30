/** One more point of Rift Pressure, in the run, in the save and in what the story remembers. Host and solo only. */
import { getCachedWorldSaveV2, getNarrativeMemory, updateCachedWorldSaveV2, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import type { World } from '../core/World';
import { RIFT_PRESSURE_MAX } from '../data/crucibleMutators';
import { ensureCrucibleState } from './crucibleRuntime';

export function raiseRiftPressure(world: World, storage?: RunSaveStorageLike | null): number {
  const crucible = ensureCrucibleState(world, storage);
  const next = Math.min(RIFT_PRESSURE_MAX, crucible.riftPressure + 1);
  crucible.riftPressure = next;
  const save = getCachedWorldSaveV2(storage);
  if (next > (save.riftPressure ?? 0)) updateCachedWorldSaveV2({ ...save, riftPressure: next }, storage);
  if (next > getNarrativeMemory(storage).highestRiftPressureSeen) updateNarrativeMemory({ highestRiftPressureSeen: next }, storage);
  return next;
}
