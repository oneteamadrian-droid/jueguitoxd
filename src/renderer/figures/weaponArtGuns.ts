/** Everything that is fired from the hands. Each one is something a workshop of the front could have put together. */
import type { WeaponId } from '../../core/types';
import { FIGURE_HEX } from '../../data/visualPalette';
import type { Pen } from './figureKit';
import { block, BORE, GLOW, grip, ring, row, stock, STUFF as S, tube } from './weaponKit';

/** Where the parts of the bench are fitted: end of the barrel, under it, magazine and flat of the stock. */
export interface WeaponArt {
  readonly muzzle: readonly [number, number];
  /** Where a sleeve goes around the tube of a launcher, along its length. */
  readonly sleeve?: number;
  readonly under: readonly [number, number];
  readonly magazine: readonly [number, number];
  readonly butt: readonly [number, number];
  /** `turn` goes from 0 to 1 in the weapons that move. */
  paint(pen: Pen, turn: number): void;
}

function lineCarbine(pen: Pen): void {
  stock(pen, S.wood, 3, 0, 12, 3);
  tube(pen, S.dark, 24, 34, -1, 1.7, true);
  pen.shape(S.black, [13, 3, 18, 3, 20.4, 11, 15.4, 12], { round: 0.8 });
  block(pen, S.steel, 2, -4, 18, 3.4);
  block(pen, S.wood, 17.6, -3.6, 28, 3, 1.4);
  row(pen, 20, 26, 3, -0.6, 0.85);
  pen.line(BORE, 1.2, [8, -1.6, 14, -1.6]);
  pen.shape(S.black, [30.6, -2, 32, -6.4, 33, -2], { round: 0.3 });
  grip(pen, S.darkWood, 4.4, 3);
}

function trenchShotgun(pen: Pen): void {
  stock(pen, S.darkWood, 3, 0, 12, 4);
  tube(pen, S.pale, 14, 35, -3.2, 2.9, true);
  tube(pen, S.pale, 14, 35, 2.6, 2.9, true);
  block(pen, S.dark, 2, -5.6, 15.6, 5.4, 1.4);
  block(pen, S.wood, 19, -1, 28, 7.6, 2.2);
  for (const x of [21.4, 24, 26.4]) pen.line(BORE, 0.9, [x, 1.4, x, 6.4], 0.8);
  for (const x of [4.6, 7.6, 10.6]) {
    pen.shape(S.red, [x, -8, x + 2.2, -8, x + 2.2, -3.6, x, -3.6], { round: 0.4 });
    pen.flat(FIGURE_HEX.brass, [x + 0.3, -4.8, x + 1.9, -4.8, x + 1.9, -3.8, x + 0.3, -3.8]);
  }
  ring(pen, S.black, 31, -0.2, 6.6, 2);
}

function railRifle(pen: Pen): void {
  stock(pen, S.wood, 2, 0.6, 14, 4);
  tube(pen, S.pale, 12, 45, -2.2, 1.3);
  tube(pen, S.pale, 12, 45, 1.8, 1.3);
  for (const x of [20, 27, 34, 41]) ring(pen, S.black, x, -0.2, 4.4, 2.2);
  block(pen, S.dark, 0, -3.6, 16, 4);
  tube(pen, S.black, 1, 15, -8, 2.5);
  ring(pen, S.brass, 0, -8, 3.2, 2);
  ring(pen, S.brass, 14, -8, 3.6, 2.6);
  pen.dot(GLOW.rune, 16.8, -8, 0.9, 2.4);
  for (const x of [4, 11]) block(pen, S.black, x, -6, x + 1.8, -3, 0.3);
  grip(pen, S.wood, 3, 3.6);
}

function weldingArc(pen: Pen, turn: number): void {
  pen.wire(FIGURE_HEX.gunmetal, 2, [2, 3, -4, 8, -10, 6]);
  block(pen, S.black, 0, -4, 13, 4, 1.6);
  for (const x of [14, 17.4, 20.8]) pen.oval(S.porcelain, x, 0, 1.9, 5.2 - (x - 14) * 0.2);
  pen.shape(S.copper, [22, -3.4, 30, -5.6, 37, -2.6, 36, -1, 30, -3, 22, -1], { round: 0.8 });
  pen.shape(S.copper, [22, 3.4, 30, 5.6, 37, 2.6, 36, 1, 30, 3, 22, 1], { round: 0.8 });
  const jump = Math.sin(turn * Math.PI * 2) * 1.6;
  pen.line(GLOW.rift, 1.8, [27, -3, 29 + jump, 0, 27.6, 2.8]);
  pen.line(FIGURE_HEX.nameRim, 1.5, [34, -2, 36 - jump, 0.2, 33.6, 2]);
  pen.dot(BORE, 6, 0, 2.6);
  pen.dot(GLOW.rift, 6, 0, 1.5);
}

