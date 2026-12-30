/**
 * What comes off a boss, lying on the floor: one drawing for each piece of `BOSS_BODIES`, in the same order. The origin
 * is the middle of the piece and it fits in a square of 96 px.
 */
import type { BossBodyId } from '../../../data/bossParts';
import { FIGURE_HEX } from '../../../data/visualPalette';
import type { Pen } from '../figureKit';
import { CROWD_BOSS_PIECES } from './bossPiecesCrowd';
import { HOST_BOSS_PIECES } from './bossPiecesHost';
import { MAT } from './bossRig';

export type PiecePaint = (pen: Pen) => void;

export const BOSS_PIECE_BOX = 96;

// ---------------------------------------------------------------- El Centinela de Hierro

/** The ram of the gate, with a piece of the arm that held it. */
const wardenRam: PiecePaint = (pen) => {
  pen.limb(MAT.black, [-40, 9, -26, 3, -14, 1], 9, 8);
  pen.shape(MAT.iron, [-18, -11, 18, -14, 22, 10, -16, 13], { round: 2 });
  pen.shape(MAT.ironPale, [18, -17, 34, -15, 37, 11, 21, 14], { round: 2.4 });
  pen.strap(FIGURE_HEX.noiseRustDark, 3, [-7, -12, -5, 12]);
  pen.strap(FIGURE_HEX.noiseRustDark, 3, [7, -13, 9, 11]);
  pen.occlude(0, 10, 24, 4, 0.55);
  pen.wire(FIGURE_HEX.leather, 2, [-40, 8, -45, 14, -38, 19]);
};

/** The piston of the leg: a sleeve, its rod pulled out and what it was losing. */
const wardenPiston: PiecePaint = (pen) => {
  pen.limb(MAT.ironPale, [-4, 2, 30, -7], 5, 5);
  pen.limb(MAT.black, [-32, 9, -2, 1.6], 13, 12);
  pen.oval(MAT.iron, 32, -7.6, 5.6, 5.2);
  pen.strap(FIGURE_HEX.noiseRust, 2.6, [-21, 0, -18, 12]);
  pen.wire(FIGURE_HEX.leather, 1.9, [-30, 6, -38, -4, -31, -11]);
};

/** The plate of the chest, face up, with the door handle still on it. */
const wardenPlate: PiecePaint = (pen) => {
  pen.shape(MAT.iron, [-27, -13, 12, -19, 28, -8, 24, 12, -8, 18, -30, 7], { round: 2.4 });
  pen.shape(MAT.black, [-18, -7, 9, -11, 18, -4, 15, 7, -6, 11, -20, 4], { round: 2 });
  pen.wire(FIGURE_HEX.noiseSteelPale, 2.4, [-8, 3, -6, -4, 5, -5.4, 7, 1]);
  for (const [x, y] of [[-23, -9], [9, -15.4], [23, -6], [20, 9], [-8, 14.6], [-26, 5]]) pen.dot(FIGURE_HEX.noiseRustDark, x, y, 1.7, 1.5);
  pen.line(FIGURE_HEX.ink, 1.3, [12, -19, 8, -12, 13, -6], 0.85);
};

// ---------------------------------------------------------------- El Capataz de la Brecha

/** Sluice-gate ram: snapped dark housing, twin bent brass piston rods and four-toothed iron head. */
const foremanRam: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-36, -10, -14, -12, -12, 12, -34, 14], { round: 2 });
  pen.shape(MAT.brass, [-15, -9, 14, -12, 15, -6, -14, -3], { round: 1 });
  pen.shape(MAT.brass, [-14, 4, 15, 2, 16, 8, -13, 10], { round: 1 });
  pen.shape(MAT.iron, [11, -20, 23, -20, 27, -1, 24, 19, 12, 19], { round: 1.6 });
  for (const y of [-14, -5, 4, 13]) pen.shape(MAT.rust, [24, y - 3.6, 36, y - 0.5, 24, y + 3.4], { round: 0.6 });
  pen.wire(FIGURE_HEX.noiseRust, 2, [-35, 6, -41, 13, -34, 18]);
  pen.occlude(2, 14, 28, 4.5, 0.55);
};

