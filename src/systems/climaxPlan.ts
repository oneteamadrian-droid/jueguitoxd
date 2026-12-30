/**
 * Which climax each room has in this outing. Pure: same region and seed, same answer in the host, in a guest and in
 * whoever paints the room. Dying changes the rooms but not who waits in them.
 */
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { routeOfSeed } from '../core/worldRegion/routeSeed';
import { ACT_CLIMAXES, FIXED_CLIMAXES, ROUTE_CLIMAX_LEAN, type ActClimaxDef, type ClimaxRoom, type MidBossId, type RoomClimaxKind } from '../data/roomClimax';
import { SeededRng } from '../engine/SeededRng';
import { ARENA_BOSS_MAP, type ArenaBossId } from '../data/arenaBosses';

export interface PlannedClimax extends ClimaxRoom {
  readonly kind: RoomClimaxKind;
}

const MAX_ROLLS = 400;
const plans = new Map<string, readonly PlannedClimax[]>();

export function isClimaxPlanValid(act: ActClimaxDef, kinds: readonly RoomClimaxKind[]): boolean {
  const bosses = kinds.filter((k) => k === 'boss').length;
  if (bosses < act.bosses[0] || bosses > act.bosses[1]) return false;
  const all = [...kinds, ...act.closing];
  if (all.some((k, i) => i > 0 && k === all[i - 1])) return false;
  return new Set(all.filter((k) => k !== 'squad')).size >= act.minKinds;
}

export function planActClimaxes(regionId: string, layoutSeed: string): readonly PlannedClimax[] {
  const act = ACT_CLIMAXES[regionId];
  if (!act) return [];
  const outing = layoutSeed.split('~')[0];
  const key = `${regionId}:${outing}`;
  const known = plans.get(key);
  if (known) return known;
  if (plans.size > 200) plans.clear();
  const rng = new SeededRng(`${outing}:climax:${regionId}`);
  const route = routeOfSeed(outing);
  const lean = route ? ROUTE_CLIMAX_LEAN[route] : [];
  let kinds: RoomClimaxKind[] = [];
  for (let i = 0; i < MAX_ROLLS; i++) {
    // What the route leans to goes in the hat twice more.
    kinds = act.rooms.map((r) => rng.pick([...r.kinds, ...r.kinds.filter((k) => lean.includes(k)), ...r.kinds.filter((k) => lean.includes(k))]));
    if (isClimaxPlanValid(act, kinds)) break;
  }
  const plan = act.rooms.map((r, i): PlannedClimax => ({ ...r, kind: kinds[i] }));
  plans.set(key, plan);
  return plan;
}

export const findPlannedClimax = (regionId: string, layoutSeed: string | undefined, zoneId: string): PlannedClimax | null =>
  FIXED_CLIMAXES.get(zoneId) ?? ((layoutSeed && planActClimaxes(regionId, layoutSeed).find((c) => c.zoneId === zoneId)) || null);

/** The boss that belongs to a room, whether it is there this time or only what it left. */
export function findSectorBoss(regionId: string, layoutSeed: string | undefined, sectorId: string): { readonly id: MidBossId; readonly present: boolean } | null {
  if (!layoutSeed) return null;
  const c = planActClimaxes(regionId, layoutSeed).find((p) => p.sectorId === sectorId && p.boss);
  return c?.boss ? { id: c.boss, present: c.kind === 'boss' } : null;
}

const SECTOR_REGION: ReadonlyMap<string, string> = new Map(
  Object.entries(ACT_CLIMAXES).flatMap(([regionId, act]) => act.rooms.map((r): [string, string] => [r.sectorId, regionId])),
);

/** The fight of this room is about somebody on the floor. With a zone, only while it is that one. */
export function isRescueRoom(sectorId: string, layoutSeed: string, zoneId?: string): boolean {
  const regionId = SECTOR_REGION.get(sectorId);
  return Boolean(regionId && planActClimaxes(regionId, layoutSeed).some((c) => c.sectorId === sectorId && c.kind === 'rescue' && (!zoneId || c.zoneId === zoneId)));
}

export const listOutingBosses = (regionId: string, layoutSeed: string): readonly MidBossId[] =>
  planActClimaxes(regionId, layoutSeed).flatMap((c) => (c.kind === 'boss' && c.boss ? [c.boss] : []));

export const isArenaBossId = (id: MidBossId): id is ArenaBossId => id in ARENA_BOSS_MAP;

/** Cells to each side of the centre that a boss needs free. Those who raise things around them need more. */
const CLEAR_HALF = { arena: [5, 3], other: [4, 3] } as const;

/** The middle of a room with a boss is open floor. */
export function clearBossFloor(sector: WorldSectorIR, grid: Uint8Array, bossId: MidBossId, isFixed: (index: number) => boolean): void {
  const [halfW, halfH] = CLEAR_HALF[isArenaBossId(bossId) ? 'arena' : 'other'];
  const cx = Math.floor(sector.cols / 2);
  const cy = Math.floor(sector.rows / 2);
  for (let row = cy - halfH; row <= cy + halfH; row++) {
    for (let col = cx - halfW; col <= cx + halfW; col++) {
      if (row < 1 || col < 1 || row >= sector.rows - 1 || col >= sector.cols - 1) continue;
      const i = row * sector.cols + col;
      if (!isFixed(i)) grid[i] = REGION_CELL.EMPTY;
    }
  }
}
