/**
 * Pure pixel work of the actor bake: from the painted body to its normal, emission and hit-flash channels.
 * Works on raw RGBA buffers, so it runs without a DOM.
 */
import type { ActorSide } from './bakedBody';

/** Below this luma a pixel is an ink line: it separates plates and stays dark in the hit flash. */
const INK_LUMA = 20;
const GLOW_COLOR_DISTANCE = 30;
/** Bevel widths in world px: the whole body bulges, and each plate between ink lines bulges a little on its own. */
const BODY_BEVEL_PX = 9;
const PLATE_BEVEL_PX = 3.5;
const MAX_SLOPE = 1.7;
/** Eyes and visors count half in the silhouette, so part of their own bloom gets through. */
const GLOW_IN_SILHOUETTE = 0.5;

export interface PixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Some browsers (Brave) change a few loose pixels of every canvas that is read, against tracking. They have almost no
 * alpha, and counting them as paint kept the whole cell of every picture: ten times the memory, and baking without end.
 */
const MIN_PAINTED_ALPHA = 8;

/** Smallest even-sized box around the painted pixels plus one px of margin, or null when nothing was painted. */
export function findPaintedBox(rgba: Uint8ClampedArray, width: number, height: number): PixelBox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (rgba[(row + x) * 4 + 3] < MIN_PAINTED_ALPHA) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      maxY = y;
    }
  }
  if (maxX < 0) return null;
  const x = Math.max(0, minX - 1) & ~1;
  const y = Math.max(0, minY - 1) & ~1;
  return { x, y, width: Math.min(width - x, (maxX + 3 - x) & ~1), height: Math.min(height - y, (maxY + 3 - y) & ~1) };
}

/**
 * Distance in px from every inside pixel to the nearest outside one (two-pass chamfer).
 * Grids carry a border of one empty pixel, so neighbours need no bounds check: this runs while the game plays.
 */
function distanceToEdge(inside: Uint8Array, stride: number): Float32Array {
  const d = new Float32Array(inside.length);
  for (let i = stride; i < d.length - stride; i++) {
    if (inside[i]) d[i] = Math.min(d[i - 1] + 1, d[i - stride] + 1, d[i - stride - 1] + 1.414, d[i - stride + 1] + 1.414);
  }
  for (let i = d.length - stride - 1; i >= stride; i--) {
    if (inside[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + stride] + 1, d[i + stride + 1] + 1.414, d[i + stride - 1] + 1.414);
  }
  return d;
}

/** Quarter-circle profile: steep at the edge, flat after `radius` px. */
function bevel(distance: number, radius: number): number {
  const t = 1 - Math.min(1, distance / radius);
  return radius * Math.sqrt(1 - t * t);
}

export function parseHexRgb(hex: string): readonly [number, number, number] | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export interface BodyChannels {
  /** Half the size of the body box. */
  readonly width: number;
  readonly height: number;
  /** Tangent-space normals with the encoding of `encodeNormalVectorRgb`; alpha follows the body. */
  readonly normal: Uint8ClampedArray;
  readonly emission: Uint8ClampedArray;
  /** White wherever the body is not ink: drawn over the colour as the hit flash. */
  readonly flash: Uint8ClampedArray;
}

/** Flat shape of a body for the combat mask: enemies in green, the squad in blue. */
export function buildSilhouette({ normal, emission }: Pick<BodyChannels, 'normal' | 'emission'>, side: ActorSide): Uint8ClampedArray {
  const mask = new Uint8ClampedArray(normal.length);
  const channel = side === 'enemy' ? 1 : 2;
  for (let o = 0; o < mask.length; o += 4) {
    mask[o + channel] = 255;
    mask[o + 3] = normal[o + 3] * (emission[o + 3] > 0 ? GLOW_IN_SILHOUETTE : 1);
  }
  return mask;
}

/** Builds the half-resolution channels of one painted box. `scale` is the bake resolution in px per world px. */
export function buildBodyChannels(
  rgba: Uint8ClampedArray, stride: number, box: PixelBox, scale: number, glow: readonly string[],
): BodyChannels {
  const w = box.width >> 1;
  const h = box.height >> 1;
  const size = w * h;
  const normal = new Uint8ClampedArray(size * 4);
  const emission = new Uint8ClampedArray(size * 4);
  const flash = new Uint8ClampedArray(size * 4);
  const grid = w + 2;
  const body = new Uint8Array(grid * (h + 2));
  const plate = new Uint8Array(body.length);
  const glowRgb = glow.map(parseHexRgb).filter((c) => c !== null);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < 4; k++) {
        const p = ((box.y + y * 2 + (k >> 1)) * stride + box.x + x * 2 + (k & 1)) * 4;
        const pa = rgba[p + 3];
        r += rgba[p] * pa;
        g += rgba[p + 1] * pa;
        b += rgba[p + 2] * pa;
        a += pa;
      }
      if (a === 0) continue;
      r /= a;
      g /= a;
      b /= a;
      a /= 4;
      const i = (y + 1) * grid + x + 1;
      const o = (y * w + x) * 4;
      const luma = r * 0.2126 + g * 0.7152 + b * 0.0722;
      body[i] = a > 40 ? 1 : 0;
      plate[i] = a > 40 && luma > INK_LUMA ? 1 : 0;
      normal[o + 3] = a;
      flash[o] = flash[o + 1] = flash[o + 2] = 255;
      flash[o + 3] = a * Math.max(0, Math.min(1, (luma - INK_LUMA * 0.5) / INK_LUMA));
      for (const c of glowRgb) {
        if ((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2 > GLOW_COLOR_DISTANCE ** 2) continue;
        emission[o] = r;
        emission[o + 1] = g;
        emission[o + 2] = b;
        emission[o + 3] = a;
        break;
      }
    }
  }

  const px = scale * 0.5;
  const toOutline = distanceToEdge(body, grid);
  const toInk = distanceToEdge(plate, grid);
  const height = new Float32Array(body.length);
  for (let i = 0; i < height.length; i++) {
    if (body[i]) height[i] = bevel(toOutline[i], BODY_BEVEL_PX * px) * 0.8 + bevel(toInk[i], PLATE_BEVEL_PX * px) * 0.5;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (normal[o + 3] === 0) continue;
      const i = (y + 1) * grid + x + 1;
      // Sobel: the slope also gets a light smoothing, so single-px ink lines do not sparkle.
      const nw = height[i - grid - 1];
      const ne = height[i - grid + 1];
      const sw = height[i + grid - 1];
      const se = height[i + grid + 1];
      let nx = (nw + 2 * height[i - 1] + sw - ne - 2 * height[i + 1] - se) / 8;
      let ny = (nw + 2 * height[i - grid] + ne - sw - 2 * height[i + grid] - se) / 8;
      const slope = Math.sqrt(nx * nx + ny * ny);
      if (slope > MAX_SLOPE) {
        nx *= MAX_SLOPE / slope;
        ny *= MAX_SLOPE / slope;
      }
      const inv = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      normal[o] = 127.5 + nx * inv;
      normal[o + 1] = 127.5 + ny * inv;
      normal[o + 2] = 127.5 + inv;
    }
  }
  return { width: w, height: h, normal, emission, flash };
}