/** Heavy iron knee-guard torn from the sluice leg, with rusted collar, snapped hinge bolt and hose. */
const foremanKnee: PiecePaint = (pen) => {
  pen.shape(MAT.rustDark, [-30, -9, -4, -12, -2, 11, -28, 13], { round: 2 });
  pen.shape(MAT.iron, [-10, -15, 20, -13, 24, 11, -6, 15], { round: 2.4 });
  pen.shape(MAT.ironDark, [20, -6, 34, -4, 33, 4, 19, 6], { round: 1.2 });
  pen.rivets(FIGURE_HEX.noiseSteelPale, [-4, -10, 15, -8, 18, 7, -1, 10], 1.5);
  pen.strap(FIGURE_HEX.noiseSteelDark, 3, [-18, -10, -16, 11]);
  pen.wire(FIGURE_HEX.leather, 2, [-29, 4, -36, -6, -28, -13]);
  pen.occlude(2, 12, 24, 4.5, 0.5);
};

/** Dented rust back-boiler on its side: snapped chimney, steel bands, cracked gauge and dying ember crack. */
const foremanBoiler: PiecePaint = (pen) => {
  pen.shape(MAT.rustDark, [-38, -7, -23, -10, -22, 1, -37, 4], { round: 1.4 });
  pen.shape(MAT.rust, [-26, -15, 20, -19, 32, -8, 30, 13, -18, 17, -28, 5], { round: 6 });
  pen.strap(FIGURE_HEX.noiseSteelDark, 3.6, [-10, -17, -6, 16]);
  pen.strap(FIGURE_HEX.noiseSteelDark, 3.6, [12, -18, 16, 14]);
  pen.oval(MAT.ironPale, 3, -2, 6.4, 6);
  pen.dot(FIGURE_HEX.ink, 3, -2, 4.2, 3.8);
  pen.line(FIGURE_HEX.oddSlagHot, 1.8, [-22, 6, -14, 2, -17, 11], 0.9);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [29, 6, 37, 12, 32, 18]);
  pen.occlude(2, 14, 28, 4.5, 0.55);
};

// ---------------------------------------------------------------- El Maestro de Hornada

/** Tipped iron foundry ladle with snapped steel handle, leather cuff and cooling slag rim. */
const crucibleLadle: PiecePaint = (pen) => {
  pen.limb(MAT.ironPale, [-38, 10, 6, -3], 4.6, 4.4);
  pen.shape(MAT.leather, [-33, 3, -20, -1, -17, 10, -30, 14], { round: 2 });
  pen.shape(MAT.ironDark, [2, -13, 28, -16, 33, 9, 9, 14], { round: 4 });
  pen.shape(MAT.black, [18, -15, 34, -12, 36, 7, 22, 11], { round: 2.2 });
  pen.oval(MAT.ember, 26, -3, 6.4, 8.6);
  pen.line(FIGURE_HEX.ink, 1.4, [23, -8, 28, -1, 25, 5], 0.8);
  pen.occlude(14, 12, 22, 4.5, 0.55);
};

/** Collapsed wood-and-leather forge bellows lying flat with folded pleats and dark iron nozzle. */
const crucibleBellows: PiecePaint = (pen) => {
  pen.shape(MAT.wood, [-32, -10, 10, -19, 14, 14, -28, 18], { round: 2 });
  pen.soft(MAT.leather, [-24, -12, 14, -16, 22, -4, 18, 13, -20, 14]);
  pen.line(FIGURE_HEX.ink, 1.5, [-14, -11, -10, 13], 0.7);
  pen.line(FIGURE_HEX.ink, 1.5, [-2, -13, 2, 13], 0.7);
  pen.line(FIGURE_HEX.ink, 1.5, [10, -12, 12, 11], 0.7);
  pen.shape(MAT.wood, [-28, -15, 4, -20, 8, -10, -24, -5], { round: 1.4 });
  pen.shape(MAT.ironDark, [17, -6, 36, -3, 36, 4, 17, 7], { round: 1.2 });
  pen.occlude(-2, 14, 28, 4.5, 0.5);
};

