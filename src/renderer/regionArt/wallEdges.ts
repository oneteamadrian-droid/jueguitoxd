/** What runs along the top of the walls of each place: sandbags, pipes, glass, corn, moulding or loose stone. */
import type { RegionTheme, WallEdge } from '../../data/regionThemes';
import { PIT_HEX, PROP_HEX, TILE_ACCENT_HEX, TILE_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
import { INK, type GroundPainter } from './yardPainter';

/** One side of a wall cell that looks at the room: `n` is the side above it, `s` the face. */
export type WallSide = 'n' | 'e' | 's' | 'w';
type DrawEdge = (ctx: CanvasRenderingContext2D, x: number, y: number, ts: number, side: WallSide, seed: number) => void;

/** A filled sack, laid on the edge of the roof. */
function bag(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const tone = 0.62 + hashUnitFloat(361, seed) * 0.4;
  const round = Math.min(w, h) * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((hashUnitFloat(362, seed) - 0.5) * 0.22);
  const trace = (grow: number): void => {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - grow, -h / 2 - grow, w + grow * 2, h + grow * 2, round);
  };
  ctx.fillStyle = INK;
  trace(1.6);
  ctx.fill();
  const g = ctx.createLinearGradient(-w * 0.2, -h * 0.5, w * 0.2, h * 0.5);
  g.addColorStop(0, mixHex(INK, PROP_HEX.paper, 0.5 * tone));
  g.addColorStop(0.45, mixHex(INK, PROP_HEX.sand, 0.72 * tone));
  g.addColorStop(1, mixHex(INK, PROP_HEX.sand, 0.3));
  ctx.fillStyle = g;
  trace(0);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (w >= h) {
    ctx.moveTo(-w * 0.34, 1);
    ctx.lineTo(w * 0.36, 0);
  } else {
    ctx.moveTo(1, -h * 0.34);
    ctx.lineTo(0, h * 0.36);
  }
  ctx.stroke();
  ctx.restore();
}

const bags: DrawEdge = (ctx, x, y, ts, side, seed) => {
  if (side === 's') return;
  if (side === 'n') {
    for (let i = 0; i < 2; i++) bag(ctx, x + 32 + i * 32, y + 20, 30, 13, seed + i);
    for (let i = 0; i < 2; i++) bag(ctx, x + 16 + i * 32, y + 8, 31, 14, seed + 7 + i);
    return;
  }
  const [ex, bx] = side === 'w' ? [x + 8, x + 20] : [x + ts - 8, x + ts - 20];
  for (let i = 0; i < 2; i++) bag(ctx, bx, y + 30 + i * 32, 13, 30, seed + i);
  for (let i = 0; i < 2; i++) bag(ctx, ex, y + 15 + i * 32, 14, 31, seed + 5 + i);
};

/** A pipe along the wall with its flanges and, now and then, a wheel. */
const pipes: DrawEdge = (ctx, x, y, ts, side, seed) => {
  const flat = side === 'n' || side === 's';
  const run = (off: number, width: number, color: string): void => {
    const [px, py] = flat ? [x, y + off] : [x + off, y];
    const [w, h] = flat ? [ts, width] : [width, ts];
    ctx.fillStyle = INK;
    ctx.fillRect(px - (flat ? 0 : 1.5), py - (flat ? 1.5 : 0), w + (flat ? 0 : 5), h + (flat ? 5 : 0));
    const g = flat ? ctx.createLinearGradient(0, py, 0, py + width) : ctx.createLinearGradient(px, 0, px + width, 0);
    g.addColorStop(0, color);
    g.addColorStop(0.3, mixHex(color, PROP_HEX.paper, 0.4));
    g.addColorStop(1, mixHex(color, INK, 0.65));
    ctx.fillStyle = g;
    ctx.fillRect(px, py, w, h);
    const at = 14 + hashUnitFloat(seed, 1) * 30;
    ctx.fillStyle = mixHex(color, INK, 0.35);
    if (flat) ctx.fillRect(x + at, py - 2.5, 7, width + 5);
    else ctx.fillRect(px - 2.5, y + at, width + 5, 7);
  };
  const near = side === 'w' || side === 'n' ? 5 : side === 'e' ? ts - 17 : 10;
  const far = side === 'w' || side === 'n' ? 22 : side === 'e' ? ts - 29 : 25;
  run(near, 12, PROP_HEX.copper);
  if (side !== 's') run(far, 7, PROP_HEX.iron);
  if (side !== 's' && hashUnitFloat(seed, 2) > 0.7) {
    const [cx, cy] = flat ? [x + 40, y + near + 6] : [x + near + 6, y + 40];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = PROP_HEX.drum;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    for (const a of [0.4, 1.97]) {
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10);
      ctx.lineTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
      ctx.stroke();
    }
  }
};

