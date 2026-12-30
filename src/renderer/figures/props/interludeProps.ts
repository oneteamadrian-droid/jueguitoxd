/** What only stands in the places between acts: the stone, the shirts, the sluices, the pyre and the machine of the well. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import {
  box, BRASS, BRICK, CANVAS, CANVAS_DARK, CLOTH, COPPER, FLAME_GLOW, flame, HOLE, INK, IRON, IRON_DARK, lantern, lighter, PAPER, prop, RUST, slab, STONE, STONE_DARK, WOOD, WOOD_DARK,
} from './propKit';

/** Four metres of stone for four hundred names. */
export const NAMELESS_STONE = prop<{ readonly named: boolean }>('nameless_stone', 176, [], (pen, _m, { named }) => {
  box(pen, STONE_DARK, -52, 6, 104, 12, 10);
  box(pen, STONE_DARK, -42, -14, 84, 8, 6);
  pen.shape(STONE, [-34, -20, -31, -168, -22, -176, 24, -174, 32, -165, 35, -20], { round: 2 });
  pen.shape(STONE_DARK, [24, -174, 32, -165, 35, -20, 27, -20, 24, -160], { round: 0.6, edge: false });
  // Ruled for the names from top to bottom, and nothing on the lines.
  for (let y = -152; y < -40; y += 7) pen.line(PROP_HEX.stoneDark, 0.8, [-25, y, 19, y], 0.75);
  slab(pen, BRASS, -24, -154, 42, 11, 1);
  for (const x of [-20, -10, 2, 10]) pen.line(INK, 1, [x, -160, x + 6, -160], 0.8);
  pen.line(PROP_HEX.moss, 3, [-33, -24, -30, -52, -32, -70], 0.6);
  pen.line(FIGURE_HEX.ink, 1.1, [6, -174, 2, -150, 9, -128, 5, -104], 0.6);
  // The knife, very low.
  for (let i = 0; i < 4; i++) pen.line(PROP_HEX.linen, 0.9, [-22 + i * 9, -28 - (i % 2) * 3, -16 + i * 9, -29], 0.65);
  if (!named) return;
  for (let i = 0; i < 11; i++) pen.line(PROP_HEX.linen, 1.7, [i % 2 ? 0 : -24, -139 + Math.floor(i / 2) * 7, (i % 2 ? 0 : -24) + 13 + ((i * 5) % 6), -139 + Math.floor(i / 2) * 7], 0.95);
}, { width: 130, height: 200, originX: 65, originY: 184 });

/** Eleven shirts on a wire, soaked to the elbow. */
export const SHIRT_LINE = prop<{ readonly used: boolean }>('shirt_line', 84, [], (pen, _m, { used }) => {
  for (const x of [-112, 108]) slab(pen, WOOD_DARK, x, 2, 5, 84, 1);
  pen.wire(PROP_HEX.iron, 1.4, [-110, -78, -40, -70, 40, -70, 110, -78]);
  for (let i = 0; i < 11; i++) {
    const x = -96 + i * 18.6;
    const small = i === 10 ? 0.72 : 1;
    const top = -72 + Math.abs(i - 5) * -0.9;
    const m = i % 3 === 0 ? CANVAS_DARK : i % 3 === 1 ? CANVAS : lighter(CANVAS_DARK, 0.12);
    pen.limb(m, [x - 6 * small, top + 3, x - 9 * small, top + 17 * small, x - 7 * small, top + 30 * small], 4 * small, 3 * small);
    pen.limb(m, [x + 6 * small, top + 3, x + 8 * small, top + 18 * small, x + 9 * small, top + 31 * small], 4 * small, 3 * small);
    pen.shape(m, [x - 7 * small, top, x + 7 * small, top, x + 7.5 * small, top + 42 * small, x - 7 * small, top + 40 * small], { round: 1.4 });
    pen.line(INK, 0.8, [x, top + 3, x, top + 36 * small], 0.5);
    pen.dot(FIGURE_HEX.bloodOld, x + ((i * 7) % 5) - 2, top + (14 + ((i * 11) % 14)) * small, 3 * small, 4 * small, 0.65);
    if (!used) pen.flat(PROP_HEX.linen, [x - 2, top + 1, x + 2, top + 1, x + 2, top + 4, x - 2, top + 4]);
  }
}, { width: 250, height: 110, originX: 125, originY: 92 });

export interface SluiceLook {
  readonly shut: boolean;
  /** Struck from the other side. */
  readonly dents: number;
}