/** Arched black furnace door face-up with torn pale hinges, barred peephole and bent brass latch. */
const crucibleDoor: PiecePaint = (pen) => {
  pen.shape(MAT.ironPale, [18, -12, 34, -14, 35, -7, 19, -5], { round: 1.2 });
  pen.shape(MAT.ironPale, [18, 4, 33, 3, 34, 10, 19, 11], { round: 1.2 });
  pen.shape(MAT.black, [-26, -11, -14, -19, 16, -18, 24, -8, 23, 15, -27, 16], { round: 4 });
  pen.shape(MAT.hollow, [-12, -10, 11, -10, 11, -1, -12, -1], { round: 1.6 });
  pen.flat(FIGURE_HEX.oddSlagHot, [-9, -8, 8, -8, 8, -3, -9, -3], 0.75);
  pen.line(FIGURE_HEX.ink, 1.6, [-5, -10, -5, -1]);
  pen.line(FIGURE_HEX.ink, 1.6, [3, -10, 3, -1]);
  pen.wire(FIGURE_HEX.brass, 2.8, [-19, 1, -19, 11]);
  pen.occlude(0, 14, 24, 4.5, 0.55);
};

// ---------------------------------------------------------------- El Tirano de Ceniza

/** Splayed fan of three giant keeper's keys torn from his back, one snapped, bound by a bent wire. */
const tyrantKeys: PiecePaint = (pen) => {
  pen.shape(MAT.ironPale, [-14, -4, 34, -15, 35, -10, -13, 1], { round: 0.8 });
  pen.shape(MAT.ironPale, [24, -12, 26, -4, 34, -6, 33, -11], { round: 0.5 });
  pen.shape(MAT.brass, [-36, -5, -24, -12, -13, -7, -13, 3, -24, 9, -36, 3], { round: 3.6 });
  pen.dot(FIGURE_HEX.ink, -24, -1.5, 4.4, 3.6);
  pen.shape(MAT.ironPale, [-12, 4, 36, 12, 35, 17, -13, 9], { round: 0.8 });
  pen.shape(MAT.ironPale, [22, 14, 21, 21, 30, 22, 31, 16], { round: 0.5 });
  pen.shape(MAT.brass, [-32, 4, -20, -1, -10, 6, -12, 16, -24, 19, -34, 12], { round: 3.4 });
  pen.dot(FIGURE_HEX.ink, -22, 9, 4, 3.4);
  pen.wire(FIGURE_HEX.brass, 2, [-26, -11, -34, 1, -24, 15]);
  pen.occlude(0, 14, 30, 4.5, 0.5);
};

/** Cracked black foundry-slag slab that bound the tyrant's feet, with two fading ember veins. */
const tyrantSlagFoot: PiecePaint = (pen) => {
  pen.shape(MAT.black, [-38, -2, -26, -15, 4, -18, 22, -10, 16, 14, -16, 17, -36, 10], { round: 3 });
  pen.shape(MAT.black, [21, -8, 37, -12, 40, 6, 26, 14, 19, 4], { round: 2.4 });
  pen.shape(MAT.rustDark, [-24, -11, -4, -13, 6, -5, -18, -2], { round: 2 });
  pen.oval(MAT.hollow, -8, 2, 10, 5.4);
  pen.line(FIGURE_HEX.oddSlagHot, 1.8, [-30, 4, -18, -2, -6, 6], 0.85);
  pen.line(FIGURE_HEX.oddSlagHot, 1.6, [10, -8, 17, 1, 28, 3], 0.8);
  pen.occlude(0, 13, 34, 4.5, 0.55);
};

/** Iron-dark keyhole visor mask lying tilted, with dark slit, grille bars and snapped strap. */
const tyrantMask: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.leather, 2.2, [-16, -8, -25, -4, -22, 6]);
  pen.shape(MAT.ironDark, [-15, -13, 4, -17, 19, -10, 22, 6, 10, 16, -12, 14, -19, 1], { round: 3.4 });
  pen.shape(MAT.hollow, [-5, -7, 16, -8, 16, -2, -5, -1], { round: 0.8, edge: false });
  pen.line(FIGURE_HEX.ink, 1.3, [2, 5, 14, 4], 0.85);
  pen.line(FIGURE_HEX.ink, 1.3, [2, 9.5, 13, 8.5], 0.85);
  pen.dot(FIGURE_HEX.hollow, -10, -1, 2.4, 2.6);
  pen.line(FIGURE_HEX.hollow, 2, [-10, 1, -10, 7]);
  pen.occlude(2, 12, 17, 4, 0.55);
};

// ---------------------------------------------------------------- La Oráculo del Sigilo

