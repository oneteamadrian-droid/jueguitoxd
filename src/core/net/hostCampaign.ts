/**
 * The campaign the squad is playing is the host's: its map, its board and what its people remember. While the guest is
 * in it, their machine reads that one, and writes nothing: their own save stays as it was.
 */
import { evaluateAmarraLivingSpots } from '../hub/amarraLivingStations';
import { getCityHubState, REYES_NOTEBOOK_STATION, syncCityHubFromProfile } from '../hub/cityHubState';
import { sanitizeNarrativeMemory, type NarrativeMemory } from '../narrative/narrativeMemory';
import { REYES_FACT_ID } from '../../data/reyes';
import type { RpgProfileV4 } from '../../data/rpgCore';
import { ensureCampaignProfile } from '../rpg/campaignAndContracts';
import { sanitizeRpgProfile } from '../rpg/rpgPersistence';
import { getNarrativeMemory, lendNarrativeMemory } from '../save/worldSaveStore';
import type { World } from '../World';

const PAGES = ['campaignState', 'activeContracts', 'factionRanks', 'hubUnlocks', 'campaignDecisions', 'factions'] as const;
type CampaignPages = Pick<RpgProfileV4, (typeof PAGES)[number]>;

export interface HostCampaign {
  readonly pages: CampaignPages;
  readonly memory: NarrativeMemory;
}

const books = new WeakMap<World, CampaignPages>();

const pagesOf = (profile: RpgProfileV4): CampaignPages => {
  const { campaignState, activeContracts, factionRanks, hubUnlocks, campaignDecisions, factions } = profile;
  return { campaignState, activeContracts, factionRanks, hubUnlocks, campaignDecisions, factions };
};

export const buildHostCampaign = (world: World): HostCampaign => ({ pages: pagesOf(ensureCampaignProfile(world.rpgProfile)), memory: getNarrativeMemory() });

export function openHostCampaign(world: World, raw: unknown): void {
  if (world.netRole !== 'client' || typeof raw !== 'object' || raw === null) return;
  const { pages, memory } = raw as Partial<Record<keyof HostCampaign, unknown>>;
  books.set(world, pagesOf(ensureCampaignProfile(sanitizeRpgProfile({ version: 4, ...(typeof pages === 'object' ? pages : {}) }))));
  lendNarrativeMemory(sanitizeNarrativeMemory(memory));
  showAmarraOf(world);
}

/** Who is up in Amarra and what is on its tables, as the campaign that is being played has it. */
export function showAmarraOf(world: World): void {
  const hub = getCityHubState(world);
  if (!hub || !books.has(world)) return;
  syncCityHubFromProfile(hub, campaignProfileOf(world));
  const memory = getNarrativeMemory();
  const { livingStations, bed7Active, brunState, activeRouteId } = evaluateAmarraLivingSpots(memory);
  Object.assign(hub, { livingStations, bed7Active, brunState, activeRouteId, notebook: memory.facts.includes(REYES_FACT_ID) ? REYES_NOTEBOOK_STATION : null });
}

export function closeHostCampaign(world: World): void {
  books.delete(world);
  lendNarrativeMemory(null);
}

/** The build is one's own; the map, the board and the standings, those of the campaign that is being played. */
export function campaignProfileOf(world: World): RpgProfileV4 {
  const pages = books.get(world);
  return pages ? { ...world.rpgProfile, ...pages } : world.rpgProfile;
}