const SLUICE_CELL = { width: 110, height: 330, originX: 55, originY: 306 } as const;

/** Sheet of steel that closes an opening three cells tall, seen along its edge. Feet at the south end of the opening. */
export const SLUICE = prop<SluiceLook>('sluice', 260, [], (pen, _m, { shut, dents }) => {
  if (shut) {
    pen.shape(lighter(IRON_DARK), [-15, -244, 15, -244, 15, -52, -15, -52], { round: 1 });
    slab(pen, IRON, -17, 0, 34, 52, 1);
    for (let y = -236; y < -60; y += 24) pen.line(INK, 1.3, [-14, y, 14, y], 0.7);
    pen.rivets(FIGURE_HEX.noiseBone, [-12, -46, 12, -46, -12, -6, 12, -6], 1.4);
    pen.line(PROP_HEX.drum, 3, [-15, -26, 15, -26], 0.7);
    for (let i = 0; i < dents; i++) pen.oval(IRON_DARK, -11, -84 - i * 52, 6, 10);
    pen.dot(FIGURE_HEX.bloodOld, -10, -112, 4, 7, 0.7);
  }
  // Frame: a post at each end and the beam the sheet hangs from.
  for (const y of [0, -192]) {
    slab(pen, STONE_DARK, -24, y + 4, 48, 60, 1.4);
    slab(pen, IRON_DARK, -19, y - 54, 38, 12, 1);
    pen.rivets(FIGURE_HEX.noiseBone, [-14, y - 60, 14, y - 60], 1.3);
  }
}, SLUICE_CELL);

/** Hand winch of a sluice: drum, chain and crank. */
export const WINCH = prop<{ readonly used: boolean }>('winch', 60, [PROP_GLOW_HEX.flame], (pen, _m, { used }) => {
  box(pen, IRON_DARK, -26, 3, 52, 7, 9);
  for (const x of [-22, 16]) pen.shape(IRON, [x, -8, x + 6, -8, x + 5, -44, x + 1, -44], { round: 1 });
  slab(pen, RUST, -17, -24, 34, 17, 4);
  for (let x = -14; x < 16; x += 4) pen.line(INK, 1, [x, -40, x + 1, -25], 0.65);
  const a = used ? 1.9 : -0.7;
  pen.limb(IRON, [21, -33, 21 + Math.cos(a) * 17, -33 + Math.sin(a) * 17], 4, 3.4);
  pen.limb(CLOTH, [21 + Math.cos(a) * 17, -33 + Math.sin(a) * 17, 27 + Math.cos(a) * 17, -34 + Math.sin(a) * 17], 5, 5);
  pen.oval(BRASS, 21, -33, 4, 4);
  if (!used) lantern(pen, -34, 4, true, 0.8);
}, { width: 100, height: 90, originX: 50, originY: 72 });

export type PyreState = 'cold' | 'embers' | 'burning';

/** Doors, chairs and somebody. The town agreed to it by clapping. */
export const PYRE = prop<{ readonly state: PyreState; readonly covered: boolean }>('pyre', 104, FLAME_GLOW, (pen, m, { state, covered }) => {
  pen.dot(INK, 0, 0, 66, 17, 0.7);
  for (let i = 0; i < 9; i++) slab(pen, i % 2 ? BRICK : STONE_DARK, -60 + i * 13.4, 8 + Math.sin(i * 0.36) * 6, 12, 8, 1.4);
  const burnt = state !== 'cold';
  const w = burnt ? HOLE : WOOD_DARK;
  pen.limb(w, [-46, -2, 26, -34], 9, 7);
  pen.limb(w, [46, -1, -22, -38], 9, 7);
  pen.limb(burnt ? WOOD_DARK : WOOD, [-26, 2, 6, -46], 7, 6);
  // A chair and a door on their side.
  pen.shape(w, [14, -4, 40, -10, 45, -42, 20, -38], { round: 1 });
  for (const y of [-16, -28]) pen.line(INK, 1.2, [18, y, 41, y - 5], 0.7);
  pen.limb(w, [-38, -6, -34, -38], 4, 3.4);
  pen.limb(w, [-40, -34, -20, -39], 4, 3.4);
  slab(pen, IRON_DARK, -4, 0, 7, 92, 1);
  if (burnt && !covered) {
    // Tied to the post, head down, already part of the wood.
    pen.limb(HOLE, [0, -34, -7, -20, -5, -6], 7, 5);
    pen.limb(HOLE, [1, -34, 8, -19, 6, -5], 7, 5);
    pen.shape(HOLE, [-9, -66, 8, -67, 7, -34, -7, -33], { round: 3 });
    pen.limb(HOLE, [-8, -63, -17, -52, -3, -45], 5, 3.6);
    pen.limb(HOLE, [8, -63, 16, -51, 3, -46], 5, 3.6);
    pen.oval(HOLE, 4, -74, 7, 8);
    pen.line(FIGURE_HEX.noiseBone, 1.2, [-5, -58, 5, -57], 0.6);
    pen.line(FIGURE_HEX.noiseBone, 1.2, [-5, -52, 5, -51], 0.6);
  } else if (burnt) pen.shape(CANVAS_DARK, [-13, -72, 11, -73, 15, -18, -15, -16], { round: 5 });
  if (state === 'embers') for (let i = 0; i < 9; i++) pen.dot(PROP_GLOW_HEX.flame, -36 + ((i * 29) % 74), -4 - ((i * 13) % 14), 2.2, 1.3, 0.9);
  if (state !== 'burning') return;
  for (const [x, y, s] of [[-32, -6, 30], [30, -8, 34], [-14, -10, 44], [14, -12, 48], [0, -2, 36]] as const) flame(pen, x, y, s, m);
}, { width: 160, height: 150, originX: 80, originY: 122 });

