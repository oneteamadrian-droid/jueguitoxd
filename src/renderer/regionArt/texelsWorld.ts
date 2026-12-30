/**
 * Materials of each act beyond the war: the foundry, the aqueduct, the glass citadel, the black fields and the house at
 * the end. `mix` leads to the second colour of the material (`TILE_ACCENT_HEX`).
 */
import { SIZE, cells, clamp01, crumbs, hash, layered, noise, type Texel } from './texelKit';

/** Bricks laid in herringbone, `long` by `long / 2` px. */
function herringbone(x: number, y: number, long: number): { edge: number; id: number; along: number } {
  const s = long / 2;
  const gx = Math.floor(x / s);
  const gy = Math.floor(y / s);
  const k = (((gx - gy) % 4) + 4) % 4;
  const n = SIZE / s;
  const fx = x - gx * s;
  const fy = y - gy * s;
  const flat = k < 2;
  const ox = flat && k === 1 ? gx - 1 : gx;
  const oy = !flat && k === 2 ? gy - 1 : gy;
  const u = flat ? fx + (k === 1 ? s : 0) : fy + (k === 2 ? s : 0);
  const v = flat ? fy : fx;
  return { edge: Math.min(u, long - u, v, s - v), id: ((ox + n) % n) + ((oy + n) % n) * n + (flat ? 0 : 5000), along: u };
}

/** Fire bricks of the foundry, polished by carts and black with soot. */
export function firebrick(x: number, y: number): Texel {
  const { edge, id } = herringbone(x, y, 32);
  const own = hash(id, 2, 101);
  const soot = layered(x, y, 103);
  if (edge < 1.3) return { h: 0.15, tone: 0.42 };
  return { h: 0.7 + own * 0.2 - (edge < 2.6 ? 0.14 : 0), tone: 0.6 + own * 0.4 + soot * 0.3, mix: soot > 0.58 ? 0.55 : own * 0.2 };
}

/** Cooled slag: a crust in plates, with what still burns showing between them. */
export function slag(x: number, y: number): Texel {
  const c = cells(x, y, 32, 111, 0.9);
  const edge = clamp01((c.f2 - c.f1) / 5);
  const rough = layered(x, y, 113);
  const hot = noise(x, y, 32, 32, 115) * 0.6 + noise(x, y, 64, 64, 117) * 0.4 > 0.6;
  if (edge < 0.26) return { h: 0.1, tone: hot ? 1.5 : 0.5, mix: hot ? 1 : 0 };
  return { h: 0.45 + edge * 0.25 + rough * 0.4, tone: 0.55 + hash(c.id, 1, 116) * 0.25 + rough * 0.5 };
}

/** Squared old stone with moss in the joints. */
export function ashlar(x: number, y: number): Texel {
  const row = Math.floor(y / 32);
  const w = row % 2 ? 64 : SIZE / 5;
  const sx = (x + hash(row, 3, 121) * 40) % w;
  const sy = y % 32;
  const edge = Math.min(sx, w - sx, sy, 32 - sy);
  const own = hash(Math.floor(((x + hash(row, 3, 121) * 40) % SIZE) / w), row, 122);
  const damp = layered(x, y, 123);
  const moss = clamp01((damp - 0.5) * 5) * clamp01(1 - edge / 9);
  if (edge < 1.8) return { h: 0.1, tone: 0.5, mix: damp > 0.45 ? 0.9 : 0.2 };
  return { h: 0.65 + own * 0.2 + damp * 0.15 - (edge < 4 ? 0.14 : 0), tone: 0.6 + own * 0.32 + damp * 0.3, mix: moss };
}

