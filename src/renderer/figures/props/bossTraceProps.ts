/**
 * What a boss left in its room when it is not there this time (`src/data/roomClimax.ts`). Things somebody used, painted
 * with the materials of the place. Feet at y = 0, up is negative. Nothing here gives light.
 */
import { BLOOD_DARK_HEX, FIGURE_HEX, PROP_HEX } from '../../../data/visualPalette';
import type { MidBossId } from '../../../data/roomClimax';
import type { Figure } from '../../atlas/figureBodies';
import type { Pen } from '../figureKit';
import { BRASS, box, boards, CANVAS_DARK, CLOTH, HOLE, INK, IRON, IRON_DARK, OLIVE, PAPER, prop, RUST, slab, STONE, STONE_DARK, WOOD, WOOD_DARK } from './propKit';

const trace = (id: string, height: number, paint: (pen: Pen) => void): Figure<null> => prop<null>(`trace_${id}`, height, [], (pen) => paint(pen));

/** Plank seat with two iron legs. */
function bench(pen: Pen, x: number, y: number, w: number): void {
  for (const lx of [x + 4, x + w - 8]) slab(pen, IRON_DARK, lx, y, 4, 15, 0.5);
  box(pen, WOOD, x, y - 13, w, 4, 9);
  pen.line(INK, 0.8, [x + 3, y - 21, x + w - 3, y - 21], 0.5);
}

/** Lines of handwriting, each of a different length. */
function writing(pen: Pen, x: number, y: number, w: number, rows: number, step: number): void {
  for (let i = 0; i < rows; i++) pen.line(INK, 0.8, [x, y + i * step, x + w * (0.55 + ((i * 7) % 5) * 0.1), y + i * step + ((i % 3) - 1) * 0.5], 0.7);
}

/** The hole in the wall, welded shut from this side, and the mask of whoever did it. */
const WELDED_PLATE = trace('breach_foreman', 96, (pen) => {
  pen.shape(HOLE, [-46, -84, 40, -88, 48, -12, -50, -8], { round: 6, edge: false });
  pen.shape(RUST, [-42, -80, 2, -84, 4, -10, -46, -8], { round: 1 });
  pen.shape(IRON, [0, -86, 38, -82, 44, -14, 2, -10], { round: 1 });
  for (const seam of [[-42, -80, 2, -84, 38, -82, 44, -14, 2, -10, -46, -8, -42, -80], [1, -84, 3, -10]]) {
    pen.line(PROP_HEX.ironDark, 5, seam, 0.9);
    pen.line(FIGURE_HEX.noiseBone, 1.3, seam, 0.55);
  }
  for (const y of [-66, -44, -26]) pen.line(INK, 0.9, [-36, y, -8, y - 3], 0.55);
  pen.wire(PROP_HEX.iron, 1.6, [52, -76, 58, -72, 58, -64]);
  pen.shape(IRON_DARK, [49, -64, 68, -64, 70, -44, 64, -33, 53, -33, 47, -44], { round: 3 });
  pen.shape(HOLE, [52, -57, 65, -57, 65, -49, 52, -49], { round: 1 });
  pen.line(FIGURE_HEX.noiseBone, 0.9, [54, -55, 61, -55], 0.4);
  pen.wire(PROP_HEX.ironDark, 3, [16, -3, 34, -9, 52, -1, 66, -5]);
  slab(pen, BRASS, 62, -3, 16, 4, 1);
});

/** Two benches face to face and the floor worn between them. */
const TWO_BENCHES = trace('obsidian_pendulum', 40, (pen) => {
  for (let i = 0; i < 5; i++) pen.wire(PROP_HEX.stone, 1.4, [-24, -6 + i * 2.4, 0, 3 + i * 2.4, 24, -6 + i * 2.4]);
  for (const x of [-74, 34]) {
    bench(pen, x, 0, 40);
    slab(pen, WOOD_DARK, x + 2, -22, 36, 13, 1);
    boards(pen, x + 2, -22, 36, 13, 2);
  }
});

/** A furnace mouth gone cold and the seat of somebody who never sat. */
const COLD_FURNACE = trace('crucible_architect', 100, (pen) => {
  pen.shape(STONE, [-52, -92, 40, -92, 48, 0, -60, 0], { round: 3 });
  for (const y of [-72, -50, -28]) pen.line(INK, 1, [-54, y, 44, y], 0.45);
  for (const [x, y] of [[-34, -82], [6, -82], [30, -61], [-46, -39], [34, -14]]) pen.line(INK, 1, [x, y - 9, x, y + 9], 0.45);
  pen.shape(HOLE, [-34, -56, -24, -68, 12, -68, 22, -56, 22, -14, -34, -14], { round: 4 });
  pen.shape(IRON_DARK, [-37, -15, 25, -15, 28, -7, -40, -7], { round: 1 });
  pen.shape(STONE_DARK, [-26, -15, -14, -23, 0, -18, 10, -24, 18, -15], { round: 2 });
  for (const x of [50, 72]) pen.limb(WOOD_DARK, [x, -24, x + (x > 60 ? 3 : -3), 1], 4, 3.2);
  pen.limb(WOOD_DARK, [61, -22, 61, 4], 4, 3.2);
  pen.oval(WOOD, 61, -27, 18, 7);
  pen.line(INK, 0.8, [48, -28, 74, -27], 0.4);
});

