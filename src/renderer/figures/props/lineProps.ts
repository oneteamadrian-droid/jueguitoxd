/** What lies on the floor with the line (`data/lineSoldiers.ts`): the litter somebody carries a body on and the roof that falls on Tres. Feet at y = 0. */
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import { BRASS, CANVAS_DARK, HOLE, INK, IRON, IRON_DARK, RUST, STONE, STONE_DARK, WOOD, WOOD_DARK, crate, lighter, prop, sandbags, slab } from './propKit';

/** Two poles and a tarp, seen from above at three quarters. The body goes on top. */
export const LITTER_BED = prop<null>('line_litter', 22, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 3, 34, 11, 0.45);
  pen.limb(WOOD_DARK, [-34, -9, 34, -9], 2.8, 2.6);
  pen.shape(CANVAS_DARK, [-27, -9, 27, -9, 26, 7, -26, 7], { round: 1.5 });
  pen.limb(WOOD_DARK, [-34, 7, 34, 7], 3, 2.8);
  for (const x of [-20, 0, 20]) pen.line(PROP_HEX.straw, 1.2, [x, -9, x + 1, 7], 0.5);
}, { width: 90, height: 50, originX: 45, originY: 30 });

export interface SlabLook {
  /** How far it is up, in quarters. */
  readonly up: 0 | 1 | 2 | 3 | 4;
}

/** A piece of the roof over the legs of somebody, with its iron out. It goes up by one end. */
export const ROOF_SLAB = prop<SlabLook>('line_roof', 40, [], (pen, _m, { up }) => {
  for (const [x, y, r] of [[-44, 9, 6], [46, 8, 7], [-30, 16, 4.6], [28, 17, 5.4], [54, -4, 4]] as const) pen.oval(STONE_DARK, x, y, r, r * 0.66);
  pen.at(-40, 8, -0.1 * up, () => {
    pen.shape(STONE_DARK, [0, 0, 6, -15, 78, -19, 86, -3, 80, 8, 4, 9], { round: 2 });
    pen.shape(STONE, [2, -6, 9, -20, 74, -25, 84, -9, 78, -1, 6, 2], { round: 2 });
    pen.line(INK, 1.2, [20, -20, 30, -12, 26, -2], 0.6);
    pen.line(INK, 1, [54, -23, 50, -13, 60, -4], 0.5);
    pen.line(lighter(STONE).light, 1, [12, -18, 70, -23], 0.45);
    for (const [x, y, dx, dy] of [[82, -12, 15, -5], [83, -7, 12, 4], [6, -16, -12, -8]] as const) pen.wire(IRON.mid, 2, [x, y, x + dx * 0.6, y + dy * 0.4, x + dx, y + dy]);
  });
}, { width: 160, height: 110, originX: 76, originY: 78 });

/** How high the floor of the tower is over its feet. */
export const TOWER_FLOOR_PX = 104;

/** The tower of the yard: four legs of iron, a ladder and a floor with no roof. The one who goes up is drawn on top. */
export const WATCH_TOWER = prop<null>('line_tower', 150, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 4, 46, 15, 0.5);
  const floor = -TOWER_FLOOR_PX + 10;
  for (const [foot, top] of [[-30, -22], [30, 22]] as const) pen.limb(IRON_DARK, [foot, -10, top, floor - 6], 5.5, 4.5);
  for (const [y, w] of [[-34, 25], [-64, 23]] as const) {
    pen.wire(PROP_HEX.iron, 2.2, [-w, y, w, y - 26]);
    pen.wire(PROP_HEX.iron, 2.2, [w, y, -w, y - 26]);
  }
  slab(pen, WOOD_DARK, -34, floor, 68, 8, 1);
  pen.shape(WOOD, [-36, floor - 8, 36, floor - 8, 30, floor - 24, -30, floor - 24], { round: 1 });
  for (const x of [-18, 0, 18]) pen.line(INK, 1.1, [x * 1.1, floor - 9, x * 0.94, floor - 23], 0.6);
  for (const [foot, top] of [[-36, -32], [36, 32]] as const) pen.limb(IRON, [foot, 4, top, floor - 2], 6.5, 5.4);
  // The ladder is worn in the middle of every rung.
  for (const x of [-9, 9]) pen.wire(PROP_HEX.iron, 2.6, [x, 6, x * 0.9, floor + 2]);
  for (let y = -4; y > floor + 6; y -= 13) pen.line(PROP_HEX.straw, 2, [-9, y, 9, y], 0.85);
  pen.rivets(FIGURE_HEX.noiseBone, [-34, floor - 4, 34, floor - 4], 1.5);
  sandbags(pen, -44, 8, 2);
  slab(pen, RUST, 22, 8, 22, 7, 1);
}, { width: 130, height: 190, originX: 65, originY: 158 });

