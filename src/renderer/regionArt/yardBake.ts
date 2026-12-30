/**
 * Ground and walls of a painted yard (`data/regionYards.ts`), baked once per room in colour and in relief: ground by
 * zones, the sunken track of the wagon, and the walls (`yardWalls.ts`). What stands on the
 * ground is drawn apart (`yardDressing.ts`).
 */
import { REGION_CELL, TERRAIN_SURFACE_CODE, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { YardDef } from '../../data/regionYards';
import { PROP_HEX, YARD_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { FACE_SOUTH, FLAT, INK, LIP_NORTH, fillTile, type Channel, type Painter, type Rect } from './yardPainter';
import { paintSigns, paintWalls } from './yardWalls';

/** Straight sides broken every few px, as if the ground had been laid by hand. */
function traceRough(ctx: CanvasRenderingContext2D, outline: readonly number[], rough: number, seed: number): void {
  const n = outline.length / 2;
  ctx.beginPath();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const ax = outline[i * 2];
    const ay = outline[i * 2 + 1];
    const bx = outline[((i + 1) % n) * 2];
    const by = outline[((i + 1) % n) * 2 + 1];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 15));
    for (let s = 0; s < steps; s++) {
      const x = ax + ((bx - ax) * s) / steps + (hashUnitFloat(seed, k) - 0.5) * rough;
      const y = ay + ((by - ay) * s) / steps + (hashUnitFloat(seed + 1, k) - 0.5) * rough;
      if (k++ === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

function paintGround(p: Painter): void {
  const { ctx, sector, yard } = p;
  const full: Rect = [0, 0, sector.widthPx, sector.heightPx];
  fillTile(p, yard.ground, full);
  yard.zones.forEach((zone, i) => {
    const rough = zone.kind === 'mud' ? 26 : zone.kind === 'plank' ? 9 : zone.kind === 'plate' ? 1 : 7;
    ctx.save();
    traceRough(ctx, zone.outline, rough, 70 + i * 3);
    ctx.clip();
    fillTile(p, zone.kind, full);
    ctx.restore();
    if (p.channel === 'normal') return;
    traceRough(ctx, zone.outline, rough, 70 + i * 3);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = zone.kind === 'mud' ? 7 : 4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  });
}

/** Wear that tells what happens here: ruts, oil, scorched ground, spent cases and one long puddle. */
function paintWear(p: Painter): void {
  const { ctx, sector, yard } = p;
  const { widthPx: w, heightPx: h } = sector;
  for (let i = 0; i < 26; i++) {
    const x = hashUnitFloat(301, i) * w;
    const y = hashUnitFloat(302, i) * h;
    const r = 70 + hashUnitFloat(303, i) * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = i % 4 === 0;
    g.addColorStop(0, light ? PROP_HEX.stone : INK);
    g.addColorStop(1, `${light ? PROP_HEX.stone : INK}00`);
    ctx.globalAlpha = light ? 0.12 : 0.3;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Two carts have come in by the south gate for years.
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  for (const [x, bend] of [[792, -170], [872, -170], [806, 210], [886, 210]] as const) {
    for (const [width, alpha] of [[17, 0.16], [9, 0.26]] as const) {
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x, h - 60);
      ctx.bezierCurveTo(x, h - 190, x + bend * 0.4, h - 250, x + bend, h - 400);
      ctx.stroke();
    }
  }
  for (const b of yard.barrels) {
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(b.x + 7, b.y + 20, 30, 15, 0.2, 0, Math.PI * 2);
    ctx.ellipse(b.x - 18, b.y + 28, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // A shell fell here once: burnt centre and lines outwards.
  const [sx, sy] = [1330, 520];
  const burn = ctx.createRadialGradient(sx, sy, 4, sx, sy, 74);
  burn.addColorStop(0, INK);
  burn.addColorStop(1, `${INK}00`);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = burn;
  ctx.fillRect(sx - 80, sy - 80, 160, 160);
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.4;
  for (let i = 0; i < 13; i++) {
    const a = i * 0.483 + hashUnitFloat(311, i) * 0.3;
    const far = 50 + hashUnitFloat(312, i) * 46;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * 24, sy + Math.sin(a) * 18);
    ctx.lineTo(sx + Math.cos(a) * far, sy + Math.sin(a) * far * 0.8);
    ctx.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = 460 + hashUnitFloat(321, i) * 760;
    const y = 270 + hashUnitFloat(322, i) * 700;
    if (y > 500 && y < 652) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hashUnitFloat(323, i) * 6.28);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = INK;
    ctx.fillRect(-3, -0.6, 7, 3);
    ctx.fillStyle = PROP_HEX.shell;
    ctx.fillRect(-3, -1.2, 6, 2.2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Closed curve through the middles of its sides. */
function traceSmooth(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  const n = pts.length / 2;
  const at = (i: number): readonly [number, number] => [pts[(i % n) * 2], pts[(i % n) * 2 + 1]];
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(i);
    const [nx, ny] = at(i + 1);
    if (i === 0) ctx.moveTo((x + nx) / 2, (y + ny) / 2);
    else ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.closePath();
}

function paintPuddles(p: Painter): void {
  const { ctx, sector } = p;
  const ts = sector.tileSize;
  const cells: number[] = [];
  sector.terrainSurfaceGrid.forEach((s, i) => {
    if (s === TERRAIN_SURFACE_CODE.shallow_water) cells.push(i);
  });
  if (cells.length === 0) return;
  const xs = cells.map((i) => i % sector.cols);
  const ys = cells.map((i) => Math.floor(i / sector.cols));
  const x0 = Math.min(...xs) * ts;
  const y0 = Math.min(...ys) * ts;
  const w = (Math.max(...xs) + 1) * ts - x0;
  const h = (Math.max(...ys) + 1) * ts - y0;
  const shore: number[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 0.84 + hashUnitFloat(331, i) * 0.26;
    shore.push(x0 + w * 0.5 + Math.cos(a) * w * 0.54 * r, y0 + h * 0.5 + Math.sin(a) * h * 0.52 * r);
  }
  traceSmooth(ctx, shore);
  if (p.channel === 'normal') {
    ctx.fillStyle = FLAT;
    ctx.fill();
    return;
  }
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.clip();
  ctx.fillStyle = YARD_HEX.water;
  ctx.fillRect(0, 0, sector.widthPx, sector.heightPx);
  // Sky and lamps broken by the water.
  ctx.strokeStyle = PROP_HEX.rim;
  for (let i = 0; i < 26; i++) {
    const c = cells[i % cells.length];
    const x = (c % sector.cols) * ts + hashUnitFloat(341, i) * ts;
    const y = Math.floor(c / sector.cols) * ts + hashUnitFloat(342, i) * ts;
    ctx.globalAlpha = 0.1 + hashUnitFloat(343, i) * 0.22;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.quadraticCurveTo(x, y - 3, x + 18, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function hazardEdge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = PROP_HEX.yellow;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = INK;
  for (let i = -2; i * 18 < Math.max(w, h); i++) {
    ctx.beginPath();
    if (w >= h) {
      const a = x + i * 18;
      ctx.moveTo(a, y + h);
      ctx.lineTo(a + 9, y + h);
      ctx.lineTo(a + 9 + h, y);
      ctx.lineTo(a + h, y);
    } else {
      const a = y + i * 18;
      ctx.moveTo(x, a);
      ctx.lineTo(x, a + 9);
      ctx.lineTo(x + w, a + 9 + w);
      ctx.lineTo(x + w, a + w);
    }
    ctx.fill();
  }
  // Boots have rubbed most of the paint off.
  for (let i = 0; i < Math.max(w, h) / 9; i++) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = YARD_HEX.plate;
    ctx.fillRect(x + hashUnitFloat(351, i) * w, y + hashUnitFloat(352, i) * h, 3 + hashUnitFloat(353, i) * 9, 2 + hashUnitFloat(354, i) * 3);
  }
  ctx.restore();
}

/** The pit is a trench: the far side shows its concrete, and two rails run along the bottom. */
function paintTrench(p: Painter): void {
  const { ctx, sector } = p;
  const ts = sector.tileSize;
  const pits: number[] = [];
  sector.collisionGrid.forEach((c, i) => {
    if (c === REGION_CELL.PIT) pits.push(i);
  });
  if (pits.length === 0) return;
  const cols = pits.map((i) => i % sector.cols);
  const rows = pits.map((i) => Math.floor(i / sector.cols));
  const x = Math.min(...cols) * ts;
  const y = Math.min(...rows) * ts;
  const w = (Math.max(...cols) + 1) * ts - x;
  const h = (Math.max(...rows) + 1) * ts - y;
  const face = 42;
  if (p.channel === 'normal') {
    ctx.fillStyle = FLAT;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = FACE_SOUTH;
    ctx.fillRect(x, y, w, face);
    ctx.fillStyle = LIP_NORTH;
    ctx.fillRect(x, y + h - 4, w, 6);
    return;
  }
  hazardEdge(ctx, x - 12, y - 12, w + 24, 11);
  hazardEdge(ctx, x - 12, y + h + 1, w + 24, 11);
  hazardEdge(ctx, x - 12, y, 11, h);
  hazardEdge(ctx, x + w + 1, y, 11, h);
  ctx.fillStyle = YARD_HEX.trench;
  ctx.fillRect(x, y, w, h);
  fillTile(p, 'mud', [x, y + face, w, h - face], 0.4);
  for (let sx = x + 10; sx < x + w - 10; sx += 30) {
    ctx.fillStyle = INK;
    ctx.fillRect(sx, y + face + 6, 15, h - face - 12);
    ctx.fillStyle = PROP_HEX.woodDark;
    ctx.fillRect(sx, y + face + 5, 14, h - face - 14);
  }
  for (const ry of [y + face + 17, y + h - 22]) {
    ctx.fillStyle = INK;
    ctx.fillRect(x, ry + 3, w, 7);
    ctx.fillStyle = PROP_HEX.iron;
    ctx.fillRect(x, ry, w, 6);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.fillRect(x, ry, w, 1.6);
  }
  fillTile(p, 'concrete', [x, y, w, face]);
  const g = ctx.createLinearGradient(0, y, 0, y + face + 34);
  g.addColorStop(0, `${INK}40`);
  g.addColorStop(0.56, `${INK}c8`);
  g.addColorStop(0.58, `${INK}f0`);
  g.addColorStop(1, `${INK}60`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, face + 34);
  for (const [gx, dir] of [[x, 1], [x + w, -1]] as const) {
    const side = ctx.createLinearGradient(gx, 0, gx + dir * 46, 0);
    side.addColorStop(0, `${INK}e0`);
    side.addColorStop(1, `${INK}00`);
    ctx.fillStyle = side;
    ctx.fillRect(Math.min(gx, gx + dir * 46), y, 46, h);
  }
  // Buffers at both ends of the track.
  for (const bx of [x + 4, x + w - 22]) {
    ctx.fillStyle = PROP_HEX.drum;
    ctx.fillRect(bx, y + face + 12, 18, h - face - 26);
    ctx.fillStyle = INK;
    ctx.fillRect(bx + 3, y + face + 20, 12, 5);
    ctx.fillRect(bx + 3, y + h - 34, 12, 5);
  }
  ctx.fillStyle = PROP_HEX.rim;
  ctx.globalAlpha = 0.5;
  ctx.fillRect(x, y + h - 1.5, w, 2);
  ctx.globalAlpha = 1;
}

export function paintYard(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, yard: YardDef, channel: Channel): void {
  const legs = new Set(yard.crane.legCells.map(([c, r]) => r * sector.cols + c));
  const p: Painter = {
    ctx,
    channel,
    sector,
    yard,
    isWall: (c, r) => {
      if (c < 0 || r < 0 || c >= sector.cols || r >= sector.rows) return true;
      const i = r * sector.cols + c;
      return sector.collisionGrid[i] === REGION_CELL.WALL && !legs.has(i);
    },
  };
  paintGround(p);
  if (channel === 'color') paintWear(p);
  paintPuddles(p);
  paintTrench(p);
  paintWalls(p);
  if (channel === 'color') paintSigns(p);
}

let normals: { readonly sectorId: string; readonly canvas: HTMLCanvasElement } | null = null;

/** Relief of the whole room, or null without a DOM. */
export function getYardNormals(sector: WorldSectorIR, yard: YardDef): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (normals?.sectorId === sector.id) return normals.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = sector.widthPx;
  canvas.height = sector.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintYard(ctx, sector, yard, 'normal');
  normals = { sectorId: sector.id, canvas };
  return canvas;
}