function slagLauncher(pen: Pen): void {
  pen.shape(S.black, [-12, -8, -6, -5.4, -6, 4.4, -12, 7], { round: 0.8 });
  tube(pen, S.olive, -7, 27, -0.6, 5.6);
  ring(pen, S.black, 4, -0.6, 6.4, 2.4);
  ring(pen, S.black, 20, -0.6, 6.4, 2.4);
  pen.shape(S.red, [26, -4.6, 33, -7.4, 41, -0.6, 33, 6.2, 26, 3.4], { round: 1.4 });
  pen.shape(S.brass, [38, -3, 42, -0.6, 38, 1.8], { round: 0.5 });
  pen.flat(FIGURE_HEX.bandage, [9, -2.4, 17, -2.4, 17, 0.8, 9, 0.8], 0.8);
  block(pen, S.black, 8, -10.6, 14, -6.6, 0.6);
  grip(pen, S.darkWood, 6, 5);
}

function boneHarpoon(pen: Pen): void {
  stock(pen, S.darkWood, 3, 0, 10, 3);
  tube(pen, S.brass, 4, 22, 5, 2.6);
  block(pen, S.dark, 2, -3.4, 20, 2.6);
  pen.shape(S.bone, [14, -3, 31, -2.6, 42, -0.4, 31, 1.6, 14, 1.4], { round: 0.6 });
  for (const x of [27, 32]) {
    pen.shape(S.bone, [x, -2, x - 5, -7, x + 3, -2], { round: 0.4 });
    pen.shape(S.bone, [x, 1, x - 5, 6, x + 3, 1], { round: 0.4 });
  }
  pen.strap(FIGURE_HEX.leather, 2, [18, -3.4, 18, 2.4]);
  pen.wire(FIGURE_HEX.bandage, 0.9, [15, 2, 10, 9, 3, 7]);
  pen.dot(BORE, 8, -0.4, 1.8);
}

function sawThrower(pen: Pen, turn: number): void {
  block(pen, S.red, 0, -5, 14, 5.4, 2);
  row(pen, 3, 9, 3, -1.6, 0.9);
  block(pen, S.dark, 12, -2.4, 26, 2.4);
  pen.at(27, 0, turn * Math.PI * 2, () => {
    const teeth: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      teeth.push(Math.cos(a) * 11.6, Math.sin(a) * 11.6, Math.cos(a + 0.42) * 8.4, Math.sin(a + 0.42) * 8.4);
    }
    pen.shape(S.pale, teeth, { round: 0.2 });
    pen.dot(FIGURE_HEX.gunmetal, 0, 0, 4.4);
    for (const a of [0, 2.09, 4.19]) pen.dot(BORE, Math.cos(a) * 6.2, Math.sin(a) * 6.2, 1.2);
  });
  pen.shape(S.dark, [18, -8, 24, -14, 31, -13.6, 30, -10.6, 25, -10.6, 20, -5.6], { round: 1 });
  pen.dot(FIGURE_HEX.brass, 27, 0, 2);
}

function slagTongue(pen: Pen): void {
  pen.wire(FIGURE_HEX.leather, 2.4, [4, 4, -4, 10, -11, 7]);
  tube(pen, S.red, 2, 19, 6.4, 4);
  for (const x of [6, 14]) pen.line(FIGURE_HEX.ink, 1.1, [x, 2.8, x, 10], 0.7);
  block(pen, S.dark, 0, -3.8, 14, 2.6);
  tube(pen, S.brass, 13, 33, -0.8, 2.2);
  pen.shape(S.black, [31, -3.4, 38, -5.6, 38, 4, 31, 1.8], { round: 0.6 });
  row(pen, 33, 36.4, 1.7, -0.8, 0.8, GLOW.flame);
  tube(pen, S.black, 24, 37, 5, 1.1);
  pen.flat(GLOW.flame, [37, 3.4, 44, 4.6, 37.4, 6.6]);
  pen.flat(GLOW.flameCore, [37.2, 4.2, 40.6, 4.8, 37.4, 5.8]);
}

