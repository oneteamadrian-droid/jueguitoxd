/** The machine of each room: what is pulled, what hangs and what is left when it is over. Feet at y = 0. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { BRASS, CANVAS_DARK, COPPER, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, RUST, STONE_DARK, WOOD, WOOD_DARK, box, prop, slab, type PropLook } from './propKit';

const CELL = { width: 150, height: 150, originX: 75, originY: 128 };

/** Winch with its brake: a drum of cable on two plates, and the lever that lets it run. */
export const LOAD_BRAKE = prop<PropLook>('load_brake', 74, [PROP_GLOW_HEX.flame], (pen, _m, { used }) => {
  box(pen, STONE_DARK, -36, 4, 72, 8, 8);
  pen.wire(PROP_HEX.ironDark, 1.8, [4, -36, 10, -76, 12, -124]);
  for (const x of [-26, 18]) pen.shape(IRON, [x, -4, x + 1, -44, x + 9, -44, x + 11, -4], { round: 2 });
  slab(pen, RUST, -18, -15, 37, 26, 4);
  for (let i = 0; i < (used ? 2 : 6); i++) pen.line(PROP_HEX.sand, 2.6, [-15 + i * 6, -40, -15 + i * 6, -16], 0.85);
  pen.oval(IRON_DARK, 24, -28, 12, 12);
  for (let i = 0; i < 6; i++) pen.line(PROP_HEX.iron, 2, [24, -28, 24 + Math.cos(i * 1.047) * 11, -28 + Math.sin(i * 1.047) * 11]);
  const a = used ? 0.9 : -0.5;
  pen.limb(IRON, [-28, -30, -28 + Math.sin(a) * 30, -30 - Math.cos(a) * 34], 5, 4);
  pen.dot(PROP_HEX.yellow, -28 + Math.sin(a) * 31, -31 - Math.cos(a) * 35, 4.6);
  if (!used) pen.dot(PROP_GLOW_HEX.flame, 4, -49, 2.2);
}, CELL);

/** What hangs over the room: two sleepers, a shell case and an engine block under one tarp. */
export const HANGING_LOAD = prop<unknown>('hanging_load', 96, [], (pen) => {
  pen.wire(PROP_HEX.ironDark, 2, [0, -66, 0, -128]);
  slab(pen, IRON, -7, -58, 14, 15, 3);
  for (const x of [-46, -17, 17, 46]) pen.wire(PROP_HEX.sand, 1.6, [0, -60, x, -34]);
  box(pen, WOOD_DARK, -54, 0, 108, 13, 9);
  box(pen, IRON, -42, -14, 46, 20, 6);
  pen.rivets(FIGURE_HEX.noiseBone, [-38, -18, 0, -18, -38, -30, 0, -30], 1);
  box(pen, WOOD, 8, -14, 38, 16, 6);
  pen.soft(CANVAS_DARK, [-46, -40, -10, -46, 26, -40, 34, -26, 6, -30, -24, -25, -48, -29]);
  for (const x of [-32, 28]) pen.line(PROP_HEX.straw, 2, [x, -40, x + 2, -1], 0.9);
}, { width: 130, height: 150, originX: 65, originY: 138 });

