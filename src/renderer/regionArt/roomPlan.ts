/**
 * Where each floor of a room goes, and what hangs on its walls or lies about. Always worked out from the real doors,
 * walls and objects of the map, so nothing covers a door or floats over a pit. The same room is always the same.
 */
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { Breach, LitterKind, RoomLook, TileKind, WallDecorKind } from '../../data/regionThemes';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { materialsAt } from './roomLook';
import { seedOf, type RoomGround } from './yardPainter';

export interface FloorZone {
  readonly kind: TileKind;
  readonly outline: readonly number[];
}

export interface PlacedDecor {
  readonly kind: WallDecorKind;
  readonly col: number;
  readonly row: number;
}

export interface PlacedLitter {
  readonly kind: LitterKind;
  readonly x: number;
  readonly y: number;
}

type Point = readonly [number, number];

function blob(cx: number, cy: number, rx: number, ry: number, seed: number, points = 12): number[] {
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const k = 0.74 + hashUnitFloat(seed, i) * 0.46;
    out.push(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
  }
  return out;
}

function octagon(cx: number, cy: number, rx: number, ry: number): number[] {
  const c = 0.55;
  return [cx - rx * c, cy - ry, cx + rx * c, cy - ry, cx + rx, cy - ry * c, cx + rx, cy + ry * c, cx + rx * c, cy + ry, cx - rx * c, cy + ry, cx - rx, cy + ry * c, cx - rx, cy - ry * c];
}

function strip([ax, ay]: Point, [bx, by]: Point, w: number): number[] {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const nx = (-(by - ay) / len) * w * 0.5;
  const ny = ((bx - ax) / len) * w * 0.5;
  return [ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny];
}

/** Floors from the first laid to the last. */
export function planFloors(sector: RoomGround, look: RoomLook): readonly FloorZone[] {
  const { widthPx: w, heightPx: h } = sector;
  const seed = seedOf(sector.id);
  const u = (i: number): number => hashUnitFloat(seed, i);
  const [first, second = first] = look.patches;
  const centre: Point = [w * 0.5, h * 0.5];
  const zones: FloorZone[] = [];
  if (look.plan === 'halves') {
    const at = w * (0.38 + u(1) * 0.24);
    const lean = (u(2) - 0.5) * w * 0.3;
    const right = u(3) > 0.5;
    zones.push({ kind: first, outline: right ? [at - lean, 0, w, 0, w, h, at + lean, h, at + 40, h * 0.6, at - 50, h * 0.4] : [0, 0, at - lean, 0, at - 50, h * 0.4, at + 40, h * 0.6, at + lean, h, 0, h] });
  } else if (look.plan === 'bands') {
    for (let i = 0; i < 3; i++) {
      const y = h * (0.1 + i * 0.32 + u(i + 4) * 0.08);
      const tilt = (u(i + 8) - 0.5) * h * 0.24;
      zones.push({ kind: i % 2 ? second : first, outline: [0, y, w * 0.5, y + tilt * 0.4, w, y + tilt, w, y + tilt + h * 0.15, w * 0.5, y + tilt * 0.7 + h * 0.19, 0, y + h * 0.14] });
    }
  }
  // Corners and sides where the first floor gave way to another.
  const corners: readonly Point[] = [[0.12, 0.16], [0.88, 0.2], [0.14, 0.86], [0.86, 0.84], [0.5, 0.08], [0.5, 0.94]];
  corners.forEach(([fx, fy], i) => {
    if (u(20 + i) < 0.22) return;
    zones.push({ kind: i % 2 ? second : first, outline: blob(w * fx + (u(30 + i) - 0.5) * 90, h * fy + (u(40 + i) - 0.5) * 70, 110 + u(50 + i) * 150, 80 + u(60 + i) * 110, seed + i) });
  });
  // The way people walk, from every door.
  const width = look.plan === 'nave' ? 190 : 118;
  if (look.plan !== 'nave') {
    for (const g of sector.gates) zones.push({ kind: look.path, outline: strip([g.x + g.width * 0.5, g.y + g.height * 0.5], centre, width) });
  } else zones.push({ kind: look.path, outline: [0, h * 0.5 - width * 0.6, w, h * 0.5 - width * 0.6, w, h * 0.5 + width * 0.6, 0, h * 0.5 + width * 0.6] });
  if (look.plan === 'plaza') zones.push({ kind: look.path, outline: octagon(...centre, w * 0.24, h * 0.27) });
  if (look.plan === 'ring') {
    zones.push({ kind: look.path, outline: octagon(...centre, w * 0.34, h * 0.36) });
    zones.push({ kind: look.ground, outline: octagon(...centre, w * 0.26, h * 0.26) });
  }
  return zones;
}