/** Scattered fan of bone, wood and brass slide rules, one snapped cleanly across its scale. */
const oracleRules: PiecePaint = (pen) => {
  pen.shape(MAT.bone, [-39, -11, 28, -21, 29, -13, -38, -3], { round: 0.8 });
  pen.shape(MAT.wood, [-34, -8.5, 24, -18, 24.4, -15.4, -33.6, -6], { round: 0.4, edge: false });
  pen.shape(MAT.brass, [-10, -16, 0, -17.6, 1.4, -7.6, -8.6, -6], { round: 0.8 });
  pen.shape(MAT.bone, [-34, 8, 36, -5, 38, 3, -32, 16], { round: 0.8 });
  pen.shape(MAT.wood, [-29, 10.5, 32, -2, 32.5, 0.6, -28.5, 13], { round: 0.4, edge: false });
  pen.shape(MAT.brass, [8, -1.6, 18, -3.6, 20, 7, 10, 9], { round: 0.8 });
  pen.shape(MAT.bone, [-18, 17, 26, 12, 27, 19, -17, 24], { round: 0.8 });
  pen.line(FIGURE_HEX.ink, 0.9, [-20, 12, -19, 15], 0.8);
  pen.line(FIGURE_HEX.ink, 0.9, [-4, 9, -3, 12], 0.8);
  pen.occlude(0, 15, 34, 4.5, 0.45);
};

/** Splayed brass-and-steel drafting compass legs collapsed on their dark iron hinge wheels. */
const oracleCompassLegs: PiecePaint = (pen) => {
  pen.limb(MAT.brass, [-24, -2, 2, -13], 7.4, 5.6);
  pen.limb(MAT.brass, [-24, 3, 2, 13], 7.4, 5.6);
  pen.shape(MAT.ironPale, [0, -16, 3, -10, 38, -6, 38, -8], { round: 0.5 });
  pen.shape(MAT.ironPale, [0, 10, 3, 16, 35, 12, 35, 10], { round: 0.5 });
  pen.oval(MAT.ironDark, -24, 0.5, 5.2, 5.2);
  pen.oval(MAT.ironDark, 2, -13, 4.2, 4.2);
  pen.oval(MAT.ironDark, 2, 13, 4.2, 4.2);
  pen.wire(FIGURE_HEX.brass, 1.8, [-6, -10, -2, 0, -6, 10]);
  pen.occlude(2, 12, 28, 4.5, 0.5);
};

/** Fallen articulated brass arm and dented black optical lamp with a cracked dying ember lens. */
const oracleLamp: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.brass, 3.2, [-30, 10, -12, -6, 4, -2]);
  pen.oval(MAT.brass, -12, -6, 4, 4);
  pen.shape(MAT.black, [0, -9, 12, -15, 24, -14, 24, 11, 12, 12, 0, 5], { round: 2.2 });
  pen.shape(MAT.ember, [21, -12, 28, -14, 28, 10, 21, 8], { round: 1.2 });
  pen.line(FIGURE_HEX.ink, 1.3, [22, -8, 27, -2, 22, 4], 0.9);
  pen.line(FIGURE_HEX.noiseSteelPale, 1, [6, -10, 18, -10], 0.6);
  pen.occlude(10, 11, 18, 4, 0.55);
};

// ---------------------------------------------------------------- El Juez Voltaico

/** Tilted brass balance pan with tangled snapped chains and the single leather boot spilled half out. */
const judgePlate: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [-34, -10, -22, -14, -14, -6]);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [-36, 4, -24, 10, -12, 8]);
  pen.shape(MAT.brass, [-22, -6, 26, -10, 34, 8, 18, 17, -18, 16, -28, 4], { round: 4.5 });
  pen.shape(MAT.hollow, [-20, -4, 22, -7, 24, 3, -18, 6], { round: 2.2, edge: false });
  pen.shape(MAT.leather, [-4, -11, 9, -12, 11, 2, 24, 2, 25, 9, -4, 9], { round: 2.2 });
  pen.line(FIGURE_HEX.ink, 1.2, [0, -7, 7, -7], 0.75);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [26, -4, 35, -12, 39, -5]);
  pen.occlude(2, 15, 30, 5, 0.55);
};