/** The order of production, signed eleven times, under a ring of keys. */
const KEYS_AND_ORDER = trace('ashen_tyrant', 60, (pen) => {
  box(pen, IRON, -40, 0, 80, 26, 20);
  slab(pen, IRON_DARK, -34, -6, 32, 14, 0.6);
  slab(pen, IRON_DARK, 3, -6, 32, 14, 0.6);
  pen.shape(PAPER, [-26, -44, 10, -45, 13, -28, -28, -27], { round: 0.6 });
  writing(pen, -22, -41, 28, 6, 2.2);
  pen.wire(PROP_HEX.iron, 2.2, [18, -40, 26, -44, 34, -39, 31, -32, 22, -32, 18, -39]);
  for (const [x, y] of [[20, -29], [26, -26], [32, -28], [36, -34]]) {
    pen.line(PROP_HEX.shell, 2, [x, y - 4, x + 1, y + 7], 0.95);
    pen.line(PROP_HEX.shell, 2, [x + 1, y + 7, x + 4, y + 6], 0.95);
  }
});

/** A made bed, a chair turned towards it and the report hanging at its feet. */
const NIGHT_CHAIR = trace('necrotic_hive', 58, (pen) => {
  for (const x of [-62, 14]) slab(pen, IRON, x, 0, 4, x < 0 ? 44 : 30, 1);
  pen.line(PROP_HEX.iron, 2.4, [-60, -40, -60, -20], 0.9);
  box(pen, CANVAS_DARK, -58, -10, 74, 10, 16);
  pen.shape(CLOTH, [-56, -37, -36, -37, -37, -24, -58, -24], { round: 3 });
  pen.shape(OLIVE, [-30, -36, 15, -36, 17, -9, -32, -9], { round: 1.4 });
  pen.line(INK, 0.9, [-30, -28, 15, -28], 0.4);
  slab(pen, WOOD_DARK, 36, 0, 4, 20, 0.6);
  slab(pen, WOOD_DARK, 58, 0, 4, 20, 0.6);
  box(pen, WOOD, 34, -18, 30, 4, 9);
  slab(pen, WOOD, 58, -30, 6, 26, 1);
  pen.shape(PAPER, [16, -28, 28, -27, 27, -11, 15, -12], { round: 0.6 });
  writing(pen, 17, -24, 9, 5, 2.4);
});

/** The rope that three hundred people were tied to. It ends in a clean cut. */
const CUT_ROPE = trace('rift_weaver', 76, (pen) => {
  pen.oval(HOLE, 10, -10, 44, 13);
  for (let i = 0; i < 9; i++) pen.dot(PROP_HEX.stone, -30 + i * 10, -22 + (i % 2) * 2, 5, 2.4, 0.9);
  slab(pen, WOOD_DARK, -58, 0, 12, 66, 1);
  slab(pen, WOOD, -60, -58, 16, 8, 1);
  for (let i = 0; i < 6; i++) pen.wire(i % 2 ? PROP_HEX.canvas : PROP_HEX.canvasDark, 3.6, [-60, -44 + i * 4, -52, -41 + i * 4, -44, -44 + i * 4]);
  pen.wire(PROP_HEX.canvasDark, 5, [-46, -36, -22, -30, 0, -18, 12, -8]);
  pen.wire(PROP_HEX.canvas, 2, [-46, -37, -22, -31, 0, -19, 12, -9]);
  for (const [x, y] of [[-30, -33], [-8, -23]]) pen.dot(PROP_HEX.canvas, x, y, 5, 4.4);
  pen.wire(PROP_HEX.canvasDark, 5, [34, 0, 48, -5, 62, -1]);
  for (const d of [-3, 0, 3]) pen.line(PROP_HEX.canvas, 1.2, [62, -1 + d * 0.4, 70, -2 + d], 0.9);
});

/** A bench for two. One of the places has the shape of somebody and the other has dust. */
const BENCH_FOR_TWO = trace('aether_sovereign', 60, (pen) => {
  for (const x of [-56, 44]) slab(pen, STONE_DARK, x, 0, 12, 18, 1);
  slab(pen, STONE, -62, -26, 124, 26, 3);
  pen.line(INK, 1, [0, -51, 0, -27], 0.5);
  box(pen, STONE, -64, -14, 128, 7, 15);
  pen.dot(PROP_HEX.stoneDark, -32, -28, 20, 5.4, 0.8);
  pen.line(PROP_HEX.paper, 0.9, [-50, -25, -16, -24], 0.4);
  for (let i = 0; i < 12; i++) pen.dot(PROP_HEX.paper, 12 + ((i * 17) % 46), -34 + ((i * 5) % 11), 1.7, 0.8, 0.5);
});

