/**
 * Cover of each place of the story, one cell wide: what the foundry, the old stonework, the citadel, the road and the
 * house left in the way. The crates of the war are in `yardProps.ts`. Feet at y = 0, up is negative.
 */
import type { CoverSet } from '../../../data/regionThemes';
import { FIGURE_HEX, PIT_HEX, PROP_GLOW_HEX, PROP_HEX, TILE_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Pen } from '../figureKit';
import { BRASS, CANVAS, CANVAS_DARK, CLOTH, COPPER, HOLE, INK, IRON, IRON_DARK, PAPER, RUST, SAND, STONE, STONE_DARK, WOOD, WOOD_DARK, box, boards, lighter, prop, sandbags, slab } from './propKit';
import { ANCIENT_COVER, HOSPITAL_COVER, PORT_COVER, VANGUARD_COVER } from './frontCovers';
import { COVER_STACK, type CoverLook } from './yardProps';

const GLASS = material(PROP_HEX.glass, 'metal', 1.3, 0.3);
const GLASS_DARK = material(PROP_HEX.glassDark, 'metal', 1.1, 0.3);
const MOSS = material(PROP_HEX.moss, 'cloth', 0.9);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.6);
const LEATHER = material(PROP_HEX.leather, 'cloth', 0.9);
const CORN = material(TILE_HEX.stalks, 'cloth', 0.9);

function crack(pen: Pen, x: number, y: number): void {
  pen.flat(FIGURE_HEX.hollow, [x - 9, y - 20, x + 4, y - 24, x + 10, y - 13, x + 3, y - 3, x - 7, y - 6]);
  pen.line(INK, 1.5, [x - 9, y - 20, x - 18, y - 28, x - 15, y - 35]);
  pen.line(INK, 1.5, [x + 10, y - 13, x + 20, y - 9, x + 23, y - 2]);
}

const FOUNDRY = prop<CoverLook>('cover_foundry', 74, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Ingots stacked crosswise, the last ones still warm.
    for (let row = 0; row < (cracked ? 2 : 4); row++) {
      const n = row % 2 ? 2 : 3;
      for (let i = 0; i < n; i++) box(pen, row === 3 ? RUST : IRON, -28 + i * (57 / n) + 1, -row * 12, 57 / n - 3, 11, row === 3 || (cracked && row === 1) ? 22 : 6);
    }
    if (!cracked) for (const x of [-18, 9]) pen.flat(PROP_GLOW_HEX.flame, [x, -66, x + 10, -66, x + 10, -62, x, -62], 0.7);
  } else if (variant === 1) {
    // Ladle on its cradle.
    slab(pen, IRON_DARK, -29, 0, 58, 9, 1);
    for (const x of [-27, 21]) slab(pen, IRON, x, -6, 6, 34, 1);
    pen.shape(RUST, [-24, -48, 24, -48, 18, -9, 10, -4, -10, -4, -18, -9], { round: 5 });
    pen.oval(IRON_DARK, 0, -48, 25, 10);
    if (cracked) pen.oval(HOLE, 0, -47, 20, 7);
    else {
      pen.dot(PROP_GLOW_HEX.flame, 0, -47, 20, 7);
      pen.dot(PROP_GLOW_HEX.flameCore, -4, -48, 11, 3.4);
    }
    pen.rivets(FIGURE_HEX.noiseBone, [-19, -36, 0, -35, 19, -36, -16, -16, 16, -16], 1.2);
  } else {
    // Gearbox of a dead press.
    box(pen, IRON, -29, 0, 58, 36, 22);
    pen.oval(IRON_DARK, -9, -19, 16, 16);
    for (let i = 0; i < 8; i++) pen.at(-9, -19, (i * Math.PI) / 4, () => slab(pen, COPPER, -3, -11, 6, 7, 0.6));
    pen.oval(BRASS, -9, -19, 6, 6);
    slab(pen, RUST, 13, -4, 11, 28, 2);
    if (!cracked) {
      slab(pen, COPPER, -20, -47, 9, 22, 2);
      slab(pen, COPPER, 4, -47, 9, 16, 2);
    }
  }
  if (cracked) crack(pen, 2, -4);
});

