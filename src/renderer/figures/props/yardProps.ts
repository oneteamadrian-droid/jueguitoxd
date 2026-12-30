/**
 * What fills the painted yards (`data/regionYards.ts`): cover made of crates, the wagon, the crane, and what hangs on
 * the walls or lies on the ground. Same rules as the other props: feet at y = 0, up is negative.
 */
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../../data/visualPalette';
import { material, type Pen } from '../figureKit';
import { BRASS, CANVAS, CANVAS_DARK, HOLE, INK, IRON, IRON_DARK, OLIVE, RUST, SAND, STONE_DARK, WOOD, WOOD_DARK, box, crate, prop, shell, slab } from './propKit';

export interface CoverLook {
  readonly variant: number;
  readonly cracked: boolean;
}

const CRANE_PAINT = material(PROP_HEX.yellow, 'rust', 0.9);

function crack(pen: Pen, x: number, y: number): void {
  pen.flat(FIGURE_HEX.hollow, [x - 8, y - 22, x + 3, y - 25, x + 9, y - 14, x + 4, y - 4, x - 6, y - 7]);
  pen.line(INK, 1.4, [x - 8, y - 22, x - 17, y - 29, x - 15, y - 35]);
  pen.line(INK, 1.4, [x + 9, y - 14, x + 19, y - 10, x + 22, y - 3]);
  pen.shape(WOOD_DARK, [x - 11, y - 10, x + 13, y - 19, x + 14, y - 15, x - 10, y - 6], { round: 0.4 });
  pen.shape(WOOD, [x + 14, y + 1, x + 30, y - 3, x + 31, y, x + 15, y + 4], { round: 0.4 });
}

/** Fills one cell of cover, 64 px wide. */
export const COVER_STACK = prop<CoverLook>('cover_stack', 70, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    crate(pen, -29, 0, 58, 32, 27);
    pen.flat(PROP_HEX.paper, [-12, -21, 12, -21, 12, -11, -12, -11], 0.5);
    if (!cracked) crate(pen, -21, -38, 36, 17, 14, OLIVE);
  } else if (variant === 1) {
    crate(pen, -30, 0, 29, 26, 25, OLIVE);
    crate(pen, 1, 0, 29, 34, 25);
    if (!cracked) for (let i = 0; i < 3; i++) shell(pen, -23 + i * 9, -31, 24, 7);
  } else {
    crate(pen, -29, 0, 58, 22, 25, WOOD_DARK);
    if (!cracked) {
      crate(pen, -25, -27, 50, 19, 18, OLIVE);
      pen.soft(CANVAS, [-2, -66, 29, -64, 29, -34, 22, -27, 12, -33, 3, -28, -4, -40]);
      pen.line(CANVAS.dark, 1.2, [8, -62, 10, -36]);
      pen.line(CANVAS.dark, 1.2, [19, -62, 20, -34]);
    }
  }
  if (cracked) crack(pen, 0, -2);
});

/** What is left of a crate: flat, people walk over it. */
export const RUBBLE = prop<unknown>('yard_rubble', 12, [], (pen) => {
  const bits: readonly (readonly [number, number, number, number])[] = [[-20, -8, 26, 0.3], [4, -16, 24, -0.5], [14, -2, 28, 0.12], [-6, 3, 20, -0.2], [-24, 5, 16, 0.9]];
  bits.forEach(([x, y, w, rot], i) => pen.at(x, y, rot, () => slab(pen, i % 2 ? WOOD_DARK : WOOD, -w / 2, 2, w, 5, 0.4)));
  pen.at(20, -14, 0.7, () => slab(pen, IRON_DARK, -9, 1, 18, 3, 0.3));
});

export const SPENT_SHELLS = prop<unknown>('yard_spent_shells', 12, [], (pen) => {
  const cases: readonly (readonly [number, number, number])[] = [[-16, -6, 0.2], [2, -10, -0.4], [14, -3, 0.5], [-5, 1, -0.1], [22, -11, 1.2]];
  for (const [x, y, rot] of cases) {
    pen.at(x, y, rot, () => {
      slab(pen, BRASS, -9, 3, 18, 6, 1);
      pen.oval(HOLE, 9, 0, 1.8, 3);
    });
  }
});

export const FALLEN_BAGS = prop<unknown>('yard_fallen_bags', 14, [], (pen) => {
  for (const [x, y, rot] of [[-17, -8, 0.2], [9, -10, -0.3], [-3, 0, 0.05], [22, 0, 0.6]] as const) {
    pen.at(x, y, rot, () => {
      pen.soft(SAND, [-12, -5, 12, -5, 13, 5, -13, 5]);
      pen.line(INK, 0.7, [-9, 0, 9, -1], 0.4);
    });
  }
});

export const TARP = prop<unknown>('yard_tarp', 20, [], (pen) => {
  pen.soft(CANVAS_DARK, [-38, -18, 6, -24, 40, -14, 34, 4, 8, 0, -12, 6, -40, 1]);
  for (const x of [-22, -4, 15]) pen.line(CANVAS_DARK.dark, 1.3, [x, -19, x + 5, -8, x + 1, 1]);
  pen.soft(CANVAS, [-38, -18, -18, -21, -24, -8, -40, -4]);
});

/** The two mouths of a wall: barred window and air vent. */
export const WALL_WINDOW = prop<unknown>('yard_window', 60, [PROP_GLOW_HEX.flame], (pen) => {
  slab(pen, STONE_DARK, -21, -18, 42, 30, 1);
  pen.flat(FIGURE_HEX.hollow, [-17, -44, 17, -44, 17, -22, -17, -22]);
  pen.flat(PROP_GLOW_HEX.flame, [-17, -31, 17, -34, 17, -22, -17, -22], 0.75);
  for (let x = -12; x < 16; x += 8) pen.line(PROP_HEX.ironDark, 2.6, [x, -44, x, -22]);
  pen.line(PROP_HEX.ironDark, 2, [-17, -33, 17, -33]);
  slab(pen, STONE_DARK, -24, -16, 48, 5, 0.6);
});

