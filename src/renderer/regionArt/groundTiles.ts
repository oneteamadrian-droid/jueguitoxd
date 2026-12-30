/**
 * Ground and wall materials of the connected maps. Each one is a seamless tile made once from a height field, in colour
 * and in relief, so the lamps of the game pick out every stone. The maths live in `texelsWar.ts` and `texelsWorld.ts`.
 */
import type { TileKind } from '../../data/regionThemes';
import { TILE_ACCENT_HEX, TILE_HEX } from '../../data/visualPalette';
import { SIZE, type Texel } from './texelKit';
import * as front from './texelsFront';
import * as war from './texelsWar';
import * as world from './texelsWorld';

const TEXELS: Readonly<Record<TileKind, (x: number, y: number) => Texel>> = { ...war, ...world, ...front };
/** How deep each relief is for the lamps. */
const RELIEF: Readonly<Record<TileKind, number>> = {
  cobble: 1.5, concrete: 1.1, mud: 2.4, plank: 1.2, plate: 0.9, brick: 1.1, roof: 1, firebrick: 1.2, slag: 2.2, ashlar: 1.3, frost: 1.3, pane: 1,
  furrow: 2, asphalt: 0.8, ash: 1.8, parquet: 0.7, marble: 0.5, carpet: 0.6, ironwall: 1.1, shard: 1.3, corn: 1.6, stalks: 1.4, wallpaper: 0.7, seabed: 1.6, deck: 1,
  armor: 1.1, bulkhead: 1.3, corrugated: 1.2, tile: 0.8, tilewall: 0.8, hull: 1.3, basalt: 0.8, bone: 1.9,
};

export interface GroundTile {
  readonly color: HTMLCanvasElement;
  readonly normal: HTMLCanvasElement;
  /** Only what burns, on a transparent tile. */
  readonly glow: HTMLCanvasElement | null;
}

const tiles = new Map<TileKind, GroundTile | null>();

function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  return c;
}

function channels(hex: string): readonly number[] {
  const v = Number.parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function build(kind: TileKind): GroundTile | null {
  const color = makeCanvas();
  const normal = makeCanvas();
  const cctx = color.getContext('2d');
  const nctx = normal.getContext('2d');
  if (!cctx || !nctx) return null;
  const heights = new Float32Array(SIZE * SIZE);
  const tones = new Float32Array(SIZE * SIZE);
  const mixes = new Float32Array(SIZE * SIZE);
  const at = TEXELS[kind];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const t = at(x, y);
      heights[y * SIZE + x] = t.h;
      tones[y * SIZE + x] = t.tone;
      mixes[y * SIZE + x] = t.mix ?? 0;
    }
  }
  const rgb = channels(TILE_HEX[kind]);
  const accent = channels(TILE_ACCENT_HEX[kind] ?? TILE_HEX[kind]);
  const ci = cctx.createImageData(SIZE, SIZE);
  const ni = nctx.createImageData(SIZE, SIZE);
  const relief = RELIEF[kind];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const dx = heights[y * SIZE + ((x + 1) % SIZE)] - heights[y * SIZE + ((x + SIZE - 1) % SIZE)];
      const dy = heights[((y + 1) % SIZE) * SIZE + x] - heights[((y + SIZE - 1) % SIZE) * SIZE + x];
      const nx = -dx * relief;
      const ny = -dy * relief;
      const len = Math.hypot(nx, ny, 1);
      // Light from above and the left, like the figures.
      const light = Math.max(0.45, 1 + ((-nx * 0.5 - ny * 0.75) / len) * 0.6);
      const k = tones[i] * light;
      const o = i * 4;
      for (let c = 0; c < 3; c++) ci.data[o + c] = (rgb[c] + (accent[c] - rgb[c]) * mixes[i]) * k;
      ci.data[o + 3] = 255;
      ni.data[o] = 128 + (nx / len) * 118;
      ni.data[o + 1] = 128 + (ny / len) * 118;
      ni.data[o + 2] = 128 + (1 / len) * 127;
      ni.data[o + 3] = 255;
    }
  }
  let glow: HTMLCanvasElement | null = null;
  if (kind === 'slag') {
    glow = makeCanvas();
    const gctx = glow.getContext('2d');
    const gi = gctx?.createImageData(SIZE, SIZE);
    for (let i = 0; gi && i < SIZE * SIZE; i++) {
      for (let c = 0; c < 3; c++) gi.data[i * 4 + c] = ci.data[i * 4 + c];
      gi.data[i * 4 + 3] = mixes[i] * 255;
    }
    if (gctx && gi) gctx.putImageData(gi, 0, 0);
  }
  cctx.putImageData(ci, 0, 0);
  nctx.putImageData(ni, 0, 0);
  return { color, normal, glow };
}

/** The tile of a material, or null without a DOM. */
export function getGroundTile(kind: TileKind): GroundTile | null {
  if (typeof document === 'undefined') return null;
  let tile = tiles.get(kind);
  if (tile === undefined) tiles.set(kind, (tile = build(kind)));
  return tile;
}
