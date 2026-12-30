/**
 * The route travels inside the layout seed (`K7M2QX@la_orilla~2`). The seed is already in the save, in the co-op snapshot
 * and in every cache key, so host, guest and a loaded run stand in the same rooms without one more field.
 */
import { CAMPAIGN_ROUTE_IDS, type CampaignRouteId, type NarrativeMemory } from '../narrative/narrativeMemory';

/** Where the route changes the rooms: from Act 2 on, and the places between acts. */
const ROUTE_REGIONS: ReadonlySet<string> = new Set([
  'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5', 'interlude_diques', 'interlude_cal', 'interlude_pozo',
]);
const MARK = new RegExp(`@(${CAMPAIGN_ROUTE_IDS.join('|')})(?=~|$)`);

export const routeOfSeed = (layoutSeed: string | undefined): CampaignRouteId | null => (layoutSeed?.match(MARK)?.[1] as CampaignRouteId | undefined) ?? null;

export const seedWithoutRoute = (layoutSeed: string): string => layoutSeed.replace(MARK, '');

/** The layout seed of a region walked into for the first time in this outing. Without a route chosen it is that of Kael, as in the openings of the acts. */
export function seedForRegion(regionId: string | undefined, seed: string, memory: Pick<NarrativeMemory, 'activeRouteId'>): string {
  if (!regionId || !ROUTE_REGIONS.has(regionId)) return seed;
  // A seed can be typed by hand: its own marks would be read as ours.
  return `${seed.replace(/[@~]/g, '')}@${memory.activeRouteId ?? 'la_linea'}`;
}
