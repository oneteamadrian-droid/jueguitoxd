/**
 * Seeded grain of the materials: rust, cloth weave, scratched metal and the scan lines of a Name. Each kind is one
 * small tile made once; every volume fills it over its own gradient. Never used on faces or on threat marks.
 */
import { hashUnitFloat } from '../depth/depth25DMetrics';

export type GrainKind = 'metal' | 'rust' | 'cloth' | 'tape';

/** Tile side in px. Half a world px per tile px, so the grain stays fine at every zoom. */
const SIZE = 128;
const TILE_SCALE = 0.5;
const SEEDS: Readonly<Record<GrainKind, number>> = { metal: 11, rust: 23, cloth: 37, tape: 53 };

/** Smooth value noise that wraps around the tile. */
function smoothNoise(x: number, y: number, cell: number, seed: number): number {
  const n = SIZE / cell;
  const gx = x / cell;
  const gy = y / cell;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const at = (ix: number, iy: number): number => hashUnitFloat((ix % n) + (iy % n) * 131, seed + cell);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
  return top + (bottom - top) * sy;
}

/** RGBA of one tile px. Exported shape kept simple: dark and light specks over whatever is below. */
function grainPixel(kind: GrainKind, x: number, y: number, seed: number): readonly [number, number, number, number] {
  const fine = hashUnitFloat(x + y * SIZE, seed);
  const blotch = smoothNoise(x, y, 16, seed) * 0.6 + smoothNoise(x, y, 8, seed) * 0.4;
  if (kind === 'rust') {
    if (blotch > 0.56) return [146, 84, 48, Math.min(150, (blotch - 0.56) * 900) * (0.6 + fine * 0.4)];
    if (blotch < 0.36) return [8, 8, 10, (0.36 - blotch) * 420];
    return fine > 0.93 ? [210, 190, 170, 46] : [0, 0, 0, fine * 26];
  }
  if (kind === 'cloth') {
    const weave = (x + y) % 6 < 2 ? 34 : (x - y + SIZE) % 6 < 2 ? 14 : 0;
    const stain = Math.max(0, 0.42 - blotch) * 260;
    return fine > 0.95 ? [230, 225, 210, 34] : [6, 7, 10, weave + stain];
  }
  if (kind === 'tape') {
    const row = y % 8 < 2 ? 40 : 0;
    const drop = hashUnitFloat(Math.floor(y / 2), seed + 7) > 0.9 ? 40 : 0;
    return [96, 84, 130, row + drop];
  }
  const scratch = hashUnitFloat(Math.floor((x + y * 0.6) / 14), seed + Math.floor(y - x * 0.35)) > 0.955;
  if (scratch) return [235, 240, 246, 52];
  if (blotch < 0.34) return [8, 9, 12, (0.34 - blotch) * 380];
  return [0, 0, 0, fine * 24];
}

const tiles = new Map<GrainKind, HTMLCanvasElement>();
const patterns = new WeakMap<CanvasRenderingContext2D, Map<GrainKind, CanvasPattern | null>>();

function buildTile(kind: GrainKind): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  // The bakes paint on a CPU surface: a tile that lives on the GPU makes each of them wait for a readback (20 ms).
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) image.data.set(grainPixel(kind, x, y, SEEDS[kind]), (y * SIZE + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Pattern to fill over a volume, or null without a DOM. */
export function getGrainPattern(ctx: CanvasRenderingContext2D, kind: GrainKind): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  let own = patterns.get(ctx);
  if (!own) patterns.set(ctx, (own = new Map()));
  let pattern = own.get(kind);
  if (pattern === undefined) {
    const tile = tiles.get(kind) ?? buildTile(kind);
    if (tile) tiles.set(kind, tile);
    pattern = tile && ctx.createPattern(tile, 'repeat');
    pattern?.setTransform(new DOMMatrix([TILE_SCALE, 0, 0, TILE_SCALE, 0, 0]));
    own.set(kind, pattern);
  }
  return pattern;
}
