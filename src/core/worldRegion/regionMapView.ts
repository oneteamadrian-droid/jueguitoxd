/**
 * What the map of an outing ([M]) shows: the region being played, whichever act it is, with the rooms of this outing. The
 * two regions with travel points can also be seen from one of those points or from Amarra, to choose where to go.
 * Pure headless TypeScript.
 */
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { CRUCIBLE_REGION_1_ID, REGION_2_CODEX_UNLOCK_THRESHOLD, VOLTAIC_SANCTUM_2_ID } from '../save/worldSaveTypes';
import { getWorldRegionById } from './ldtkLoader';
import { WORLD_REGION_REGISTRY, type RegionSubBiomeLegend } from './regionRegistry';
import type { WorldRegionIR } from './worldRegionTypes';

export interface RegionMapInfo {
  readonly regionId: string;
  readonly tabLabel: string;
  /** Act it belongs to, or null on the road between two. */
  readonly actOrder: number | null;
  readonly accentColor: string;
  readonly bossShortLabel: string;
  readonly miniBossShortLabel: string;
  readonly subBiomes: readonly RegionSubBiomeLegend[];
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** The catalogue of acts names two regions by their file. */
const actOrderOf = (regionId: string): number | null =>
  CAMPAIGN_ACTS.find((a) => a.worldRegionId && getWorldRegionById(a.worldRegionId)?.regionId === regionId)?.order ?? null;

export function getRegionMapInfo(region: WorldRegionIR): RegionMapInfo {
  const actOrder = actOrderOf(region.regionId);
  const known = WORLD_REGION_REGISTRY.find((r) => r.id === region.regionId);
  if (known) return { ...known, regionId: known.id, actOrder };
  const subBiomes: RegionSubBiomeLegend[] = [];
  for (const { subBiomeName: label, ambientColor: color } of region.sectors) {
    if (label && color && !subBiomes.some((b) => b.label === label)) subBiomes.push({ id: label, label, color });
  }
  return {
    regionId: region.regionId, actOrder, tabLabel: region.title, accentColor: region.sectors[0]?.ambientColor ?? '#94a3b8',
    bossShortLabel: 'Jefe', miniBossShortLabel: 'Jefe', subBiomes,
  };
}

export const describeRegionMapAct = (info: RegionMapInfo): string => (info.actOrder ? `ACTO ${ROMAN[info.actOrder - 1] ?? info.actOrder}` : 'EN CAMINO');

export interface RegionMapChoice {
  /** First the one being played. */
  readonly tabs: readonly { readonly regionId: string; readonly label: string; readonly lockedBy: string | null }[];
  readonly regionId: string;
}

/** Regions that can be looked at now and the one on screen. `picked`: the tab somebody chose, if it is still there. */
export function chooseRegionMap(live: string | null, picked: string | null, canTravel: boolean, isRegion2Open: boolean): RegionMapChoice {
  const liveRegion = live ? getWorldRegionById(live) : null;
  const tabs: { regionId: string; label: string; lockedBy: string | null }[] = [];
  if (liveRegion) tabs.push({ regionId: liveRegion.regionId, label: getRegionMapInfo(liveRegion).tabLabel, lockedBy: null });
  if (canTravel || !liveRegion) {
    for (const r of WORLD_REGION_REGISTRY) {
      if (tabs.some((t) => t.regionId === r.id)) continue;
      const isOpen = r.id !== VOLTAIC_SANCTUM_2_ID || isRegion2Open;
      tabs.push({ regionId: r.id, label: r.tabLabel, lockedBy: isOpen ? null : `Conquista R1 o ≥${REGION_2_CODEX_UNLOCK_THRESHOLD} Códice` });
    }
  }
  const open = tabs.filter((t) => !t.lockedBy);
  return { tabs, regionId: (open.find((t) => t.regionId === picked) ?? open[0])?.regionId ?? CRUCIBLE_REGION_1_ID };
}
