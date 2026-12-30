/** The lamp of each place: standing in the open, or on a wall. */
import type { CoverSet } from '../../../data/regionThemes';
import { PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import type { Pen } from '../figureKit';
import { LAMP_POST, WALL_LAMP } from './campProps';
import { BRASS, COPPER, FLAME_GLOW, IRON, IRON_DARK, PAPER, RUST, STONE, STONE_DARK, WOOD, WOOD_DARK, box, lantern, prop, slab, type PropLook } from './propKit';

const POST = { width: 80, height: 116, originX: 40, originY: 98 };
const WALL = { width: 60, height: 60, originX: 30, originY: 44 };
const COLD: readonly string[] = [PROP_GLOW_HEX.rune];

function flame(pen: Pen, x: number, y: number, k = 1): void {
  pen.flat(PROP_GLOW_HEX.flame, [x - 5 * k, y, x - 6 * k, y - 7 * k, x - 1 * k, y - 16 * k, x + 2 * k, y - 10 * k, x + 6 * k, y - 8 * k, x + 5 * k, y]);
  pen.flat(PROP_GLOW_HEX.flameCore, [x - 2.6 * k, y, x - 1 * k, y - 8 * k, x + 2.4 * k, y - 5 * k, x + 2.6 * k, y]);
}

/** Ladle of molten slag on three legs. */
const FOUNDRY = prop<PropLook>('lamp_foundry', 58, FLAME_GLOW, (pen) => {
  for (const s of [-1, 1]) pen.limb(IRON_DARK, [s * 5, -30, s * 14, 2], 3.4, 3);
  slab(pen, IRON_DARK, -1.6, 4, 3.2, 34);
  pen.shape(RUST, [-17, -44, 17, -44, 12, -28, -12, -28], { round: 3 });
  pen.oval(IRON, 0, -44, 18, 5.4);
  pen.dot(PROP_GLOW_HEX.flame, 0, -44, 14.6, 3.8);
  flame(pen, -3, -44, 0.9);
  pen.dot(PROP_GLOW_HEX.flameCore, 4, -44, 7, 2);
}, POST);

/** Stone post with a bowl of oil. */
const STONE_BOWL = prop<PropLook>('lamp_stone', 60, FLAME_GLOW, (pen) => {
  box(pen, STONE_DARK, -11, 3, 22, 7, 4);
  slab(pen, STONE, -6, -7, 12, 28, 1.4);
  pen.shape(STONE, [-14, -44, 14, -44, 8, -34, -8, -34], { round: 2 });
  pen.oval(STONE_DARK, 0, -44, 14, 4);
  flame(pen, 0, -43);
}, POST);

/** A needle of glass that still remembers the light. */
const GLASS = prop<PropLook>('lamp_glass', 74, COLD, (pen) => {
  pen.shape(PAPER, [-20, 4, -13, -4, 0, -7, 14, -4, 21, 4, 0, 8], { round: 4 });
  for (const [x, w, h, t] of [[-8, 9, 36, -0.16], [9, 8, 30, 0.2], [0, 13, 68, 0.02]] as const) {
    pen.at(x, 1, t, () => {
      pen.flat(PROP_GLOW_HEX.rune, [-w / 2, 0, -w / 2.4, -h * 0.7, 0, -h, w / 2.2, -h * 0.62, w / 2, 0], 0.55);
      pen.flat(PROP_HEX.linen, [-w / 4, -2, -w / 6, -h * 0.68, 0, -h * 0.94, 0, -2], 0.5);
      pen.line(PROP_HEX.ironDark, 1, [-w / 2, 0, -w / 2.4, -h * 0.7, 0, -h, w / 2.2, -h * 0.62, w / 2, 0], 0.8);
    });
  }
}, POST);

/** A cart pole stuck in the mud, with the lamp of whoever was here before. */
const ROAD = prop<PropLook>('lamp_road', 76, FLAME_GLOW, (pen) => {
  pen.limb(WOOD_DARK, [2, 4, -2, -40, 1, -76], 5.4, 3.6);
  pen.limb(WOOD, [0, -70, 16, -68], 3, 2.4);
  pen.wire(PROP_HEX.straw, 1.6, [-4, -66, 4, -64, -4, -61, 4, -59]);
  pen.line(PROP_HEX.iron, 1.2, [15, -68, 15, -60]);
  lantern(pen, 15, -40, true, 1.05);
  for (const [x, y] of [[-10, 4], [9, 5], [0, 7]] as const) pen.oval(STONE_DARK, x, y, 6, 3.6);
}, POST);

/** Standing lamp of a drawing room, with its fringe. */
const HOME = prop<PropLook>('lamp_home', 80, FLAME_GLOW, (pen) => {
  pen.oval(WOOD_DARK, 0, 2, 13, 5);
  slab(pen, BRASS, -1.8, 0, 3.6, 56, 0.6);
  pen.oval(BRASS, 0, -26, 3.4, 3.4);
  pen.shape(PAPER, [-10, -80, 10, -80, 20, -56, -20, -56], { round: 2 });
  pen.flat(PROP_GLOW_HEX.flame, [-9, -78, 9, -78, 18, -57, -18, -57], 0.85);
  pen.flat(PROP_GLOW_HEX.flameCore, [-6, -68, 6, -68, 11, -57.5, -11, -57.5]);
  for (let x = -18; x <= 18; x += 4) pen.line(PROP_HEX.shell, 1.2, [x, -56, x, -52]);
  pen.line(PROP_HEX.shell, 1, [6, -55, 6, -44]);
}, POST);

const SCONCE = prop<PropLook>('sconce_home', 34, FLAME_GLOW, (pen) => {
  pen.shape(BRASS, [-5, -30, 0, -35, 5, -30, 4, -6, 0, -1, -4, -6], { round: 1.4 });
  pen.wire(PROP_HEX.shell, 2, [-13, -17, -10, -9, 0, -8, 10, -9, 13, -17]);
  for (const x of [-13, 13]) {
    slab(pen, PAPER, x - 2, -17, 4, 9, 0.6);
    flame(pen, x, -26, 0.5);
  }
}, WALL);

const COLD_SCONCE = prop<PropLook>('sconce_glass', 34, COLD, (pen) => {
  slab(pen, IRON_DARK, -7, -4, 14, 5, 1);
  for (const [x, h] of [[-5, 19], [5, 15], [0, 29]] as const) {
    pen.flat(PROP_GLOW_HEX.rune, [x - 4, -8, x - 3, -8 - h * 0.7, x, -8 - h, x + 3, -8 - h * 0.6, x + 4, -8], 0.6);
    pen.line(PROP_HEX.linen, 1, [x - 1, -10, x, -7 - h], 0.7);
  }
}, WALL);

const TORCH = prop<PropLook>('sconce_torch', 34, FLAME_GLOW, (pen) => {
  slab(pen, COPPER, -5, -4, 10, 7, 1);
  pen.limb(WOOD_DARK, [0, -4, 0, -20], 4, 5);
  slab(pen, IRON, -5, -17, 10, 5, 1);
  flame(pen, 0, -21, 0.9);
}, WALL);

/** Searchlight on three legs, fed by a cable. The glass is cracked and the light comes out dirty. */
const SEARCHLIGHT = prop<PropLook>('lamp_front', 72, FLAME_GLOW, (pen) => {
  for (const [x, y] of [[-16, 3], [15, 4], [2, 8]] as const) pen.limb(IRON_DARK, [0, -36, x, y], 4, 3);
  pen.wire(PROP_HEX.ironDark, 2.4, [6, -40, 16, -20, 10, -4, 28, 6]);
  pen.shape(IRON, [-17, -66, 12, -70, 17, -56, 12, -42, -17, -40, -21, -53], { round: 4 });
  pen.oval(IRON_DARK, -8, -53, 15, 15);
  pen.oval(PAPER, -8, -53, 11.5, 11.5);
  pen.dot(PROP_GLOW_HEX.flameCore, -8, -53, 9.5, 9.5, 0.9);
  pen.line(PROP_HEX.ironDark, 1.8, [-8, -64, -8, -42]);
  pen.line(PROP_HEX.ironDark, 1.2, [-14, -60, -6, -52, -9, -45]);
}, POST);

/** Bulb in its cage, on a pole that somebody bent. */
const WARD_BULB = prop<PropLook>('lamp_hospital', 82, FLAME_GLOW, (pen) => {
  pen.oval(IRON_DARK, 0, 3, 13, 5);
  pen.limb(IRON, [0, 2, 0, -62, 6, -80], 3.6, 3);
  pen.wire(PROP_HEX.iron, 3, [6, -80, 15, -80, 17, -72]);
  pen.shape(IRON_DARK, [8, -66, 12, -74, 22, -74, 27, -66], { round: 2 });
  pen.oval(PAPER, 17.4, -62, 5, 5.6);
  pen.dot(PROP_GLOW_HEX.flameCore, 17.4, -62, 4.4, 5);
  for (const x of [13, 17.4, 22]) pen.line(PROP_HEX.ironDark, 1.1, [x, -66, x, -56]);
}, POST);

const CAGED_BULB = prop<PropLook>('sconce_cage', 34, FLAME_GLOW, (pen) => {
  slab(pen, IRON_DARK, -9, -20, 18, 7, 1);
  pen.oval(PAPER, 0, -13, 5.4, 6.4);
  pen.dot(PROP_GLOW_HEX.flameCore, 0, -13, 4.6, 5.6);
  for (const x of [-5, 0, 5]) pen.line(PROP_HEX.ironDark, 1.2, [x, -19, x * 0.8, -6]);
  pen.wire(PROP_HEX.ironDark, 2, [8, -24, 14, -30, 24, -30]);
}, WALL);

/** Lantern of a mast that no longer points up. */
const MAST = prop<PropLook>('lamp_port', 84, FLAME_GLOW, (pen) => {
  for (const [x, y] of [[-9, 4], [8, 5]] as const) pen.oval(STONE_DARK, x, y, 9, 4.4);
  pen.limb(RUST, [0, 4, 3, -78], 6.4, 4);
  pen.limb(WOOD_DARK, [-13, -64, 19, -70], 3.4, 3);
  pen.line(PROP_HEX.straw, 1.4, [18, -70, 18, -58]);
  lantern(pen, 18, -38, true, 1.1);
  pen.wire(PROP_HEX.straw, 1.4, [-12, -64, -16, -30, -10, -4]);
}, POST);

export interface PlaceLamps {
  readonly post: Figure<PropLook>;
  readonly wall: Figure<PropLook>;
}

export const LAMPS: Readonly<Record<CoverSet, PlaceLamps>> = {
  war: { post: LAMP_POST, wall: WALL_LAMP },
  foundry: { post: FOUNDRY, wall: WALL_LAMP },
  stone: { post: STONE_BOWL, wall: TORCH },
  glass: { post: GLASS, wall: COLD_SCONCE },
  road: { post: ROAD, wall: TORCH },
  home: { post: HOME, wall: SCONCE },
  table: { post: HOME, wall: SCONCE },
  front: { post: SEARCHLIGHT, wall: CAGED_BULB },
  hospital: { post: WARD_BULB, wall: CAGED_BULB },
  port: { post: MAST, wall: CAGED_BULB },
  // The old stone gives no light: these came down with whoever dug here.
  ancient: { post: WARD_BULB, wall: CAGED_BULB },
};