const STONEWORK = prop<CoverLook>('cover_stone', 72, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    box(pen, STONE_DARK, -30, 0, 32, 25, 24);
    box(pen, STONE, 4, 0, 26, 31, 24);
    if (!cracked) pen.at(-13, -30, -0.09, () => box(pen, STONE, -15, 0, 30, 19, 15));
    pen.soft(MOSS, [-31, -46, -12, -50, 2, -45, -2, -36, -16, -33, -29, -37]);
  } else if (variant === 1) {
    // Drum of a fallen column.
    box(pen, STONE_DARK, -30, 0, 60, 13, 26);
    pen.shape(STONE, [-21, -62 + (cracked ? 24 : 0), 20, -56 + (cracked ? 26 : 0), 21, -22, -22, -22], { round: 2 });
    for (const x of [-13, -4, 5, 13]) pen.line(INK, 1.6, [x, -53 + (cracked ? 24 : 0), x, -24], 0.55);
    pen.oval(lighter(STONE), -0.5, -59 + (cracked ? 25 : 0), 20.5, 7);
    pen.soft(MOSS, [-24, -30, -10, -26, -13, -15, -27, -14]);
  } else {
    // Stone chest with its lid moved aside.
    box(pen, STONE, -30, 0, 60, 27, 25);
    pen.flat(FIGURE_HEX.hollow, [-23, -48, 23, -48, 25, -31, -25, -31]);
    if (!cracked) pen.at(5, -31, 0.1, () => box(pen, STONE_DARK, -30, 0, 54, 8, 22));
    pen.line(INK, 1.2, [-22, -20, 22, -20], 0.6);
    pen.line(INK, 1.2, [-22, -7, 22, -7], 0.6);
    pen.soft(MOSS, [12, -9, 29, -14, 30, 0, 9, 1]);
  }
  if (cracked) crack(pen, -2, -2);
});

function prism(pen: Pen, x: number, h: number, w: number, lean: number): void {
  pen.shape(GLASS, [x - w, 0, x - w * 0.8 + lean * 0.7, -h * 0.72, x + lean, -h, x + 1, -h * 0.1, x, 1], { round: 0.4 });
  pen.shape(GLASS_DARK, [x, 1, x + 1, -h * 0.1, x + lean, -h, x + w * 0.9 + lean * 0.7, -h * 0.66, x + w, 0], { round: 0.4 });
  pen.line(PIT_HEX.frostLight, 1.1, [x + lean, -h, x + 1, -h * 0.1], 0.8);
}

const GLASSWORK = prop<CoverLook>('cover_glass', 86, [PROP_GLOW_HEX.rune], (pen, _m, { variant, cracked }) => {
  const k = cracked ? 0.5 : 1;
  if (variant === 0) {
    prism(pen, -4, 80 * k, 13, 5);
    prism(pen, -20, 50 * k, 10, -7);
    prism(pen, 18, 58 * k, 11, 8);
    prism(pen, 6, 30, 9, 2);
  } else if (variant === 1) {
    // One of the hanging needles came down and stuck here.
    box(pen, STONE_DARK, -28, 0, 56, 10, 22);
    pen.shape(GLASS, [-15, -14, -21, -58 * k, -8, -76 * k, 1, -16], { round: 0.6 });
    pen.shape(GLASS_DARK, [1, -16, -8, -76 * k, 15, -66 * k, 17, -15], { round: 0.6 });
    pen.line(PROP_GLOW_HEX.rune, 1.6, [-1, -18, -4, -56 * k]);
    pen.soft(LINEN, [-30, 1, -22, -13, 0, -17, 22, -12, 30, 0]);
  } else {
    box(pen, GLASS_DARK, -29, 0, 58, 32, 24);
    pen.line(PIT_HEX.frostLight, 1.2, [-24, -29, -8, -13, -14, -3], 0.8);
    pen.line(PIT_HEX.frostLight, 1.2, [8, -31, 20, -18, 13, -4], 0.8);
    pen.soft(LINEN, [-31, -32, -26, -57, 0, -61, 27, -56, 31, -31, 18, -26, 6, -31, -10, -25]);
    if (!cracked) prism(pen, 13, 74, 8, 4);
  }
  if (cracked) crack(pen, 0, -2);
});