function spike(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, half: number, tone: number): void {
  const len = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [(-dy / len) * half, (dx / len) * half];
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(x + nx * 1.4, y + ny * 1.4);
  ctx.lineTo(x + dx * 1.05, y + dy * 1.05);
  ctx.lineTo(x - nx * 1.4, y - ny * 1.4);
  ctx.fill();
  ctx.fillStyle = mixHex(TILE_HEX.shard, PIT_HEX.frostLight, tone);
  ctx.beginPath();
  ctx.moveTo(x + nx, y + ny);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x, y);
  ctx.fill();
  ctx.fillStyle = mixHex(TILE_HEX.shard, INK, 0.35);
  ctx.beginPath();
  ctx.moveTo(x - nx, y - ny);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x, y);
  ctx.fill();
}

/** Glass that grew towards the room; on the faces it hangs with its points down. */
const needles: DrawEdge = (ctx, x, y, ts, side, seed) => {
  for (let i = 0; i < 5; i++) {
    const at = (i + 0.2 + hashUnitFloat(seed, i) * 0.6) * (ts / 5);
    const long = 14 + hashUnitFloat(seed + 3, i) * 28;
    const tone = 0.25 + hashUnitFloat(seed + 5, i) * 0.55;
    const half = 3.4 + hashUnitFloat(seed + 6, i) * 3;
    if (side === 's') spike(ctx, x + at, y + 3, (hashUnitFloat(seed + 4, i) - 0.5) * 5, long * 1.25, half, tone);
    else if (side === 'n') spike(ctx, x + at, y + 14, (hashUnitFloat(seed + 4, i) - 0.5) * 12, -long, half, tone);
    else spike(ctx, side === 'w' ? x + 14 : x + ts - 14, y + at, (side === 'w' ? -1 : 1) * long * 0.8, -long * 0.55, half, tone);
  }
};