/** Heavy dark-iron scale counterweight toppled on its side, with pale mark lines and brass ring. */
const judgeCounterweight: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseSteelPale, 2, [-34, 3, -24, -1]);
  pen.oval(MAT.brass, -21, -1, 5.2, 5.2);
  pen.dot(FIGURE_HEX.hollow, -21, -1, 2.2, 2.2);
  pen.shape(MAT.ironDark, [-17, -10, 22, -17, 28, 14, -14, 12], { round: 2.4 });
  pen.shape(MAT.iron, [19, -16, 28, -14, 32, 12, 24, 14], { round: 2 });
  pen.line(FIGURE_HEX.noiseSteelPale, 1.4, [-6, -9, -4, 10], 0.85);
  pen.line(FIGURE_HEX.noiseSteelPale, 1.4, [6, -12, 8, 11], 0.85);
  pen.occlude(4, 13, 24, 4.5, 0.55);
};

/** Smashed black optical housing and thick brass lens bezel with cracked glass and dying filament. */
const judgeLens: PiecePaint = (pen) => {
  pen.wire(FIGURE_HEX.noiseRust, 1.8, [-28, -6, -16, -2]);
  pen.wire(FIGURE_HEX.noiseSteelPale, 1.6, [-26, 8, -15, 4]);
  pen.shape(MAT.black, [-20, -11, 6, -16, 20, -10, 21, 10, 6, 16, -18, 12], { round: 4 });
  pen.oval(MAT.brass, 6, 0, 11, 11.4);
  pen.dot(FIGURE_HEX.hollow, 6, 0, 7.6, 8);
  pen.dot(FIGURE_HEX.oddSlagHot, 7, 0, 2.6, 2.6, 0.85);
  pen.line(FIGURE_HEX.noiseSteelPale, 1.1, [1, -6, 6, 0, 12, 5], 0.8);
  pen.occlude(0, 13, 20, 4.5, 0.55);
};

// ---------------------------------------------------------------- El Péndulo de Obsidiana

/** Flared black obsidian pendulum axe-blade snapped at the brass boss, with gleaming chipped edge. */
const pendulumBlade: PiecePaint = (pen) => {
  pen.shape(MAT.ironPale, [-36, -3, -10, -4, -10, 3, -36, 4], { round: 0.8 });
  pen.oval(MAT.brass, -10, -0.5, 6.4, 6.4);
  pen.shape(MAT.black, [-8, -11, 10, -24, 24, -22, 35, -7, 35, 8, 23, 22, 9, 24, -8, 10], { round: 2.6 });
  pen.line(FIGURE_HEX.noiseSteelPale, 2.2, [23, -21, 34, -7, 34, 8, 22, 21], 0.95);
  pen.line(FIGURE_HEX.noiseSteel, 1.2, [2, -13, 12, -4, 26, -2], 0.75);
  pen.line(FIGURE_HEX.noiseSteel, 1.2, [4, 14, 15, 7, 25, 11], 0.75);
  pen.occlude(8, 16, 24, 5, 0.55);
};

/** Overturned waiting-room bench of those who leave: iron leg brackets up and splintered slat. */
const pendulumBenchLeave: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-28, -16, -22, -16, -20, 4, -26, 4], { round: 0.8 });
  pen.shape(MAT.ironDark, [20, -18, 26, -18, 28, 2, 22, 2], { round: 0.8 });
  pen.shape(MAT.wood, [-35, -13, 33, -17, 34, -9, -34, -5], { round: 1.2 });
  pen.shape(MAT.wood, [-32, -2, 16, -5, 17, 2, -31, 5], { round: 1.2 });
  pen.shape(MAT.wood, [-36, 7, 36, 3, 37, 13, -35, 17], { round: 1.4 });
  pen.rivets(FIGURE_HEX.noiseSteelPale, [-24, -9, 24, -13, -24, 11, 24, 8], 1.4);
  pen.occlude(0, 14, 32, 4.5, 0.5);
};

/** Collapsed bench of those who stay: snapped into two angled wooden halves across bent iron legs. */
const pendulumBenchStay: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-22, -14, -16, -14, -24, 16, -30, 16], { round: 0.8 });
  pen.shape(MAT.ironDark, [14, -16, 20, -16, 28, 14, 22, 14], { round: 0.8 });
  pen.shape(MAT.wood, [-36, -6, 2, -14, 4, -4, -34, 4], { round: 1.2 });
  pen.shape(MAT.wood, [0, -13, 36, -2, 34, 8, -2, -3], { round: 1.2 });
  pen.shape(MAT.wood, [-26, 7, 28, 12, 27, 19, -27, 14], { round: 1.2 });
  pen.line(FIGURE_HEX.ink, 1.3, [-1, -13, 2, -4], 0.85);
  pen.occlude(0, 14, 30, 4.5, 0.5);
};

