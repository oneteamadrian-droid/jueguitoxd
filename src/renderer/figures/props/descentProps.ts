/** What only stands in the loading shaft of the furnace: brakes, the hoist and its bell, the hopper, the mouth of the fire. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { box, BRASS, BRICK, CLOTH, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, lantern, lighter, prop, RUST, slab, STONE_DARK, WOOD_DARK } from './propKit';

/** A lever as tall as a man on a drum of chain. Loose, it lies on its side and the chain hangs. */
export const BRAKE = prop<{ readonly loose: boolean }>('descent_brake', 96, [], (pen, _m, { loose }) => {
  box(pen, IRON_DARK, -30, 4, 60, 9, 10);
  for (const x of [-20, 13]) pen.shape(IRON, [x, -6, x + 8, -6, x + 6, -46, x + 2, -46], { round: 1 });
  slab(pen, RUST, -15, -20, 30, 24, 5);
  for (let y = -42; y < -20; y += 5) pen.line(INK, 1.1, [-14, y, 14, y + 1.5], 0.7);
  pen.wire(PROP_HEX.iron, 2.6, loose ? [14, -30, 24, -10, 30, 3, 40, 5, 46, 4] : [14, -34, 33, -60, 44, -94]);
  const [x, y] = loose ? [-46, -12] : [-9, -92];
  pen.limb(IRON, [0, -34, x, y], 6.4, 4.8);
  pen.limb(CLOTH, [x * 0.84, y * 0.84 - (loose ? 4 : 0), x, y], 7.4, 7);
  pen.oval(BRASS, 0, -34, 5.4, 5.4);
  pen.line(PROP_HEX.drum, 2.4, loose ? [-27, -1, -4, -1] : [-27, -1, 26, -1], 0.75);
}, { width: 120, height: 130, originX: 60, originY: 108 });

export interface HoistLook {
  /** Sixteenths of a turn of the wheel. */
  readonly turn: number;
  readonly here: boolean;
}

/** The wheel that brings the cage up, and the bell whoever wants to go down strikes. */
export const HOIST = prop<HoistLook>('descent_hoist', 150, [PROP_GLOW_HEX.flame], (pen, _m, { turn, here }) => {
  box(pen, STONE_DARK, -46, 6, 92, 11, 12);
  for (const x of [-38, 28]) pen.shape(IRON_DARK, [x, -10, x + 10, -10, x + 8, -132, x + 2, -132], { round: 1 });
  slab(pen, IRON_DARK, -42, -126, 84, 9, 1);
  pen.rivets(FIGURE_HEX.noiseBone, [-36, -130, 34, -130, -34, -18, 33, -18], 1.4);
  pen.oval(RUST, 0, -78, 36, 36);
  pen.oval(HOLE, 0, -78, 27, 27);
  for (let i = 0; i < 4; i++) {
    const a = ((turn / 16) * Math.PI) / 2 + (i * Math.PI) / 4;
    pen.limb(IRON, [Math.cos(a) * 30, -78 + Math.sin(a) * 30, -Math.cos(a) * 30, -78 - Math.sin(a) * 30], 4, 4);
  }
  pen.oval(BRASS, 0, -78, 7, 7);
  pen.wire(PROP_HEX.iron, 2.4, [35, -78, 37, -40, 39, 2]);
  pen.wire(PROP_HEX.iron, 2.4, [-35, -78, -37, -124]);
  // The bell and its cord, worn where every hand has held it.
  pen.shape(BRASS, [46, -100, 60, -100, 65, -82, 41, -82], { round: 3 });
  pen.limb(IRON_DARK, [38, -126, 53, -122, 53, -101], 4, 3);
  pen.line(PROP_HEX.linen, 1.8, [53, -82, 53, -46], 0.9);
  pen.limb(CLOTH, [53, -52, 53, -44], 4.4, 4.4);
  lantern(pen, -58, 6, here, 1.1);
}, { width: 170, height: 180, originX: 84, originY: 152 });

