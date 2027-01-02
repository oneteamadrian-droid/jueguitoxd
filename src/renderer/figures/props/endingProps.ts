/** What only stands in La Mesa when it is time to choose: chairs, the pendulum, the lamps of the colonies, the wheel. */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { box, BRASS, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, lantern, lighter, PAPER, prop, RUST, slab, STONE_DARK, WOOD, WOOD_DARK } from './propKit';

const CHAIR_CELL = { width: 60, height: 84, originX: 30, originY: 70 } as const;

/** Good wood, from a house. `back`: seen from behind, with the back towards us. */
export const DINING_CHAIR = prop<{ readonly back: boolean; readonly set: boolean }>('dining_chair', 58, [], (pen, _m, { back, set }) => {
  const legs = back ? [-13, 10] : [-12, 9];
  for (const x of legs) slab(pen, WOOD_DARK, x, 2, 3.4, 22, 0.8);
  if (back) {
    box(pen, CLOTH, -14, -18, 28, 5, 9);
    for (const x of [-15, 11.4]) pen.shape(WOOD, [x, -14, x + 0.6, -39, x + 3.4, -40, x + 4, -14], { round: 1 });
    for (const y of [-34, -23]) pen.shape(WOOD, [-13, y - 4, 13, y - 5, 13, y, -13, y + 1], { round: 1.2 });
    return;
  }
  for (const x of [-14, 10.6]) pen.shape(WOOD_DARK, [x, -18, x + 0.4, -52, x + 3, -53, x + 3.6, -18], { round: 1 });
  for (const y of [-48, -37]) pen.shape(WOOD, [-12, y - 4, 12, y - 4.6, 12, y, -12, y], { round: 1.2 });
  box(pen, set ? lighter(CLOTH, 0.12) : CLOTH, -15, -15, 30, 6, 11);
}, CHAIR_CELL);

/** A served plate that still smokes, a glass and the salt. */
export const PLACE_SETTING = prop<{ readonly salt: boolean }>('place_setting', 16, [], (pen, _m, { salt }) => {
  pen.oval(PAPER, 0, -4, 13, 5.4);
  pen.oval(lighter(PAPER, 0.3), 0, -4.8, 9, 3.4);
  pen.oval(COPPER, 1, -6, 5.6, 2.4);
  pen.line(PROP_HEX.rim, 1.2, [-19, -7, -17, -1], 0.9);
  pen.line(PROP_HEX.rim, 1.2, [18, -7, 17, -1], 0.9);
  slab(pen, IRON, 22, -5, 5, 10, 1.6);
  if (salt) {
    slab(pen, lighter(PAPER, 0.5), -31, -3, 6.6, 9, 1.4);
    slab(pen, IRON, -31.4, -11, 7.4, 3, 1);
  }
}, { width: 80, height: 40, originX: 40, originY: 28 });

export const PENDULUM_HEIGHT = 214;

/** Frame of the central pendulum: two irons, the arch and the hours scratched on the base. */
export const PENDULUM_FRAME = prop<{ readonly still: boolean }>('pendulum_frame', PENDULUM_HEIGHT, [PROP_GLOW_HEX.rune], (pen, _m, { still }) => {
  box(pen, STONE_DARK, -66, 6, 132, 14, 14);
  for (let i = 0; i < 13; i++) pen.line(PROP_HEX.rim, i === 6 ? 2 : 1, [-54 + i * 9, -16, -53 + i * 8.8, -21], 0.65);
  for (const s of [-1, 1]) {
    pen.shape(IRON_DARK, [s * 62, -10, s * 52, -10, s * 26, -196, s * 34, -200], { round: 1.6 });
    pen.line(PROP_HEX.rim, 0.9, [s * 57, -20, s * 31, -188], 0.45);
    pen.rivets(FIGURE_HEX.noiseBone, [s * 52, -46, s * 41, -120, s * 33, -178], 1.3);
  }
  pen.shape(IRON, [-40, -196, -30, -212, 30, -212, 40, -196], { round: 3 });
  pen.oval(BRASS, 0, -202, 8, 8);
  pen.dot(still ? PROP_HEX.ironDark : PROP_GLOW_HEX.rune, 0, -202, 3.4);
}, { width: 170, height: 240, originX: 85, originY: 222 });

/** The weight: black glass in a brass ring. Hangs from its origin. */
export const PENDULUM_BOB = prop<{ readonly still: boolean }>('pendulum_bob', 44, [PROP_GLOW_HEX.rune], (pen, _m, { still }) => {
  slab(pen, BRASS, -3, -34, 6, 12, 1.4);
  pen.oval(BRASS, 0, -18, 21, 20);
  pen.oval(HOLE, 0, -18, 16, 15.4);
  pen.line(still ? PROP_HEX.rim : PROP_GLOW_HEX.rune, 1.6, [-7, -24, 0, -18, -2, -8], 0.9);
  pen.line(PROP_HEX.rim, 1, [6, -28, 10, -20], 0.7);
  if (still) {
    pen.line(FIGURE_HEX.noiseBone, 1.1, [-14, -18, -4, -15, 5, -21, 14, -12], 0.9);
    pen.line(FIGURE_HEX.noiseBone, 0.9, [-2, -32, 1, -18, -3, -4], 0.8);
  }
}, { width: 60, height: 60, originX: 30, originY: 48 });

