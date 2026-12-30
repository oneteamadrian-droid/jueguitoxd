/**
 * Fallen pieces of the crowd bosses (`crowdBosses.ts`): ward cots and drip stand, mooring ropes and chest knot,
 * streetlamp wings and flare, bell horn, organ pipes and louver grille. Origin in the middle, inside 90x90 px.
 */
import { FIGURE_HEX } from '../../../data/visualPalette';
import type { PiecePaint } from './bossPieces';
import { MAT } from './bossRig';

// ---------------------------------------------------------------- La Colmena Necrótica

/** Overturned iron hospital cot from the door side: bent rails, rumpled mattress, pillow and loose straps. */
const hiveDoorCot: PiecePaint = (pen) => {
  pen.shape(MAT.ironPale, [-38, -14, 34, -18, 36, -12, -36, -8], { round: 1 });
  pen.shape(MAT.ironPale, [-34, 12, 38, 8, 39, 14, -33, 18], { round: 1 });
  pen.shape(MAT.ironPale, [-37, -15, -31, -15, -28, 17, -34, 17], { round: 1 });
  pen.shape(MAT.ironPale, [30, -18, 36, -18, 39, 14, 33, 14], { round: 1 });
  pen.soft(MAT.sheet, [-29, -10, 26, -13, 30, 8, -26, 12]);
  pen.oval(MAT.linen, -20, -2, 8.5, 6.4);
  pen.strap(FIGURE_HEX.leather, 3.2, [-4, -12, -1, 11]);
  pen.strap(FIGURE_HEX.leather, 3.2, [14, -13, 18, 10]);
  pen.dot(FIGURE_HEX.noiseRustDark, 8, 3, 4.6, 3, 0.55);
  pen.occlude(0, 12, 30, 4.5, 0.5);
};

/** Snapped back-ward cot folded at the hinge: twisted frame, spilled sheet and torn restraint belt. */
const hiveBackCot: PiecePaint = (pen) => {
  pen.shape(MAT.iron, [-37, -4, -2, -17, 1, -11, -34, 2], { round: 1 });
  pen.shape(MAT.iron, [-3, -17, 36, -6, 34, 0, -5, -11], { round: 1 });
  pen.shape(MAT.ironPale, [-32, 8, 2, 16, 35, 6, 33, 12, 1, 21, -34, 14], { round: 1 });
  pen.soft(MAT.sheet, [-27, -2, -3, -11, 27, -2, 23, 11, -2, 16, -24, 9]);
  pen.shape(MAT.linen, [-16, 4, 12, 2, 20, 14, -10, 18], { round: 2.2 });
  pen.strap(FIGURE_HEX.leather, 3, [-14, -6, -9, 13]);
  pen.wire(FIGURE_HEX.leather, 2.2, [12, 6, 26, 16, 36, 13]);
  pen.line(FIGURE_HEX.ink, 1.3, [-1, -11, 0, 14], 0.75);
  pen.occlude(2, 14, 28, 4.5, 0.5);
};

/** Bent IV drip stand with collapsed leather pouches, bone labels and snaking rust tubing. */
const hiveDripStand: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseSteelPale, 3, [-36, 12, -2, 2, 26, -12]);
  pen.wire(FIGURE_HEX.noiseSteelPale, 2.6, [12, -24, 34, -2]);
  pen.soft(MAT.leather, [4, -19, 16, -23, 21, -10, 12, -4, 3, -11]);
  pen.flat(FIGURE_HEX.noiseBone, [7, -17, 15, -19, 17, -14, 9, -12], 0.7);
  pen.soft(MAT.leather, [18, -6, 30, -9, 34, 4, 24, 9, 16, 2]);
  pen.flat(FIGURE_HEX.noiseBone, [21, -4, 29, -6, 30, -1, 22, 1], 0.7);
  pen.wire(FIGURE_HEX.noiseRust, 1.8, [10, -5, 2, 10, -16, 15, -28, 22]);
  pen.wire(FIGURE_HEX.noiseRust, 1.6, [23, 8, 12, 18, -2, 17]);
  pen.dot(FIGURE_HEX.noiseCoatOlive, -10, 15, 7, 3.8, 0.55);
  pen.occlude(4, 9, 24, 4.5, 0.45);
};

