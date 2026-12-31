/** Where the people of a route left their things: against a wall, away from doors and from all that is used or tells something. */
import { REGION_CELL, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { routeOfSeed } from '../../core/worldRegion/routeSeed';
import type { Vec2 } from '../../core/types';
import { ROUTE_TRACES, type RoomTraceKind } from '../../data/roomTraces';
import { getRouteRoom } from '../../data/routeRooms';
import { getDescentFloor } from '../../data/descent';
import { REGION_YARDS } from '../../data/regionYards';
import { planMachineSpot } from '../../systems/roomMachinePlan';
import { toldThings } from '../../systems/roomTrail';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { seedOf } from './yardPainter';

export interface PlacedTrace extends Vec2 {
  readonly kind: RoomTraceKind;
}

const PER_ROOM = 3;
const APART_PX = 300;
const planned = new WeakMap<WorldSectorIR, readonly PlacedTrace[]>();

export function planRoomTraces(sector: WorldSectorIR): readonly PlacedTrace[] {
  const known = planned.get(sector);
  if (known) return known;
  const spots = place(sector);
  planned.set(sector, spots);
  return spots;
}

function place(sector: WorldSectorIR): readonly PlacedTrace[] {
  const route = routeOfSeed(sector.layoutKey);
  // The rooms of the route tell it whole, and the yard is as its owner drew it.
  if (!route || getRouteRoom(sector.id) || getDescentFloor(sector.id) === 5 || REGION_YARDS[sector.id]) return [];
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const seed = seedOf(`${sector.id}:${sector.layoutKey ?? ''}`);
  const free = (c: number, r: number): boolean => grid[r * cols + c] === REGION_CELL.EMPTY;
  const machine = planMachineSpot(sector);
  const keep: readonly Vec2[] = [...sector.interactables, ...sector.switches, ...toldThings(sector), ...(machine ? [machine.lever, machine.at] : [])];
  const cells: Array<Vec2 & { readonly order: number }> = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 2; c < cols - 2; c++) {
      if (!free(c, r) || !free(c - 1, r) || !free(c + 1, r) || grid[(r - 1) * cols + c] !== REGION_CELL.WALL) continue;
      const [x, y] = [(c + 0.5) * ts, (r + 0.72) * ts];
      if (keep.some((k) => Math.hypot(k.x - x, k.y - y) < 150)) continue;
      if (sector.gates.some((g) => Math.hypot(g.x + g.width / 2 - x, g.y + g.height / 2 - y) < 170)) continue;
      cells.push({ x, y, order: hashUnitFloat(seed, r * cols + c) });
    }
  }
  cells.sort((a, b) => a.order - b.order);
  const kinds = ROUTE_TRACES[route];
  const out: PlacedTrace[] = [];
  for (const { x, y } of cells) {
    if (out.length === PER_ROOM) break;
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < APART_PX)) continue;
    out.push({ kind: kinds[(out.length + (seed % kinds.length)) % kinds.length], x, y });
  }
  return out;
}