/** Floors of the place that got in: its ground, what gave way in it and the way to its doors. */
export function planBreachFloors(sector: RoomGround, breach: Breach): readonly FloorZone[] {
  const { widthPx: w, heightPx: h } = sector;
  const seed = seedOf(sector.id) + 400;
  const { theme } = breach;
  const zones: FloorZone[] = [{ kind: theme.ground, outline: [-40, -40, w + 40, -40, w + 40, h + 40, -40, h + 40] }];
  for (let i = 0; i < 7; i++) {
    zones.push({ kind: theme.patches[i % theme.patches.length], outline: blob(w * hashUnitFloat(seed, i), h * hashUnitFloat(seed + 1, i), 80 + hashUnitFloat(seed + 2, i) * 130, 60 + hashUnitFloat(seed + 3, i) * 90, seed + 9 + i) });
  }
  for (const g of sector.gates) zones.push({ kind: theme.path, outline: strip([g.x + g.width * 0.5, g.y + g.height * 0.5], [w * 0.5, h * 0.5], 112) });
  return zones;
}

/** Things on the faces of the walls that look at the room. */
export function planWallDecor(sector: WorldSectorIR, look: RoomLook): readonly PlacedDecor[] {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const seed = seedOf(sector.id);
  const out: PlacedDecor[] = [];
  let last = -9;
  for (let i = 0; i < cols * (rows - 1); i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    if (c === 0) last = -9;
    if (grid[i] !== REGION_CELL.WALL || grid[i + cols] === REGION_CELL.WALL || c === 0 || c === cols - 1) continue;
    const x = (c + 0.5) * ts;
    const y = (r + 1) * ts;
    const taken = sector.gates.some((g) => x > g.x - ts && x < g.x + g.width + ts && Math.abs(g.y + g.height * 0.5 - y) < ts * 1.6)
      || sector.lights.some((l) => Math.abs(l.x - x) < ts * 0.7 && Math.abs(l.y - y) < ts * 1.2)
      || (look.sign !== undefined && r === 0 && Math.abs(c - signCol(sector)) < 2);
    if (taken || c - last < (r === 0 ? 2 : 1) || hashUnitFloat(seed + 5, i) < 0.36) continue;
    last = c;
    const { decor } = materialsAt(sector, look, x, y - ts / 2);
    if (decor.length > 0) out.push({ kind: decor[Math.floor(hashUnitFloat(seed + 6, i) * decor.length)], col: c, row: r });
  }
  return out;
}

/** Column of the painted words: a third of the way, clear of the north door. */
export function signCol(sector: WorldSectorIR): number {
  const near = (c: number): boolean => sector.gates.some((g) => g.y < sector.tileSize * 2 && Math.abs(g.x + g.width * 0.5 - (c + 0.5) * sector.tileSize) < sector.tileSize * 3);
  const third = Math.floor(sector.cols / 3);
  return near(third) ? sector.cols - third : third;
}

/** Loose flat things on open floor, away from doors and from what can be used. */
export function planLitter(sector: WorldSectorIR, look: RoomLook): readonly PlacedLitter[] {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const seed = seedOf(sector.id);
  const out: PlacedLitter[] = [];
  const wanted = Math.round((cols * rows) / 26);
  for (let i = 0; i < wanted * 3 && out.length < wanted; i++) {
    const x = (1.6 + hashUnitFloat(seed + 11, i) * (cols - 3.2)) * ts;
    const y = (1.8 + hashUnitFloat(seed + 12, i) * (rows - 3)) * ts;
    if (grid[Math.floor(y / ts) * cols + Math.floor(x / ts)] !== REGION_CELL.EMPTY) continue;
    const busy = [...sector.interactables, ...sector.switches].some((n) => Math.hypot(n.x - x, n.y - y) < 110)
      || sector.gates.some((g) => Math.hypot(g.x + g.width * 0.5 - x, g.y + g.height * 0.5 - y) < 120)
      || out.some((o) => Math.hypot(o.x - x, o.y - y) < 130);
    if (busy) continue;
    const { litter } = materialsAt(sector, look, x, y);
    out.push({ kind: litter[Math.floor(hashUnitFloat(seed + 13, i) * litter.length)], x, y });
  }
  return out;
}
