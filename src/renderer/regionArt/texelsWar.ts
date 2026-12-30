/** Materials of the war: cobbles, concrete, mud, planks, steel, brick and roofing. */
import { SIZE, clamp01, hash, layered, noise, type Texel } from './texelKit';

export function cobble(x: number, y: number): Texel {
  const cell = 16;
  const n = SIZE / cell;
  const cx = Math.floor(x / cell);
  const cy = Math.floor(y / cell);
  let f1 = 99;
  let f2 = 99;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i;
      const gy = cy + j;
      const wx = (gx + n) % n;
      const wy = (gy + n) % n;
      const px = (gx + 0.5 + (hash(wx, wy, 3) - 0.5) * 0.62 + (gy & 1) * 0.35) * cell;
      const py = (gy + 0.5 + (hash(wx, wy, 5) - 0.5) * 0.5) * cell;
      const d = Math.hypot((x - px) * 0.88, y - py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = wx + wy * n;
      } else if (d < f2) f2 = d;
    }
  }
  const edge = clamp01((f2 - f1) / 4.2);
  const own = hash(id, 1, 7);
  return { h: edge * (0.7 + own * 0.3) - noise(x, y, 4, 4, 9) * 0.1, tone: edge < 0.25 ? 0.5 : 0.78 + own * 0.42 };
}

export function concrete(x: number, y: number): Texel {
  const row = Math.floor(y / 64);
  const sx = (x + (row % 2) * 64) % 128;
  const sy = y % 64;
  const seam = Math.min(sx, 128 - sx, sy, 64 - sy);
  const slab = hash(Math.floor((x + (row % 2) * 64) / 128) % 2, row, 13);
  const crack = Math.abs(noise(x, y, 32, 32, 15) + noise(x, y, 8, 8, 16) * 0.2 - 0.6);
  const grain = layered(x, y, 17);
  if (seam < 1.6) return { h: 0.15, tone: 0.5 };
  if (crack < 0.008 && noise(x, y, 64, 64, 18) > 0.62) return { h: 0.35, tone: 0.55 };
  return { h: 0.72 + grain * 0.2 + slab * 0.06, tone: 0.72 + slab * 0.16 + grain * 0.34 };
}

export function mud(x: number, y: number): Texel {
  const lump = layered(x, y, 21);
  const rut = 0.5 + 0.5 * Math.sin((y + noise(x, y, 64, 32, 24) * 26) * 0.147);
  const pebble = hash(Math.floor(x / 3), Math.floor(y / 3), 25) > 0.985;
  return { h: lump * 0.75 + rut * 0.2 + (pebble ? 0.35 : 0), tone: (pebble ? 1.35 : 0.6) + lump * 0.62 + rut * 0.06 };
}

export function plank(x: number, y: number): Texel {
  const board = Math.floor(y / 16);
  const shift = Math.floor(hash(board, 0, 31) * 128);
  const along = (x + shift) % 128;
  const across = y % 16;
  const own = hash(board, Math.floor(((x + shift) % SIZE) / 128), 33);
  const grain = noise(x, y, 64, 2, 35) * 0.6 + noise(x, y, 16, 1, 36) * 0.4;
  if (across < 1.4 || along < 1.4) return { h: 0.05, tone: 0.36 };
  const nail = (along - 6) ** 2 + (across - 8) ** 2 < 3;
  return { h: 0.7 + grain * 0.2 + own * 0.1 - (across > 14 ? 0.15 : 0), tone: nail ? 0.4 : 0.66 + own * 0.34 + grain * 0.3 };
}

export function plate(x: number, y: number): Texel {
  const px = x % 128;
  const py = y % 64;
  const seam = Math.min(px, 128 - px, py, 64 - py);
  const rivet = Math.hypot(((px + 8) % 32) - 16, Math.min(py, 64 - py) - 7) < 2.4;
  const odd = (Math.floor(x / 8) + Math.floor(y / 8)) & 1;
  const u = (x % 8) - 4;
  const v = (y % 8) - 4;
  const tread = Math.abs(odd ? u - v : u + v) < 1.7 && Math.abs(odd ? u + v : u - v) < 4.4;
  const wear = layered(x, y, 41);
  if (seam < 1.4) return { h: 0.1, tone: 0.42 };
  return { h: 0.5 + (tread && seam > 11 ? 0.34 : 0) + (rivet ? 0.45 : 0), tone: 0.72 + wear * 0.4 + (rivet ? 0.35 : tread && seam > 11 ? 0.14 : 0) };
}

export function brick(x: number, y: number): Texel {
  const course = Math.floor(y / 8);
  const w = SIZE / 14;
  const sx = (x + (course % 2) * w * 0.5) % w;
  const sy = y % 8;
  const own = hash(Math.floor(((x + (course % 2) * w * 0.5) % SIZE) / w), course, 51);
  const soot = layered(x, y, 53);
  if (sx < 1.3 || sy < 1.3) return { h: 0.2, tone: 0.55 + soot * 0.2 };
  return { h: 0.7 + own * 0.2 + soot * 0.1, tone: 0.55 + own * 0.42 + soot * 0.4 };
}

export function roof(x: number, y: number): Texel {
  const rib = 0.5 + 0.5 * Math.cos((x / 8) * Math.PI * 2 / 1.0);
  const joint = y % 64;
  const rust = layered(x, y, 61);
  if (joint < 2) return { h: 0.1, tone: 0.5 };
  return { h: rib, tone: 0.62 + rib * 0.42 + rust * 0.4 };
}
