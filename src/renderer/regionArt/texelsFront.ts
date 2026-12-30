/** Materials of the front, the dry docks, the field hospitals and what was here before all of them. */
import { SIZE, clamp01, hash, layered, noise, type Texel } from './texelKit';

/** Ablative floor plates, scorched, with a bolt in each corner. */
export function armor(x: number, y: number): Texel {
  const row = Math.floor(y / 64);
  const sx = (x + (row % 2) * 32) % 64;
  const sy = y % 64;
  const seam = Math.min(sx, 64 - sx, sy, 64 - sy);
  const id = hash(Math.floor(((x + (row % 2) * 32) % SIZE) / 64), row, 211);
  const wear = layered(x, y, 213);
  const burn = clamp01((noise(x, y, 64, 64, 216) - 0.62) * 4);
  if (seam < 2) return { h: 0.05, tone: 0.34 };
  const bolt = Math.hypot(Math.min(sx, 64 - sx) - 9, Math.min(sy, 64 - sy) - 9) < 2.8;
  const scratch = Math.abs(((x * 0.9 + y * 0.5 + id * 90) % 47) - 23) < 0.7 && noise(x, y, 32, 32, 218) > 0.6;
  return { h: 0.6 + (seam < 5 ? seam * 0.03 : 0.15) + (bolt ? 0.3 : 0), tone: (0.7 + id * 0.18 + wear * 0.3 + (bolt || scratch ? 0.32 : 0)) * (1 - burn * 0.5), mix: id > 0.72 ? wear * 0.7 : wear > 0.66 ? 0.45 : 0 };
}

/** Face of an armoured wall: tall panels, a stiffener across and rust that ran down from it. */
export function bulkhead(x: number, y: number): Texel {
  const sx = x % 64;
  const sy = y % 64;
  const run = noise(x, 0, 4, 64, 221) * clamp01((sy - 24) / 14) * clamp01((66 - sy) / 26);
  if (sx < 2 || sx > 62) return { h: 0.1, tone: 0.36 };
  const beam = sy > 18 && sy < 27;
  const rivet = Math.hypot((x % 16) - 8, sy - 22.5) < 2;
  const dent = layered(x, y, 223);
  return { h: (beam ? 0.85 : 0.5) + (rivet ? 0.3 : 0) + dent * 0.1, tone: 0.66 + dent * 0.36 + (beam ? 0.14 : 0) + (rivet ? 0.25 : 0), mix: clamp01(run * 1.5 - 0.35) };
}

/** Roofing sheet nailed on its side to hold the earth back. */
export function corrugated(x: number, y: number): Texel {
  const wave = 0.5 + 0.5 * Math.cos((x / (SIZE / 28)) * Math.PI * 2);
  const sheet = hash(Math.floor(x / 64), 0, 231);
  const lap = x % 64 < 2.5;
  const rust = layered(x, y, 233);
  return { h: wave * 0.8, tone: (0.5 + wave * 0.46 + sheet * 0.12) * (lap ? 0.55 : 1), mix: clamp01((rust - 0.42 + (y % 64) / 420) * 3.2) };
}

function glazed(x: number, y: number, w: number, h: number, seed: number, broken: number): Texel {
  const row = Math.floor(y / h);
  const col = Math.floor(x / w);
  const gone = hash(col, row, seed) < broken;
  const grime = layered(x, y, seed + 2);
  if (x % w < 1.2 || y % h < 1.2) return { h: 0.25, tone: 0.5, mix: 0.4 };
  if (gone) return { h: 0.1, tone: 0.55 + grime * 0.3, mix: 0.9 };
  return { h: 0.75, tone: 0.76 + hash(col, row, seed + 1) * 0.14 + (x % w < 3 || y % h < 3 ? 0.1 : 0), mix: clamp01((grime - 0.5) * 2.6) };
}

/** Floor of a ward: small tiles, some gone, and stains nobody could take out. */
export const tile = (x: number, y: number): Texel => glazed(x, y, 16, 16, 241, 0.07);
export const tilewall = (x: number, y: number): Texel => glazed(x + (Math.floor(y / 8) % 2) * 8, y, 16, 8, 251, 0.04);

/** Side of a ship: long plates over each other, two rows of rivets and more rust than paint. */
export function hull(x: number, y: number): Texel {
  const row = Math.floor(y / 32);
  const sx = (x + (row % 2) * 64) % 128;
  const sy = y % 32;
  const rust = layered(x, y, 261);
  if (sy < 1.6 || sx < 1.6) return { h: 0.1, tone: 0.36, mix: 0 };
  const rivet = Math.hypot((x % 8) - 4, sy - 5) < 1.4 || Math.hypot((sx % 128) - 6, (y % 8) - 4) < 1.4;
  return { h: 0.5 + sy * 0.012 + (rivet ? 0.35 : 0) + rust * 0.2, tone: 0.58 + rust * 0.62 + (rivet ? 0.2 : 0), mix: clamp01((0.42 - rust) * 3.4) };
}

/** Black stone, cut so well that a knife does not fit. Worn grooves that all look at the same place. */
export function basalt(x: number, y: number): Texel {
  const row = Math.floor(y / 64);
  const sx = (x + (row % 2) * 64) % 128;
  const seam = Math.min(sx, 128 - sx, y % 64, 64 - (y % 64));
  const vein = Math.abs(noise(x, y, 64, 32, 271) - 0.5);
  const groove = Math.abs(((Math.hypot(sx - 64, (y % 64) - 32) * 1) % 13) - 6.5) < 0.9 && hash(Math.floor(((x + (row % 2) * 64) % SIZE) / 128), row, 273) > 0.55;
  if (seam < 0.9) return { h: 0.2, tone: 0.5 };
  return { h: groove ? 0.4 : 0.72, tone: (groove ? 0.55 : 0.78) + layered(x, y, 275) * 0.4, mix: vein < 0.012 ? 0.5 : 0 };
}

/** A wall held up by something that looks like ribs. */
export function bone(x: number, y: number): Texel {
  const bend = Math.sin(((y % 64) / 64) * Math.PI) * 6;
  const rib = 0.5 + 0.5 * Math.cos((((x + bend) % 32) / 32) * Math.PI * 2);
  const joint = Math.abs((y % 64) - 32) < 3;
  const grain = noise(x, y, 4, 32, 281) * 0.6 + layered(x, y, 283) * 0.4;
  const ridge = clamp01((rib - 0.42) * 2.4);
  return { h: ridge + (joint ? 0.12 : 0), tone: 0.42 + ridge * 0.5 + grain * 0.3, mix: ridge * (0.55 + grain * 0.4) };
}
