/**
 * Remaining trail scenes (`src/data/roomTrails.ts`): lamplighter, teacher, bearer and violinist.
 * Each tuple holds three story objects and the person at the end. Feet at y = 0, up is negative.
 */
import { FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { Figure } from '../../atlas/figureBodies';
import { material, type Material, type Pen } from '../figureKit';
import {
  BRASS, BRICK, CANVAS, CANVAS_DARK, CLOTH, COPPER, FLAME_GLOW, HOLE, INK, IRON, IRON_DARK,
  OLIVE, PAPER, RUST, SAND, STONE, STONE_DARK, WOOD, WOOD_DARK, box, crate, lantern, lighter, prop, slab,
} from './propKit';

type Scenes = readonly [Figure<unknown>, Figure<unknown>, Figure<unknown>, Figure<unknown>];
const TRAIL_CELL = { width: 180, height: 140, originX: 90, originY: 112 };
const scene = (id: string, height: number, body: (pen: Pen) => void, glow: readonly string[] = []): Figure<unknown> =>
  prop<unknown>(`trail_${id}`, height, glow, body, TRAIL_CELL);

const SKIN = material(FIGURE_HEX.nameSkin, null, 0.7);
const LEATHER = material(PROP_HEX.leather, 'cloth', 0.9);
const LINEN = material(PROP_HEX.linen, 'cloth', 0.8);
const LINEN_SHADE = material(PROP_HEX.linenShade, 'cloth', 0.85);
const GLASS = material(PROP_HEX.glass, 'metal', 0.75);
const COAT_BLUE = material(FIGURE_HEX.noiseCoatBlue, 'cloth', 0.85);
const COAT_DARK = material(FIGURE_HEX.noiseCoat, 'cloth', 0.85);
const HAIR_GREY = material(FIGURE_HEX.hairGrey, 'cloth', 0.7);
const HAIR_BROWN = material(FIGURE_HEX.hairChestnut, 'cloth', 0.7);

function paperTag(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.shape(PAPER, [x, y, x + w, y + 1, x + w - 1, y + h, x - 1, y + h - 1], { round: 1 });
  pen.dot(PROP_HEX.shell, x + 3, y + h * 0.45, 1.3);
  pen.line(INK, 1, [x + 6, y + h * 0.36, x + w - 3, y + h * 0.4], 0.75);
  pen.line(INK, 0.9, [x + 6, y + h * 0.68, x + w - 5, y + h * 0.72], 0.65);
}

function scoreSheet(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.shape(PAPER, [x, y, x + w, y - 1, x + w + 1, y + h - 1, x + 1, y + h], { round: 0.6 });
  for (let i = 1; i <= 3; i++) {
    const ly = y + (h * i) / 4;
    pen.line(INK, 0.7, [x + 2, ly, x + w - 2, ly - 0.5], 0.6);
  }
}

// ---------------------------------------------------------------- Evaristo Nogal, lamplighter

export const LAMPLIGHTER: Scenes = [
  scene('farolero_pole', 74, (pen) => {
    // Broken street lamp post stump and fallen glass shards.
    box(pen, STONE_DARK, 16, 6, 36, 12, 8);
    slab(pen, IRON_DARK, 24, -4, 20, 14, 2);
    pen.shape(IRON, [28, -56, 33, -62, 37, -54, 41, -60, 42, -16, 26, -16], { round: 0.8 });
    for (const x of [31, 37]) pen.line(INK, 0.9, [x, -54, x, -18], 0.55);
    for (const [x, y] of [[6, 8], [16, 12], [54, 10], [62, 5]] as const) pen.shape(GLASS, [x, y, x + 6, y - 2, x + 4, y + 3], { round: 0.4 });
    // Long hooked pole leaning diagonally against the stump.
    pen.limb(WOOD, [-66, 10, 50, -60], 5.5, 4);
    pen.limb(WOOD_DARK, [-66, 10, -24, -15], 7.5, 6);
    pen.limb(BRASS, [42, -55, 51, -61], 5, 4.5);
    pen.wire(PROP_HEX.iron, 2.8, [50, -60, 63, -68, 70, -61, 63, -53, 57, -56]);
    pen.oval(IRON_DARK, 55, -66, 3.5, 4.5);
    // Carved letters along the thick handle.
    for (let i = 0; i < 6; i++) {
      const lx = -58 + i * 5.2;
      const ly = 5 - i * 3.1;
      pen.line(PROP_HEX.paper, 1.2, [lx, ly - 1.5, lx + 3, ly - 3.2], 0.85);
    }
    for (let i = 0; i < 4; i++) {
      const lx = -54 + i * 5.5;
      const ly = 7 - i * 3.2;
      pen.line(PROP_HEX.paper, 1, [lx, ly - 1, lx + 2.6, ly - 2.4], 0.75);
    }
  }),

  scene('farolero_matches', 46, (pen) => {
    // Cracked paving strip so the line of forty matches reads cleanly.
    pen.shape(STONE_DARK, [-78, -28, 76, -28, 80, 18, -80, 18], { round: 2 });
    pen.line(INK, 1, [-34, -28, -38, 18], 0.55);
    pen.line(INK, 1, [26, -28, 30, 18], 0.55);
    // Empty matchbox sleeve and pulled-out drawer on the left.
    box(pen, BRICK, -68, -16, 26, 10, 10);
    pen.flat(PROP_HEX.paper, [-65, -24, -46, -24, -45, -18, -64, -18], 0.85);
    pen.line(INK, 1, [-62, -21, -48, -21], 0.7);
    slab(pen, IRON_DARK, -68, -16, 26, 3.5, 0.4);
    box(pen, WOOD, -44, -14, 22, 8, 9);
    pen.shape(HOLE, [-41, -29, -24, -29, -23, -22, -42, -22], { round: 0.4, edge: false });
    // Forty burnt matches in four straight rows of ten.
    for (let r = 0; r < 4; r++) {
      const y = -10 + r * 8.2;
      for (let c = 0; c < 10; c++) {
        const x = -66 + c * 14.2 + (r % 2) * 1.2;
        const tilt = ((r + c) % 3 - 1) * 0.8;
        pen.line(PROP_HEX.straw, 1.8, [x, y + tilt, x + 8.5, y - 0.6 - tilt], 0.9);
        pen.dot(INK, x + 9.2, y - 0.8 - tilt, 1.8, 1.3);
        pen.dot(FIGURE_HEX.hollow, x + 10.2, y - 0.9 - tilt, 2.2, 1, 0.45);
      }
    }
  }),

  scene('farolero_lantern', 84, (pen) => {
    // Bent iron street post with a broken upper bracket.
    box(pen, STONE_DARK, -26, 6, 42, 11, 8);
    pen.limb(IRON_DARK, [-6, -2, -10, -42, 4, -80], 8.5, 5.5);
    pen.wire(PROP_HEX.iron, 2.2, [4, -78, 18, -82, 24, -74]);
    pen.oval(RUST, -7, -28, 5, 4);
    // Rag bow tied very low on the shaft.
    pen.soft(CLOTH, [-24, -30, -10, -34, -2, -26, -12, -22, -24, -24]);
    pen.soft(CLOTH, [-12, -24, -18, -10, -11, -8, -6, -22]);
    pen.soft(CLOTH, [-6, -24, 4, -12, 10, -15, 0, -26]);
    pen.wire(PROP_HEX.cloth, 2, [-6, -28, 14, -27]);
    // Lit storm lantern hanging at a child's eye level.
    lantern(pen, 15, -2, true, 1.35);
    // Hanging paper tag beside the lantern.
    pen.wire(PROP_HEX.sand, 1.1, [4, -26, 36, -22]);
    paperTag(pen, 28, -22, 22, 14);
  }, FLAME_GLOW),

  scene('farolero_himself', 72, (pen) => {
    // Low stone and brick wall behind him.
    box(pen, STONE_DARK, -64, 2, 126, 44, 10);
    for (const y of [-12, -26]) pen.line(INK, 0.9, [-62, y, 60, y], 0.55);
    for (const [x, y] of [[-42, -34], [-8, -20], [34, -34], [18, -6]] as const) slab(pen, BRICK, x, y, 16, 8, 0.8);
    // Old man seated against the wall in heavy coat and cap.
    pen.limb(COAT_DARK, [-14, -10, 12, -10, 26, 6], 13, 9);
    pen.limb(COAT_DARK, [-6, -8, 18, -4, 34, 8], 12, 8.5);
    for (const [x, y] of [[24, 6], [34, 8]] as const) pen.shape(IRON_DARK, [x - 5, y - 4, x + 7, y - 3, x + 10, y + 4, x - 5, y + 4], { round: 2 });
    pen.soft(COAT_BLUE, [-30, -4, -32, -34, -20, -48, -2, -46, 8, -28, 4, -6]);
    pen.line(INK, 1, [-18, -40, -14, -10], 0.65);
    pen.line(INK, 1, [-6, -38, -2, -12], 0.55);
    pen.oval(SKIN, -10, -56, 10, 10);
    pen.oval(HAIR_GREY, -18, -56, 4, 5.5);
    pen.shape(COAT_DARK, [-21, -58, -18, -68, -2, -68, 4, -59, -4, -58], { round: 2.5 });
    pen.shape(IRON_DARK, [-4, -61, 8, -58, 6, -55, -5, -57], { round: 1 });
    // Both arms and hands holding the lit lantern on his lap.
    pen.limb(COAT_BLUE, [-22, -38, -8, -24, 6, -20], 9.5, 7);
    pen.limb(COAT_BLUE, [0, -38, 10, -24, 18, -20], 9, 6.8);
    lantern(pen, 13, -10, true, 1.15);
    pen.oval(SKIN, 5, -19, 4.2, 3.4);
    pen.oval(SKIN, 21, -19, 4.2, 3.4);
    // Empty milk glass beside him.
    pen.shape(GLASS, [46, -14, 56, -14, 54, 4, 48, 4], { round: 1 });
    pen.oval(PAPER, 51, 2, 3.2, 1.4);
    pen.oval(GLASS, 51, -14, 5, 1.8);
  }, FLAME_GLOW),
];

// ---------------------------------------------------------------- Irene Cobos, teacher

export const TEACHER: Scenes = [
  scene('maestra_rope', 48, (pen) => {
    // Low stone threshold underneath so the coiled rope stands out.
    pen.shape(STONE_DARK, [-74, -40, 74, -40, 78, 16, -78, 16], { round: 2 });
    pen.line(INK, 0.9, [-72, -12, 74, -12], 0.45);
    // Three wide S-loops of hemp rope.
    const row1: number[] = [-64, -30, -44, -32, -24, -32, -4, -31, 16, -32, 36, -31, 56, -29];
    const row2: number[] = [56, -29, 66, -20, 56, -11, 36, -11, 16, -10, -4, -11, -24, -11, -44, -11, -62, -9];
    const row3: number[] = [-62, -9, -70, 0, -58, 9, -38, 10, -18, 9, 2, 10, 22, 9, 42, 8, 52, 6];
    pen.wire(PROP_HEX.sand, 4.2, [...row1, ...row2.slice(2), ...row3.slice(2)]);
    // Exactly 23 visible knots along the three runs (8 + 8 + 7 = 23).
    const knots: readonly (readonly [number, number])[] = [
      [-60, -30], [-44, -32], [-28, -32], [-12, -31], [4, -31], [20, -32], [36, -31], [52, -30],
      [54, -11], [38, -11], [22, -10], [6, -11], [-10, -11], [-26, -11], [-42, -11], [-58, -9],
      [-56, 9], [-40, 10], [-24, 9], [-8, 10], [8, 10], [24, 9], [40, 8],
    ];
    for (const [kx, ky] of knots) {
      pen.oval(SAND, kx, ky, 4.2, 3.2);
      pen.line(INK, 0.9, [kx - 2, ky - 2, kx + 2, ky + 2], 0.7);
    }
    // School tag tied to the end.
    paperTag(pen, 50, -1, 24, 14);
  }),

  scene('maestra_list', 72, (pen) => {
    // Stone prop behind and leaning wooden board.
    box(pen, STONE_DARK, -52, 6, 32, 18, 8);
    pen.limb(WOOD_DARK, [28, 6, 12, -52], 6, 5);
    box(pen, WOOD, -44, 6, 88, 70, 5);
    slab(pen, IRON, -14, -60, 28, 7, 1);
    // Wet list pinned to the board.
    pen.soft(PAPER, [-36, -58, 36, -58, 37, -2, 24, 2, -34, 1]);
    pen.dot(PROP_HEX.linenShade, 20, -10, 13, 9, 0.55);
    pen.dot(PROP_HEX.glass, 26, -4, 9, 5, 0.35);
    pen.dot(PROP_HEX.linenShade, -20, -44, 10, 6, 0.4);
    // 23 short name lines (12 left, 11 right), each with a tick.
    for (let i = 0; i < 23; i++) {
      const col = i < 12 ? 0 : 1;
      const row = col === 0 ? i : i - 12;
      const x = col === 0 ? -30 : 4;
      const y = -52 + row * 4.4;
      pen.line(INK, 1.1, [x, y, x + 17, y], 0.78);
      pen.line(PROP_HEX.cloth, 1.3, [x + 20, y - 0.5, x + 22, y + 1.4, x + 26, y - 2.4], 0.9);
    }
  }),

  scene('maestra_hopscotch', 52, (pen) => {
    // Paving stones in perspective.
    pen.shape(STONE_DARK, [-74, 16, -42, -46, 42, -46, 74, 16], { round: 2 });
    pen.line(INK, 0.9, [-58, -14, 58, -14], 0.45);
    pen.line(INK, 0.9, [0, -46, 0, 16], 0.35);
    // Perspective chalk hopscotch grid (squares 1..9 + top arc).
    const c = PROP_HEX.paper;
    const chalk = (pts: readonly number[]): void => pen.line(c, 2.2, pts, 0.88);
    // Front single squares 1, 2, 3.
    chalk([-16, 12, 16, 12, 14, 2, -14, 2, -16, 12]);
    chalk([-14, 2, 14, 2, 12, -8, -12, -8]);
    chalk([-12, -8, 12, -8, 10, -17, -10, -17]);
    // Double squares 4-5.
    chalk([-22, -17, 22, -17, 20, -25, -20, -25, -22, -17]);
    chalk([0, -17, 0, -25]);
    // Single square 6.
    chalk([-10, -25, 10, -25, 9, -32, -9, -32, -10, -25]);
    // Top double/last square 7-8 + arch.
    chalk([-19, -32, 19, -32, 17, -41, -17, -41, -19, -32]);
    chalk([0, -32, 0, -41]);
    // Numbers as chalk strokes.
    pen.line(c, 1.4, [0, 5, 0, 9], 0.8);
    for (const dx of [-2, 2]) pen.line(c, 1.3, [dx, -5, dx, -1], 0.8);
    for (const dx of [-3, 0, 3]) pen.line(c, 1.2, [dx, -14, dx, -10], 0.8);
    pen.line(c, 1.2, [-12, -23, -10, -19, -8, -23], 0.8);
    pen.line(c, 1.2, [10, -23, 10, -19], 0.8);
    pen.line(c, 1.2, [0, -30, 0, -27], 0.8);
    // Scuffed foot prints up to the end and a flat stone in the last square.
    for (const [x, y] of [[-4, 6], [3, -4], [-10, -21], [2, -28]] as const) pen.oval(HOLE, x, y, 4.5, 2);
    pen.oval(STONE, 9, -36.5, 6.2, 3.6);
    pen.shape(PAPER, [40, 2, 48, 0, 49, 4, 41, 6], { round: 0.8 });
  }),

  scene('maestra_herself', 92, (pen) => {
    // Standing wooden door frame with the door ajar.
    pen.shape(HOLE, [-42, -82, 20, -82, 20, 2, -42, 2], { round: 0.5, edge: false });
    slab(pen, WOOD_DARK, -50, 2, 10, 90, 1);
    slab(pen, WOOD_DARK, 18, 2, 10, 90, 1);
    slab(pen, WOOD_DARK, -56, -82, 88, 10, 1);
    pen.shape(WOOD, [18, -82, 58, -74, 58, 10, 18, 2], { round: 1 });
    for (const x of [30, 44]) pen.line(INK, 0.9, [x, -78, x, 5], 0.55);
    pen.oval(BRASS, 50, -36, 2.6, 2.6);
    // Chalk tally of 23 on the door wood, underlined twice.
    for (let i = 0; i < 23; i++) {
      const g = Math.floor(i / 5);
      const k = i % 5;
      const gx = 24 + (g % 2) * 16;
      const gy = -62 + Math.floor(g / 2) * 11;
      if (k === 4) pen.line(PROP_HEX.paper, 1.4, [gx - 1, gy + 7, gx + 12, gy + 1], 0.9);
      else pen.line(PROP_HEX.paper, 1.3, [gx + k * 3.1, gy, gx + k * 3.1, gy + 7], 0.9);
    }
    pen.line(PROP_HEX.paper, 1.4, [23, -31, 49, -29], 0.9);
    pen.line(PROP_HEX.paper, 1.4, [23, -27.5, 49, -25.5], 0.9);
    // Leather school satchel at her side.
    box(pen, LEATHER, -72, 6, 24, 18, 6);
    pen.shape(lighter(LEATHER, 0.12), [-72, -12, -48, -12, -50, -3, -70, -3], { round: 1 });
    pen.dot(PROP_HEX.shell, -60, -4, 1.8);
    pen.wire(PROP_HEX.leather, 2, [-70, -14, -64, -22, -50, -14]);
    // Woman sitting with her back against the left frame, cardigan and long skirt.
    pen.soft(COAT_DARK, [-38, -10, -10, -12, 16, -2, 22, 10, -14, 12, -38, 8]);
    pen.line(INK, 1, [-18, -8, 6, 8], 0.65);
    pen.line(INK, 1, [-6, -10, 14, 4], 0.55);
    for (const [x, y] of [[18, 9], [25, 11]] as const) pen.shape(LEATHER, [x - 4, y - 3, x + 6, y - 2, x + 8, y + 3, x - 4, y + 3], { round: 1.5 });
    pen.soft(CLOTH, [-42, -8, -42, -36, -32, -46, -14, -44, -8, -26, -12, -8]);
    pen.shape(LINEN, [-28, -43, -20, -43, -22, -26, -26, -26], { round: 1 });
    pen.line(INK, 1, [-34, -36, -32, -12], 0.6);
    pen.oval(SKIN, -26, -54, 9.5, 9.5);
    pen.oval(HAIR_BROWN, -35, -55, 5, 6);
    pen.soft(HAIR_BROWN, [-36, -56, -34, -65, -20, -64, -18, -58, -28, -58]);
    pen.limb(CLOTH, [-36, -36, -26, -20, -12, -14], 8.5, 6.5);
    pen.limb(CLOTH, [-16, -36, -8, -22, 0, -14], 8, 6);
    pen.oval(SKIN, -10, -13, 3.8, 3);
    pen.oval(SKIN, 2, -13, 3.8, 3);
  }),
];

// ---------------------------------------------------------------- Mateo Rincón, stretcher bearer

export const BEARER: Scenes = [
  scene('camillero_stretcher', 46, (pen) => {
    // Iron feet under the stretcher.
    for (const [x, y] of [[-52, -2], [38, -14], [-38, 12], [54, 0]] as const) slab(pen, IRON_DARK, x, y, 5, 11, 0.8);
    // Back pole, canvas bed, front pole.
    pen.limb(WOOD_DARK, [-76, -14, 62, -32], 5, 5);
    pen.shape(CANVAS, [-58, -18, 42, -31, 56, -10, -44, 3], { round: 1.5 });
    pen.line(INK, 0.9, [-38, -10, 36, -20], 0.45);
    pen.limb(WOOD, [-64, 6, 76, -12], 5.5, 5.5);
    // Two cut leather straps with jagged gaps in the middle.
    pen.limb(LEATHER, [-32, -21, -24, -13], 4.2, 3.8);
    pen.limb(LEATHER, [-16, -1, -22, -8], 4.2, 3.8);
    pen.limb(LEATHER, [4, -26, 12, -18], 4.2, 3.8);
    pen.limb(LEATHER, [20, -6, 14, -13], 4.2, 3.8);
    // Sewn name patch on the canvas.
    pen.shape(PAPER, [22, -25, 44, -28, 48, -17, 26, -14], { round: 0.8 });
    pen.line(INK, 1, [27, -21, 42, -23], 0.75);
    pen.line(INK, 0.9, [29, -18, 41, -19.5], 0.65);
  }),

  scene('camillero_bandages', 78, (pen) => {
    // Two rifles stuck bayonet-first in the ground.
    for (const [x, lean] of [[-68, -4], [68, 4]] as const) {
      pen.oval(STONE_DARK, x, 6, 11, 4.5);
      pen.limb(IRON_DARK, [x, 4, x + lean * 0.5, -30], 3, 3.5);
      pen.limb(WOOD_DARK, [x + lean * 0.4, -24, x + lean, -74], 5, 8);
      pen.wire(PROP_HEX.iron, 1.4, [x + lean * 0.7, -54, x + lean * 0.7 + (lean < 0 ? 4 : -4), -48]);
    }
    // Sagging washing line between the stocks.
    pen.wire(PROP_HEX.sand, 2, [-66, -64, -24, -56, 24, -56, 66, -64]);
    // Seven hanging bandages in strict order from cleanest white to stained brown.
    const shades: readonly Material[] = [PAPER, LINEN, LINEN_SHADE, SAND, CANVAS, CANVAS_DARK, RUST];
    for (let i = 0; i < 7; i++) {
      const x = -51 + i * 17;
      const topY = -61 + Math.cos(((i - 3) / 3) * 1.1) * 5;
      const botY = -16 + (i % 2) * 4;
      pen.soft(shades[i], [x - 5.5, topY, x + 5.5, topY, x + 6.5, (topY + botY) / 2, x + 4.5, botY, x - 5, botY - 1, x - 6.5, (topY + botY) / 2]);
      pen.line(INK, 0.8, [x - 4, topY + 14, x + 4, topY + 16], 0.45);
      pen.line(INK, 0.8, [x - 4, topY + 28, x + 3, topY + 26], 0.45);
      slab(pen, WOOD, x - 1.4, topY + 2, 2.8, 5, 0.4);
    }
  }),

  scene('camillero_canteens', 56, (pen) => {
    // Ammunition box platform.
    crate(pen, -60, 8, 120, 24, 14, WOOD);
    // Left: full upright canteen with scratched mark.
    pen.oval(OLIVE, -24, -36, 17, 15);
    pen.strap(PROP_HEX.canvasDark, 2.2, [-40, -36, -8, -36]);
    slab(pen, IRON, -28, -50, 8, 6, 1);
    slab(pen, BRASS, -29, -55, 10, 4, 1);
    pen.wire(PROP_HEX.iron, 1, [-20, -54, -14, -49]);
    // Scratched "para él" strokes on the full canteen.
    pen.line(PROP_HEX.paper, 1.3, [-33, -41, -15, -42], 0.9);
    pen.line(PROP_HEX.paper, 1.1, [-30, -37, -18, -38], 0.8);
    // Right: dented empty canteen lying down and open.
    pen.soft(IRON, [10, -28, 14, -40, 26, -42, 34, -36, 44, -41, 50, -32, 46, -24, 16, -23]);
    pen.line(INK, 1.2, [27, -41, 33, -34, 41, -39], 0.8);
    pen.oval(IRON_DARK, 11, -33, 3.5, 5.5);
    pen.oval(HOLE, 10, -33, 2.2, 3.8);
    pen.wire(PROP_HEX.iron, 1.1, [10, -38, 4, -31, 2, -26]);
    pen.oval(BRASS, 2, -25, 3.2, 2.2);
  }),

  scene('camillero_himself', 46, (pen) => {
    // Stretcher resting flat on the floor.
    for (const x of [-58, 52]) slab(pen, IRON_DARK, x, 10, 6, 12, 0.8);
    pen.limb(WOOD_DARK, [-78, -14, 78, -14], 5, 5);
    pen.shape(CANVAS, [-64, -15, 62, -15, 64, 0, -64, 0], { round: 1.5 });
    // Head on a rolled pack, olive shoulders and medic armband.
    pen.oval(CANVAS_DARK, -50, -18, 11, 7);
    pen.oval(SKIN, -46, -27, 9.5, 9);
    pen.soft(HAIR_BROWN, [-56, -28, -54, -36, -42, -37, -38, -32, -48, -32]);
    pen.soft(OLIVE, [-38, -12, -36, -28, -16, -28, -14, -12]);
    pen.limb(OLIVE, [-28, -22, -18, -12, -6, -10], 9, 7);
    pen.shape(PAPER, [-28, -21, -20, -20, -18, -12, -26, -13], { round: 0.6 });
    pen.line(PROP_HEX.cloth, 1.8, [-23, -19.5, -23, -14]);
    pen.line(PROP_HEX.cloth, 1.8, [-25.5, -16.8, -20.5, -16.8]);
    pen.oval(SKIN, -3, -10, 4, 3.2);
    // Boots sticking out at the right end.
    pen.limb(OLIVE, [28, -14, 52, -14], 12, 10);
    pen.shape(IRON_DARK, [50, -26, 62, -26, 64, -8, 52, -8], { round: 2.5 });
    pen.shape(IRON_DARK, [56, -22, 68, -22, 70, -4, 58, -4], { round: 2.5 });
    // Tunic of the other army (CLOTH) draped over him to the chest.
    pen.soft(CLOTH, [-22, -28, 36, -26, 44, -14, 40, -2, -18, -2, -24, -14]);
    pen.limb(CLOTH, [2, -14, 8, -2, 14, 6], 8.5, 6.5);
    pen.line(INK, 1, [-12, -22, 32, -20], 0.6);
    pen.line(INK, 1, [-10, -12, 34, -11], 0.55);
    pen.rivets(PROP_HEX.shell, [-6, -24, 6, -23, 18, -22], 1.3);
    pen.limb(WOOD, [-78, 4, 78, 4], 5.5, 5.5);
  }),
];

// ---------------------------------------------------------------- Celia Montiel, second violin

export const VIOLIN: Scenes = [
  scene('violin_stand', 88, (pen) => {
    // Mud patch around the sunken right leg.
    pen.oval(WOOD_DARK, 24, 6, 26, 8);
    pen.oval(STONE_DARK, 28, 8, 16, 4.5);
    // Folding tripod music stand tilted to the right.
    pen.limb(IRON_DARK, [-32, 6, -2, -14], 4, 3.5);
    pen.limb(IRON_DARK, [-4, -4, -2, -14], 3.5, 3.5);
    pen.limb(IRON_DARK, [24, 6, -2, -14], 4, 3.5);
    pen.limb(IRON, [-2, -14, 10, -64], 4.2, 3.4);
    // Angled desk plate.
    pen.shape(IRON_DARK, [-24, -84, 38, -74, 34, -50, -28, -60], { round: 1.5 });
    pen.limb(IRON, [-28, -59, 34, -49], 3.5, 3.5);
    // Double-page score: left clean, right smeared with mud.
    pen.shape(PAPER, [-21, -85, 6, -80, 3, -56, -24, -61], { round: 0.6 });
    pen.shape(PAPER, [6, -80, 33, -75, 30, -51, 3, -56], { round: 0.6 });
    for (let i = 0; i < 4; i++) {
      const y = -78 + i * 5;
      pen.line(INK, 0.8, [-18, y, 2, y + 3.5], 0.7);
      pen.line(INK, 0.8, [9, y + 4.5, 28, y + 8], 0.5);
    }
    pen.soft(WOOD_DARK, [9, -74, 30, -72, 31, -54, 12, -55, 6, -65]);
    pen.dot(FIGURE_HEX.noiseRust, 22, -62, 7, 5, 0.65);
  }),

  scene('violin_crates', 56, (pen) => {
    // Four wooden crates in a half circle: three dusty, one clean with a cushion.
    crate(pen, -58, -14, 34, 20, 10, WOOD_DARK);
    pen.flat(PROP_HEX.stone, [-56, -44, -26, -44, -24, -34, -58, -34], 0.55);
    scoreSheet(pen, -48, -42, 14, 9);

    crate(pen, 18, -14, 34, 20, 10, WOOD_DARK);
    pen.flat(PROP_HEX.stone, [20, -44, 50, -44, 52, -34, 18, -34], 0.55);
    scoreSheet(pen, 28, -42, 14, 9);

    crate(pen, -76, 10, 36, 20, 10, WOOD_DARK);
    pen.flat(PROP_HEX.stone, [-74, -20, -42, -20, -40, -10, -76, -10], 0.55);
    scoreSheet(pen, -66, -18, 15, 9);

    // Fourth crate: clean warm wood, cloth cushion and score.
    crate(pen, 36, 10, 38, 20, 10, WOOD);
    pen.soft(CLOTH, [40, -21, 70, -21, 72, -13, 55, -11, 38, -13]);
    pen.line(INK, 0.9, [45, -17, 64, -17], 0.55);
    scoreSheet(pen, 54, -24, 15, 9);
  }),

  scene('violin_case', 50, (pen) => {
    // Open hardshell violin case lid behind.
    pen.shape(LEATHER, [-62, -46, 56, -46, 62, -16, -66, -16], { round: 6 });
    pen.shape(IRON_DARK, [-57, -41, 51, -41, 56, -19, -60, -19], { round: 4 });
    pen.line(PROP_HEX.shell, 1.4, [-42, -30, 38, -30], 0.75);
    // Lower open shell in front.
    pen.shape(LEATHER, [-68, -16, 64, -16, 68, 10, -64, 10], { round: 6 });
    // Lined with an olive uniform sleeve (buttoned cuff on the right).
    pen.soft(OLIVE, [-60, -12, 56, -12, 60, 4, -56, 4]);
    pen.line(INK, 0.9, [34, -11, 36, 4], 0.7);
    pen.rivets(PROP_HEX.shell, [42, -7, 48, -7, 54, -7], 1.2);
    // Empty recessed hourglass silhouette of the missing violin.
    pen.soft(HOLE, [-48, -9, -30, -11, -22, -7, -14, -10, -4, -6, 36, -6, 36, -2, -4, -2, -14, 2, -22, -1, -30, 3, -48, 1]);
    // Small paper note tucked beside the neck channel.
    paperTag(pen, 10, -13, 20, 11);
    for (const x of [-44, 42]) slab(pen, BRASS, x, 11, 8, 4, 0.8);
  }),

  scene('violin_herself', 82, (pen) => {
    // Crate she sits on.
    crate(pen, -38, 4, 48, 22, 12, WOOD);
    // Legs and worn boots.
    pen.limb(COAT_DARK, [-12, -16, 12, -14, 16, 8], 13, 9);
    pen.limb(COAT_DARK, [-18, -14, 2, -10, 6, 10], 12, 8.5);
    for (const [x, y] of [[6, 9], [16, 8]] as const) pen.shape(IRON_DARK, [x - 4, y - 3, x + 7, y - 2, x + 9, y + 4, x - 4, y + 4], { round: 2 });
    // Torso and coat draped over the shoulders.
    pen.soft(COAT_DARK, [-28, -14, -26, -44, -14, -56, 2, -52, 8, -32, 4, -14]);
    pen.soft(OLIVE, [-36, -18, -34, -48, -18, -58, 4, -54, 10, -34, -6, -32, -18, -16]);
    pen.line(INK, 1, [-24, -48, -22, -22], 0.65);
    pen.line(INK, 1, [-12, -46, -10, -24], 0.55);
    // Head tilted gently onto the violin.
    pen.oval(SKIN, -8, -64, 9.5, 9.5);
    pen.soft(HAIR_BROWN, [-18, -64, -16, -74, -2, -74, 2, -66, -10, -68]);
    pen.oval(HAIR_BROWN, -17, -61, 4.5, 5.5);
    // Violin held under her chin.
    pen.limb(WOOD_DARK, [10, -56, 36, -50], 3.5, 2.8);
    pen.soft(COPPER, [-8, -60, 2, -64, 8, -58, 16, -61, 18, -51, 8, -53, 0, -49, -10, -53]);
    pen.line(INK, 0.9, [-6, -56, 34, -50], 0.8);
    // Left hand supporting the neck, right hand holding the bow touching the floor.
    pen.limb(OLIVE, [-18, -46, 0, -40, 20, -50], 8, 6);
    pen.oval(SKIN, 22, -51, 3.8, 3.2);
    pen.limb(OLIVE, [-2, -46, 6, -30, 12, -18], 8.5, 6.2);
    pen.oval(SKIN, 13, -17, 4, 3.2);
    pen.wire(PROP_HEX.wood, 2.2, [13, -18, 48, 10]);
    pen.line(PROP_HEX.paper, 1.1, [14, -15, 46, 11], 0.85);
  }),
];
