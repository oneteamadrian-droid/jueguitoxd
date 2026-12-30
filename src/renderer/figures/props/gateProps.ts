/**
 * Doors between rooms of the connected maps, one drawing per side of the room. Shut they are a steel gate with a red
 * lamp; open they are a dark passage with a green one.
 */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Pen } from '../figureKit';
import { HOLE, INK, IRON, IRON_DARK, STONE_DARK, box, prop, slab } from './propKit';

export type GateSide = 'n' | 's' | 'w' | 'e';

export interface GateLook {
  readonly side: GateSide;
  readonly shut: boolean;
}

function stripes(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.flat(PROP_HEX.yellow, [x, y - h, x + w, y - h, x + w, y, x, y], 0.9);
  for (let i = 0; i * 12 < w; i++) {
    const a = x + i * 12;
    pen.flat(INK, [a, y, Math.min(x + w, a + 6), y, Math.min(x + w, a + 6 + h * 0.6), y - h, Math.min(x + w, a + h * 0.6), y - h], 0.9);
  }
}

function lamp(pen: Pen, x: number, y: number, shut: boolean): void {
  slab(pen, IRON_DARK, x - 5, y + 4, 10, 9, 2);
  pen.dot(shut ? PROP_GLOW_HEX.shut : PROP_GLOW_HEX.ready, x, y, 3, 2.6);
}

/** In the wall at the top of the room, seen from the front. Origin at the middle of its foot. */
function paintNorth(pen: Pen, shut: boolean): void {
  slab(pen, STONE_DARK, -70, 0, 140, 66, 2);
  pen.shape(HOLE, [-56, -54, 56, -54, 56, 0, -56, 0], { round: 1, edge: false });
  if (shut) {
    for (const x of [-56, 0]) {
      slab(pen, IRON, x, 0, 56, 54, 1);
      slab(pen, IRON_DARK, x + 7, -30, 42, 18, 1);
      stripes(pen, x + 1, -3, 54, 7);
      pen.rivets(FIGURE_HEX.noiseBone, [x + 4, -50, x + 52, -50, x + 4, -14, x + 52, -14], 1);
    }
    pen.oval(IRON_DARK, 0, -22, 9, 9);
    pen.line(FIGURE_HEX.noiseBone, 2, [-7, -22, 7, -22]);
    pen.line(FIGURE_HEX.noiseBone, 2, [0, -29, 0, -15]);
  } else {
    // Steps that go down into the dark, and the two leaves folded inside.
    for (let i = 0; i < 4; i++) pen.flat(PROP_HEX.stone, [-46 + i * 5, -4 - i * 9, 46 - i * 5, -4 - i * 9, 44 - i * 5, -9 - i * 9, -44 + i * 5, -9 - i * 9], 0.5 - i * 0.11);
    slab(pen, IRON, -56, 0, 9, 54, 0.8);
    slab(pen, IRON, 47, 0, 9, 54, 0.8);
  }
  slab(pen, IRON_DARK, -62, 0, 7, 58, 0.8);
  slab(pen, IRON_DARK, 55, 0, 7, 58, 0.8);
  slab(pen, IRON_DARK, -62, -53, 124, 7, 0.8);
  lamp(pen, 0, -62, shut);
}

/** In the wall at the bottom of the room, seen from above and behind. Origin at the middle of the threshold. */
function paintSouth(pen: Pen, shut: boolean): void {
  if (shut) {
    box(pen, IRON, -58, 0, 116, 25, 9);
    for (let x = -46; x < 56; x += 13) pen.line(INK, 1.2, [x, -24, x, -2], 0.7);
    stripes(pen, -57, -9, 114, 7);
  } else {
    pen.flat(FIGURE_HEX.hollow, [-56, -7, 56, -7, 56, 0, -56, 0], 0.85);
  }
  for (const x of [-72, 56]) {
    box(pen, STONE_DARK, x, 4, 16, 40, 10);
    lamp(pen, x + 8, -45, shut);
  }
}

/** In a side wall, seen from above: `out` is the way out, -1 to the left. Origin at the wall, at its lower end. */
function paintSide(pen: Pen, shut: boolean, out: 1 | -1): void {
  const at = (from: number, to: number): [number, number] => (out < 0 ? [-to, to - from] : [from, to - from]);
  const [hx, hw] = at(-2, 50);
  pen.shape(HOLE, [hx, -124, hx + hw, -124, hx + hw, -6, hx, -6], { round: 1, edge: false });
  if (shut) {
    const [x, w] = at(-8, 12);
    box(pen, IRON, x, -4, w, 26, 98);
    for (let y = -114; y < -34; y += 14) pen.line(INK, 1.2, [x + 2, y, x + w - 2, y], 0.7);
    stripes(pen, x + 1, -6, w - 2, 7);
  }
  const [px, pw] = at(-10, 14);
  box(pen, STONE_DARK, px, -112, pw, 26, 12);
  box(pen, STONE_DARK, px, 10, pw, 30, 12);
  lamp(pen, px + pw / 2, -27, shut);
}

export const GATE = prop<GateLook>('gate', 70, [PROP_GLOW_HEX.ready, PROP_GLOW_HEX.shut], (pen, _m, { side, shut }) => {
  if (side === 'n') paintNorth(pen, shut);
  else if (side === 's') paintSouth(pen, shut);
  else paintSide(pen, shut, side === 'w' ? -1 : 1);
}, { width: 180, height: 200, originX: 90, originY: 168 });