// ---------------------------------------------------------------- La Tejedora de Mareas

/** Ripped-up iron mooring bollard with looped hemp cables and a knotted leather rigging cuff. */
const weaverFirstRope: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-34, -4, -18, -11, -10, 1, -24, 10], { round: 2 });
  pen.shape(MAT.iron, [-29, -9, -19, -13, -15, -6, -25, -2], { round: 1.6 });
  pen.wire(FIGURE_HEX.noiseBone, 4.4, [-21, -4, -6, -15, 14, -11, 28, -2, 18, 12, -2, 8]);
  pen.wire(FIGURE_HEX.noiseCoatBrown, 3.4, [-18, 2, 0, 14, 22, 15, 36, 6]);
  pen.wire(FIGURE_HEX.noiseBone, 3.2, [16, -9, 31, -14, 38, -8]);
  pen.shape(MAT.leather, [-4, -14, 11, -16, 14, -4, -1, -2], { round: 2.6 });
  pen.strap(FIGURE_HEX.noiseBone, 2.2, [2, -15, 5, -3]);
  pen.occlude(2, 12, 28, 4.5, 0.5);
};

/** Shattered mooring cleat with unbraided rope strands fanned across a coiled tow line. */
const weaverLastRope: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [14, -12, 34, -8, 36, 8, 16, 12], { round: 2 });
  pen.oval(MAT.iron, 25, 0, 6.2, 5.2);
  pen.dot(FIGURE_HEX.hollow, 25, 0, 3, 2.4);
  pen.oval(MAT.brown, -8, 4, 15, 11);
  pen.wire(FIGURE_HEX.noiseBone, 4, [21, -2, 4, -11, -14, -10, -34, -15]);
  pen.wire(FIGURE_HEX.noiseCoatBrown, 3.4, [20, 4, 2, 12, -18, 13, -36, 8]);
  pen.wire(FIGURE_HEX.noiseBone, 2.6, [-14, -4, -28, -3, -38, -1]);
  pen.shape(MAT.leather, [-14, -2, -2, -4, 0, 6, -12, 8], { round: 2 });
  pen.occlude(-2, 11, 28, 4.5, 0.5);
};

/** Heavy woven heart-knot from the chest, with four snapped hemp ends splaying out. */
const weaverChestKnot: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseBone, 3.6, [-28, -14, -11, -5]);
  pen.wire(FIGURE_HEX.noiseCoatBrown, 3.4, [28, -12, 10, -4]);
  pen.wire(FIGURE_HEX.noiseBone, 3.4, [-26, 15, -10, 6]);
  pen.wire(FIGURE_HEX.noiseCoatBrown, 3.2, [27, 14, 11, 5]);
  pen.oval(MAT.brown, 0, 0, 17, 14);
  pen.limb(MAT.bone, [-13, -8, 0, -10, 13, -6], 6.4, 5.6);
  pen.limb(MAT.bone, [-12, 8, 2, 10, 14, 5], 6, 5.4);
  pen.line(FIGURE_HEX.ink, 1.4, [-11, -1, 0, 3, 12, -2], 0.8);
  pen.dot(FIGURE_HEX.hollow, 0, 0, 3.6, 3);
  pen.occlude(0, 10, 17, 4, 0.55);
};

// ---------------------------------------------------------------- La Serafín de Ceniza