export const WALL_VENT = prop<unknown>('yard_vent', 60, [], (pen) => {
  slab(pen, IRON, -18, -18, 36, 28, 1.5);
  pen.oval(HOLE, 0, -32, 11.5, 11.5);
  for (let i = 0; i < 4; i++) pen.at(0, -32, (i * Math.PI) / 2 + 0.4, () => pen.shape(IRON_DARK, [0, -1, 9, -4.5, 10, 2, 1, 2], { round: 1 }));
  pen.rivets(FIGURE_HEX.noiseBone, [-15, -43, 15, -43, -15, -21, 15, -21], 1);
});

export const WALL_PIPE = prop<unknown>('yard_pipe', 70, [], (pen) => {
  slab(pen, RUST, -14, 2, 11, 66, 2);
  slab(pen, IRON, 2, 2, 8, 66, 2);
  for (const y of [-14, -46]) slab(pen, IRON_DARK, -17, y, 30, 5, 0.5);
  pen.oval(material(PROP_HEX.drum, 'rust'), -8.5, -30, 8, 8);
  pen.line(INK, 1.4, [-15, -30, -2, -30]);
});

/** Floor of the wagon, 192 by 128 px, level with the yard. Origin at the middle of its lower edge. */
export const WAGON_DECK = prop<unknown>('wagon_deck', 128, [], (pen) => {
  slab(pen, IRON_DARK, -96, 0, 192, 128, 2);
  for (let i = 0; i < 10; i++) slab(pen, i % 3 === 1 ? WOOD_DARK : WOOD, -90, -7 - i * 11.5, 180, 11, 0.4);
  for (const x of [-94, 87]) slab(pen, IRON, x, -2, 7, 124, 0.6);
  for (const y of [-1, -121]) slab(pen, IRON, -95, y, 190, 6, 0.6);
  for (const y of [-2, -122]) for (let x = -90; x < 88; x += 18) pen.flat(PROP_HEX.yellow, [x, y, x + 9, y, x + 12, y - 4, x + 3, y - 4], 0.9);
  pen.rivets(FIGURE_HEX.noiseBone, [-90, -12, -90, -60, -90, -110, 90, -12, 90, -60, 90, -110], 1.4);
}, { width: 210, height: 150, originX: 105, originY: 138 });

/** One leg of the gantry, on its concrete block. */
export const CRANE_LEG = prop<unknown>('crane_leg', 190, [PROP_GLOW_HEX.shut], (pen) => {
  box(pen, STONE_DARK, -28, 0, 56, 13, 22);
  pen.limb(CRANE_PAINT, [-19, -22, -8, -182], 8, 6);
  pen.limb(CRANE_PAINT, [19, -22, 8, -182], 8, 6);
  for (let i = 0; i < 5; i++) {
    const y0 = -30 - i * 31;
    const a = 18.5 - i * 2.1;
    const b = a - 2.1;
    pen.limb(IRON, [-a, y0, b, y0 - 31], 3.4, 3.4);
    pen.limb(IRON, [a, y0, -b, y0 - 31], 3.4, 3.4);
    slab(pen, CRANE_PAINT, -a - 1, y0 + 2, a * 2 + 2, 4.5, 0.4);
  }
  slab(pen, IRON_DARK, -17, -178, 34, 9, 1);
  pen.dot(PROP_GLOW_HEX.shut, 0, -191, 3.2);
}, { width: 90, height: 215, originX: 45, originY: 200 });

/** Half of the lattice beam, 352 px. Origin at the middle of its lower edge. */
export const CRANE_BEAM = prop<unknown>('crane_beam', 26, [], (pen) => {
  for (let i = 0; i < 11; i++) {
    const x = -176 + i * 32;
    pen.limb(IRON, [x, -2, x + 16, -20], 3, 3);
    pen.limb(IRON, [x + 16, -20, x + 32, -2], 3, 3);
  }
  slab(pen, CRANE_PAINT, -177, -18, 354, 5.5, 0.3);
  slab(pen, CRANE_PAINT, -177, 1, 354, 6.5, 0.3);
}, { width: 372, height: 50, originX: 186, originY: 36 });

/** Trolley, cables and a pallet of shells. Origin at the lower edge of the pallet. */
export const CRANE_LOAD = prop<unknown>('crane_load', 130, [], (pen) => {
  pen.wire(PROP_HEX.ironDark, 1.6, [-5, -112, -3, -62]);
  pen.wire(PROP_HEX.ironDark, 1.6, [5, -112, 3, -62]);
  slab(pen, IRON, -15, -108, 30, 14, 2);
  for (const x of [-9, 9]) pen.oval(IRON_DARK, x, -121, 4.5, 4.5);
  slab(pen, CRANE_PAINT, -7, -50, 14, 13, 2);
  for (const x of [-25, 25]) pen.wire(PROP_HEX.sand, 1.4, [0, -50, x, -24]);
  for (let i = 0; i < 5; i++) shell(pen, -20 + i * 10, -8, 25 + (i % 2) * 3, 9);
  slab(pen, WOOD, -29, 0, 58, 8, 0.6);
  pen.line(INK, 1, [-29, -4, 29, -4], 0.7);
}, { width: 80, height: 150, originX: 40, originY: 138 });