/** Ice over dark glass: long cracks, and snow where the wind left it. */
export function frost(x: number, y: number): Texel {
  const c = cells(x, y, SIZE / 2, 131, 0.95);
  const fine = cells(x, y, 32, 137, 0.95);
  // Long faults of the ice; the small ones only show inside some plates.
  const fault = c.f2 - c.f1 + (noise(x, y, 16, 16, 138) - 0.5) * 9;
  const hair = fine.f2 - fine.f1 < 1.1 && hash(c.id, 3, 139) > 0.45 && noise(x, y, 32, 32, 132) > 0.52;
  const drift = noise(x, y + noise(x, y, 64, 64, 133) * 34, 128, 32, 134) * 0.7 + noise(x, y, 32, 8, 140) * 0.3;
  const snow = clamp01((drift - 0.5) * 3.4);
  const own = hash(c.id, 1, 136) * 0.16;
  const grain = layered(x, y, 135);
  if (fault < 2.6 && snow < 0.6) return { h: 0.2, tone: 0.42, mix: 0 };
  const lip = fault < 6 && snow < 0.6 ? 0.2 : 0;
  return { h: 0.45 + snow * 0.45 + grain * 0.1, tone: 0.66 + own + lip + grain * 0.2 + (hair ? 0.14 : 0), mix: snow * 0.62 + lip * 0.6 };
}

/** Six-sided panes of the citadel with a thin metal frame. */
export function pane(x: number, y: number): Texel {
  const w = 64;
  const h = SIZE / 4;
  let best = 999;
  let second = 999;
  let id = 0;
  for (let j = -1; j <= 4; j++) {
    for (let i = -1; i <= 4; i++) {
      const cx = (i + (Math.abs(j) % 2) * 0.5 + 0.5) * w;
      const cy = (j + 0.5) * h;
      const d = Math.hypot(x - cx, (y - cy) * 0.94);
      if (d < best) {
        second = best;
        best = d;
        id = ((i + 4) % 4) + ((j + 4) % 4) * 4;
      } else if (d < second) second = d;
    }
  }
  const edge = second - best;
  if (edge < 2.6) return { h: 0.9, tone: 0.72, mix: 0.4 };
  const streak = Math.abs(((x + y * 0.5 + hash(id, 1, 141) * 90) % 128) - 64) < 5 ? 0.24 : 0;
  return { h: 0.45, tone: 0.62 + hash(id, 2, 142) * 0.34 + streak + layered(x, y, 143) * 0.14, mix: streak };
}

/** Ploughed black earth in straight rows, with broken stalks. */
export function furrow(x: number, y: number): Texel {
  const wave = noise(x, y, 64, 64, 151) * 7;
  const ridge = 0.5 + 0.5 * Math.cos(((y + wave) / 32) * Math.PI * 2);
  const clod = layered(x, y, 153);
  const stalk = crumbs(x, y, 16, 154, 0.22) > 0;
  return { h: ridge * 0.65 + clod * 0.35 + (stalk ? 0.3 : 0), tone: (stalk ? 1.1 : 0.5) + ridge * 0.3 + clod * 0.42, mix: stalk ? 1 : 0 };
}

/** An old road: grit, patches and tar in the cracks. */
export function asphalt(x: number, y: number): Texel {
  const grit = noise(x, y, 2, 2, 161);
  const stone = crumbs(x, y, 8, 168, 0.12);
  const c = cells(x, y, 64, 163, 0.95);
  const crack = c.f2 - c.f1 < 1.6 && noise(x, y, 64, 64, 165) > 0.42;
  const patch = noise(x, y, 128, 64, 166);
  if (crack) return { h: 0.2, tone: 0.42 };
  return { h: 0.55 + grit * 0.25, tone: 0.66 + grit * 0.26 + patch * 0.26, mix: stone * 0.6 };
}

/** Wet ash with bits of what burnt. */
export function ash(x: number, y: number): Texel {
  const drift = noise(x, y, 64, 32, 171) * 0.6 + noise(x, y, 16, 16, 172) * 0.4;
  const bit = crumbs(x, y, 16, 173, 0.24) > 0;
  return { h: drift * 0.8 + (bit ? 0.4 : 0), tone: bit ? 0.35 : 0.62 + drift * 0.55, mix: clamp01((drift - 0.6) * 3) };
}