function frostCrossbow(pen: Pen): void {
  stock(pen, S.wood, 4, 0, 13, 3);
  pen.shape(S.pale, [25, -2.6, 23, -10, 15.4, -17.4, 14.4, -15.6, 20, -8.6, 21, -1, 21, 1, 20, 8.6, 14.4, 15.6, 15.4, 17.4, 23, 10, 25, 2.6], { round: 1.2 });
  pen.wire(FIGURE_HEX.bandage, 0.9, [15, -16.4, 10, 0, 15, 16.4]);
  block(pen, S.wood, 3, -3, 26, 3, 1.2);
  pen.shape(S.frost, [10, -1.3, 31, -1.3, 31, -3.8, 41, 0, 31, 3.8, 31, 1.3, 10, 1.3], { round: 0.4 });
  tube(pen, S.glass, 5, 16, 6, 2.4);
  ring(pen, S.brass, 15, 6, 3, 2);
}

function plagueMortar(pen: Pen): void {
  stock(pen, S.darkWood, 0, 0, 9, 3);
  tube(pen, S.olive, 8, 30, -1, 7);
  ring(pen, S.black, 27.6, -1, 8.4, 4);
  pen.dot(BORE, 31, -1, 1.4, 6);
  ring(pen, S.brass, 14, -1, 7.6, 2);
  block(pen, S.dark, -1, -4, 9, 4.6, 1.4);
  pen.shape(S.glass, [16, -7, 25, -7, 25.4, -14.4, 15.6, -14.4], { round: 2 });
  pen.flat(FIGURE_HEX.brunCoat, [17, -8, 24, -8, 24.4, -12, 16.6, -12]);
  block(pen, S.leather, 17.4, -17, 23.6, -14.2, 0.6);
  grip(pen, S.darkWood, 5, 4);
}

function returnWheel(pen: Pen): void {
  tube(pen, S.black, 10, 25, 0, 1.9);
  block(pen, S.dark, -2, -3.4, 14, 3.4, 1.2);
  grip(pen, S.darkWood, 2, 3);
  for (let i = 0; i < 3; i++) {
    pen.at(26, 0, i * 2.094 + 0.35, () => pen.shape(S.pale, [2, -3, 9, -8.4, 15.4, -6, 14, -1, 9, -2.6, 3, 3], { round: 0.8 }));
  }
  pen.oval(S.brass, 26, 0, 4.6, 4.6);
  pen.dot(BORE, 26, 0, 1.9);
}

function pylonStaff(pen: Pen, turn: number): void {
  pen.limb(S.darkWood, [-12, 0, 22, 0], 3.6, 4);
  pen.strap(FIGURE_HEX.leather, 3.6, [2, 0, 11, 0]);
  for (const [x, r] of [[18, 6.4], [22, 5.6], [26, 4.8]] as const) pen.oval(S.porcelain, x, 0, 2, r);
  pen.wire(FIGURE_HEX.brass, 1.8, [27, -2, 33, -10, 41, -8]);
  pen.wire(FIGURE_HEX.brass, 1.8, [27, 2, 33, 10, 41, 8]);
  pen.oval(S.copper, 41, -7.4, 2.4, 2.4);
  pen.oval(S.copper, 41, 7.4, 2.4, 2.4);
  const jump = Math.sin(turn * Math.PI * 2) * 2.4;
  pen.line(GLOW.rune, 2, [41, -5, 38 + jump, -1.6, 43 - jump, 1.4, 41, 5]);
  pen.line(FIGURE_HEX.nameRim, 0.8, [41, -5, 38 + jump, -1.6, 43 - jump, 1.4, 41, 5]);
}

function purgeLamp(pen: Pen): void {
  pen.wire(FIGURE_HEX.gunmetal, 2, [2, 2, -4, 8, -11, 6]);
  block(pen, S.olive, 0, -4.6, 17, 4.6, 1.4);
  row(pen, 3, 12, 3, -2, 0.8);
  pen.shape(S.pale, [16, -4, 28, -10.6, 34, -10.6, 34, 10.6, 28, 10.6, 16, 4], { round: 1.6 });
  ring(pen, S.black, 33, 0, 11.6, 3);
  pen.dot(GLOW.shut, 36.4, 0, 1.8, 8.6);
  pen.dot(GLOW.flameCore, 36.8, 0, 0.9, 4.4);
  pen.wire(FIGURE_HEX.gunmetal, 1.6, [6, -5, 9, -10, 17, -10, 20, -6]);
  grip(pen, S.black, 4, 4);
}

