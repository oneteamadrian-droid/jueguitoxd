/** Amarra, the port made of ships: what its people built with planks, sail and rivets. Feet at y = 0, up is negative. */
import { FIGURE_HEX, LOCKER_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { material, type Pen } from '../figureKit';
import { BRASS, CANVAS, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK, PAPER, RUST, SAND, STONE, STONE_DARK, WOOD, WOOD_DARK, boards, box, lantern, prop, slab } from './propKit';

const STEEL = material(LOCKER_HEX.body, 'metal', 0.9);
const STEEL_DOOR = material(LOCKER_HEX.door, 'metal', 1);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);
const JACKET = material(LOCKER_HEX.cloth, 'cloth', 0.9);

function sheet(pen: Pen, x: number, y: number, w: number, h: number, turn: number, m = PAPER): void {
  pen.at(x, y, turn, () => {
    slab(pen, m, -w / 2, h, w, h, 0.4);
    for (let i = 1; i * 3.4 < h - 1; i++) pen.line(INK, 0.7, [-w / 2 + 2, i * 3.4, w / 2 - (i % 2 ? 2 : 5), i * 3.4], 0.55);
    pen.dot(PROP_HEX.cloth, 0, 1, 1.3);
  });
}

export interface BoardLook {
  readonly taken: number;
  readonly due: boolean;
}

/** Contracts nailed to the hatch of a hold. */
export const NOTICE_BOARD = prop<BoardLook>('notice_board', 74, FLAME_GLOW, (pen, _m, { taken, due }) => {
  for (const x of [-36, 29]) slab(pen, WOOD_DARK, x, 0, 7, 70, 1);
  slab(pen, WOOD, -40, -16, 80, 46, 1);
  boards(pen, -40, -16, 80, 46, 5);
  pen.shape(IRON_DARK, [-46, -60, 0, -76, 46, -60, 46, -55, 0, -69, -46, -55], { round: 1 });
  ([[-27, -56, -0.08], [-9, -57, 0.06], [10, -55, -0.04], [28, -57, 0.1]] as const).forEach(([x, y, t], i) => sheet(pen, x, y, 14, i % 2 ? 19 : 16, t, i < taken ? BRASS : PAPER));
  sheet(pen, -18, -34, 20, 13, 0.05, SAND);
  sheet(pen, 15, -33, 22, 13, -0.06);
  if (due) pen.dot(PROP_GLOW_HEX.flame, 36, -64, 5);
  lantern(pen, -45, 2, true, 1);
});

/** Chart of the wall over two barrels, with its weights, the compass and the lamp. */
export const CHART_TABLE = prop<unknown>('chart_table', 60, FLAME_GLOW, (pen) => {
  for (const x of [-32, 14]) {
    slab(pen, WOOD_DARK, x, 2, 19, 27, 4);
    for (const y of [-5, -18]) pen.line(PROP_HEX.iron, 2, [x, y, x + 19, y]);
  }
  pen.shape(WOOD, [-39, -56, 39, -56, 45, -25, -45, -25], { round: 1 });
  slab(pen, WOOD_DARK, -45, -20, 90, 6, 0.6);
  pen.shape(PAPER, [-31, -53, 27, -54, 31, -29, -34, -28], { round: 1 });
  // The nine kilometres of the wall, and what lies behind.
  pen.line(PROP_HEX.cloth, 1.8, [-27, -34, -16, -39, -5, -35, 7, -43, 24, -40]);
  pen.line(INK, 0.9, [-24, -46, -14, -49, -4, -45, 8, -50, 20, -47], 0.6);
  for (const [x, y] of [[-27, -34], [-16, -39], [-5, -35], [7, -43], [24, -40]] as const) pen.dot(PROP_HEX.drum, x, y, 1.8);
  pen.oval(BRASS, 34, -39, 5, 4);
  pen.line(INK, 1, [32, -40, 36, -38]);
  for (const [x, y] of [[-33, -50], [28, -52]] as const) pen.oval(IRON_DARK, x, y, 3.4, 2.6);
  lantern(pen, -39, -35, true, 0.9);
}, { width: 120, height: 100, originX: 60, originY: 80 });

export type DummyMode = 'normal' | 'armored' | 'boss';