/** The machine that listens: a wall of sockets, all of them full but one the size of a hand. */
export const LISTENER = prop<{ readonly filled: boolean }>('listener', 206, [PROP_GLOW_HEX.flame], (pen, _m, { filled }) => {
  box(pen, STONE_DARK, -118, 8, 236, 14, 12);
  pen.shape(IRON_DARK, [-108, -14, -100, -176, -70, -202, 70, -202, 100, -176, 108, -14], { round: 3 });
  pen.shape(HOLE, [-92, -24, -86, -168, -62, -188, 62, -188, 86, -168, 92, -24], { round: 3, edge: false });
  for (let row = 0; row < 12; row++) {
    const y = -34 - row * 12.4;
    const half = 82 - Math.max(0, row - 9) * 11;
    for (let x = -half; x <= half; x += 11) {
      if (Math.abs(x) < 20 && row > 2 && row < 6) continue;
      const dull = (Math.round(x) * 7 + row * 13) % 5;
      pen.oval(dull < 2 ? COPPER : BRASS, x, y, 4, 4.4, 0.6);
      pen.dot(INK, x, y, 1.6, 2, 0.9);
    }
  }
  pen.shape(STONE, [-20, -66, -16, -104, 0, -112, 17, -103, 20, -66, 0, -58], { round: 4 });
  pen.oval(HOLE, 0, -84, 10, 13);
  for (const [x, y] of [[-14, -98], [12, -100], [15, -72], [-15, -70]] as const) pen.line(INK, 1.4, [x, y, x * 0.6, -84 + (y + 84) * 0.55], 0.8);
  if (filled) lantern(pen, 0, -76, true, 1);
  for (const x of [-104, 96]) for (let y = -150; y < -20; y += 26) pen.limb(COPPER, [x, y, x + (x < 0 ? -9 : 17), y + 10, x + 4, y + 22], 4, 4);
  // What people left at its feet.
  for (const x of [-58, -44, 40, 56]) pen.shape(PAPER, [x, 2, x + 9, 0, x + 11, 6, x + 2, 8], { round: 0.6 });
  lantern(pen, -76, 6, false, 0.9);
}, { width: 260, height: 240, originX: 130, originY: 216 });

/** Music stand with nothing on it, and the marks of a chair that is no longer there. */
export const MUSIC_STAND = prop<null>('music_stand', 62, [], (pen) => {
  for (const x of [-26, -14, 18, 30]) pen.dot(INK, x, 8, 3, 1.4, 0.7);
  for (const dx of [-12, 12, 0]) pen.limb(IRON_DARK, [0, -16, dx, 4], 2.6, 2);
  slab(pen, IRON_DARK, -1.4, -14, 3, 30, 0.6);
  pen.shape(IRON, [-19, -62, 17, -64, 19, -42, -17, -40], { round: 1 });
  pen.shape(PAPER, [-14, -59, 2, -60, 3, -45, -13, -44], { round: 0.6 });
  for (const y of [-56, -53, -50, -47]) pen.line(INK, 0.7, [-11, y, 0, y - 0.6], 0.7);
}, { width: 80, height: 90, originX: 40, originY: 74 });