function girderCannon(pen: Pen): void {
  block(pen, S.rust, -8, -6, 12, 6, 1.4);
  block(pen, S.dark, 10, -8.4, 48, -4, 0.8);
  block(pen, S.dark, 10, 4, 48, 8.4, 0.8);
  tube(pen, S.black, 10, 40, 0, 2.8);
  for (const x of [15, 23, 31]) {
    ring(pen, S.copper, x, 0, 9.4, 4.4);
    pen.line(FIGURE_HEX.ink, 0.8, [x + 1.4, -8.6, x + 1.4, 8.6], 0.6);
    pen.line(FIGURE_HEX.ink, 0.8, [x + 3, -8.6, x + 3, 8.6], 0.6);
  }
  row(pen, 40, 46, 3, -6.2, 0.8);
  row(pen, 40, 46, 3, 6.2, 0.8);
  pen.flat(FIGURE_HEX.brass, [-5, -3.4, 0, -3.4, -3, 3.4, -5, 3.4], 0.9);
  pen.dot(GLOW.flameCore, 41, 0, 1.6);
}

function pullBell(pen: Pen): void {
  block(pen, S.dark, -2, -4.4, 14, 4.4, 1.4);
  for (const x of [2, 5.4, 8.8]) pen.line(FIGURE_HEX.brass, 1.5, [x, -3.6, x, 3.6]);
  for (const s of [-1, 1]) pen.shape(S.black, [13, s * 2, 18, s * 10, 32, s * 12, 37, s * 7, 34, s * 6, 30, s * 8.6, 21, s * 7, 17, s * 1], { round: 1 });
  pen.oval(S.black, 27, 0, 6, 6);
  pen.dot(BORE, 27, 0, 5);
  pen.line(GLOW.rift, 1.1, [22.8, 1.6, 25, 4.4, 28.6, 4.4, 31.2, 1.8]);
}

function foldedSentry(pen: Pen): void {
  for (const [x, y] of [[-7, 9], [-9, 4], [0, 12]] as const) pen.wire(FIGURE_HEX.gunmetal, 1.9, [10, 3, x, y]);
  tube(pen, S.dark, 20, 34, -3, 1.9, true);
  tube(pen, S.dark, 20, 34, 2, 1.9, true);
  block(pen, S.olive, 3, -7.4, 22, 6, 1.6);
  block(pen, S.black, 6, -11.6, 14, -7, 0.8);
  pen.dot(BORE, 16.6, -2, 2.8);
  pen.dot(GLOW.ready, 16.6, -2, 1.6);
  pen.flat(FIGURE_HEX.brass, [5, 1, 12, 1, 12, 3.4, 5, 3.4]);
}

function bloodSyringe(pen: Pen): void {
  tube(pen, S.pale, -11, 4, 0, 1.4);
  ring(pen, S.pale, -13, 0, 5, 2.4);
  block(pen, S.dark, 2, -5, 7, 5, 0.8);
  tube(pen, S.glass, 6, 25, 0, 5);
  pen.flat(FIGURE_HEX.bloodOld, [9, -3.6, 24, -3.6, 24, 3.8, 9, 3.8]);
  pen.flat(PROP_BLOOD, [9, 0, 24, 0, 24, 3.8, 9, 3.8]);
  for (const x of [13, 17, 21]) pen.line(FIGURE_HEX.nameRim, 0.7, [x, -4, x, -1.4], 0.8);
  ring(pen, S.brass, 24, 0, 5.8, 3);
  pen.shape(S.pale, [27, -1.6, 34, -1, 45, 0.4, 34, 1.4, 27, 1.8], { round: 0.3 });
  pen.wire(FIGURE_HEX.bloodOld, 1.6, [24, 5, 15, 10, 5, 6]);
}

const PROP_BLOOD = '#8c2f33';

function furnaceDoor(pen: Pen): void {
  tube(pen, S.black, -6, 10, 0, 4);
  for (const [x, y] of [[14, -13], [20, -15]] as const) block(pen, S.dark, x, y, x + 3.4, -7, 0.6);
  pen.oval(S.black, 22, 0, 12, 10.6);
  pen.oval(S.rust, 27, 0, 7, 8.4);
  pen.dot(BORE, 28, 0, 5.2, 6.2);
  pen.dot(GLOW.flame, 28.4, 0.4, 4.2, 5);
  pen.dot(GLOW.flameCore, 28.8, 1, 2, 2.6);
  for (const y of [-3, 0, 3]) pen.line(FIGURE_HEX.ink, 1.3, [23.6, y, 33, y]);
  grip(pen, S.darkWood, 4, 3.6);
}

