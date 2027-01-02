/**
 * Which phase of the infection a room is in, and whether its dead get up. Follows from the region, the room and the
 * outing, so host, guest and renderer reach the same answer on their own. Pure headless TypeScript.
 */
import type { RisingCorpse } from '../core/factionTypes';
import type { World } from '../core/World';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import { routeOfSeed } from '../core/worldRegion/routeSeed';
import { FURNACE_AFTER, UNBURNT_MARK } from '../data/furnace';
import { FUSION_RULES, getInfectionRule, UMBRAL_INFECTION, type InfectionPhase } from '../data/infection';
import { SeededRng } from '../engine/SeededRng';

export interface RoomInfection {
  /** 0 where there is nothing to see: a refuge never lies. */
  readonly phase: InfectionPhase | 0;
  readonly carriesRift: boolean;
}

/** A Name went to rest next door: nobody gets up here any more in this outing. */
export const restedRoomMark = (sectorId: string): string => `calla:${sectorId}`;

const CLEAN: RoomInfection = { phase: 0, carriesRift: false };

const cache = new Map<string, RoomInfection>();

/** Rooms entered without an outing: those of the map as it was drawn. */
const MAP_SEED = 'mapa';

export function getSectorInfection(sector: Pick<WorldSectorIR, 'id' | 'layoutKey'>): RoomInfection {
  const rule = getInfectionRule(sector.id);
  if (!rule) return CLEAN;
  const outing = sector.layoutKey ?? MAP_SEED;
  const key = `${sector.id}:${outing}`;
  const known = cache.get(key);
  if (known) return known;
  if (cache.size > 200) cache.clear();
  const rng = new SeededRng(`${outing}:infeccion:${sector.id}`);
  const more = routeOfSeed(outing) === 'el_umbral' ? UMBRAL_INFECTION : null;
  const isAhead = rng.next() < rule.aheadShare + (more?.aheadShare ?? 0);
  const found: RoomInfection = {
    phase: (isAhead ? Math.min(4, rule.phase + 1) : rule.phase) as InfectionPhase,
    carriesRift: rng.next() < rule.riftShare + (more?.riftShare ?? 0),
  };
  cache.set(key, found);
  return found;
}

/** With the furnace out, some of the rooms that were quiet are not any more. Never a refuge. */
function isUnburntRoom(sectorId: string, outing: string = MAP_SEED): boolean {
  return getInfectionRule(sectorId) !== null && new SeededRng(`${outing}:sin_quemar:${sectorId}`).next() < FURNACE_AFTER.unburntShare;
}

export function getRoomInfection(world: World): RoomInfection {
  const region = world.runtime.worldRegion;
  if (!region || world.runtime.cityHub) return CLEAN;
  const planned = getSectorInfection({ id: region.activeSectorId, layoutKey: region.layoutSeed });
  const found = !planned.carriesRift && hasRegionMark(region, UNBURNT_MARK) && isUnburntRoom(region.activeSectorId, region.layoutSeed) ? { ...planned, carriesRift: true } : planned;
  return found.carriesRift && hasRegionMark(region, restedRoomMark(region.activeSectorId)) ? { ...found, carriesRift: false } : found;
}

/** Phase of the bodies that get up here. Outside the five acts they are as in the first. */
export function getBodyInfectionPhase(world: World): InfectionPhase {
  return getRoomInfection(world).phase || 1;
}

/** The beating bodies that `corpse` would take with it, nearest first. */
export function findFusingCorpses(corpse: RisingCorpse, others: readonly RisingCorpse[], phase: InfectionPhase): RisingCorpse[] {
  const { maxFused, reachPx } = FUSION_RULES[phase];
  if (maxFused === 0 || corpse.risenAs || corpse.namedEchoId) return [];
  const away = (c: RisingCorpse): number => Math.hypot(c.x - corpse.x, c.y - corpse.y);
  return others
    .filter((c) => c.id !== corpse.id && !c.risenAs && !c.namedEchoId && away(c) <= reachPx)
    .sort((a, b) => away(a) - away(b) || a.id - b.id)
    .slice(0, maxFused);
}
