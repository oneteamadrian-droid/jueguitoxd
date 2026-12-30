/**
 * What the infection leaves on the ground of a room (`docs/design/DIRECCION.md`): drag marks and dry pools at first,
 * then cords that come out from under the walls, then flesh that covers the floor from the edges in. Baked with the
 * room, under pits and walls. It never glows.
 */
import type { InfectionPhase } from '../../data/infection';
import { BLOOD_DARK_HEX, BLOOD_DEEP_HEX, PROP_HEX } from '../../data/visualPalette';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
import { softSpot, traceRough } from './groundShapes';
import { FACE_SOUTH, INK, LIP_NORTH, type Painter } from './yardPainter';

interface Tones {
  readonly deep: string;
  readonly mid: string;
  readonly light: string;
}
const RAW: Tones = { deep: '#280e0d', mid: '#521f1b', light: '#74403a' };
/** Reduced violence: the same growth, dry as roots. */
const DRY: Tones = { deep: mixHex(PROP_HEX.woodDark, INK, 0.5), mid: PROP_HEX.woodDark, light: mixHex(PROP_HEX.woodDark, PROP_HEX.paper, 0.3) };

/** Growths, how far each reaches, patches of flesh and marks of somebody dragged, per phase. */
const SPREAD: Readonly<Record<InfectionPhase, { readonly roots: number; readonly reach: number; readonly patches: number; readonly drags: number }>> = {
  1: { roots: 0, reach: 0, patches: 0, drags: 3 },
  2: { roots: 4, reach: 130, patches: 0, drags: 4 },
  3: { roots: 9, reach: 230, patches: 5, drags: 4 },
  4: { roots: 17, reach: 360, patches: 15, drags: 2 },
};

type Foot = readonly [x: number, y: number, angle: number];

/** Points where a wall meets the floor, looking into the room. */
function wallFeet(p: Painter): readonly Foot[] {
  const { cols, rows, tileSize: ts, gates } = p.sector;
  const out: Foot[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!p.isWall(c, r)) continue;
      for (const [dc, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        if (c + dc < 0 || r + dr < 0 || c + dc >= cols || r + dr >= rows || p.isWall(c + dc, r + dr)) continue;
        const x = (c + 0.5 + dc * 0.5) * ts;
        const y = (r + 0.5 + dr * 0.5) * ts;
        if (gates.some((g) => Math.hypot(g.x + g.width / 2 - x, g.y + g.height / 2 - y) < ts * 1.8)) continue;
        out.push([x, y, Math.atan2(dr, dc)]);
      }
    }
  }
  return out;
}

function cord(p: Painter, tones: Tones, pts: readonly number[], width: number): void {
  const { ctx } = p;
  const line = (lift: number, w: number, color: string, alpha: number): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1] - lift);
    for (let i = 2; i < pts.length - 2; i += 2) ctx.quadraticCurveTo(pts[i], pts[i + 1] - lift, (pts[i] + pts[i + 2]) / 2, (pts[i + 1] + pts[i + 3]) / 2 - lift);
    ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1] - lift);
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.stroke();
  };
  if (p.channel === 'normal') {
    line(-width * 0.25, width * 0.5, FACE_SOUTH, 0.8);
    line(width * 0.25, width * 0.5, LIP_NORTH, 0.8);
  } else {
    line(-width * 0.3, width + 5, INK, 0.6);
    line(0, width + 1.6, tones.deep, 1);
    line(width * 0.1, width * 0.72, tones.mid, 1);
    if (width > 3) line(width * 0.26, width * 0.2, tones.light, 0.55);
  }
  ctx.globalAlpha = 1;
}

/** A cord that wanders into the room and splits as it goes. */
function root(p: Painter, tones: Tones, x: number, y: number, angle: number, long: number, width: number, seed: number, depth = 0): void {
  const pts: number[] = [x, y];
  const forks: Foot[] = [];
  let a = angle;
  const steps = Math.max(3, Math.round(long / 24));
  for (let i = 0; i < steps; i++) {
    a += (hashUnitFloat(seed, i) - 0.5) * 1.05;
    x += Math.cos(a) * 24;
    y += Math.sin(a) * 20;
    pts.push(x, y);
    if (depth < 2 && hashUnitFloat(seed + 1, i) < 0.42) forks.push([x, y, a + (hashUnitFloat(seed + 2, i) > 0.5 ? 0.85 : -0.85)]);
  }
  forks.forEach(([fx, fy, fa], i) => root(p, tones, fx, fy, fa, long * 0.45, width * 0.55, seed + 17 + i * 7, depth + 1));
  cord(p, tones, pts, width);
}

