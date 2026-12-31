/**
 * Amarra: a port made of ships that lay down when the sea left (docs/lore/BIBLE.md). Its square is the deck of the
 * biggest hull, its streets are gangways and its walls are plating with portholes, over a dry seabed.
 */
import type { CityHubState } from '../../core/hub/cityHubState';
import type { FurnaceFate } from '../../data/furnace';
import { hubWindowGlow } from '../depth/hubFurnaceLight';
import { PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../data/visualPalette';
import type { TileKind } from '../../data/regionThemes';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
import { softSpot, traceRough } from './groundShapes';
import { FACE_SOUTH, FLAT, INK, LIP_NORTH, fillTile, type Channel, type Rect } from './yardPainter';

type Paint = { readonly ctx: CanvasRenderingContext2D; readonly channel: Exclude<Channel, 'glow'> };
/** Centre, half length, half beam. The bow looks east when `bow` is 1. */
type Hull = readonly [x: number, y: number, long: number, beam: number, bow: 1 | -1, kind: TileKind];

const HULLS: readonly Hull[] = [
  [215, 372, 175, 92, -1, 'plate'],
  [1108, 372, 178, 92, 1, 'deck'],
  [300, 640, 230, 92, -1, 'deck'],
  [1010, 640, 236, 92, 1, 'deck'],
  [660, 420, 330, 150, 1, 'deck'],
];
/** Gangways that join the hulls with the doors and with what hangs on the walls. */
const GANGWAYS: readonly Rect[] = [[612, 60, 96, 220], [292, 150, 76, 160], [952, 150, 76, 160], [340, 384, 90, 62], [900, 384, 90, 62], [404, 520, 78, 80], [838, 520, 78, 80]];

function traceHull(ctx: CanvasRenderingContext2D, [x, y, long, beam, bow]: Hull, grow = 0): void {
  const l = long + grow;
  const b = beam + grow;
  ctx.beginPath();
  ctx.moveTo(x - bow * l * 0.86, y - b * 0.72);
  ctx.quadraticCurveTo(x - bow * l * 0.5, y - b, x, y - b);
  ctx.quadraticCurveTo(x + bow * l * 0.66, y - b, x + bow * l, y);
  ctx.quadraticCurveTo(x + bow * l * 0.66, y + b, x, y + b);
  ctx.quadraticCurveTo(x - bow * l * 0.5, y + b, x - bow * l * 0.86, y + b * 0.72);
  ctx.quadraticCurveTo(x - bow * l * 1.02, y, x - bow * l * 0.86, y - b * 0.72);
  ctx.closePath();
}

function paintHull(p: Paint, hull: Hull, all: Rect): void {
  const { ctx } = p;
  if (p.channel === 'color') {
    // Its side sinks in the sand: shade, plating below the deck and the wale.
    ctx.save();
    ctx.translate(3, 24);
    traceHull(ctx, hull, 12);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.5;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(0, 15);
    traceHull(ctx, hull, 8);
    ctx.clip();
    fillTile(p, 'ironwall', all);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(...all);
    ctx.restore();
  }
  ctx.save();
  traceHull(ctx, hull, 8);
  ctx.clip();
  fillTile(p, 'plate', all);
  ctx.restore();
  ctx.save();
  traceHull(ctx, hull, -3);
  ctx.clip();
  fillTile(p, hull[5], all);
  ctx.restore();
  if (p.channel === 'normal') return;
  ctx.lineJoin = 'round';
  for (const [grow, color, width, alpha] of [[8, INK, 2.4, 0.9], [6, PROP_HEX.rim, 1.4, 0.6], [-3, INK, 5, 0.55], [-9, INK, 9, 0.18]] as const) {
    traceHull(ctx, hull, grow);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintGangway(p: Paint, [x, y, w, h]: Rect): void {
  const { ctx } = p;
  if (p.channel === 'color') {
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(x + 4, y + 9, w, h);
    ctx.globalAlpha = 1;
  }
  fillTile(p, 'plank', [x, y, w, h]);
  if (p.channel === 'normal') return;
  for (const rx of [x - 3, x + w - 4]) {
    if (h < w) break;
    ctx.fillStyle = PROP_HEX.woodDark;
    ctx.fillRect(rx, y, 7, h);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(rx, y, 1.4, h);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.globalAlpha = 1;
}

/** Ribs of a hull that nobody finished taking apart, coming out of the sand. */
function paintRibs(ctx: CanvasRenderingContext2D, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const rx = x + i * 27;
    const h = 24 + hashUnitFloat(821, i + x) * 18;
    for (const [color, width, off] of [[INK, 11, 2], [PROP_HEX.woodDark, 8, 0], [PROP_HEX.wood, 2.4, -2]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx + off, y);
      ctx.quadraticCurveTo(rx + off - 9, y - h * 0.6, rx + off + 5, y - h);
      ctx.stroke();
    }
    softSpot(ctx, TILE_HEX.seabed, rx, y + 3, 19, 8, 0.95);
  }
  ctx.lineCap = 'butt';
}

/** Anchor chain half buried. */
function paintChain(ctx: CanvasRenderingContext2D, points: readonly number[]): void {
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [ax, ay, bx, by] = points.slice(i, i + 4);
    const n = Math.round(Math.hypot(bx - ax, by - ay) / 9);
    for (let k = 0; k < n; k++) {
      const x = ax + ((bx - ax) * k) / n;
      const y = ay + ((by - ay) * k) / n + Math.sin(k * 0.7 + i) * 3;
      const turn = Math.atan2(by - ay, bx - ax);
      for (const [color, w] of [[INK, 5], [PROP_HEX.iron, 2.4]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.ellipse(x, y, 6, k % 2 ? 1 : 3.4, turn, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

/** Compass laid in the deck where everyone meets. */
function paintCompass(ctx: CanvasRenderingContext2D, x: number, y: number, brass: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.72);
  ctx.strokeStyle = brass;
  ctx.globalAlpha = 0.62;
  for (const [r, w] of [[92, 3], [84, 1.4], [40, 2]] as const) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const main = i % 4 === 0;
    ctx.save();
    ctx.rotate((i * Math.PI) / 8);
    ctx.globalAlpha = main ? 0.66 : 0.34;
    for (const side of [-1, 1]) {
      ctx.fillStyle = side < 0 ? brass : mixHex(brass, INK, 0.55);
      ctx.beginPath();
      ctx.moveTo(0, main ? -82 : i % 2 ? -52 : -66);
      ctx.lineTo(side * (main ? 13 : 6), -20);
      ctx.lineTo(0, 0);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Round windows only: no house of Amarra has a straight one. */
export const portholesOf = (hub: CityHubState): readonly number[] => {
  const out: number[] = [];
  for (let x = hub.wallThickness + 34; x < hub.width - hub.wallThickness - 20; x += 62) if (Math.abs(x - 660) > 78) out.push(x);
  return out;
};

function paintHullWalls(p: Paint, hub: CityHubState, fate: FurnaceFate | null): void {
  const { ctx } = p;
  const { width: w, height: h, wallThickness: wt } = hub;
  for (const rect of [[0, 0, w, wt], [0, h - wt, w, wt], [0, 0, wt, h], [w - wt, 0, wt, h]] as const) fillTile(p, 'plate', rect);
  fillTile(p, 'ironwall', [0, 10, w, wt - 10]);
  if (p.channel === 'normal') {
    ctx.fillStyle = FACE_SOUTH;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, 10, w, wt - 10);
    ctx.globalAlpha = 1;
    ctx.fillStyle = LIP_NORTH;
    ctx.fillRect(wt, h - wt, w - wt * 2, 5);
    return;
  }
  const shade = (x0: number, y0: number, x1: number, y1: number, rect: Rect, a: string): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `${INK}${a}`);
    g.addColorStop(1, `${INK}00`);
    ctx.fillStyle = g;
    ctx.fillRect(...rect);
  };
  shade(0, wt, 0, wt + 48, [wt, wt, w - wt * 2, 48], 'd8');
  shade(wt, 0, wt + 34, 0, [wt, wt, 34, h - wt * 2], 'a0');
  shade(w - wt, 0, w - wt - 24, 0, [w - wt - 24, wt, 24, h - wt * 2], '80');
  shade(0, 0, wt, 0, [0, 0, wt, h], 'c0');
  shade(w, 0, w - wt, 0, [w - wt, 0, wt, h], 'c0');
  shade(0, h, 0, h - wt, [0, h - wt, w, wt], 'c0');
  // Gunwale of the ships that close the square.
  for (const [x, y, rw, rh] of [[wt - 8, wt, 8, h - wt * 2], [w - wt, wt, 8, h - wt * 2], [wt - 8, h - wt, w - wt * 2 + 16, 8], [0, 4, w, 9]]) {
    ctx.fillStyle = PROP_HEX.wood;
    ctx.fillRect(x, y, rw, rh);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(x, y, rw > rh ? rw : 1.6, rw > rh ? 1.6 : rh);
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, rw, rh);
    ctx.globalAlpha = 1;
  }
  portholesOf(hub).forEach((x, i) => {
    const glow = hashUnitFloat(831, i) > 0.3 ? hubWindowGlow(x, fate, hub) : null;
    const lit = glow !== null;
    for (const [r, color] of [[13, INK], [11.4, PROP_HEX.shell], [8.6, INK], [7.4, glow ?? PROP_HEX.glassDark]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, 35, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (lit) softSpot(ctx, PROP_GLOW_HEX.flameCore, x, 36, 7, 6, 0.8);
    // What each house throws on the ground.
    if (glow) softSpot(ctx, glow, x - 8, wt + 26, 40, 22, 0.2);
  });
}

/** Ground and walls of the square. */
export function paintHub(ctx: CanvasRenderingContext2D, hub: CityHubState, channel: Paint['channel'], fate: FurnaceFate | null = null): void {
  const p: Paint = { ctx, channel };
  const { width: w, height: h } = hub;
  const all: Rect = [0, 0, w, h];
  if (channel === 'normal') {
    ctx.fillStyle = FLAT;
    ctx.fillRect(...all);
  }
  fillTile(p, 'seabed', all);
  if (channel === 'color') {
    for (let i = 0; i < 34; i++) softSpot(ctx, i % 3 ? INK : TILE_HEX.marble, hashUnitFloat(801, i) * w, hashUnitFloat(802, i) * h, 70 + hashUnitFloat(803, i) * 120, 40 + hashUnitFloat(804, i) * 60, i % 3 ? 0.36 : 0.2);
    // Pools the sea forgot.
    for (const [x, y, rx, ry] of [[520, 170, 70, 26], [800, 696, 84, 26], [88, 520, 34, 40], [1238, 520, 32, 44]]) {
      const ring: number[] = [];
      for (let k = 0; k < 12; k++) ring.push(x + Math.cos(k / 1.91) * rx * (0.8 + hashUnitFloat(805, k + x) * 0.3), y + Math.sin(k / 1.91) * ry * (0.8 + hashUnitFloat(806, k + x) * 0.3));
      traceRough(ctx, ring, 5, x);
      ctx.fillStyle = PROP_HEX.glassDark;
      ctx.globalAlpha = 0.8;
      ctx.fill();
      ctx.strokeStyle = PROP_HEX.rim;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    paintRibs(ctx, 520, 736, 6);
    paintRibs(ctx, 84, 262, 3);
    paintRibs(ctx, 1150, 500, 4);
    paintChain(ctx, [440, 210, 500, 236, 560, 214]);
    paintChain(ctx, [560, 640, 640, 676, 720, 650, 760, 690]);
  }
  for (const g of GANGWAYS) paintGangway(p, g);
  for (const hull of HULLS) paintHull(p, hull, all);
  if (channel === 'color') paintCompass(ctx, hub.spawnPoint.x, hub.spawnPoint.y, hub.evolutionTier >= 2 ? PROP_GLOW_HEX.flame : PROP_HEX.shell);
  paintHullWalls(p, hub, fate);
}
