/** What only the munitions yard has: its wear and the trench of the wagon. */
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import type { YardDef } from '../../data/regionYards';
import { PROP_HEX, TILE_HEX, YARD_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { FACE_SOUTH, FLAT, INK, LIP_NORTH, fillTile, type Painter } from './yardPainter';

/** Wear that tells what happens here: ruts, oil, scorched ground, spent cases and one long puddle. */
export function paintPatioWear(p: Painter, yard: YardDef): void {
  const { ctx, sector } = p;
  const { heightPx: h } = sector;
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
    ctx.fillStyle = TILE_HEX.plate;
    ctx.fillRect(x + hashUnitFloat(351, i) * w, y + hashUnitFloat(352, i) * h, 3 + hashUnitFloat(353, i) * 9, 2 + hashUnitFloat(354, i) * 3);
  }
  ctx.restore();
}

/** The pit is a trench: the far side shows its concrete, and two rails run along the bottom. */
export function paintWagonTrench(p: Painter): void {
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