function suitcase(pen: Pen, x: number, y: number, w: number, h: number, m = LEATHER): void {
  box(pen, m, x, y, w, h, 6);
  for (const bx of [x + w * 0.2, x + w * 0.74]) slab(pen, WOOD_DARK, bx, y, 3, h, 0.2);
  pen.wire(PROP_HEX.shell, 1.6, [x + w * 0.4, y - h - 5, x + w * 0.42, y - h - 10, x + w * 0.58, y - h - 10, x + w * 0.6, y - h - 5]);
}

/** What the people of the Salinar could not carry any further. */
const ROAD = prop<CoverLook>('cover_road', 74, [], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Handcart on its side.
    pen.shape(WOOD_DARK, [-30, -8, 27, -14, 30, -50, -26, -46], { round: 1 });
    boards(pen, -28, -10, 55, 36, 4);
    for (const x of [-14, 17]) {
      pen.oval(WOOD, x, -15, 15, 15);
      pen.oval(HOLE, x, -15, 11, 11);
      for (let i = 0; i < 3; i++) pen.at(x, -15, i * 1.05, () => slab(pen, WOOD, -12, 1.4, 24, 2.8, 0.2));
      pen.oval(IRON, x, -15, 3.4, 3.4);
    }
    if (!cracked) suitcase(pen, -22, -48, 25, 14);
  } else if (variant === 1) {
    suitcase(pen, -30, 0, 32, 23);
    suitcase(pen, 3, 0, 27, 29, CANVAS_DARK);
    if (!cracked) {
      suitcase(pen, -20, -30, 38, 18, CLOTH);
      pen.soft(CANVAS, [-8, -58, 14, -61, 25, -52, 18, -45, -6, -47]);
    }
  } else {
    // Corn bound in sheaves on a low wall of sacks.
    sandbags(pen, -31, 0, 4);
    sandbags(pen, -24, -9, 3);
    for (const [x, lean] of [[-15, -5], [2, 1], [17, 6]] as const) {
      if (cracked && x !== 2) continue;
      pen.shape(CORN, [x - 5, -16, x - 11 + lean, -57, x - 3 + lean, -68, x + 5 + lean, -64, x + 11 + lean, -55, x + 5, -16], { round: 1.4 });
      for (const dx of [-5, 0, 5]) pen.line(INK, 0.9, [x + dx * 0.5, -20, x + dx + lean, -60], 0.5);
      slab(pen, SAND, x - 7 + lean * 0.4, -33, 14, 4, 0.8);
    }
  }
  if (cracked) crack(pen, 0, -2);
});

/** Furniture of a house where nobody has moved a chair in years. */
const HOME = prop<CoverLook>('cover_home', 76, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore], (pen, _m, { variant, cracked }) => {
  if (variant === 0) {
    // Armchair with a blanket.
    pen.shape(CLOTH, [-24, -20, -26, -58, -14, -70, 14, -70, 26, -58, 24, -20], { round: 5 });
    pen.rivets(PROP_HEX.shell, [-12, -56, 0, -58, 12, -56, -6, -46, 6, -46], 1.1);
    box(pen, lighter(CLOTH, 0.08), -20, -8, 40, 14, 16);
    for (const x of [-30, 18]) box(pen, CLOTH, x, 0, 12, 30, 16);
    if (!cracked) pen.soft(LINEN, [10, -72, 28, -62, 31, -30, 21, -26, 17, -48, 6, -60]);
  } else if (variant === 1) {
    // Sideboard with the good plates and a lamp.
    box(pen, WOOD, -30, 0, 60, 34, 20);
    for (const x of [-26, 3]) {
      slab(pen, WOOD_DARK, x, -5, 23, 24, 0.6);
      pen.dot(PROP_HEX.shell, x === -26 ? -6 : 7, -17, 1.8);
    }
    if (!cracked) {
      for (const x of [-20, -7]) {
        pen.oval(PAPER, x, -43, 7, 7);
        pen.oval(LINEN, x, -43, 4, 4);
      }
      slab(pen, BRASS, 13, -38, 5, 12, 1);
      pen.flat(PROP_GLOW_HEX.flame, [6, -50, 11, -64, 20, -64, 25, -50]);
      pen.flat(PROP_GLOW_HEX.flameCore, [11, -51, 13, -59, 18, -59, 20, -51]);
    }
  } else {
    // Chest with two chairs on top, legs up.
    box(pen, WOOD_DARK, -30, 0, 60, 25, 24);
    for (const x of [-23, 17]) slab(pen, BRASS, x, 0, 5, 25, 0.4);
    slab(pen, BRASS, -5, -12, 10, 9, 1);
    if (!cracked) {
      for (const x of [-16, 12]) {
        slab(pen, WOOD, x - 11, -34, 24, 5, 0.8);
        for (const dx of [-9, 8]) slab(pen, WOOD, x + dx, -38, 4, 26, 0.8);
        slab(pen, WOOD, x - 9, -46, 20, 3, 0.4);
      }
    }
  }
  if (cracked) crack(pen, 0, -2);
});