/** Waxed herringbone parquet. */
export function parquet(x: number, y: number): Texel {
  const { edge, id, along } = herringbone(x, y, 64);
  const own = hash(id, 1, 181);
  const grain = hash(id + Math.floor(along / 23), Math.floor(edge * 1.4), 183);
  if (edge < 0.9) return { h: 0.4, tone: 0.42 };
  return { h: 0.62 + own * 0.05, tone: 0.68 + own * 0.36 + grain * 0.14, mix: own * 0.7 };
}

/** Big slabs of veined marble, each laid with its veins another way. */
export function marble(x: number, y: number): Texel {
  const row = Math.floor(y / 64);
  const sx = (x + (row % 2) * 64) % 128;
  const sy = y % 64;
  const seam = Math.min(sx, 128 - sx, sy, 64 - sy);
  const id = Math.floor(((x + (row % 2) * 64) % SIZE) / 128) + row * 2;
  const lean = hash(id, 1, 193) > 0.5 ? 1 : -1;
  const drift = noise(x, y, 32, 32, 191) * 0.7 + noise(x, y, 8, 8, 192) * 0.3;
  const vein = Math.abs(Math.sin((sx * 0.6 + sy * lean) * 0.045 + hash(id, 2, 194) * 6 + drift * 2.6));
  if (seam < 1.2) return { h: 0.3, tone: 0.55, mix: 0.8 };
  return { h: 0.6, tone: 0.78 + drift * 0.2 + hash(id, 3, 195) * 0.12, mix: vein < 0.035 ? 0.6 : vein < 0.16 ? 0.22 : 0 };
}

/** Woven carpet: a border of lozenges over a dark field. */
export function carpet(x: number, y: number): Texel {
  const u = Math.abs((x % 64) - 32);
  const v = Math.abs((y % 64) - 32);
  const d = u + v;
  const line = Math.abs(d - 25) < 2 || Math.abs(d - 9) < 2 || d < 3;
  const weave = ((x >> 1) + (y >> 1)) & 1;
  return { h: 0.5 + weave * 0.1 + (line ? 0.1 : 0), tone: 0.74 + weave * 0.1 + noise(x, y, 64, 64, 201) * 0.24, mix: line ? 0.85 : 0 };
}

/** Riveted iron sheets of the foundry walls, streaked with rust. */
export function ironwall(x: number, y: number): Texel {
  const px = x % 64;
  const seam = Math.min(px, 64 - px, y % 128, 128 - (y % 128));
  const rivet = Math.hypot(Math.min(px, 64 - px) - 6, ((y + 8) % 16) - 8) < 2;
  const run = noise(x, y, 4, 64, 211) * 0.7 + noise(x, y, 16, 32, 212) * 0.3;
  if (seam < 1.4) return { h: 0.1, tone: 0.4 };
  return { h: 0.5 + (rivet ? 0.45 : 0), tone: 0.62 + run * 0.4 + (rivet ? 0.35 : 0), mix: clamp01((run - 0.52) * 3.4) };
}

/** Facets of glass or obsidian: long shards, each with its own light. */
export function shard(x: number, y: number): Texel {
  const c = cells(x, y * 0.5, 32, 221, 0.95, SIZE / 2);
  const own = hash(c.id, 1, 223);
  const edge = c.f2 - c.f1;
  if (edge < 1.1) return { h: 0.95, tone: 0.95, mix: 0.45 };
  return { h: own * 0.8 + c.f1 * 0.012, tone: 0.45 + own * 0.75, mix: own > 0.8 ? 0.45 : 0 };
}

