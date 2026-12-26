/**
 * Pixel measurements behind the visual bible (`docs/art/VISUAL_BIBLE.md`): body size in world px and value in CIE L*.
 * Pure functions over RGBA buffers (zero DOM), so they run headless.
 */
export interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface BodyMetrics {
  readonly widthPx: number;
  readonly heightPx: number;
  /** Mean L* (0 black, 100 white) over the body, ink outline included. */
  readonly meanL: number;
  readonly p10L: number;
  readonly p90L: number;
}

const LINEAR = Float64Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Alpha that counts as solid body: leaves out shadows, auras and ghosted overlays. */
const SOLID_ALPHA = 230;

export function luminance(r: number, g: number, b: number): number {
  return 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];
}

export function luminanceToL(y: number): number {
  return y <= 216 / 24389 ? (y * 24389) / 27 : 116 * Math.cbrt(y) - 16;
}

/** Replaces colour by the grey of the same luminance, in place. */
export function toGreyscale(buffer: PixelBuffer): void {
  const d = buffer.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = luminance(d[i], d[i + 1], d[i + 2]);
    const v = y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055;
    d[i] = d[i + 1] = d[i + 2] = Math.round(v * 255);
  }
}

/** Measures the solid pixels from row `fromRow` down; null when nothing solid was drawn. */
export function measureBody(buffer: PixelBuffer, pxPerWorldPx: number, fromRow = 0): BodyMetrics | null {
  const { width, height, data } = buffer;
  const values: number[] = [];
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let sum = 0;
  for (let y = Math.max(0, Math.floor(fromRow)); y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < SOLID_ALPHA) continue;
      const l = luminanceToL(luminance(data[i], data[i + 1], data[i + 2]));
      values.push(l);
      sum += l;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      maxY = y;
    }
  }
  if (values.length === 0) return null;
  values.sort((a, b) => a - b);
  const at = (q: number) => values[Math.floor(q * (values.length - 1))];
  return {
    widthPx: (maxX - minX + 1) / pxPerWorldPx,
    heightPx: (maxY - minY + 1) / pxPerWorldPx,
    meanL: sum / values.length,
    p10L: at(0.1),
    p90L: at(0.9),
  };
}
