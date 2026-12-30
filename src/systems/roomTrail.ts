/** Where each scene of a trail is in the plan of this outing, and the way its mark points to. Pure and the same for all. */
import type { Vec2 } from '../core/types';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import type { WorldRegionIR, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { ROOM_TRAILS, type RoomTrail, type TrailScene } from '../data/roomTrails';
import { getRouteRoom } from '../data/routeRooms';
import { planBossTrace } from './bossTrace';
import { cellOf, centreOf, reachFrom } from './regionPaths';
import { placeStoryMarker } from './story/storyMarkerPlacement';

export interface TrailSpot extends Vec2 {
  readonly trail: RoomTrail;
  /** 0 to 2, and 3 for the person. */
  readonly index: number;
  readonly scene: TrailScene;
  /** Marks on the floor from here to the next door. Empty in the last scene. */
  readonly marks: readonly Vec2[];
}

const MARK_EVERY = 3;
const spots = new WeakMap<WorldSectorIR, TrailSpot | null>();

export const trailMark = (trail: RoomTrail, index: number): string => `rastro:${trail.id}:${index}`;

export function planTrailSpot(regionId: string, sector: WorldSectorIR): TrailSpot | null {
  const known = spots.get(sector);
  if (known !== undefined) return known;
  const spot = place(regionId, sector);
  spots.set(sector, spot);
  return spot;
}

function place(regionId: string, sector: WorldSectorIR): TrailSpot | null {
  const trail = ROOM_TRAILS.find((t) => t.regionId === regionId);
  if (!trail) return null;
  const all = [...trail.scenes, trail.last];
  const index = all.findIndex((s) => s.sectorId === sector.id);
  if (index < 0) return null;
  const trace = planBossTrace(regionId, sector);
  const at = placeStoryMarker(sector, { fx: 0.3, fy: 0.34, wide: true }, trace ? [trace] : []);
  if (!at) return null;
  const region = getWorldRegionById(regionId);
  const to = all[index + 1]?.sectorId;
  return { trail, index, scene: all[index], x: at.x, y: at.y, marks: to && region ? marksTo(region, sector, at, to) : [] };
}

const pieces = new WeakMap<WorldSectorIR, Vec2 | null>();

/** The table, the bench or the clock of a room of La orilla or El umbral. */
export function planRoutePiece(sector: WorldSectorIR): Vec2 | null {
  const known = pieces.get(sector);
  if (known !== undefined) return known;
  const route = getRouteRoom(sector.id)?.route;
  const at = route && route !== 'la_linea' ? placeStoryMarker(sector, { fx: 0.5, fy: 0.4, wide: true }, []) : null;
  pieces.set(sector, at);
  return at;
}

/** The thing of this room that tells something, if there is one: nothing else is put on top. */
export function toldThings(sector: WorldSectorIR): readonly Vec2[] {
  const regionId = ROOM_TRAILS.find((t) => t.last.sectorId === sector.id || t.scenes.some((s) => s.sectorId === sector.id))?.regionId;
  const at = regionId ? planTrailSpot(regionId, sector) : planRoutePiece(sector);
  return at ? [at] : [];
}

/** First door of the shortest way through doors that need no key. */
function nextDoor(region: WorldRegionIR, from: string, to: string): string | null {
  const queue: Array<readonly [sector: string, first: string | null]> = [[from, null]];
  const seen = new Set([from]);
  for (let head = 0; head < queue.length; head++) {
    const [id, first] = queue[head];
    if (id === to) return first;
    for (const g of region.sectorById[id]?.gates ?? []) {
      if (g.lockKey || seen.has(g.targetSectorId)) continue;
      seen.add(g.targetSectorId);
      queue.push([g.targetSectorId, first ?? g.id]);
    }
  }
  return null;
}

function marksTo(region: WorldRegionIR, sector: WorldSectorIR, at: Vec2, to: string): readonly Vec2[] {
  const id = nextDoor(region, sector.id, to);
  const gate = sector.gates.find((g) => g.id === id);
  if (!gate) return [];
  const door = { x: gate.x + gate.width / 2, y: gate.y + gate.height / 2 };
  const { from, px } = reachFrom(sector, null, cellOf(sector, at));
  let best = -1;
  for (let i = 0; i < px.length; i++) {
    if (!Number.isFinite(px[i])) continue;
    if (best < 0 || Math.hypot(centreOf(sector, i).x - door.x, centreOf(sector, i).y - door.y) < Math.hypot(centreOf(sector, best).x - door.x, centreOf(sector, best).y - door.y)) best = i;
  }
  const way: number[] = [];
  for (let i = best; i >= 0 && i !== cellOf(sector, at); i = from[i]) way.unshift(i);
  return way.filter((_, i) => i % MARK_EVERY === 1 && i < way.length - 1).map((i) => centreOf(sector, i));
}