/** Bent streetlamp wing of the new lanterns: folded iron poles, snapped guy wire and dying cages. */
const seraphNewWing: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-39, 10, -10, -14, -6, -9, -35, 15], { round: 1.2 });
  pen.shape(MAT.ironDark, [-10, -15, 22, -17, 23, -11, -9, -9], { round: 1.2 });
  pen.shape(MAT.ironDark, [19, -15, 39, 7, 34, 11, 15, -10], { round: 1.2 });
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [-33, 12, 2, 1, 35, 9]);
  pen.shape(MAT.ember, [-18, -4, -9, -5, -8, 8, -17, 9], { round: 1.2 });
  pen.shape(MAT.ironDark, [-19, -7, -8, -8, -8, -4, -19, -3], { round: 0.8 });
  pen.shape(MAT.ember, [2, -6, 12, -6, 11, 9, 1, 9], { round: 1.2 });
  pen.shape(MAT.ironDark, [1, -9, 13, -9, 13, -5, 1, -5], { round: 0.8 });
  pen.shape(MAT.hollow, [21, 1, 30, -1, 32, 12, 23, 14], { round: 1.2 });
  pen.line(FIGURE_HEX.ink, 1.1, [6.5, -6, 6.5, 9], 0.85);
  pen.occlude(0, 11, 34, 4.5, 0.5);
};

/** Snapped streetlamp wing of the old lanterns: rusted poles, dead cages, one dim ember and tin tags. */
const seraphOldWing: PiecePaint = (pen) => {
  pen.shape(MAT.rustDark, [38, 10, 9, -14, 5, -9, 34, 15], { round: 1.2 });
  pen.shape(MAT.ironDark, [9, -14, -22, -16, -23, -10, 8, -8], { round: 1.2 });
  pen.shape(MAT.rustDark, [-21, -13, -39, 8, -34, 12, -16, -9], { round: 1.2 });
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.6, [31, 11, -3, 2, -32, 9]);
  pen.shape(MAT.hollow, [-23, -2, -13, -4, -11, 9, -21, 11], { round: 1.2 });
  pen.shape(MAT.hollow, [-5, -6, 5, -6, 4, 8, -6, 8], { round: 1.2 });
  pen.shape(MAT.ironDark, [11, -2, 21, -1, 20, 12, 10, 11], { round: 1.2 });
  pen.dot(FIGURE_HEX.oddSlagHot, 15.5, 5, 3, 4.2, 0.85);
  pen.shape(MAT.ironPale, [-12, 13, -4, 12, -3, 17, -11, 18], { round: 0.8 });
  pen.shape(MAT.ironPale, [4, 12, 12, 13, 11, 18, 3, 17], { round: 0.8 });
  pen.occlude(0, 11, 34, 4.5, 0.5);
};

/** Spent watchman's flare with bone striker cap, charred ember tip and leather wrist strap. */
const seraphFlare: PiecePaint = (pen) => {
  pen.shape(MAT.olive, [-25, -4, -11, -9, -7, 4, -21, 9], { round: 2 });
  pen.shape(MAT.leather, [-14, -7, -2, -9, 1, 5, -11, 7], { round: 2 });
  pen.shape(MAT.rust, [-2, -6, 18, -9, 20, 2, 0, 5], { round: 1.4 });
  pen.shape(MAT.bone, [17, -10, 24, -11, 26, 2, 19, 3], { round: 1 });
  pen.dot(FIGURE_HEX.hollow, 24.5, -4.5, 2.4, 3.8);
  pen.dot(FIGURE_HEX.oddSlagHot, 25.4, -4.5, 1.8, 2.6, 0.9);
  pen.wire(FIGURE_HEX.leather, 2, [-23, 5, -31, 12, -21, 16]);
  pen.occlude(0, 8, 22, 4, 0.5);
};

// ---------------------------------------------------------------- La Matriarca de la Plaga