function lighthouseLens(pen: Pen): void {
  block(pen, S.dark, -2, -3.6, 14, 3.6, 1.2);
  block(pen, S.brass, 13, -9.4, 17, 9.4, 0.8);
  for (const [x, r] of [[18.6, 8.4], [23, 7], [27.4, 5.4]] as const) {
    pen.shape(S.glass, [x, -r, x + 3, -r + 1.6, x + 3, r - 1.6, x, r], { round: 0.4 });
    pen.line(FIGURE_HEX.nameRim, 0.9, [x + 0.9, -r + 1.4, x + 0.9, 0], 0.8);
  }
  block(pen, S.brass, 17, -11, 33, -8.6, 0.5);
  block(pen, S.brass, 17, 8.6, 33, 11, 0.5);
  pen.shape(S.frost, [31, -3.6, 37, 0, 31, 3.6], { round: 0.4 });
  grip(pen, S.darkWood, 4, 3);
}

function slagHive(pen: Pen): void {
  stock(pen, S.darkWood, 2, 0, 9, 3);
  block(pen, S.dark, 0, -5, 11, 5, 1.2);
  block(pen, S.olive, 10, -10.6, 28, 10.6, 2);
  for (const [i, y] of [-7.2, -2.4, 2.4, 7.2].entries()) {
    tube(pen, S.black, 26, i % 2 ? 34 : 32, y, 2.1);
    pen.shape(i === 2 ? S.brass : S.red, [i % 2 ? 33 : 31, y - 1.9, i % 2 ? 38 : 36, y, i % 2 ? 33 : 31, y + 1.9], { round: 0.4 });
  }
  for (const y of [-5, 0, 5]) pen.line(FIGURE_HEX.ink, 0.9, [12, y, 25, y], 0.6);
  grip(pen, S.darkWood, 4, 4.4);
}

function brassMine(pen: Pen): void {
  tube(pen, S.dark, -6, 14, 0, 2.6);
  pen.shape(S.black, [12, -5, 17, -9, 17, 9, 12, 5], { round: 0.8 });
  pen.oval(S.brass, 26, 0, 11.4, 11.4);
  for (let i = 0; i < 6; i++) pen.oval(S.copper, 26 + Math.cos(i * 1.047 + 0.5) * 11.4, Math.sin(i * 1.047 + 0.5) * 11.4, 1.9, 1.9);
  pen.dot(FIGURE_HEX.ink, 26, 0, 7.4);
  pen.dot(FIGURE_HEX.bandage, 26, 0, 6.4);
  for (let i = 0; i < 4; i++) pen.dot(FIGURE_HEX.ink, 26 + Math.cos(i * 1.571) * 4.8, Math.sin(i * 1.571) * 4.8, 0.7);
  pen.line(FIGURE_HEX.ink, 1.3, [26, 0, 26, -4.4]);
  pen.line(PROP_BLOOD, 1.1, [26, 0, 29, 2.2]);
}

function voidHook(pen: Pen): void {
  pen.limb(S.darkWood, [-10, 0, 16, 0], 4, 4.4);
  pen.strap(FIGURE_HEX.leather, 3.8, [3, 0, 11, 0]);
  pen.shape(S.black, [14, -4, 22, -13, 33, -13, 41, -4, 40, 4, 35, -4, 29, -8, 22, -7, 18, 3], { round: 1 });
  pen.line(S.pale.edge, 1.3, [23, -12, 33, -12, 40, -4]);
  pen.shape(S.black, [16, 3, 24, 11, 32, 8, 25, 6.4, 20, 1], { round: 0.8 });
  for (const [x, y] of [[25, 0], [29, 1.4], [33, 3.4]] as const) pen.oval(S.pale, x, y, 2, 1.5);
  pen.dot(GLOW.rift, 20, -3, 1.8);
}