/** Flesh laid over the floor: wet, folded, with what is under it pushing up. */
function patch(p: Painter, tones: Tones, cx: number, cy: number, r: number, seed: number): void {
  const { ctx } = p;
  const outline: number[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const k = 0.62 + hashUnitFloat(seed, i) * 0.6;
    outline.push(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * 0.74 * k);
  }
  if (p.channel === 'color') {
    ctx.save();
    ctx.translate(2, 7);
    traceRough(ctx, outline, 16, seed + 3);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.5;
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  traceRough(ctx, outline, 16, seed + 3);
  ctx.clip();
  if (p.channel === 'color') {
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = tones.deep;
    ctx.fillRect(cx - r * 1.5, cy - r * 1.5, r * 3, r * 3);
  }
  // Folds: each one lit on top and dark under it.
  const folds = Math.round(r * 0.55);
  for (let i = 0; i < folds; i++) {
    const a = hashUnitFloat(seed + 5, i) * Math.PI * 2;
    const d = Math.sqrt(hashUnitFloat(seed + 6, i)) * r * 1.1;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.76;
    const w = 7 + hashUnitFloat(seed + 7, i) * 17;
    const h = w * (0.34 + hashUnitFloat(seed + 8, i) * 0.4);
    const turn = (hashUnitFloat(seed + 9, i) - 0.5) * 1.6;
    const lump = (dx: number, dy: number, size: number, color: string, alpha: number): void => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, w * size, h * size, turn, 0, Math.PI * 2);
      ctx.fill();
    };
    if (p.channel === 'normal') {
      lump(0, h * 0.4, 0.8, FACE_SOUTH, 0.6);
      lump(0, -h * 0.4, 0.8, LIP_NORTH, 0.6);
    } else {
      lump(1, 3, 1.06, INK, 0.5);
      lump(0, 0, 1, mixHex(tones.mid, tones.deep, hashUnitFloat(seed + 10, i) * 0.7), 1);
      lump(-w * 0.12, -h * 0.34, 0.56, tones.light, 0.2);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Somebody was pulled across the room, and held on. */
function dragMark(p: Painter, x: number, y: number, angle: number, long: number, seed: number): void {
  if (p.channel !== 'color') return;
  const { ctx } = p;
  ctx.save();
  ctx.lineCap = 'round';
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const bend = (hashUnitFloat(seed, 1) - 0.5) * 130;
  for (let s = 0; s < 13; s++) {
    const off = (hashUnitFloat(seed + 2, s) - 0.5) * 34;
    const from = hashUnitFloat(seed + 3, s) * 0.34;
    const to = 0.55 + hashUnitFloat(seed + 4, s) * 0.45;
    const at = (t: number, k = 0): readonly [number, number] => [x + Math.cos(angle) * long * t + nx * (off + k), y + Math.sin(angle) * long * t + ny * (off + k) * 0.8];
    ctx.strokeStyle = s % 3 ? BLOOD_DARK_HEX : BLOOD_DEEP_HEX;
    ctx.globalAlpha = 0.24 + hashUnitFloat(seed + 5, s) * 0.36;
    ctx.lineWidth = 1.5 + hashUnitFloat(seed + 6, s) * 8;
    ctx.beginPath();
    ctx.moveTo(...at(from));
    ctx.quadraticCurveTo(...at((from + to) / 2, bend), ...at(to));
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) softSpot(ctx, i % 2 ? BLOOD_DARK_HEX : BLOOD_DEEP_HEX, x + (hashUnitFloat(seed + 7, i) - 0.5) * 60, y + (hashUnitFloat(seed + 8, i) - 0.5) * 38, 34, 21, 0.7);
  // Where the hand slipped: four fingers.
  const [hx, hy] = [x + Math.cos(angle) * long * 0.62 + nx * 30, y + Math.sin(angle) * long * 0.62 + ny * 26];
  ctx.strokeStyle = BLOOD_DARK_HEX;
  ctx.globalAlpha = 0.72;
  for (let f = 0; f < 4; f++) {
    ctx.lineWidth = 3.4 - f * 0.4;
    ctx.beginPath();
    ctx.moveTo(hx + nx * f * 6, hy + ny * f * 6);
    ctx.lineTo(hx + nx * f * 6 + Math.cos(angle) * (26 + f * 7), hy + ny * f * 6 + Math.sin(angle) * (24 + f * 6));
    ctx.stroke();
  }
  ctx.restore();
}

export function paintInfectedGround(p: Painter, phase: InfectionPhase | 0): void {
  if (phase === 0 || p.channel === 'glow') return;
  const covered = getReducedViolencePreference();
  const tones = covered ? DRY : RAW;
  const { roots, reach, patches, drags } = SPREAD[phase];
  const { widthPx: w, heightPx: h } = p.sector;
  const seed = p.seed + 700 + phase * 31;
  const u = (k: number, i: number): number => hashUnitFloat(seed + k, i);
  p.ctx.save();
  p.ctx.lineCap = 'round';
  p.ctx.lineJoin = 'round';
  if (!covered) {
    for (let i = 0; i < drags; i++) dragMark(p, w * (0.2 + u(1, i) * 0.6), h * (0.22 + u(2, i) * 0.56), u(3, i) * Math.PI * 2, 120 + u(4, i) * 150, seed + 40 + i * 11);
  }
  const feet = wallFeet(p);
  if (feet.length > 0) {
    const pick = (k: number, i: number): Foot => feet[Math.floor(u(k, i) * feet.length)];
    for (let i = 0; i < patches; i++) {
      const [x, y, a] = pick(5, i);
      const r = 62 + u(6, i) * (phase === 4 ? 112 : 46);
      patch(p, tones, x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.3, r, seed + 90 + i * 13);
    }
    for (let i = 0; i < roots; i++) {
      const [x, y, a] = pick(7, i);
      root(p, tones, x - Math.cos(a) * 8, y - Math.sin(a) * 8, a, reach * (0.55 + u(8, i) * 0.6), phase + 3 + u(9, i) * phase * 1.8, seed + 300 + i * 53);
    }
  }
  p.ctx.restore();
  p.ctx.globalAlpha = 1;
}