/** Forty names on the plaster and the grille they sang through. */
const FORTY_NAMES = trace('blight_matriarch', 96, (pen) => {
  pen.shape(PAPER, [-52, -90, 24, -92, 26, -26, -54, -24], { round: 2 });
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 10; row++) {
      const x = -47 + col * 18;
      const y = -84 + row * 5.8;
      // The hand that writes changes halfway down the list.
      pen.line(row + col * 10 < 21 ? INK : BLOOD_DARK_HEX, row + col * 10 < 21 ? 0.9 : 1.5, [x, y, x + 9 + ((row * 3 + col) % 4), y + ((row % 3) - 1)], 0.75);
    }
  }
  slab(pen, IRON, 36, -40, 32, 40, 2);
  for (const y of [-74, -68, -62, -56]) pen.line(INK, 1.7, [41, y, 63, y], 0.8);
  pen.wire(PROP_HEX.ironDark, 3, [52, -40, 53, -22, 44, -2]);
  pen.wire(PROP_HEX.iron, 1.4, [30, -46, 27, -38, 31, -31]);
  pen.shape(WOOD, [28, -31, 33, -31, 32, -21, 30.5, -17, 29, -21], { round: 0.6 });
});

/** A balance with one pan, and the seat that is screwed to the floor in front of it. */
const ONE_PAN_SCALE = trace('voltaic_judge', 100, (pen) => {
  slab(pen, STONE_DARK, -46, 0, 44, 9, 1);
  slab(pen, IRON_DARK, -28, -8, 8, 78, 1);
  pen.limb(IRON, [-56, -70, -24, -84, 8, -92], 5, 4);
  pen.oval(BRASS, -24, -84, 6, 6);
  for (const x of [-68, -44]) pen.wire(PROP_HEX.ironDark, 1.2, [-56, -70, x, -42]);
  pen.shape(BRASS, [-72, -43, -40, -43, -46, -35, -66, -35], { round: 2 });
  pen.wire(PROP_HEX.ironDark, 1.2, [8, -92, 9, -84, 7, -78]);
  slab(pen, IRON_DARK, 34, 0, 34, 4, 0.6);
  slab(pen, IRON, 48, -3, 6, 16, 0.6);
  box(pen, IRON, 34, -18, 34, 5, 11);
  slab(pen, IRON, 36, -34, 30, 26, 2);
  for (const x of [38, 64]) pen.dot(FIGURE_HEX.noiseBone, x, -2, 1.4, 1.4);
  pen.strap(FIGURE_HEX.leather, 3.4, [32, -24, 44, -20]);
  pen.strap(FIGURE_HEX.leather, 3.4, [70, -24, 58, -20]);
});

/** The bell of the Bastión, on its side, with the crack of the fall. */
const FALLEN_BELL = trace('mithrix_colossus', 88, (pen) => {
  for (const [x, w] of [[-70, 22], [44, 26], [-34, 16]] as const) slab(pen, STONE_DARK, x, 2, w, 9, 2);
  pen.shape(BRASS, [-54, -32, -48, -48, -28, -56, 6, -66, 36, -80, 44, -44, 38, 2, 6, -4, -28, -10, -48, -18], { round: 5 });
  pen.oval(HOLE, 39, -39, 13, 41);
  pen.wire(PROP_HEX.copper, 3, [36, -80, 28, -62, 26, -39, 28, -16, 36, 1]);
  for (const x of [-26, -14, 12]) pen.wire(PROP_HEX.copper, 1.6, [x, -56 - (x + 26) * 0.24, x - 4, -33, x, -10 + (x + 26) * 0.1]);
  pen.line(INK, 2.4, [33, -66, 18, -56, 21, -46, 8, -37, 10, -28], 0.9);
  pen.limb(IRON_DARK, [38, -50, 48, -20, 52, -4], 4.6, 6);
  pen.oval(IRON_DARK, 53, -4, 7, 6.6);
  slab(pen, IRON_DARK, -64, -27, 12, 12, 2);
});

export const BOSS_TRACES: Readonly<Record<Exclude<MidBossId, 'marga_soler'>, Figure<null>>> = {
  breach_foreman: WELDED_PLATE,
  obsidian_pendulum: TWO_BENCHES,
  crucible_architect: COLD_FURNACE,
  ashen_tyrant: KEYS_AND_ORDER,
  necrotic_hive: NIGHT_CHAIR,
  rift_weaver: CUT_ROPE,
  aether_sovereign: BENCH_FOR_TWO,
  blight_matriarch: FORTY_NAMES,
  voltaic_judge: ONE_PAN_SCALE,
  mithrix_colossus: FALLEN_BELL,
};
