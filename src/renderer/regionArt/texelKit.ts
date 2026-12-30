/** Noise and shapes shared by the materials of `groundTiles.ts`. Everything wraps at the edge of the tile. */
import { hashUnitFloat } from '../depth/depth25DMetrics';

export const SIZE = 256;

/** Height 0 to 1 and brightness of one texel. */
export interface Texel {
  h: number;
  tone: number;
  /** 0 to 1 towards the second colour of the material. */
  mix?: number;
}

export function hash(ix: number, iy: number, seed: number): number {
  return hashUnitFloat(ix + iy * 517, seed);
}

/** Smooth noise that wraps at the tile. */
export function noise(x: number, y: number, cx: number, cy: number, seed: number): number {
  const nx = SIZE / cx;
  const ny = SIZE / cy;
  const gx = x / cx;
  const gy = y / cy;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0 % nx, y0 % ny, seed);
  const b = hash((x0 + 1) % nx, y0 % ny, seed);
  const c = hash(x0 % nx, (y0 + 1) % ny, seed);
  const d = hash((x0 + 1) % nx, (y0 + 1) % ny, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const layered = (x: number, y: number, seed: number): number => noise(x, y, 64, 64, seed) * 0.5 + noise(x, y, 16, 16, seed + 1) * 0.3 + noise(x, y, 4, 4, seed + 2) * 0.2;

/** Two nearest seeds of a jittered grid: distance to each and the number of the nearest. `tall`: where `y` wraps. */
export function cells(x: number, y: number, cell: number, seed: number, jitter = 0.8, tall = SIZE): { f1: number; f2: number; id: number } {
  const n = SIZE / cell;
  const m = tall / cell;
  const cx = Math.floor(x / cell);
  const cy = Math.floor(y / cell);
  let f1 = 999;
  let f2 = 999;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const wx = (cx + i + n) % n;
      const wy = (cy + j + m) % m;
      const d = Math.hypot(x - (cx + i + 0.5 + (hash(wx, wy, seed) - 0.5) * jitter) * cell, y - (cy + j + 0.5 + (hash(wx, wy, seed + 1) - 0.5) * jitter) * cell);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = wx + wy * n;
      } else if (d < f2) f2 = d;
    }
  }
  return { f1, f2, id };
}

/** Crumbs strewn over a material, each one turned its own way. 0 outside, or how pale the crumb is. */
export function crumbs(x: number, y: number, cell: number, seed: number, chance: number): number {
  const n = SIZE / cell;
  const cx = Math.floor(x / cell);
  const cy = Math.floor(y / cell);
  if (hash(cx % n, cy % n, seed) > chance) return 0;
  const turn = hash(cx, cy, seed + 1) * Math.PI;
  const size = cell * (0.12 + hash(cx, cy, seed + 2) * 0.16);
  const dx = x - (cx + 0.32 + hash(cx, cy, seed + 3) * 0.36) * cell;
  const dy = y - (cy + 0.32 + hash(cx, cy, seed + 4) * 0.36) * cell;
  const u = dx * Math.cos(turn) + dy * Math.sin(turn);
  const v = dy * Math.cos(turn) - dx * Math.sin(turn);
  return Math.hypot(u, v * 1.8) < size ? 0.4 + hash(cx, cy, seed + 5) * 0.6 : 0;
}