/** The black corn seen from above: leaves in every direction. */
export function corn(x: number, y: number): Texel {
  let top = 0;
  let tone = 0.3;
  let ear = 0;
  for (let k = 0; k < 3; k++) {
    const c = cells((x + k * 37) % SIZE, (y + k * 61) % SIZE, 16, 231 + k * 5, 0.9);
    const turn = hash(c.id, k, 233) * Math.PI;
    const own = hash(c.id, k, 235);
    const blade = 1 - Math.abs(Math.sin(turn) * noise(x, y, 8, 8, 236 + k) * 9 + Math.cos(turn) * (c.f1 - 4)) / 6;
    if (blade > top) {
      top = blade;
      tone = 0.42 + own * 0.6 + k * 0.1;
      ear = own > 0.93 ? 1 : 0;
    }
  }
  return { h: top, tone: top < 0.12 ? 0.3 : tone, mix: ear };
}

/** Stalks of the corn seen from the front. */
export function stalks(x: number, y: number): Texel {
  const s = Math.floor(x / 8);
  const own = hash(s, 1, 241);
  const mid = 4 + Math.sin(y * 0.04 + own * 6) * 1.4;
  const d = Math.abs((x % 8) - mid);
  const leaf = noise(x, y, 8, 32, 243) > 0.66;
  if (leaf) return { h: 0.8, tone: 0.8 + own * 0.3 };
  return d < 1.7 ? { h: 0.9 - d * 0.2, tone: 0.7 + own * 0.4, mix: 0.25 } : { h: 0.1, tone: 0.24 };
}

/** Papered wall over a wooden wainscot; the pattern is a stem with leaves. */
export function wallpaper(x: number, y: number): Texel {
  const cy = y % 64;
  if (cy > 38) {
    const px = x % 32;
    const inner = px > 5 && px < 27 && cy > 43 && cy < 59;
    const groove = Math.abs(px - 5) < 1 || Math.abs(px - 27) < 1 || Math.abs(cy - 43) < 1 || Math.abs(cy - 59) < 1 || cy < 41;
    return { h: groove ? 0.2 : inner ? 0.7 : 0.5, tone: groove ? 0.5 : 0.7 + noise(x, y, 4, 32, 251) * 0.3, mix: 1 };
  }
  const u = (x % 32) - 16;
  const stem = Math.abs(u - Math.sin(cy * 0.196) * 5) < 1.2;
  const leaf = Math.hypot(Math.abs(u) - 8, (cy % 16) - 8) < 3.4;
  return { h: 0.5, tone: (stem || leaf ? 1.28 : 0.92) + layered(x, y, 253) * 0.12, mix: 0 };
}

/** Bed of a sea that left: ripples of sand, crusts of salt and broken shells. */
export function seabed(x: number, y: number): Texel {
  const bend = noise(x, y, 64, 64, 261) * 16 + noise(x, y, 32, 32, 262) * 7;
  const ripple = 0.5 + 0.5 * Math.cos(((y + bend) / 16) * Math.PI * 2);
  const salt = clamp01((noise(x, y, 64, 32, 263) * 0.7 + noise(x, y, 16, 16, 264) * 0.3 - 0.56) * 6);
  const chip = crumbs(x, y, 16, 265, 0.16);
  return { h: ripple * 0.55 * (1 - salt) + salt * 0.5 + chip * 0.4, tone: 0.62 + ripple * 0.2 + layered(x, y, 270) * 0.26 + chip * 0.3, mix: Math.max(salt * 0.65, chip * 0.8) };
}

/** Deck of a stranded ship: long narrow boards with tar between them. */
export function deck(x: number, y: number): Texel {
  const board = Math.floor(y / 8);
  const across = y % 8;
  const along = (x + Math.floor(hash(board, 0, 281) * SIZE)) % SIZE;
  const own = hash(board, along < 128 ? 1 : 2, 283);
  const grain = noise(x, y, 64, 2, 285) * 0.6 + noise(x, y, 16, 1, 286) * 0.4;
  if (across < 1.2 || along % 128 < 1.2) return { h: 0.1, tone: 0.4 };
  const peg = Math.hypot((along % 128) - 5, across - 4.5) < 1.2;
  return { h: 0.6 + own * 0.12, tone: (peg ? 0.45 : 0.68) + own * 0.3 + grain * 0.24, mix: clamp01((noise(x, y, 64, 32, 287) - 0.55) * 3) };
}
