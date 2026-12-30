/** Drawings of what the people of each route left (`src/data/roomTraces.ts`). Feet at y = 0, up is negative. */
import type { RoomTraceKind } from '../../../data/roomTraces';
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Pen } from '../figureKit';
import { BRASS, CANVAS, CANVAS_DARK, CLOTH, HOLE, IRON, IRON_DARK, OLIVE, PAPER, STONE_DARK, WOOD, WOOD_DARK, box, prop, sandbags, slab } from './propKit';

const CELL = { width: 180, height: 140, originX: 90, originY: 112 };
const trace = (id: RoomTraceKind, height: number, body: (pen: Pen) => void): Figure<unknown> => prop<unknown>(`trace_${id}`, height, [], body, CELL);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.8);
const WATER = material(PROP_HEX.glass, null, 0.6);
const LEATHER = material(PROP_HEX.leather, 'cloth', 0.9);

function littleShoe(pen: Pen, x: number, y: number, size: number): void {
  pen.soft(LEATHER, [x - 7 * size, y - 7 * size, x - size, y - 7 * size, x + 2 * size, y - 3 * size, x + 9 * size, y - 2 * size, x + 9 * size, y + 2, x - 7 * size, y + 2]);
  pen.oval(HOLE, x - 4 * size, y - 6.6 * size, 3 * size, 1.4 * size);
}

function chair(pen: Pen, x: number, side: 1 | -1): void {
  for (const dx of [-11, 9]) slab(pen, WOOD_DARK, x + dx, 2, 4, 24, 0.6);
  slab(pen, WOOD, x - 14, -20, 28, 6, 1);
  const back = x + (side < 0 ? -14 : 10);
  slab(pen, WOOD_DARK, back, -20, 4, 34, 0.6);
  for (const y of [-48, -37]) pen.line(PROP_HEX.wood, 3, [back + 2, y, back + 2 - side * 9, y + 3]);
}

