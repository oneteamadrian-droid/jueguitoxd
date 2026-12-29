/**
 * Bastión Dynamic Front & "Memoria del Barro" (`siegeScars`) sync helpers between live `World`
 * and `WorldSaveV2`. Extracted from `worldSaveStore.ts` to keep persistence modules modular.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { World } from '../World';
import {
  advanceFront,
  BASTION_REGION_ID,
  createInitialFrontState,
  normalizeFrontState,
} from '../../systems/frontStateSystem';
import {
  mergeSectorSiegeScars,
  type Act1FrontSaveState,
  type SectorSiegeScars,
} from './bastionSaveTypes';
import type { WorldSaveV2 } from './worldSaveTypes';

export function syncBastionAndScarsIntoSave(
  world: World,
  save: WorldSaveV2,
): { act1Front?: Act1FrontSaveState; siegeScars: Record<string, SectorSiegeScars> } {
  const wr = world.runtime.worldRegion;
  const siegeScars: Record<string, SectorSiegeScars> = { ...(save.siegeScars ?? {}) };
  let act1Front: Act1FrontSaveState | undefined = save.act1Front;
  if (!wr) return { ...(act1Front ? { act1Front } : {}), siegeScars };

  if (wr.regionId === BASTION_REGION_ID && wr.bastionFront) {
    act1Front = normalizeFrontState(wr.bastionFront);
  }
  const cutLamps = world.room.lampPanel?.state === 'off' ? [`lamp_panel:${wr.activeSectorId}`] : [];
  siegeScars[wr.activeSectorId] = mergeSectorSiegeScars(siegeScars[wr.activeSectorId], {
    brokenCovers: wr.brokenCoverBySector[wr.activeSectorId],
    openedShortcuts: wr.unlockedShortcuts,
    cutLamps,
    decalSeeds: wr.activeSectorDecalSeeds,
  });
  return { ...(act1Front ? { act1Front } : {}), siegeScars };
}

export function hydrateBastionAndScarsFromSave(world: World, save: WorldSaveV2): void {
  const wr = world.runtime.worldRegion;
  if (!wr) return;
  if (wr.regionId === BASTION_REGION_ID) {
    wr.bastionFront = normalizeFrontState(save.act1Front ?? wr.bastionFront ?? createInitialFrontState());
  }
  const scar = save.siegeScars?.[wr.activeSectorId];
  if (!scar) return;
  const broken = (wr.brokenCoverBySector[wr.activeSectorId] ??= []);
  for (let i = 0; i < scar.brokenCovers.length; i++) {
    const idx = scar.brokenCovers[i];
    if (!broken.includes(idx)) broken.push(idx);
  }
  for (let i = 0; i < scar.openedShortcuts.length; i++) {
    const key = scar.openedShortcuts[i];
    if (!wr.unlockedShortcuts.includes(key)) wr.unlockedShortcuts.push(key);
  }
  wr.activeSectorDecalSeeds = [...scar.decalSeeds];
}

export function applyBastionDeathWakeToSave(
  world: World,
  save: WorldSaveV2,
): { front: Act1FrontSaveState; save: WorldSaveV2 } {
  const wr = world.runtime.worldRegion;
  const local = world.getLocalPlayer();
  const prevFront = normalizeFrontState(save.act1Front ?? wr?.bastionFront ?? createInitialFrontState());
  const nextFront = advanceFront(prevFront, world.seed);
  const siegeScars: Record<string, SectorSiegeScars> = { ...(save.siegeScars ?? {}) };
  if (wr) {
    siegeScars[wr.activeSectorId] = mergeSectorSiegeScars(siegeScars[wr.activeSectorId], {
      deathMarker: { x: Math.round(local.x), y: Math.round(local.y), step: prevFront.step },
    });
    wr.bastionFront = nextFront;
  }
  return { front: nextFront, save: { ...save, act1Front: nextFront, siegeScars } };
}
