/**
 * What somebody, or something, left on a door (`systems/gateSigns.ts`). On the wall of the north it goes over the frame,
 * with its origin at the middle of the foot of the gate; for the other three sides it lies on the floor beside it.
 */
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { GateSign } from '../../../systems/gateSigns';
import type { Material, Pen } from '../figureKit';
import { CANVAS, CLOTH, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, WOOD, WOOD_DARK, prop, slab } from './propKit';

export interface GateSignLook {
  readonly sign: GateSign;
  readonly wall: boolean;
}

const CHALK = PROP_HEX.paper;

function plank(pen: Pen, m: Material, x: number, y: number, len: number, rot: number, torn: boolean): void {
  pen.at(x, y, rot, () => {
    pen.shape(m, torn ? [0, -6, len - 9, -6, len - 3, -2, len - 11, 1, len, 5, 0, 6] : [0, -6, len, -6, len, 6, 0, 6], { round: 0.6 });
    pen.line(INK, 0.9, [4, -1, len - 14, 0], 0.55);
    pen.rivets(PROP_HEX.rim, [5, -2.6, 5, 3], 1.4);
  });
}

function hand(pen: Pen, x: number, y: number, rot: number, k: number): void {
  pen.at(x, y, rot, () => {
    const blood = FIGURE_HEX.bloodOld;
    pen.flat(blood, [-7 * k, -5 * k, 6 * k, -6 * k, 7 * k, 7 * k, -6 * k, 8 * k], 0.95);
    for (const [fx, fy, r] of [[-6, -8, -0.3], [-2, -11, -0.1], [2.4, -11, 0.08], [6.4, -8.4, 0.3], [9, 1, 1.1]] as const) {
      pen.at(fx * k, fy * k, r, () => pen.flat(blood, [-1.7 * k, 5 * k, -1.7 * k, -6 * k, 1.7 * k, -6 * k, 1.7 * k, 5 * k], 0.95));
    }
    // It slid.
    for (const [sx, len] of [[-5, 26], [-1, 40], [3, 32], [6, 18]] as const) pen.line(blood, 2.6 * k, [sx * k, 6 * k, (sx + 1.4) * k, (6 + len) * k], 0.7);
  });
}

function shoe(pen: Pen, m: Material, x: number, y: number, k = 1): void {
  for (const dy of [-5, 4]) {
    pen.shape(m, [x - 6 * k, y + dy + 7 * k, x - 6 * k, y + dy - 5 * k, x + 5 * k, y + dy - 5 * k, x + 6 * k, y + dy + 1, x + 13 * k, y + dy + 3 * k, x + 13 * k, y + dy + 7 * k], { round: 2 });
    pen.oval(HOLE, x - 1, y + dy - 4 * k, 4 * k, 2 * k);
  }
}

function sheet(pen: Pen, x: number, y: number, side: 1 | -1, h: number): void {
  // Pushed from the other side: it curls towards whoever comes in.
  pen.shape(IRON_DARK, [x, y - h, x + side * 10, y - h * 0.94, x + side * 27, y - h * 0.7, x + side * 14, y - h * 0.52, x + side * 32, y - h * 0.33, x + side * 9, y - h * 0.1, x, y], { round: 1 });
  pen.shape(IRON, [x, y - h, x + side * 10, y - h * 0.94, x + side * 27, y - h * 0.7, x + side * 11, y - h * 0.62], { round: 1 });
  pen.shape(IRON, [x, y - h * 0.44, x + side * 32, y - h * 0.33, x + side * 9, y - h * 0.1, x + side * 3, y - h * 0.2], { round: 1 });
  for (const t of [0.8, 0.45, 0.2]) pen.line(PROP_HEX.rim, 1.6, [x + side * 3, y - h * t, x + side * 13, y - h * (t - 0.06)], 0.8);
}

/** Something pale under it, or it is lost in the dark of a wall. */
function nailedLinen(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.soft(CANVAS, [x - w / 2, y - h / 2, x + w / 2, y - h / 2 + 2, x + w / 2 - 3, y + h / 2 - 3, x + w * 0.1, y + h / 2 + 3, x - w / 2 + 2, y + h / 2 - 1]);
  pen.rivets(PROP_HEX.ironDark, [x - w / 2 + 4, y - h / 2 + 4, x + w / 2 - 4, y - h / 2 + 5], 1.8);
}