/** A coat full of straw on a cross, with whatever the sergeant hangs on it. */
export const DUMMY = prop<{ readonly mode: DummyMode }>('dummy', 72, [], (pen, _m, { mode }) => {
  pen.oval(WOOD_DARK, 0, 1, 17, 7);
  slab(pen, WOOD_DARK, -3, 1, 6, 58, 1);
  pen.limb(WOOD, [-28, -42, 28, -44], 5, 5);
  pen.soft(CANVAS, [-17, -48, 0, -52, 17, -48, 15, -30, 18, -13, 4, -9, -14, -12, -17, -28]);
  for (const s of [-1, 1]) pen.wire(PROP_HEX.straw, 2.4, [s * 26, -43, s * 32, -47, s * 35, -40]);
  for (const x of [-9, -2, 6]) pen.wire(PROP_HEX.straw, 2, [x, -11, x + 2, -5, x - 2, -1]);
  pen.oval(PAPER, 0, -31, 10, 10);
  pen.oval(CLOTH, 0, -31, 6.4, 6.4);
  pen.oval(PAPER, 0, -31, 2.6, 2.6);
  pen.oval(CANVAS, 0, -60, 10, 11);
  pen.line(INK, 1.4, [-6, -63, -2, -59]);
  pen.line(INK, 1.4, [-2, -63, -6, -59]);
  pen.line(INK, 1.4, [3, -61, 7, -61]);
  if (mode === 'normal') return;
  pen.shape(IRON, [-15, -47, 15, -47, 13, -38, -13, -38], { round: 2 });
  for (const s of [-1, 1]) pen.shape(IRON, [s * 13, -50, s * 25, -48, s * 24, -36, s * 14, -39], { round: 3 });
  pen.shape(IRON, [-11, -60, -9, -72, 0, -75, 9, -72, 11, -60], { round: 3 });
  if (mode === 'boss') pen.shape(BRASS, [-11, -71, -12, -84, -5, -77, 0, -87, 5, -77, 12, -84, 11, -71], { round: 0.8 });
});

/** A letter for each name, in three columns: `r` at rest, `k` known, `-` not yet. */
export interface NameWallLook {
  readonly slots: string;
}

/** Side of a ship stood on end, where the names of the dead are cut one by one. */
export const NAME_WALL = prop<NameWallLook>('name_wall', 88, FLAME_GLOW, (pen, _m, { slots }) => {
  box(pen, STONE_DARK, -46, 4, 92, 10, 7);
  pen.shape(STONE, [-40, -6, -42, -62, -30, -78, 0, -86, 30, -78, 42, -62, 40, -6], { round: 3 });
  pen.line(PROP_HEX.shell, 1.4, [-30, -70, 0, -78, 30, -70], 0.7);
  [...slots].forEach((state, i) => {
    const x = -36 + (i % 3) * 24.5;
    const y = -53 + Math.floor(i / 3) * 12;
    slab(pen, STONE_DARK, x, y, 23, 9, 0.6);
    if (state === 'r') {
      pen.line(PROP_HEX.shell, 1.6, [x + 3, y - 5.6, x + 20, y - 5.6]);
      pen.line(PROP_HEX.shell, 1.1, [x + 3, y - 2.6, x + 14, y - 2.6], 0.7);
    } else if (state === 'k') slab(pen, BRASS, x + 5, y - 2, 13, 5, 0.6);
  });
  for (const [x, h] of [[-35, 9], [-28, 6], [30, 8], [37, 5]] as const) {
    slab(pen, PAPER, x - 2, -2, 4, h, 1);
    pen.dot(PROP_GLOW_HEX.flame, x, -4 - h, 1.6, 2.8);
  }
  pen.wire(PROP_HEX.olive, 3, [-18, 5, -6, -1, 6, 1, 18, 5]);
  for (const x of [-10, 1, 11]) pen.oval(CLOTH, x, 1, 3, 2.4);
}, { width: 120, height: 130, originX: 60, originY: 108 });

/** Three steel doors. The middle one stays open, with a jacket inside. */
export const LOCKERS = prop<unknown>('lockers', 78, [], (pen) => {
  box(pen, STEEL, -42, 2, 84, 68, 8);
  for (const x of [-39, 13]) {
    slab(pen, STEEL_DOOR, x, -2, 26, 61, 1);
    for (let i = 0; i < 4; i++) pen.line(INK, 1.4, [x + 7, -57 + i * 4, x + 19, -57 + i * 4], 0.8);
    slab(pen, BRASS, x + 20, -27, 2.6, 9, 0.6);
    pen.rivets(FIGURE_HEX.noiseBone, [x + 3, -60, x + 23, -60, x + 3, -5, x + 23, -5], 0.8);
  }
  sheet(pen, -26, -40, 11, 9, 0.08);
  slab(pen, RUST, 18, -9, 15, 5, 1);
  pen.shape(HOLE, [-11, -63, 11, -63, 11, -2, -11, -2], { round: 0.6, edge: false });
  pen.line(PROP_HEX.iron, 1.6, [-10, -57, 10, -57]);
  pen.shape(JACKET, [-9, -48, 0, -54, 9, -48, 8, -20, -8, -20], { round: 2 });
  pen.line(INK, 1, [0, -52, 0, -21], 0.7);
  for (const x of [-7, 1]) pen.shape(WOOD_DARK, [x, -3, x, -11, x + 4, -11, x + 7, -5, x + 7, -3], { round: 1.4 });
  slab(pen, COPPER, -34, -70, 16, 9, 1);
}, { width: 110, height: 110, originX: 55, originY: 92 });

