/**
 * Fallen pieces of the host bosses (`hostBosses.ts`): crystal rifle, armor leg and half-helm; candelabrum, dining
 * table leg and blueprints; bell mallet, cast shin-guard and clapper; pike, greave and door. Origin in the middle.
 */
import { FIGURE_HEX } from '../../../data/visualPalette';
import { mixHex } from '../figureColor';
import { material } from '../figureKit';
import type { PiecePaint } from './bossPieces';
import { MAT } from './bossRig';

const GLASS_BASE = mixHex(FIGURE_HEX.heroPlateLight, FIGURE_HEX.ilsaShield, 0.28);
const GLASS = material(mixHex(GLASS_BASE, FIGURE_HEX.noiseSteel, 0.2), 'metal', 1.1, 0.35);
const GLASS_DARK = material(mixHex(GLASS_BASE, FIGURE_HEX.heroVoid, 0.55), 'metal', 1.15, 0.35);
const GLASS_SHARD = material(FIGURE_HEX.heroPlateLight, null, 1.1);
const PLATE = material(FIGURE_HEX.heroPlateLight, 'metal', 0.9);
const STEEL = material(FIGURE_HEX.heroSuit, 'metal', 0.95);

// ---------------------------------------------------------------- La Soberana de Cristal

/** Cracked prism rifle: dark crystal stock, snapped faceted barrel, sight fin and loose splinters. */
const glassRiflePiece: PiecePaint = (pen) => {
  pen.shape(GLASS_DARK, [-38, 1, -11, -7, -9, 4, -24, 9, -37, 11], { round: 1 });
  pen.shape(GLASS, [-12, -6, 16, -9, 17, 1, -10, 4], { round: 0.6 });
  pen.shape(GLASS, [16, -6, 39, -3, 21, 5, 14, 2], { round: 0.4 });
  pen.shape(GLASS_SHARD, [-4, -7, 4, -15, 10, -7], { round: 0.4 });
  pen.line(FIGURE_HEX.heroPlateLight, 1.3, [-9, -1, 15, -4, 34, -3], 0.85);
  pen.shape(GLASS_SHARD, [10, 9, 19, 7, 15, 14], { round: 0.3 });
  pen.shape(GLASS_SHARD, [24, 8, 32, 11, 26, 15], { round: 0.3 });
  pen.occlude(0, 9, 30, 4, 0.45);
};

/** Hollow shattered crystal armor leg: dark glass boot, faceted greave, diamond knee and shards. */
const glassLegPiece: PiecePaint = (pen) => {
  pen.shape(GLASS_DARK, [12, -6, 26, -12, 34, 4, 22, 11, 12, 7], { round: 1 });
  pen.shape(GLASS, [-29, -8, 14, -7, 15, 7, -26, 9], { round: 0.8 });
  pen.oval(MAT.hollow, -27.5, 0.5, 3.6, 7.6);
  pen.shape(GLASS_SHARD, [-10, -10, 3, -12, 6, 0, -6, 2], { round: 0.5 });
  pen.line(FIGURE_HEX.heroPlateLight, 1.2, [-24, -2, 11, -1, 24, -5], 0.85);
  pen.shape(GLASS_SHARD, [-36, -10, -28, -14, -31, -4], { round: 0.3 });
  pen.shape(GLASS_SHARD, [-35, 9, -26, 13, -32, 17], { round: 0.3 });
  pen.occlude(0, 10, 26, 4, 0.45);
};

/** Broken half-shell of the glass helmet: hollow inside, angular visor rim and loose chips. */
const glassHalfHelm: PiecePaint = (pen) => {
  pen.shape(GLASS, [-24, -6, -14, -18, 6, -19, 22, -9, 17, 12, -6, 16, -23, 8], { round: 1.2 });
  pen.shape(MAT.hollow, [-13, -4, 4, -10, 15, -4, 11, 9, -5, 11, -15, 4], { round: 1.2 });
  pen.line(FIGURE_HEX.heroPlateLight, 1.3, [-14, -18, -3, -9, 20, -9], 0.9);
  pen.line(FIGURE_HEX.heroVoid, 1.3, [-8, -16, -3, -10, -10, -5], 0.8);
  pen.shape(GLASS_SHARD, [22, 4, 30, 1, 27, 11], { round: 0.3 });
  pen.shape(GLASS_SHARD, [-28, 10, -20, 14, -26, 18], { round: 0.3 });
  pen.occlude(0, 12, 20, 4.5, 0.45);
};

// ---------------------------------------------------------------- Ilyan Voss