/** Torn brass megaphone horn with bronze neck collar, dark throat and bone teeth inside the rim. */
const matriarchBigHorn: PiecePaint = (pen) => {
  pen.shape(MAT.bronze, [-36, -6, -15, -9, -14, 9, -35, 11], { round: 2.2 });
  pen.shape(MAT.brass, [-16, -9, 8, -15, 26, -24, 28, 22, 8, 15, -16, 9], { round: 2.4 });
  pen.oval(MAT.brass, 27, -1, 10, 22);
  pen.oval(MAT.hollow, 27.6, -1, 6.4, 17);
  pen.shape(MAT.bone, [24, -14, 30, -13, 30, -8, 24, -9], { round: 0.6 });
  pen.shape(MAT.bone, [25, -4, 31, -3, 31, 2, 25, 1], { round: 0.6 });
  pen.shape(MAT.bone, [24, 6, 30, 7, 30, 12, 24, 11], { round: 0.6 });
  pen.strap(FIGURE_HEX.noiseRustDark, 3.4, [-14, -9, -13, 9]);
  pen.occlude(-2, 14, 28, 5, 0.55);
};

/** Splayed cluster of four graduated brass organ pipes still clamped by a cracked bronze crown band. */
const matriarchPipes: PiecePaint = (pen) => {
  pen.shape(MAT.bronze, [-34, -14, 16, -20, 17, -12, -33, -7], { round: 1.4 });
  pen.oval(MAT.hollow, 17, -16, 3.2, 4.4);
  pen.shape(MAT.brass, [-36, -5, 34, -8, 35, 1, -35, 4], { round: 1.4 });
  pen.oval(MAT.hollow, 35, -3.5, 3.6, 5);
  pen.shape(MAT.brass, [-32, 6, 24, 5, 25, 13, -31, 14], { round: 1.4 });
  pen.oval(MAT.hollow, 25, 9, 3.2, 4.4);
  pen.shape(MAT.bronze, [-28, 15, 8, 18, 7, 24, -29, 21], { round: 1.2 });
  pen.strap(FIGURE_HEX.noiseRustDark, 4.4, [-18, -16, -14, 22]);
  pen.line(FIGURE_HEX.ink, 1.3, [4, -7, 8, 1], 0.8);
  pen.occlude(-2, 16, 30, 5, 0.5);
};

/** Warped black bell-grille with bent brass louver bars, bronze rivets and muted dark residue. */
const matriarchGrille: PiecePaint = (pen) => {
  pen.shape(MAT.black, [-25, -17, 23, -19, 27, 15, -22, 19], { round: 3 });
  pen.shape(MAT.hollow, [-19, -12, 18, -14, 21, 10, -16, 13], { round: 2, edge: false });
  pen.line(FIGURE_HEX.brass, 2.2, [-18, -9, 17, -10.6], 0.9);
  pen.line(FIGURE_HEX.brass, 2.2, [-17, -2, 19, -3.4], 0.9);
  pen.line(FIGURE_HEX.brass, 2.2, [-16, 5, 4, 4.4, 20, 8], 0.9);
  pen.line(FIGURE_HEX.brass, 2, [-15, 11, 16, 9], 0.85);
  pen.rivets(FIGURE_HEX.brass, [-21, -14, 19, -15, 22, 12, -18, 15], 1.5);
  pen.dot(FIGURE_HEX.noiseCoatOlive, 8, 6, 5.4, 3.2, 0.6);
  pen.occlude(2, 14, 22, 4.5, 0.5);
};

export const CROWD_BOSS_PIECES = {
  necrotic_hive: [hiveDoorCot, hiveBackCot, hiveDripStand],
  rift_weaver: [weaverFirstRope, weaverLastRope, weaverChestKnot],
  cinder_seraph: [seraphNewWing, seraphOldWing, seraphFlare],
  blight_matriarch: [matriarchBigHorn, matriarchPipes, matriarchGrille],
} as const satisfies Record<'necrotic_hive' | 'rift_weaver' | 'cinder_seraph' | 'blight_matriarch', readonly [PiecePaint, PiecePaint, PiecePaint]>;