export interface CotLook {
  readonly warm: boolean;
}

/** Hammock bed of the infirmary. The seventh is still warm. */
export const COT = prop<CotLook>('cot', 24, [], (pen, _m, { warm }) => {
  for (const x of [-19, 16]) slab(pen, IRON, x, 5, 3, 20, 0.5);
  slab(pen, IRON_DARK, -18, 1, 36, 4, 0.5);
  pen.shape(LINEN, [-17, -13, 17, -13, 18, -2, -18, -2], { round: 2 });
  pen.soft(PAPER, [-16, -14, -7, -15, -6, -6, -15, -5]);
  if (warm) {
    pen.soft(CLOTH, [-3, -14, 11, -12, 17, -4, 6, -1, -4, -4]);
    pen.oval(CANVAS, 5, -8, 5, 3);
  } else pen.shape(material(PROP_HEX.canvasDark, 'cloth', 0.9), [-4, -14, 17, -13, 18, -1, -5, -1], { round: 1.4 });
}, { width: 56, height: 44, originX: 28, originY: 32 });

export type HomeLook = { readonly lit: boolean; readonly washing: 'fresh' | 'left' };

/** A house in the side of a ship: portholes, no straight window, and the washing out. */
export const SHIP_HOUSE = prop<HomeLook>('ship_house', 64, FLAME_GLOW, (pen, _m, { lit, washing }) => {
  pen.shape(WOOD, [-88, -56, 88, -56, 80, -18, -80, -18], { round: 5 });
  for (const y of [-46, -36, -27]) pen.line(INK, 1, [-84 - (y + 18) * 0.2, y, 84 + (y + 18) * 0.2, y], 0.6);
  slab(pen, IRON_DARK, -92, -52, 184, 8, 2);
  pen.rivets(FIGURE_HEX.noiseBone, [-80, -56, -48, -56, -16, -56, 16, -56, 48, -56, 80, -56], 1);
  for (const x of [-54, 0, 54]) {
    pen.oval(BRASS, x, -36, 11, 11);
    pen.oval(HOLE, x, -36, 8, 8);
    if (lit) pen.dot(PROP_GLOW_HEX.flame, x, -36, 6.6, 6.6, 0.9);
    pen.line(INK, 1.2, [x - 8, -36, x + 8, -36]);
    pen.line(INK, 1.2, [x, -44, x, -28]);
  }
  slab(pen, IRON, 24, -48, 7, 18, 1);
  pen.wire(PROP_HEX.rim, 1.2, [-80, -16, -30, -9, 30, -9, 80, -16]);
  const left = washing === 'left';
  ([[-58, LINEN, 15], [-38, CLOTH, 10], [-20, CANVAS, 14], [6, LINEN, 11], [27, JACKET, 15], [50, SAND, 12]] as const).forEach(([x, m, h]) => {
    pen.shape(left ? material(PROP_HEX.canvasDark, 'cloth', 0.6) : m, [x, -12, x + 13, -11, x + 12, h - 11, x + 6, h - 9, x + 1, h - 12], { round: 1 });
  });
}, { width: 200, height: 100, originX: 100, originY: 76 });

/** Plinth with what was brought back from a kill. */
export const TROPHY = prop<unknown>('trophy', 44, [], (pen) => {
  box(pen, WOOD_DARK, -15, 6, 30, 18, 7);
  slab(pen, BRASS, -9, 0, 18, 6, 0.6);
  pen.shape(IRON, [-9, -20, -11, -32, 0, -41, 11, -32, 9, -20], { round: 3 });
  pen.shape(HOLE, [-6, -26, 6, -26, 5, -21, -5, -21], { round: 1, edge: false });
}, { width: 50, height: 64, originX: 25, originY: 50 });