/** Toppled three-branch brass candelabrum with broken wax candles and one dying wick ember. */
const vossCandelabrum: PiecePaint = (pen) => {
  pen.shape(MAT.brass, [-34, -7, -27, -7, -27, 11, -34, 11], { round: 1.6 });
  pen.shape(MAT.brass, [-30, -1, 10, -4, 10, 2, -30, 5], { round: 1 });
  pen.wire(FIGURE_HEX.brass, 2.8, [6, -1, 14, -15, 22, -16]);
  pen.wire(FIGURE_HEX.brass, 2.8, [8, -1, 21, -2]);
  pen.wire(FIGURE_HEX.brass, 2.8, [6, 1, 14, 13, 22, 14]);
  pen.shape(MAT.bone, [21, -19, 34, -20, 34, -13, 21, -13], { round: 0.8 });
  pen.shape(MAT.bone, [20, -5, 36, -6, 36, 1, 20, 2], { round: 0.8 });
  pen.shape(MAT.bone, [21, 11, 30, 10, 30, 17, 21, 17], { round: 0.8 });
  pen.dot(FIGURE_HEX.oddSlagHot, 37.5, -2.5, 2.4, 2, 0.9);
  pen.occlude(2, 12, 28, 4.5, 0.45);
};

/** Snapped wooden dining-table leg with a torn tablecloth corner and a cracked porcelain plate. */
const vossTableLeg: PiecePaint = (pen) => {
  pen.shape(MAT.linen, [-34, -13, -6, -16, -2, 8, -26, 14, -36, 2], { round: 1.6 });
  pen.shape(MAT.ironDark, [-14, -9, -4, -10, -3, 1, -13, 2], { round: 1 });
  pen.shape(MAT.wood, [-11, -6, 34, -1, 32, 7, -12, 4], { round: 1 });
  pen.line(FIGURE_HEX.ink, 1.1, [-28, -4, -14, -2, -8, 6], 0.55);
  pen.oval(MAT.ironPale, 15, 13, 13, 5.2);
  pen.dot(FIGURE_HEX.nameRim, 15, 12.6, 8, 2.4, 0.55);
  pen.line(FIGURE_HEX.ink, 1.2, [8, 10, 15, 14, 23, 11], 0.8);
  pen.occlude(0, 12, 28, 4.5, 0.45);
};

/** Tied pair of rolled architectural scrolls and a half-unrolled blueprint marked in blue ink. */
const vossPlans: PiecePaint = (pen) => {
  pen.shape(MAT.bone, [-28, -3, 16, -14, 26, 8, -16, 18], { round: 1.4 });
  pen.line(FIGURE_HEX.noiseCoatBlue, 1.2, [-19, 1, 12, -7], 0.85);
  pen.line(FIGURE_HEX.noiseCoatBlue, 1.2, [-16, 8, 16, 0], 0.85);
  pen.line(FIGURE_HEX.noiseCoatBlue, 1.1, [-2, -4, 3, 10], 0.8);
  pen.shape(MAT.bone, [-34, -15, 22, -21, 23, -11, -33, -5], { round: 1.6 });
  pen.dot(FIGURE_HEX.ink, 22, -16, 2.2, 4.4, 0.85);
  pen.shape(MAT.bone, [-26, -7, 30, -13, 31, -3, -25, 3], { round: 1.6 });
  pen.dot(FIGURE_HEX.ink, 30, -8, 2.2, 4.4, 0.85);
  pen.strap(FIGURE_HEX.leather, 3, [-6, -19, -3, 1]);
  pen.occlude(-2, 13, 26, 4.5, 0.45);
};

// ---------------------------------------------------------------- El Campanero Hueco

/** Heavy black bell-mallet banded in brass, with its snapped wooden haft lying diagonally. */
const colossusMallet: PiecePaint = (pen) => {
  pen.shape(MAT.wood, [-38, 11, 2, -2, 4, 4, -36, 17], { round: 1 });
  pen.shape(MAT.black, [-4, -19, 25, -24, 34, 15, 5, 20], { round: 2.4 });
  pen.shape(MAT.brass, [-6, -15, 25, -20, 27, -14, -4, -9], { round: 1.2 });
  pen.shape(MAT.brass, [2, 11, 33, 6, 35, 12, 4, 17], { round: 1.2 });
  pen.line(FIGURE_HEX.ink, 1.4, [8, -11, 13, -1, 10, 7], 0.8);
  pen.line(FIGURE_HEX.noiseSteelPale, 1.1, [-38, 13, -32, 15], 0.7);
  pen.occlude(8, 16, 26, 5, 0.55);
};

/** Hollow pale cast greave and boot with a bronze ankle collar and snapped leather straps. */
const colossusLeg: PiecePaint = (pen) => {
  pen.shape(MAT.concrete, [-30, -9, 14, -7, 15, 7, -28, 10], { round: 2.4 });
  pen.oval(MAT.hollow, -28.5, 0.5, 3.8, 8.2);
  pen.shape(MAT.bone, [11, -7, 25, -13, 34, 4, 21, 12, 11, 7], { round: 2.4 });
  pen.shape(MAT.bronze, [8, -9, 16, -9, 16, 9, 8, 9], { round: 1.4 });
  pen.strap(FIGURE_HEX.leather, 3, [-16, -9, -15, 9]);
  pen.strap(FIGURE_HEX.leather, 3, [-3, -8, -2, 8]);
  pen.line(FIGURE_HEX.ink, 1.2, [-24, -1, 6, 1], 0.7);
  pen.occlude(0, 11, 28, 4.5, 0.5);
};