/** Corn that leans over the path. */
const corn: DrawEdge = (ctx, x, y, ts, side, seed) => {
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const at = (i + hashUnitFloat(seed, i)) * (ts / 7);
    const [bx, by] = side === 'n' ? [x + at, y + 18] : side === 's' ? [x + at, y + ts - 6] : side === 'w' ? [x + 12, y + at + 12] : [x + ts - 12, y + at + 12];
    const lean = side === 'w' ? -15 : side === 'e' ? 15 : (hashUnitFloat(seed + 1, i) - 0.5) * 22;
    const tall = 28 + hashUnitFloat(seed + 2, i) * 26;
    const color = mixHex(TILE_HEX.stalks, TILE_ACCENT_HEX.stalks ?? TILE_HEX.stalks, hashUnitFloat(seed + 3, i) * 0.8);
    for (const [ink, width] of [[INK, 5], [color, 2.6]] as const) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + lean * 0.2, by - tall * 0.6, bx + lean, by - tall);
      for (const [k, out] of [[0.35, -15], [0.55, 16], [0.75, -11]] as const) {
        ctx.moveTo(bx + lean * k * 0.5, by - tall * k);
        ctx.quadraticCurveTo(bx + out * 0.6, by - tall * k - 11, bx + out + lean * 0.3, by - tall * k + 4);
      }
      ctx.stroke();
    }
    if (hashUnitFloat(seed + 4, i) > 0.8) {
      ctx.fillStyle = TILE_ACCENT_HEX.corn ?? color;
      ctx.beginPath();
      ctx.ellipse(bx + lean, by - tall - 2, 2.6, 6, lean * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/** Gilded moulding of a house that somebody still dusts. */
const cornice: DrawEdge = (ctx, x, y, ts, side) => {
  const flat = side === 'n' || side === 's';
  const lines: readonly (readonly [number, number, string])[] = [[0, 12, TILE_HEX.plank], [12, 3, PROP_HEX.shell], [15, 5, PROP_HEX.woodDark], [20, 2, INK]];
  for (const [off, w, color] of lines) {
    ctx.fillStyle = color;
    if (side === 's') ctx.fillRect(x, y - 8 + off * 0.8, ts, w);
    else if (flat) ctx.fillRect(x, y + off, ts, w);
    else ctx.fillRect(side === 'w' ? x + off : x + ts - off - w, y, w, ts);
  }
};

/** Blocks of the old work, some of them loose, with moss between them. */
const stones: DrawEdge = (ctx, x, y, ts, side, seed) => {
  if (side === 's') return;
  for (let i = 0; i < 3; i++) {
    const long = ts / 3;
    const deep = 16 + hashUnitFloat(seed, i) * 9;
    const [bx, by, w, h] = side === 'n' ? [x + i * long, y - 2, long - 1.5, deep] : side === 'w' ? [x - 2, y + i * long, deep, long - 1.5] : [x + ts - deep + 2, y + i * long, deep, long - 1.5];
    ctx.fillStyle = INK;
    ctx.fillRect(bx - 1.5, by - 1.5, w + 3, h + 4);
    ctx.fillStyle = mixHex(TILE_HEX.ashlar, PROP_HEX.stone, 0.2 + hashUnitFloat(seed + 1, i) * 0.6);
    ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(bx, by, w, 2);
    ctx.globalAlpha = 1;
    if (hashUnitFloat(seed + 2, i) > 0.5) {
      ctx.fillStyle = TILE_ACCENT_HEX.ashlar ?? TILE_HEX.ashlar;
      ctx.beginPath();
      ctx.ellipse(bx + w * 0.4, by + h, w * 0.42, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
};

/** Coils of razor wire, one over the next. */
const wire: DrawEdge = (ctx, x, y, ts, side, seed) => {
  if (side === 's') return;
  const flat = side === 'n';
  for (let i = 0; i < 6; i++) {
    const at = (i + 0.5) * (ts / 6);
    const [cx, cy] = flat ? [x + at, y + 13] : [side === 'w' ? x + 13 : x + ts - 13, y + at];
    const r = 11 + hashUnitFloat(seed, i) * 4;
    for (const [color, width] of [[INK, 3.6], [i % 3 ? PROP_HEX.rim : PROP_HEX.copper, 1.5]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(cx, cy, flat ? r * 0.72 : r, flat ? r : r * 0.72, 0.3, 0, Math.PI * 2);
      for (let k = 0; k < 4; k++) {
        const a = k * 1.57 + hashUnitFloat(seed + 3, i) * 1.5;
        const [bx, by] = [cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8];
        ctx.moveTo(bx - 3, by - 2.4);
        ctx.lineTo(bx + 3, by + 2.4);
      }
      ctx.stroke();
    }
  }
};

/** Old bone, or what it was made to look like, coming out of the black stone. */
const ribs: DrawEdge = (ctx, x, y, ts, side, seed) => {
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const at = (i + 0.5) * (ts / 2);
    const long = 22 + hashUnitFloat(seed, i) * 12;
    const lean = (hashUnitFloat(seed + 1, i) - 0.5) * 10;
    const [bx, by, tx, ty] = side === 'n' ? [x + at, y + 24, x + at + lean, y + 24 - long]
      : side === 's' ? [x + at, y + 2, x + at + lean * 0.4, y + 2 + long]
        : side === 'w' ? [x + 24, y + at, x + 24 - long, y + at - 12] : [x + ts - 24, y + at, x + ts - 24 + long, y + at - 12];
    for (const [color, width] of [[INK, 12], [TILE_ACCENT_HEX.bone ?? PROP_HEX.paper, 8], [PROP_HEX.paper, 2]] as const) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = width === 2 ? 0.3 : 1;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo((bx + tx) / 2 + lean, (by + ty) / 2, tx, ty);
      ctx.stroke();
    }
  }
};

/** Length of wall that each call covers. */
export const EDGE_STEP = 64;
const DRAW: Readonly<Record<WallEdge, DrawEdge>> = { bags, pipes, needles, corn, cornice, stones, wire, ribs };

export function paintWallEdge(p: Pick<GroundPainter, 'ctx'> & { readonly look: Pick<RegionTheme, 'edge'> }, side: WallSide, x: number, y: number, seed: number): void {
  p.ctx.save();
  DRAW[p.look.edge](p.ctx, x, y, EDGE_STEP, side, seed);
  p.ctx.restore();
}