function shoeRow(pen: Pen, x: number, y: number): void {
  pen.shape(PAPER, [x - 40, y - 13, x + 38, y - 15, x + 42, y + 15, x - 37, y + 17], { round: 1.5 });
  for (const dy of [-6, 1, 8]) pen.line(PROP_HEX.ironDark, 0.8, [x - 33, y + dy, x + 34, y + dy - 1], 0.4);
  shoe(pen, WOOD_DARK, x - 25, y - 1, 1.15);
  shoe(pen, CLOTH, x + 2, y - 1, 1);
  shoe(pen, WOOD, x + 25, y + 1, 0.66);
}

const helmet = (pen: Pen, x: number, y: number): void => {
  pen.shape(OLIVE, [x - 13, y, x - 12, y - 10, x - 5, y - 16, x + 5, y - 16, x + 12, y - 10, x + 13, y], { round: 4 });
  pen.shape(OLIVE, [x - 17, y - 1, x + 17, y - 1, x + 15, y + 4, x - 15, y + 4], { round: 1.6 });
  pen.oval(HOLE, x + 4, y - 9, 2.4, 2);
};

const WALL: Readonly<Record<GateSign, (pen: Pen) => void>> = {
  refuge: (pen) => { for (const x of [63, 71]) { pen.line(CHALK, 4.4, [x, -46, x + 1.6, -20], 0.95); pen.line(CHALK, 1.4, [x + 3, -45, x + 4, -24], 0.4); } },
  over: (pen) => pen.line(CHALK, 3.6, [58, -20, 74, -42], 0.75),
  planks: (pen) => {
    plank(pen, WOOD, -66, -50, 58, 0.24, true);
    plank(pen, WOOD_DARK, -68, -22, 46, -0.3, true);
    pen.at(0, 0, 0, () => { plank(pen, WOOD_DARK, 66, -44, 52, Math.PI - 0.2, true); plank(pen, WOOD, 68, -16, 60, Math.PI + 0.26, true); });
  },
  plates: (pen) => { sheet(pen, -55, 0, 1, 54); sheet(pen, 55, 0, -1, 50); },
  hand: (pen) => { nailedLinen(pen, 76, -34, 36, 56); hand(pen, 76, -44, 0.1, 1.15); hand(pen, -64, -28, -0.4, 0.86); },
  shoes: (pen) => shoeRow(pen, 92, 4),
  helmet: (pen) => { pen.dot(PROP_HEX.ironDark, 70, -50, 2.6); pen.wire(PROP_HEX.straw, 1.8, [58, -30, 70, -50, 82, -30]); helmet(pen, 70, -28); },
};

const FLOOR: Readonly<Record<GateSign, (pen: Pen) => void>> = {
  refuge: (pen) => { for (const x of [-7, 5]) pen.line(CHALK, 7, [x * 1.7, -24, x * 1.7 + 4, 18], 0.95); },
  over: (pen) => pen.line(CHALK, 4, [-11, 9, 11, -10], 0.65),
  planks: (pen) => { plank(pen, WOOD_DARK, -32, 4, 60, -0.24, true); plank(pen, WOOD, -20, -12, 54, 0.36, true); plank(pen, WOOD, -36, 12, 30, 0.1, true); },
  plates: (pen) => {
    pen.shape(IRON_DARK, [-36, 8, -30, -13, -4, -20, 24, -13, 37, 6, 12, 15, -14, 11], { round: 1.4 });
    pen.shape(IRON, [-30, -13, -4, -20, 24, -13, 10, -3, -12, 1], { round: 1.4 });
    for (const x of [-18, 0, 16]) pen.line(PROP_HEX.rim, 1.8, [x, -11, x + 5, 7], 0.8);
  },
  hand: (pen) => { nailedLinen(pen, 0, 0, 50, 46); hand(pen, -2, -10, 0.3, 1.1); },
  shoes: (pen) => shoeRow(pen, 0, 0),
  helmet: (pen) => { helmet(pen, 0, 0); pen.wire(PROP_HEX.straw, 1.8, [-12, 3, -20, 10, -4, 12]); slab(pen, WOOD_DARK, 16, 9, 22, 4, 0.5); },
};

export const GATE_SIGN = prop<GateSignLook>('gate_sign', 60, [], (pen, _m, { sign, wall }) => (wall ? WALL : FLOOR)[sign](pen), { width: 280, height: 110, originX: 140, originY: 84 });
