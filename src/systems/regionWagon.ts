/**
 * The wagon that crosses a pit of the connected maps. Parked, its cells are a bridge and its load is a wall that stops
 * shots; a lever sends it to the other stop with everybody who stands on it. Nobody can get on or off halfway.
 * Pure headless TypeScript. Reads and writes only `WorldRegionRuntimeState.wagonBySector`.
 */
import type { PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { REGION_CELL, type CollisionCellCode, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { REGION_YARDS, type WagonTrack } from '../data/regionYards';

export const WAGON_LEVER_REACH_PX = 100;

export interface WagonBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type SectorShape = Pick<WorldSectorIR, 'id' | 'tileSize'>;

export function getWagonTrack(sectorId: string): WagonTrack | null {
  return REGION_YARDS[sectorId]?.wagon ?? null;
}

/** Left end of the wagon and the stop it goes to, in px. */
export function getWagonTravel(sector: SectorShape, state: WorldRegionRuntimeState | null): { readonly x: number; readonly target: number } | null {
  const track = getWagonTrack(sector.id);
  if (!track) return null;
  const start = track.stops[0] * sector.tileSize;
  return state?.wagonBySector?.[sector.id] ?? { x: start, target: start };
}

export function getWagonBox(sector: SectorShape, state: WorldRegionRuntimeState | null): (WagonBox & { readonly moving: boolean }) | null {
  const track = getWagonTrack(sector.id);
  const travel = getWagonTravel(sector, state);
  if (!track || !travel) return null;
  const ts = sector.tileSize;
  return { x: travel.x, y: track.row * ts, w: track.cols * ts, h: track.rows * ts, moving: travel.x !== travel.target };
}

/** The crates in the middle of the wagon, one cell wide. */
export function getWagonLoad(sector: SectorShape, wagon: WagonBox): WagonBox {
  const ts = sector.tileSize;
  return { x: wagon.x + (wagon.w - ts) * 0.5, y: wagon.y, w: ts, h: wagon.h };
}

/** What a pit cell is while the wagon is parked over it, or null when it is still a pit. */
export function getWagonCell(sector: SectorShape, state: WorldRegionRuntimeState | null, col: number, row: number): CollisionCellCode | null {
  const track = getWagonTrack(sector.id);
  if (!track || row < track.row || row >= track.row + track.rows) return null;
  const travel = getWagonTravel(sector, state);
  if (!travel || travel.x !== travel.target) return null;
  const offset = col - Math.round(travel.x / sector.tileSize);
  if (offset < 0 || offset >= track.cols) return null;
  return offset === (track.cols - 1) / 2 ? REGION_CELL.WALL : REGION_CELL.BRIDGE;
}

function isAboard(e: { x: number; y: number }, w: WagonBox): boolean {
  return e.x >= w.x && e.x <= w.x + w.w && e.y >= w.y && e.y <= w.y + w.h;
}

export function isOnMovingWagon(sector: SectorShape, state: WorldRegionRuntimeState, e: { x: number; y: number }): boolean {
  const wagon = getWagonBox(sector, state);
  return Boolean(wagon?.moving && isAboard(e, wagon));
}

/** Keeps a rider on the floor of a moving wagon. Returns true when `e` rides it, so the pit under it does not count. */
export function holdWagonRider(sector: SectorShape, state: WorldRegionRuntimeState, e: { x: number; y: number; radius: number }): boolean {
  const wagon = getWagonBox(sector, state);
  if (!wagon?.moving || !isAboard(e, wagon)) return false;
  const load = getWagonLoad(sector, wagon);
  const left = e.x < load.x + load.w * 0.5;
  const from = left ? wagon.x : load.x + load.w;
  const to = left ? load.x : wagon.x + wagon.w;
  const r = Math.min(e.radius, (to - from) * 0.5);
  e.x = Math.max(from + r, Math.min(to - r, e.x));
  // The trench walls slide past: nobody steps off until it stops.
  e.y = Math.max(wagon.y + r, Math.min(wagon.y + wagon.h - r, e.y));
  return true;
}

/** A shot against the load of a wagon on the move. */
export function hitsMovingWagonLoad(sector: SectorShape, state: WorldRegionRuntimeState, x: number, y: number, proj: Pick<ProjectileEntity, 'radius'>): boolean {
  const wagon = getWagonBox(sector, state);
  if (!wagon?.moving) return false;
  const load = getWagonLoad(sector, wagon);
  return x > load.x - proj.radius && x < load.x + load.w + proj.radius && y > load.y && y < load.y + load.h;
}

export function stepRegionWagon(world: World, sector: SectorShape, state: WorldRegionRuntimeState, dt: number): void {
  const track = getWagonTrack(sector.id);
  const travel = state.wagonBySector?.[sector.id];
  const wagon = getWagonBox(sector, state);
  if (!track || !travel || !wagon?.moving) return;
  const gap = travel.target - travel.x;
  const step = Math.sign(gap) * Math.min(Math.abs(gap), track.speedPxPerSec * dt);
  for (const list of [world.players, world.enemies, world.pickups]) {
    for (const e of list) if (isAboard(e, wagon)) e.x += step;
  }
  travel.x += step;
  if (travel.x !== travel.target) return;
  const midX = travel.x + wagon.w * 0.5;
  world.spawnParticles(midX, wagon.y + wagon.h, '#c9a66b', 12, 150, [1.6, 3.4]);
}

/** Pulls the lever in reach. Null when there is none; false when the wagon is still on its way. */
export function pullWagonLever(world: World, sector: SectorShape, state: WorldRegionRuntimeState, player: PlayerEntity): boolean | null {
  const track = getWagonTrack(sector.id);
  const travel = getWagonTravel(sector, state);
  const lever = track?.levers.find((l) => Math.hypot(player.x - l.x, player.y - l.y) <= WAGON_LEVER_REACH_PX);
  if (!track || !travel || !lever) return null;
  if (travel.x !== travel.target) return false;
  const [a, b] = track.stops;
  const target = (Math.round(travel.x / sector.tileSize) === a ? b : a) * sector.tileSize;
  (state.wagonBySector ??= {})[sector.id] = { x: travel.x, target };
  world.spawnParticles(lever.x, lever.y - 20, '#fbbf24', 8, 140, [1.4, 3]);
  return true;
}
