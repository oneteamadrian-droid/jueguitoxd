/** Where the machine of a room stands in the plan of this outing. Pure: host, guest and renderer get the same place. */
import type { Vec2 } from '../core/types';
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { ROOM_MACHINES, type RoomMachineKind } from '../data/roomMachines';
import { findSectorBoss } from './climaxPlan';

export interface RoomMachinePlan {
  readonly kind: RoomMachineKind;
  /** What is used, against a wall. */
  readonly lever: Vec2;
  /** The place it works on: under the load, the middle of the gas, where the beam points. */
  readonly at: Vec2;
  /** Cells the load closes when it lands. */
  readonly cells: readonly number[];
  /** 1 when the water comes from the west. */
  readonly dir: 1 | -1;
}

const NEAR_DOOR = 3.4;
const NEAR_NODE = 3;
const LEVER_FAR = 9;
const spots = new WeakMap<WorldSectorIR, RoomMachinePlan | null>();
const plans = new Map<string, WeakMap<WorldSectorIR, RoomMachinePlan | null>>();

/** Where it would stand, whether or not a boss waits here this time. */
export function planMachineSpot(sector: WorldSectorIR): RoomMachinePlan | null {
  const known = spots.get(sector);
  if (known !== undefined) return known;
  const kind = ROOM_MACHINES[sector.id];
  const spot = kind ? place(kind, sector) : null;
  spots.set(sector, spot);
  return spot;
}

/** The rooms of an act where a boss waits keep their floor free: no machine that time. */
export function planRoomMachine(regionId: string, sector: WorldSectorIR): RoomMachinePlan | null {
  let ofRegion = plans.get(regionId);
  if (!ofRegion) plans.set(regionId, (ofRegion = new WeakMap()));
  const known = ofRegion.get(sector);
  if (known !== undefined) return known;
  const spot = planMachineSpot(sector);
  const plan = spot && !findSectorBoss(regionId, sector.layoutKey, sector.id)?.present ? spot : null;
  ofRegion.set(sector, plan);
  return plan;
}

function place(kind: RoomMachineKind, sector: WorldSectorIR): RoomMachinePlan | null {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const cell = (c: number, r: number): number => (c < 0 || r < 0 || c >= cols || r >= rows ? REGION_CELL.WALL : grid[r * cols + c]);
  const isOpen = (c: number, r: number): boolean => cell(c, r) === REGION_CELL.EMPTY;
  const away = (c: number, r: number, list: readonly Vec2[], min: number): boolean =>
    list.every((p) => Math.hypot(p.x / ts - c - 0.5, p.y / ts - r - 0.5) >= min);
  const doors = sector.gates.map((g) => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 }));
  const nodes = [...sector.interactables, ...sector.switches];
  const isFree = (c: number, r: number): boolean => away(c, r, doors, NEAR_DOOR) && away(c, r, nodes, NEAR_NODE) && away(c, r, sector.spawns, 2);
  const reached = walkFrom(sector);

  // The target: open floor all around, so that what lands there never closes a way through.
  let at: readonly [number, number] | null = null;
  let best = Infinity;
  for (let r = 2; r < rows - 2; r++) {
    for (let c = 2; c < cols - 3; c++) {
      if (!reached[r * cols + c] || !isFree(c, r) || !isFree(c + 1, r)) continue;
      let open = true;
      for (let y = r - 1; y <= r + 1 && open; y++) for (let x = c - 1; x <= c + 2 && open; x++) open = isOpen(x, y);
      if (!open || !away(c, r, sector.lights, 1.6) || !away(c + 1, r, sector.lights, 1.6)) continue;
      const d = Math.hypot(c + 1 - cols / 2, (r + 0.5 - rows / 2) * 1.3);
      if (d < best) { best = d; at = [c, r]; }
    }
  }
  if (!at) return null;
  const target = { x: (at[0] + 1) * ts, y: (at[1] + 0.5) * ts };

  let lever: Vec2 | null = null;
  let leverBest = Infinity;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (!reached[r * cols + c] || !isOpen(c, r) || !isFree(c, r) || !away(c, r, sector.lights, 1.4)) continue;
      const d = Math.hypot(c + 0.5 - target.x / ts, r + 0.5 - target.y / ts);
      if (d < 3.4 || d > LEVER_FAR) continue;
      // Against the wall behind it, as far from its own target as a run, and with both on one screen.
      const tall = Math.max(0, Math.abs(r + 0.5 - target.y / ts) - 3.5);
      const score = Math.abs(d - 5.5) + (cell(c, r - 1) === REGION_CELL.WALL ? 0 : 5) + tall * 4;
      if (score < leverBest) { leverBest = score; lever = { x: (c + 0.5) * ts, y: (r + 0.5) * ts }; }
    }
  }
  if (!lever) return null;
  const i = at[1] * cols + at[0];
  return { kind, lever, at: target, cells: kind === 'load' ? [i, i + 1] : [], dir: lever.x < sector.widthPx / 2 ? 1 : -1 };
}

function walkFrom(sector: WorldSectorIR): Uint8Array {
  const { cols, tileSize: ts, collisionGrid: grid } = sector;
  const seen = new Uint8Array(grid.length);
  const from = sector.spawns[0];
  const queue = from ? [Math.floor(from.y / ts) * cols + Math.floor(from.x / ts)] : [];
  while (queue.length > 0) {
    const i = queue.pop()!;
    if (seen[i] || (grid[i] !== REGION_CELL.EMPTY && grid[i] !== REGION_CELL.BRIDGE)) continue;
    seen[i] = 1;
    queue.push(i - 1, i + 1, i - cols, i + cols);
  }
  return seen;
}

export const machineUsedMark = (sectorId: string): string => `maquina:${sectorId}`;
/** It has done what it does. For a load, it is on the floor. */
export const machineOverMark = (sectorId: string): string => `maquina_fin:${sectorId}`;

/** The load lies here since it fell. Shots stop at it and nobody walks through. */
export function isUnderFallenLoad(regionId: string, sector: WorldSectorIR, marks: readonly string[] | undefined, index: number): boolean {
  if (!marks || ROOM_MACHINES[sector.id] !== 'load' || !marks.includes(machineOverMark(sector.id))) return false;
  return planRoomMachine(regionId, sector)?.cells.includes(index) ?? false;
}