/**
 * The long table, one piece for each cell. `variant`: 1 when it is the near side, with the cloth hanging; plus 2 and 4
 * for the left and right ends.
 */
const TABLE_PIECE = prop<CoverLook>('cover_table', 64, [PROP_GLOW_HEX.flame, PROP_GLOW_HEX.flameCore], (pen, _m, { variant, cracked }) => {
  const near = (variant & 1) === 1;
  const x0 = variant & 2 ? -30 : -33;
  const x1 = variant & 4 ? 30 : 33;
  const top = near ? -90 : -34;
  if (near) {
    pen.flat(PROP_HEX.linenShade, [x0, -27, x1, -27, x1, -3, x0, -3]);
    for (let x = x0 + 5; x < x1; x += 9) {
      pen.line(INK, 1.4, [x, -24, x + 1, -5], 0.3);
      pen.line(PROP_HEX.linen, 2.2, [x + 4, -25, x + 4, -4], 0.6);
    }
    pen.flat(PROP_HEX.shell, [x0, -6, x1, -6, x1, -3, x0, -3], 0.7);
  }
  pen.flat(PROP_HEX.linen, near ? [x0, top, x1, top, x1, -26, x0, -26] : [x0, top - 28, x1, top - 28, x1, 6, x0, 6]);
  const py = near ? -42 : -46;
  pen.dot(INK, 1, py + 2, 15, 9.5, 0.3);
  pen.oval(PAPER, 0, py, 14, 9);
  pen.oval(LINEN, 0, py, 9, 5.6);
  pen.line(PROP_HEX.rim, 1.8, [-20, py - 5, -20, py + 6]);
  pen.line(PROP_HEX.rim, 1.8, [20, py - 5, 20, py + 6]);
  if (!near && !cracked) {
    slab(pen, BRASS, -2, -14, 4, 12, 0.4);
    pen.flat(PROP_GLOW_HEX.flame, [-3, -26, 0, -37, 3, -26]);
    pen.dot(PROP_GLOW_HEX.flameCore, 0, -28, 1.6, 3);
  }
  if (cracked) {
    pen.flat(PROP_HEX.cloth, [-13, py - 4, 6, py - 9, 17, py + 4, 2, py + 12, -9, py + 7], 0.85);
    pen.line(INK, 1.6, [-10, py - 8, 0, py, 12, py + 7]);
  }
}, { width: 84, height: 112, originX: 42, originY: 98 });

export const COVERS: Readonly<Record<CoverSet, Figure<CoverLook>>> = {
  war: COVER_STACK, foundry: FOUNDRY, stone: STONEWORK, glass: GLASSWORK, road: ROAD, home: HOME, table: TABLE_PIECE,
  front: VANGUARD_COVER, hospital: HOSPITAL_COVER, port: PORT_COVER, ancient: ANCIENT_COVER,
};