export type ColonyLampState = 'lit' | 'calling' | 'answered' | 'out';

/** One post for each colony that is left: its lamp, its receiver, its plate. */
export const COLONY_LAMP = prop<{ readonly state: ColonyLampState }>('colony_lamp', 92, FLAME_GLOW, (pen, _m, { state }) => {
  box(pen, STONE_DARK, -15, 3, 30, 6, 7);
  slab(pen, IRON_DARK, -3.4, -4, 6.8, 62, 1);
  pen.wire(PROP_HEX.iron, 2, [0, -62, 4, -76, 13, -74]);
  lantern(pen, 13, -52, state !== 'out', 1.05);
  // The receiver hangs while nobody holds it.
  box(pen, state === 'out' ? IRON_DARK : IRON, -14, -30, 13, 17, 3);
  if (state === 'answered') {
    pen.wire(INK, 1.4, [-8, -34, -20, -22, -17, -10]);
    pen.limb(HOLE, [-20, -12, -14, -6], 4.4, 4.4);
  } else pen.limb(HOLE, [-15, -45, -1, -45], 4.6, 4.6);
  if (state === 'calling') pen.dot(PROP_GLOW_HEX.flameCore, -7.5, -37, 2.6);
  slab(pen, BRASS, -7, -10, 14, 5, 0.8);
}, { width: 60, height: 104, originX: 28, originY: 92 });

const SPOKES = 6;
export const WHEEL_STEPS = 6;

/** Wheel of the great door, as tall as a man, with its chain to the wall. `turn`: 0 to WHEEL_STEPS - 1. */
export const DOOR_WHEEL = prop<{ readonly turn: number; readonly shut: boolean }>('door_wheel', 96, [PROP_GLOW_HEX.flame], (pen, _m, { turn, shut }) => {
  box(pen, IRON_DARK, -34, 5, 68, 9, 10);
  for (const x of [-9, 3]) pen.shape(IRON, [x - 5, -8, x + 9, -8, x + 5, -52, x - 1, -52], { round: 1 });
  pen.wire(PROP_HEX.iron, 3, [-20, -66, -64, -84, -104, -70]);
  pen.oval(RUST, 0, -54, 33, 33);
  pen.oval(HOLE, 0, -54, 26, 26);
  for (let i = 0; i < SPOKES; i++) {
    const a = (i / SPOKES) * Math.PI * 2 + (turn / WHEEL_STEPS) * ((Math.PI * 2) / SPOKES);
    pen.limb(IRON, [Math.cos(a) * 5, -54 + Math.sin(a) * 5, Math.cos(a) * 39, -54 + Math.sin(a) * 39], 4.4, 3.8);
    pen.dot(PROP_HEX.shell, Math.cos(a) * 39, -54 + Math.sin(a) * 39, 2.4);
  }
  pen.oval(BRASS, 0, -54, 8, 8);
  if (!shut) lantern(pen, 40, 4, true, 0.95);
}, { width: 170, height: 120, originX: 112, originY: 104 });

/** One leaf of the great door seen along its edge: the feet are its lower end. */
export const DOOR_LEAF = prop<{ readonly shut: boolean }>('door_leaf', 100, [], (pen, _m, { shut }) => {
  pen.shape(lighter(IRON_DARK), [-19, -84, 19, -84, 19, -30, -19, -30], { round: 1 });
  slab(pen, IRON, -21, 0, 42, 32, 1);
  for (const y of [-76, -60, -44]) pen.line(INK, 1.4, [-17, y, 17, y], 0.7);
  pen.rivets(FIGURE_HEX.noiseBone, [-15, -26, 15, -26, -15, -5, 15, -5], 1.6);
  pen.line(PROP_HEX.drum, 3.4, [-19, -15, 19, -15], 0.7);
  if (shut) slab(pen, RUST, -6, -34, 12, 22, 1);
}, { width: 60, height: 110, originX: 30, originY: 96 });

/** Brun's list, open between the plates and longer than the table is wide. */
export const BRUN_LIST = prop<null>('brun_list', 22, [], (pen) => {
  pen.shape(PAPER, [-34, -14, 30, -17, 34, 2, -30, 6], { round: 0.6 });
  pen.shape(lighter(PAPER, 0.25), [-30, 6, 22, 3, 18, 16, -26, 19], { round: 0.6 });
  for (let i = 0; i < 6; i++) pen.line(INK, 0.9, [-27, -10 + i * 4.3, -5 + (i % 3) * 5, -11 + i * 4.3], 0.7);
  for (let i = 0; i < 4; i++) pen.line(INK, 0.9, [8, -11 + i * 4.3, 26 - (i % 2) * 6, -12 + i * 4.3], 0.6);
  pen.limb(WOOD, [34, -8, 46, -13], 2, 1.4);
}, { width: 100, height: 50, originX: 50, originY: 24 });

export const endingChairKey = (l: { back: boolean; set: boolean }): string => `${l.back ? 1 : 0}${l.set ? 1 : 0}`;