export const ROOM_TRACES: Readonly<Record<RoomTraceKind, Figure<unknown>>> = {
  // A grave with no time for a grave: his rifle in the bags, his helmet on it, his boots in front.
  helmet_rifle: trace('helmet_rifle', 78, (pen) => {
    sandbags(pen, -34, 0, 4);
    sandbags(pen, -25, -11, 3);
    pen.limb(WOOD, [2, -18, 0, -40], 6, 5);
    pen.limb(IRON_DARK, [0, -38, -1, -66], 4, 3);
    pen.soft(OLIVE, [-15, -60, -13, -70, -4, -77, 7, -76, 14, -68, 15, -60, 0, -57]);
    pen.line(PROP_HEX.canvasDark, 2.2, [-14, -62, 14, -62]);
    pen.wire(PROP_HEX.rim, 1.4, [3, -42, 11, -34, 8, -26]);
    pen.oval(BRASS, 8, -24, 3.6, 2.6);
    for (const x of [-10, 6]) littleShoe(pen, x, 13, 1.1);
  }),
  // An open crate, the belts out of it, and the tally of whoever counted what was left.
  ammo_nest: trace('ammo_nest', 40, (pen) => {
    box(pen, OLIVE, -46, 0, 46, 20, 11);
    pen.shape(HOLE, [-41, -29, -5, -29, -2, -22, -44, -22]);
    for (let i = 0; i < 7; i++) slab(pen, BRASS, -39 + i * 5, -21, 3, 8, 1);
    pen.at(26, -8, 0.5, () => slab(pen, OLIVE, -20, 4, 40, 9, 1));
    for (let i = 0; i < 13; i++) pen.at(4 + i * 5.4, 9 + Math.sin(i * 0.8) * 5, 0.2 + Math.cos(i * 0.8) * 0.5, () => slab(pen, BRASS, -1.6, 5, 3.4, 10, 1));
    slab(pen, PAPER, -40, -3, 19, 12, 0.4);
    for (let i = 0; i < 4; i++) pen.line(PROP_HEX.ironDark, 1.2, [-37 + i * 3.4, -12, -37 + i * 3.4, -6]);
    pen.line(PROP_HEX.ironDark, 1.2, [-39, -7, -24, -12]);
  }),
  // The handset is off. The cable is cut a step further on.
  field_radio: trace('field_radio', 72, (pen) => {
    box(pen, WOOD_DARK, -30, 0, 58, 16, 10);
    box(pen, OLIVE, -22, -18, 40, 25, 8);
    pen.oval(IRON, -10, -30, 7, 7);
    pen.oval(HOLE, -10, -30, 4.6, 4.6);
    for (const x of [3, 11]) pen.oval(BRASS, x, -35, 2.6, 2.6);
    pen.line(PROP_HEX.rim, 1.4, [0, -26, 14, -26]);
    pen.wire(PROP_HEX.iron, 2, [14, -48, 18, -60, 17, -72]);
    pen.wire(PROP_HEX.ironDark, 2, [18, -34, 31, -28, 35, -8, 44, 6]);
    pen.at(45, 8, 0.4, () => { pen.limb(IRON_DARK, [-10, 0, 10, 0], 5, 5); pen.oval(IRON_DARK, -11, 1, 5, 4); pen.oval(IRON_DARK, 11, 1, 5, 4); });
    pen.wire(PROP_HEX.ironDark, 2, [-28, -6, -44, 4, -58, 2, -70, 11]);
    pen.line(PROP_HEX.shell, 1.4, [-70, 11, -75, 8]);
  }),
  // Two blankets for a family of four, and what was under the pillow.
  bedding: trace('bedding', 26, (pen) => {
    pen.soft(CANVAS_DARK, [-66, -10, -6, -16, 4, 8, -58, 15]);
    pen.soft(CLOTH, [-44, -12, -8, -15, 2, 6, -38, 12]);
    pen.soft(LINEN, [-66, -12, -47, -14, -43, 2, -61, 6]);
    pen.soft(CANVAS, [10, -14, 60, -10, 66, 11, 14, 13]);
    pen.soft(LINEN, [47, -14, 66, -10, 65, 3, 49, 2]);
    for (const [x, y] of [[-28, -5], [-15, 1], [26, -3], [38, 4]] as const) pen.line(FIGURE_HEX.ink, 1.2, [x - 8, y, x + 1, y + 3, x + 9, y + 1], 0.45);
    slab(pen, PAPER, -78, 3, 11, 8, 0.4);
    pen.oval(IRON, 6, 15, 7, 4);
    pen.oval(HOLE, 6, 14, 5, 2.4);
  }),
  // It never got to dry.
  washing: trace('washing', 84, (pen) => {
    for (const x of [-64, 62]) { pen.limb(WOOD_DARK, [x, 3, x + 1, -80], 5, 4); pen.oval(STONE_DARK, x, 3, 9, 4); }
    pen.wire(PROP_HEX.linen, 1.6, [-63, -78, -30, -71, 4, -69, 36, -72, 62, -78]);
    pen.soft(LINEN, [-50, -74, -20, -70, -19, -34, -28, -31, -38, -34, -49, -32]);
    pen.soft(CLOTH, [-9, -70, -14, -58, -8, -56, -8, -38, 14, -38, 14, -56, 20, -58, 15, -70, 3, -66]);
    pen.soft(CANVAS, [30, -72, 41, -73, 42, -50, 36, -49, 35, -60, 31, -49, 26, -50]);
    pen.soft(CANVAS_DARK, [47, -74, 55, -75, 56, -61, 47, -60]);
    pen.oval(IRON, -4, 4, 20, 7);
    pen.oval(WATER, -4, 2, 16, 4.6);
    pen.line(PROP_HEX.linen, 1.2, [-13, 1, -5, 0, 2, 1], 0.8);
  }),
  // From the biggest to the smallest, by the door that never opened again.
  little_shoes: trace('little_shoes', 26, (pen) => {
    slab(pen, WOOD_DARK, -56, 5, 104, 5, 0.6);
    [1.5, 1.35, 1.1, 0.85, 0.66].forEach((size, i) => { const x = -43 + i * 20; littleShoe(pen, x, -1, size); littleShoe(pen, x + 5, 4, size); });
    pen.at(66, 4, -0.3, () => { slab(pen, CLOTH, -7, 5, 13, 14, 4); pen.oval(LINEN, 0, -14, 6, 6); for (const x of [-2, 2]) pen.dot(PROP_HEX.ironDark, x, -14, 1); });
  }),
  // The same name until the chalk ran out.
  name_wall: trace('name_wall', 78, (pen) => {
    pen.shape(STONE_DARK, [-48, 4, -45, -60, -30, -72, 8, -76, 34, -66, 44, -48, 48, 4], { round: 3 });
    for (let row = 0; row < 7; row++) {
      const y = -60 + row * 9;
      const end = [22, 32, 36, 38, 38, 20, -14][row];
      const pts: number[] = [];
      for (let x = -36; x <= end; x += 4) pts.push(x, y + ((x + row * 3) % 3) * 1.6 - 1.6);
      pen.line(PROP_HEX.paper, 1.5, pts, 0.9 - row * 0.07);
    }
    for (const [x, y] of [[-2, 9], [10, 12], [22, 8]] as const) pen.dot(PROP_HEX.paper, x, y, 3, 1.8);
  }),
  // One for whoever listens and one for whoever does not come.
  two_chairs: trace('two_chairs', 54, (pen) => {
    chair(pen, -34, -1);
    chair(pen, 34, 1);
    pen.oval(IRON, 0, 2, 9, 4);
    pen.soft(PAPER, [-5, 0, 5, 0, 4, -9, -4, -9]);
    pen.dot(PROP_HEX.ironDark, 0, -10, 1.4);
    pen.soft(CLOTH, [22, -26, 46, -27, 49, -12, 40, -5, 30, -13, 20, -14]);
  }),
  // Lit from the outside in. The middle one is whole.
  spent_candles: trace('spent_candles', 26, (pen) => {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const [x, y, h] = [Math.cos(a) * 52, Math.sin(a) * 15, 4 + ((i * 5) % 7)];
      pen.oval(LINEN, x, y + 1, 6, 2.6);
      pen.soft(PAPER, [x - 3.4, y, x + 3.4, y, x + 2.8, y - h, x - 2.8, y - h]);
      pen.dot(PROP_HEX.ironDark, x, y - h - 1, 1.2);
    }
    pen.oval(LINEN, 0, 1, 8, 3);
    pen.soft(PAPER, [-4, 0, 4, 0, 3.6, -23, -3.6, -23]);
    pen.line(PROP_HEX.ironDark, 1.3, [0, -23, 1, -27]);
  }),
};