/** How much it leans with a leg gone, in radians. Whoever is up there leans with it. */
export const towerLean = (amount: number): number => (amount <= 0 || amount >= 1 ? 0 : amount ** 1.5 * 0.3);

/** What is left of it: two legs, the ladder across them and the floor on the ground. */
export const TOWER_RUIN = prop<null>('line_tower_ruin', 60, [], (pen) => {
  pen.oval(STONE_DARK, 6, 4, 58, 17);
  pen.dot(FIGURE_HEX.ink, 4, 5, 62, 19, 0.5);
  pen.limb(IRON_DARK, [-32, 2, -24, -46], 5.5, 3.6);
  pen.limb(IRON, [-14, 6, 8, -30, 40, -22], 6, 4.4);
  pen.at(18, 6, 0.32, () => {
    slab(pen, WOOD_DARK, -34, 2, 70, 8, 1);
    pen.shape(WOOD, [-36, -6, 34, -7, 26, -22, -28, -20], { round: 1 });
    for (const x of [-20, -2, 15]) pen.line(INK, 1.1, [x * 1.1, -7, x * 0.9, -20], 0.6);
    pen.line(INK, 2.2, [4, -6, 9, -13, 5, -21], 0.8);
  });
  // The ladder fell on top of everything, whole.
  for (const dy of [0, 13]) pen.wire(PROP_HEX.iron, 2.6, [-46, -4 + dy, 30, -34 + dy]);
  for (let i = 0; i < 7; i++) pen.line(PROP_HEX.straw, 2, [-40 + i * 11, -6 - i * 4.3, -40 + i * 11, 6 - i * 4.3], 0.85);
  sandbags(pen, -58, 12, 2);
  slab(pen, RUST, 38, 12, 24, 7, 1);
}, { width: 170, height: 110, originX: 85, originY: 78 });

/** The lantern of Anhel, on the floor and out. Soot up to the top of the glass. */
export const LEFT_LANTERN = prop<null>('line_lantern', 24, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 2, 11, 4.5, 0.5);
  slab(pen, BRASS, -6.5, 2, 13, 4, 1);
  slab(pen, HOLE, -5, -2, 10, 11, 1);
  pen.line(lighter(BRASS).light, 1, [-3, -11, -3, -4], 0.4);
  for (const x of [-5.4, 5.4]) pen.wire(BRASS.dark, 1.5, [x, -2, x, -13]);
  pen.shape(BRASS, [-6.5, -12, 6.5, -12, 3.4, -18, -3.4, -18], { round: 1 });
  pen.wire(BRASS.mid, 1.5, [-5, -14, -6.5, -23, 0, -27, 6.5, -23, 5, -14]);
}, { width: 44, height: 50, originX: 22, originY: 38 });

/** Where somebody who cannot stand sits to count. */
export const COUNTING_BOX = prop<null>('line_box', 24, [], (pen) => {
  pen.dot(FIGURE_HEX.ink, 0, 3, 24, 9, 0.45);
  crate(pen, -19, 4, 38, 14, 9);
  pen.shape(HOLE, [-4, -7, 4, -7, 4, -3, -4, -3], { round: 1 });
}, { width: 70, height: 50, originX: 35, originY: 32 });