// ---------------------------------------------------------------- El Soberano del Éter

/** Torn linen measuring sleeve and cuff tangled in the boss's graduated brass measuring tape. */
const etherMeasuringArm: PiecePaint = (pen) => {
  pen.shape(MAT.linen, [-36, -4, -6, -13, 0, 5, -30, 13], { round: 3 });
  pen.shape(MAT.sheet, [-6, -10, 11, -11, 13, 4, -4, 6], { round: 2.6 });
  pen.line(FIGURE_HEX.ink, 1.2, [-26, 2, -10, -3], 0.6);
  pen.oval(MAT.brass, 12, -4, 5.4, 5);
  pen.wire(FIGURE_HEX.brass, 2.8, [15, -4, 29, -11, 36, -1, 24, 11, 6, 14, -10, 17]);
  for (const [x, y] of [[24, -8], [33, -4], [27, 8], [12, 13]] as const) pen.dot(FIGURE_HEX.ink, x, y, 1.2, 1.2);
  pen.occlude(-2, 12, 28, 4.5, 0.45);
};

/** Snapped empty half of the two-seat bench, with its folded blanket slipped half off onto the floor. */
const etherBenchHalf: PiecePaint = (pen) => {
  pen.shape(MAT.ironDark, [-32, -8, -26, -8, -24, 14, -30, 14], { round: 0.8 });
  pen.shape(MAT.ironDark, [10, -6, 16, -6, 18, 15, 12, 15], { round: 0.8 });
  pen.shape(MAT.wood, [-34, -19, 24, -17, 21, -10, -34, -12], { round: 1.2 });
  pen.shape(MAT.wood, [-36, -6, 28, -4, 24, 1, 29, 6, -36, 4], { round: 1.2 });
  pen.shape(MAT.sheet, [-22, -14, 10, -14, 16, 8, -18, 11], { round: 3 });
  pen.line(FIGURE_HEX.ink, 1.2, [-20, -3, 12, -2], 0.65);
  pen.line(FIGURE_HEX.ink, 1.1, [-18, 4, 14, 3], 0.55);
  pen.occlude(-2, 13, 30, 4.5, 0.45);
};

/** Crumpled linen veil skewered flat by four fanned brass hatpins with round bead heads. */
const etherNeedleCrown: PiecePaint = (pen) => {
  pen.soft(MAT.linen, [-26, 2, -16, -12, 8, -14, 24, -4, 21, 14, -4, 17, -24, 12]);
  pen.line(FIGURE_HEX.ink, 1.1, [-14, -4, 0, 4, 14, 2], 0.55);
  for (const [x0, y0, x1, y1] of [[-12, 4, -30, -15], [-4, 1, -8, -24], [4, 1, 14, -23], [9, 5, 30, -6]] as const) {
    pen.wire(FIGURE_HEX.brass, 1.8, [x0, y0, x1, y1]);
    pen.oval(MAT.brass, x1, y1, 2.8, 2.8, 0.8);
  }
  pen.occlude(0, 12, 22, 4.5, 0.45);
};

const PIECES: Readonly<Record<BossBodyId, readonly [PiecePaint, PiecePaint, PiecePaint]>> = {
  iron_warden: [wardenRam, wardenPiston, wardenPlate],
  breach_foreman: [foremanRam, foremanKnee, foremanBoiler],
  crucible_architect: [crucibleLadle, crucibleBellows, crucibleDoor],
  ashen_tyrant: [tyrantKeys, tyrantSlagFoot, tyrantMask],
  sigil_oracle: [oracleRules, oracleCompassLegs, oracleLamp],
  voltaic_judge: [judgePlate, judgeCounterweight, judgeLens],
  obsidian_pendulum: [pendulumBlade, pendulumBenchLeave, pendulumBenchStay],
  aether_sovereign: [etherMeasuringArm, etherBenchHalf, etherNeedleCrown],
  ...CROWD_BOSS_PIECES,
  ...HOST_BOSS_PIECES,
};

export function paintBossPiece(pen: Pen, boss: BossBodyId, index: number): void {
  PIECES[boss][index]?.(pen);
}