function coilRepeater(pen: Pen): void {
  stock(pen, S.dark, 1, 0, 10, 3);
  tube(pen, S.black, 14, 42, -2.4, 1.6, true);
  tube(pen, S.black, 14, 42, 2, 1.6, true);
  for (const x of [19, 24, 29, 34]) ring(pen, S.copper, x, -0.2, 5, 2.6);
  block(pen, S.olive, -1, -5.6, 17, 5, 1.2);
  block(pen, S.dark, 6, 4, 16, 14, 1.2);
  for (let i = 0; i < 4; i++) block(pen, S.brass, 1 + i * 3.4, -9.6 + Math.abs(i - 1.5) * 0.8, 3 + i * 3.4, -4.8, 0.4);
  pen.dot(GLOW.rune, 13.6, -1.4, 1.5);
}

function pactCup(pen: Pen): void {
  stock(pen, S.darkWood, 3, 0, 11, 4);
  pen.shape(S.pale, [12, -3, 22, -4, 30, -10.6, 36, -11.4, 36, 11.4, 30, 10.6, 22, 4, 12, 3], { round: 1.6 });
  ring(pen, S.brass, 18, 0, 5.2, 2.8);
  ring(pen, S.brass, 34, 0, 12, 3);
  pen.dot(PROP_BLOOD, 37.2, 0, 1.5, 9.4);
  for (const y of [-5, 6]) pen.line(PROP_BLOOD, 1.5, [35, y, 30, y + 1.4, 28.6, y + 4]);
  block(pen, S.black, 1, -4, 14, 4, 1.2);
  pen.shape(S.black, [3, -4, 6, -9, 9, -8.4, 7.6, -4], { round: 0.6 });
}

const art = (
  paint: (pen: Pen, turn: number) => void,
  muzzle: readonly [number, number], under: readonly [number, number], magazine: readonly [number, number], butt: readonly [number, number] = [-6, 1.6],
): WeaponArt => ({ paint, muzzle, under, magazine, butt });

export const GUN_ART = {
  flick: art(lineCarbine, [34, -1], [25, 3], [16, 4]),
  shotgun: art(trenchShotgun, [35, 0], [30, 5.4], [12, 5]),
  sniper: art(railRifle, [45, 0], [32, 4], [11, 4], [-7, 2.6]),
  plasma: art(weldingArc, [36, 0], [18, 5], [9, 4], [3, -2.4]),
  rocket: { ...art(slagLauncher, [28, 3.4], [15, 5.6], [15, 5], [-1, -3]), sleeve: 19 },
  stinger: art(boneHarpoon, [40, 0], [21, 5], [14, 6]),
  sawblade: art(sawThrower, [38, 0], [16, 3], [8, 5], [5, 2.8]),
  flamethrower: art(slagTongue, [38, -1], [27, 5], [10, 9], [5, -2.2]),
  cryo_bow: art(frostCrossbow, [40, 0], [25, 3], [10, 6]),
  acid_lobber: art(plagueMortar, [31, -1], [22, 6], [13, 6], [-5, 1.4]),
  chakram: art(returnWheel, [38, 0], [14, 3], [8, 3], [8, -1.4]),
  tesla_staff: art(pylonStaff, [41, 0], [15, 2], [11, 2], [-6, 0]),
  beam_laser: art(purgeLamp, [36, 0], [18, 5], [12, 4], [6, 2]),
  railgun: art(girderCannon, [48, 0], [36, 8], [21, 8], [3, 0]),
  singularity: art(pullBell, [36, 0], [16, 6], [7, 4], [4, -2]),
  turret_pod: art(foldedSentry, [34, -0.4], [22, 5], [14, 6], [8, -4]),
  blood_siphon: art(bloodSyringe, [43, 0.4], [25, 5], [14, 5], [4.6, 0]),
  brimstone_eye: art(furnaceDoor, [34, 0], [20, 9], [12, 7], [-1, 0]),
  prism_matrix: art(lighthouseLens, [37, 0], [22, 10], [10, 3], [4, 0]),
  hive_launcher: art(slagHive, [37, 0], [22, 10], [14, 9], [-4, 1.4]),
  clockwork_bomb: art(brassMine, [37, 0], [18, 8], [10, 2], [2, 0]),
  void_harvester: art(voidHook, [39, 3], [18, 5], [10, 2], [-5, 0]),
  gauss_repeater: art(coilRepeater, [42, 0], [31, 4], [11, 9], [-5, 1.4]),
  sacrificial_chalice: art(pactCup, [37, 0], [22, 4], [9, 4], [-4, 1.8]),
} satisfies Partial<Record<WeaponId, WeaponArt>>;