/** Iron throat over the floor, and what is left on the lip. Its feet are the floor under it. */
export const HOPPER = prop<null>('descent_hopper', 190, [], (pen) => {
  for (const x of [-46, 40]) pen.wire(PROP_HEX.iron, 2.2, [x, -238, x * 0.94, -196]);
  pen.shape(IRON_DARK, [-54, -204, 54, -204, 36, -146, -36, -146], { round: 2 });
  pen.shape(RUST, [-54, -210, 54, -210, 54, -200, -54, -200], { round: 1 });
  pen.shape(HOLE, [-31, -150, 31, -150, 29, -140, -29, -140], { round: 2 });
  for (const x of [-34, -12, 12, 34]) pen.line(INK, 1.3, [x * 1.2, -198, x * 0.8, -152], 0.6);
  pen.rivets(FIGURE_HEX.noiseBone, [-46, -205, -20, -205, 20, -205, 46, -205], 1.5);
  for (const [x, l] of [[-18, 17], [-3, 28], [14, 12]] as const) pen.line(FIGURE_HEX.bloodOld, 2.6, [x, -144, x + 1, -144 + l], 0.8);
  pen.limb(CLOTH, [22, -146, 25, -128, 21, -116], 5, 3);
}, { width: 130, height: 250, originX: 65, originY: 246 });

/** What fell there before, on the floor under the throat. */
export const HOPPER_STAIN = prop<null>('descent_hopper_stain', 20, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 0, 56, 20, 0.55);
  pen.dot(FIGURE_HEX.bloodOld, -6, 1, 40, 13, 0.6);
  pen.dot(FIGURE_HEX.bloodOld, 30, 7, 16, 5, 0.5);
  for (const [x, y] of [[-40, 6], [-24, 11], [18, 12], [44, -3]] as const) pen.line(PROP_HEX.iron, 2, [x, y, x + 9, y - 2], 0.6);
}, { width: 130, height: 60, originX: 65, originY: 34 });

/** The mouth of the fire that everybody waits for, in the wall of the north. */
export const FIRE_MOUTH = prop<null>('descent_fire_mouth', 134, FLAME_GLOW, (pen, m) => {
  pen.shape(BRICK, [-70, 2, -70, -92, -46, -124, 0, -134, 46, -124, 70, -92, 70, 2], { round: 3 });
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.08 + i * 0.105);
    pen.line(INK, 1.4, [Math.cos(a) * 47, -68 + Math.sin(a) * 44, Math.cos(a) * 66, -68 + Math.sin(a) * 62], 0.7);
  }
  pen.shape(HOLE, [-44, -6, -44, -80, -27, -104, 0, -111, 27, -104, 44, -80, 44, -6], { round: 3, edge: false });
  pen.flat(PROP_GLOW_HEX.flame, [-40, -8, -38, -36 - m.breath * 3, -20, -50, -6, -40 + m.breath * 3, 10, -56 - m.breath * 4, 26, -42, 39, -30, 40, -8]);
  pen.flat(PROP_GLOW_HEX.flameCore, [-28, -8, -22, -26, -7, -30 - m.breath * 3, 9, -25, 21, -31, 29, -8]);
  for (let x = -36; x <= 36; x += 14.4) pen.limb(IRON_DARK, [x, -6, x, -58], 4, 4);
  slab(pen, IRON_DARK, -46, -54, 92, 6, 1);
  box(pen, STONE_DARK, -66, 8, 132, 11, 8);
  // Both leaves of the door, open against the brick.
  for (const s of [-1, 1]) {
    pen.shape(IRON, [s * 46, -8, s * 64, -2, s * 64, -84, s * 46, -92], { round: 1 });
    pen.rivets(FIGURE_HEX.noiseBone, [s * 51, -84, s * 59, -80, s * 51, -14, s * 59, -9], 1.4);
  }
}, { width: 170, height: 170, originX: 85, originY: 144 });

/** Where the stokers came down: a low arch, steps going up, and nobody. */
export const STOKER_STAIR = prop<null>('descent_stair', 104, [], (pen) => {
  pen.shape(STONE_DARK, [-38, 2, -38, -78, -22, -100, 22, -100, 38, -78, 38, 2], { round: 3 });
  pen.shape(HOLE, [-27, 0, -27, -72, -14, -88, 14, -88, 27, -72, 27, 0], { round: 3, edge: false });
  for (let i = 0; i < 4; i++) slab(pen, lighter(STONE_DARK, 0.02 + i * 0.01), -25 + i * 2, -i * 11, 50 - i * 4, 7, 0.6);
  pen.limb(WOOD_DARK, [-31, 4, -29, -58], 4, 3);
}, { width: 100, height: 130, originX: 50, originY: 112 });