/** Where it landed: two cells of the floor, waist high and a bit more. Origin at the middle of its lower edge. */
export const FALLEN_LOAD = prop<unknown>('fallen_load', 74, [], (pen) => {
  pen.flat(INK, [-66, 6, -58, -6, 60, -8, 68, 5, 40, 11, -44, 12], 0.5);
  pen.at(-22, 2, -0.09, () => {
    box(pen, IRON, -40, 0, 70, 38, 11);
    pen.rivets(FIGURE_HEX.noiseBone, [-35, -6, 25, -6, -35, -32, 25, -32], 1.2);
    for (const x of [-26, -10, 6]) slab(pen, IRON_DARK, x, -8, 10, 20, 1);
  });
  pen.at(34, 4, 0.13, () => {
    box(pen, WOOD, -26, 0, 52, 32, 10);
    for (const y of [-11, -21]) pen.line(INK, 1, [-25, y, 25, y], 0.7);
    pen.shape(HOLE, [-6, -24, 12, -20, 9, -8, -3, -6], { round: 1, edge: false });
  });
  pen.at(-6, -42, 0.34, () => box(pen, WOOD_DARK, -52, 0, 96, 12, 7));
  pen.soft(CANVAS_DARK, [-60, -46, -24, -60, 8, -52, 2, -34, -30, -28, -58, -22]);
  pen.wire(PROP_HEX.ironDark, 2.2, [4, -56, 24, -66, 40, -48, 56, -30, 62, 2, 74, 8]);
  for (const [x, y, r] of [[-68, 8, 5], [66, 9, 6], [50, 13, 3.4], [-50, 15, 4]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.6);
}, { width: 170, height: 110, originX: 85, originY: 88 });

export interface SearchlightLook {
  readonly lit: boolean;
  /** Eighth of a turn it looks to, from the east and clockwise. */
  readonly dir: number;
}

/** Army searchlight on its cart: a drum with a glass front that turns on a fork. */
export const SEARCHLIGHT = prop<SearchlightLook>('searchlight', 84, [PROP_GLOW_HEX.flameCore], (pen, _m, { lit, dir }) => {
  for (const s of [-1, 1]) pen.limb(IRON_DARK, [s * 4, -26, s * 26, 4], 5, 4);
  pen.limb(IRON_DARK, [0, -26, 2, 8], 5, 4);
  slab(pen, IRON, -8, -22, 16, 14, 2);
  pen.wire(PROP_HEX.ironDark, 2.6, [6, -10, 20, 2, 34, 6, 44, 4]);
  pen.shape(OLIVE, [-26, -34, 26, -34, 23, -28, -23, -28], { round: 2 });
  for (const s of [-1, 1]) pen.limb(OLIVE, [s * 24, -32, s * 25, -58], 5, 5);
  const a = (dir * Math.PI) / 4;
  const [dx, dy] = [Math.cos(a), Math.sin(a) * 0.62];
  const back = dy < -0.1;
  const glass = (): void => {
    pen.oval(BRASS, dx * 13, -57 + dy * 13, 8 + 13 * Math.abs(dy) * 1.5 + 2, 20);
    pen.dot(lit ? PROP_GLOW_HEX.flameCore : PROP_HEX.ironDark, dx * 14, -57 + dy * 14, 5.4 + 13 * Math.abs(dy) * 1.5 + 2, 16.6);
    if (!lit) pen.line(PROP_HEX.paper, 1.4, [dx * 14 - 3, -66 + dy * 14, dx * 14 + 2, -52 + dy * 14], 0.5);
  };
  if (back) glass();
  pen.oval(IRON, -dx * 4, -57 - dy * 4, 20, 20);
  pen.oval(IRON_DARK, -dx * 11, -57 - dy * 11, 13, 14);
  pen.rivets(FIGURE_HEX.noiseBone, [-10, -72, 10, -72, -14, -46, 14, -46], 1.1);
  if (!back) glass();
}, CELL);

/** Wheel of the sluice on its column, beside the painted height the water once reached. */
export const SLUICE_WHEEL = prop<PropLook>('sluice_wheel', 82, [PROP_GLOW_HEX.flame], (pen, _m, { used }) => {
  slab(pen, IRON_DARK, 24, 2, 9, 78, 1);
  for (let i = 0; i < 5; i++) slab(pen, i % 2 ? RUST : PAPER, 24, -6 - i * 14, 9, 9, 0.4);
  box(pen, STONE_DARK, -26, 4, 46, 12, 8);
  slab(pen, IRON, -10, -12, 14, 38, 2);
  pen.limb(COPPER, [-40, -6, -24, -10, -12, -18], 9, 9);
  pen.oval(RUST, -3, -56, 25, 23);
  pen.oval(HOLE, -3, -56, 19, 17);
  const turn = used ? 0.55 : 0;
  for (let i = 0; i < 5; i++) pen.line(PROP_HEX.drum, 4, [-3, -56, -3 + Math.cos(i * 1.257 + turn) * 22, -56 + Math.sin(i * 1.257 + turn) * 20]);
  pen.oval(BRASS, -3, -56, 5, 5);
  if (!used) pen.dot(PROP_GLOW_HEX.flame, 14, -20, 2.2);
}, CELL);

/** Bell of the shift on its post, with the rope worn by everyone who came in to work. */
export const SHIFT_BELL = prop<PropLook>('shift_bell', 96, [], (pen, m, { used }) => {
  slab(pen, WOOD_DARK, -18, 4, 9, 96, 1);
  pen.oval(STONE_DARK, -14, 4, 17, 7);
  pen.limb(WOOD, [-14, -88, 24, -88], 6, 5);
  pen.limb(WOOD, [-13, -62, 6, -86], 4, 4);
  pen.at(17, -84, used ? m.breath * 0.34 : 0, () => {
    pen.shape(BRASS, [-6, 0, 6, 0, 10, 14, 17, 26, -17, 26, -10, 14], { round: 3 });
    pen.line(INK, 1.2, [-11, 18, 11, 18], 0.6);
    pen.oval(IRON_DARK, 0, 28, 4, 4);
  });
  pen.wire(PROP_HEX.straw, 2.4, [17, -54, 14, -34, 18, -16]);
  pen.dot(PROP_HEX.straw, 18, -14, 3, 4);
  slab(pen, PAPER, -25, -40, 22, 16, 0.6);
  for (const y of [-51, -47, -43]) pen.line(INK, 1, [-22, y, -8, y], 0.6);
}, CELL);

/** Two bottles strapped to a barrow and a tap somebody left with the hose cut. */
export const GAS_TAP = prop<PropLook>('gas_tap', 76, [PROP_GLOW_HEX.flame], (pen, _m, { used }) => {
  for (const [x, m] of [[-22, RUST], [2, OLIVE]] as const) {
    slab(pen, m, x, 0, 20, 56, 8);
    slab(pen, IRON_DARK, x + 7, -54, 6, 10, 1);
    pen.line(PROP_HEX.yellow, 5, [x + 1, -42, x + 19, -42], 0.9);
  }
  slab(pen, IRON, -26, -22, 52, 4, 0.5);
  pen.oval(BRASS, 12, -68, used ? 10 : 6, used ? 4 : 8);
  pen.oval(IRON, 34, -52, 7, 7);
  pen.oval(PAPER, 34, -52, 4.8, 4.8, 0.7);
  pen.line(PROP_HEX.drum, 1.2, [34, -52, used ? 31 : 37, -55]);
  pen.wire(PROP_HEX.ironDark, 4, [14, -58, 30, -44, 36, -20, 30, 2, 46, 8, 58, 5]);
  for (const x of [-16, 14]) pen.oval(IRON_DARK, x, 3, 6, 6);
}, CELL);