/** Snapped suspension rod and heavy brass fist-shaped bell clapper with its ring band. */
const colossusClapper: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseSteelPale, 3, [-32, 6, -4, 1]);
  pen.oval(MAT.ironPale, -31, 6, 4.4, 4);
  pen.dot(FIGURE_HEX.hollow, -31, 6, 2, 1.8);
  pen.oval(MAT.brass, 11, -1, 15, 13);
  pen.strap(FIGURE_HEX.noisePaper, 2.4, [4, -13, 6, 11]);
  pen.line(FIGURE_HEX.ink, 1.3, [12, -8, 22, -7], 0.8);
  pen.line(FIGURE_HEX.ink, 1.3, [13, -1, 24, 0], 0.8);
  pen.line(FIGURE_HEX.ink, 1.3, [12, 6, 22, 6], 0.8);
  pen.occlude(8, 10, 18, 4.5, 0.55);
};

// ---------------------------------------------------------------- Marga Soler

/** Snapped wooden pike shaft with leather grip wraps, dark socket and leaf-shaped plate spearhead. */
const margaPike: PiecePaint = (pen) => {
  pen.shape(MAT.wood, [-38, 6, 4, -2, 5, 3, -37, 11], { round: 0.8 });
  pen.strap(FIGURE_HEX.leather, 2.8, [-26, 3, -24, 9]);
  pen.strap(FIGURE_HEX.leather, 2.8, [-18, 1, -16, 7]);
  pen.strap(FIGURE_HEX.leather, 2.8, [-10, 0, -8, 6]);
  pen.shape(MAT.ironDark, [2, -4, 13, -6, 14, 3, 3, 5], { round: 1 });
  pen.shape(PLATE, [11, -9, 20, -11, 39, -5, 22, 6, 13, 5, 15, -2], { round: 0.8 });
  pen.line(FIGURE_HEX.ink, 1.2, [16, -2, 34, -5], 0.75);
  pen.occlude(0, 8, 30, 4, 0.45);
};

/** Curved light-plate shin greave and steel kneecap with leather calf straps and trailing bandage. */
const margaGreave: PiecePaint = (pen) => {
  pen.shape(MAT.linen, [-34, 8, -14, 2, -6, 10, -24, 16], { round: 2 });
  pen.shape(STEEL, [-22, -8, -4, -12, 0, 8, -18, 10], { round: 2.4 });
  pen.shape(PLATE, [-8, -11, 24, -7, 26, 7, -6, 10], { round: 2.4 });
  pen.strap(FIGURE_HEX.leather, 3, [2, -10, 4, 9]);
  pen.strap(FIGURE_HEX.leather, 3, [15, -9, 17, 8]);
  pen.line(FIGURE_HEX.brass, 1.5, [-5, -7, 21, -4], 0.85);
  pen.line(FIGURE_HEX.ink, 1.2, [6, -6, 10, 2, 7, 7], 0.75);
  pen.occlude(0, 10, 24, 4.5, 0.5);
};

/** The door she carried: planks, two iron hinges, the peephole and the strap that has snapped. */
const margaDoor: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.leather, 3, [-10, 14, -18, 21, -4, 23]);
  pen.shape(MAT.wood, [-42, -15, 41, -18, 43, 14, -41, 17], { round: 1.4 });
  for (const y of [-8, 0, 8]) pen.line(FIGURE_HEX.ink, 1.3, [-41, y + 1, 42, y - 2], 0.65);
  for (const x of [-29, 26]) {
    pen.shape(MAT.ironDark, [x - 4, -21, x + 4, -21, x + 4, 5, x, 9, x - 4, 5], { round: 1 });
    pen.rivets(FIGURE_HEX.noiseSteelPale, [x, -13, x, -4], 1.3);
  }
  pen.shape(MAT.hollow, [-15, -6, -9, -6, -9, 7, -15, 7], { round: 0.8 });
  pen.oval(MAT.brass, 4, 10, 2.8, 2.8);
};

export const HOST_BOSS_PIECES = {
  glass_sovereign: [glassRiflePiece, glassLegPiece, glassHalfHelm],
  abyss_architect: [vossCandelabrum, vossTableLeg, vossPlans],
  mithrix_colossus: [colossusMallet, colossusLeg, colossusClapper],
  marga_soler: [margaPike, margaGreave, margaDoor],
} as const satisfies Record<'glass_sovereign' | 'abyss_architect' | 'mithrix_colossus' | 'marga_soler', readonly [PiecePaint, PiecePaint, PiecePaint]>;
