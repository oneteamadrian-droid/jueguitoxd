/** Colour arithmetic of the character kit. Pure and cached: it runs inside the bake. */
import { relativeLuminance } from '../../data/visualPalette';

function channels(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const mixes = new Map<string, string>();

/** `amount` 0 keeps `from`, 1 gives `to`. Both are `#rrggbb`. */
export function mixHex(from: string, to: string, amount: number): string {
  const key = `${from}${to}${amount.toFixed(3)}`;
  let out = mixes.get(key);
  if (out === undefined) {
    const a = channels(from);
    const b = channels(to);
    out = `#${a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
    mixes.set(key, out);
  }
  return out;
}

/** CIE L* of a colour: 0 black, 100 white. */
export function lightnessOf(hex: string): number {
  const y = relativeLuminance(hex);
  return y <= 216 / 24389 ? (y * 24389) / 27 : 116 * Math.cbrt(y) - 16;
}

/** Same hue moved to a given L* by mixing it with white or black: any armour colour then holds the value band. */
export function withLightness(hex: string, target: number): string {
  const towards = lightnessOf(hex) < target ? '#ffffff' : '#000000';
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    const passed = towards === '#ffffff' ? lightnessOf(mixHex(hex, towards, mid)) > target : lightnessOf(mixHex(hex, towards, mid)) < target;
    if (passed) high = mid;
    else low = mid;
  }
  return mixHex(hex, towards, (low + high) / 2);
}
