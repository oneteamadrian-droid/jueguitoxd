/** Blades, hammers and hooks. They take no parts from the bench: only the forge and the knife leave marks on them. */
import type { WeaponId } from '../../core/types';
import { FIGURE_HEX } from '../../data/visualPalette';
import type { Material, Pen } from './figureKit';
import type { WeaponArt } from './weaponArtGuns';
import { block, BORE, GLOW, ring, row, STUFF as S, tube } from './weaponKit';

function haft(pen: Pen, m: Material, from: number, to: number, width = 3.6): void {
  pen.limb(m, [from, 0, to, 0], width, width);
  pen.strap(FIGURE_HEX.leather, width * 0.86, [2.6, 0, 11, 0]);
}

function noiseScythe(pen: Pen): void {
  haft(pen, S.darkWood, -14, 33);
  pen.shape(S.black, [28, -3.4, 35, -3.4, 35, 3.4, 28, 3.4], { round: 0.8 });
  pen.shape(S.pale, [30, -3, 35, -3, 37, -11, 31, -19, 20, -23.4, 6, -22, 18, -18.4, 26, -13], { round: 0.6 });
  pen.line(S.pale.edge, 1.3, [8, -21.6, 20, -22.6, 31, -18, 36, -11]);
  pen.shape(S.pale, [30, 3, 34, 3, 32, 11], { round: 0.3 });
  row(pen, 30, 33.6, 3.4, 0, 0.8);
}

function rustAxe(pen: Pen): void {
  haft(pen, S.wood, -8, 31, 4.2);
  pen.shape(S.rust, [20, -2, 21, -8, 16, -15.4, 27, -14.6, 36, -8, 38, 2, 34, 7, 31, 2.4, 22, 3], { round: 0.8 });
  pen.line(FIGURE_HEX.bandage, 1.5, [27, -14, 35.4, -7.6, 37.2, 2, 34, 6], 0.9);
  pen.flat(FIGURE_HEX.noiseRustDark, [22, -8, 27, -10, 29, -4, 24, -3], 0.8);
  block(pen, S.dark, 21, -3.4, 31, 3.4, 0.6);
  row(pen, 23.6, 28.6, 5, 0, 0.9, FIGURE_HEX.brass);
}

function wiredSabre(pen: Pen): void {
  pen.limb(S.leather, [-6, 0, 9, 0], 4, 4);
  pen.shape(S.brass, [8, -6, 11, -6.4, 12, 6, 9, 7.4, -4, 7, -5, 5, 7, 4.4], { round: 1 });
  pen.shape(S.pale, [11, -3, 34, -5, 46, -8.4, 37, 0.6, 11, 3], { round: 0.5 });
  pen.line(S.pale.edge, 1, [13, 2, 36, -0.4, 44, -7]);
  for (const x of [15, 20, 25, 30]) pen.line(FIGURE_HEX.brass, 1.4, [x, -3.6 - (x - 15) * 0.07, x + 2.4, 2 - (x - 15) * 0.1]);
  tube(pen, S.black, -3, 6, -4.4, 1.9);
  pen.line(GLOW.rune, 1.3, [33, -2.4, 37, -4.4, 38, -2.6, 43, -6.4]);
}

function furnaceSledge(pen: Pen): void {
  haft(pen, S.wood, -12, 24, 4.2);
  block(pen, S.black, 20, -14, 35, 14, 1.8);
  block(pen, S.steel, 18.6, -16.6, 36.4, -11.4, 1);
  block(pen, S.steel, 18.6, 11.4, 36.4, 16.6, 1);
  pen.flat(BORE, [23, -8, 32, -8, 32, 8, 23, 8]);
  pen.flat(GLOW.flame, [24, -7, 31, -7, 31, 7, 24, 7]);
  pen.flat(GLOW.flameCore, [25.6, -1, 30, -3, 30, 5, 25.6, 6]);
  for (const y of [-4.4, 0, 4.4]) pen.line(FIGURE_HEX.ink, 1.7, [23, y, 32, y]);
}

function frostHalberd(pen: Pen): void {
  haft(pen, S.darkWood, -16, 36);
  pen.shape(S.frost, [26, -3, 24, -13, 32, -17, 38, -9, 37, -3], { round: 0.6 });
  pen.line(FIGURE_HEX.nameRim, 1.3, [25.4, -12.6, 32, -15.8, 37, -8.6]);
  pen.shape(S.pale, [27, 3, 30, 3, 25, 12], { round: 0.4 });
  pen.shape(S.pale, [35, -2.6, 40, -3.4, 51, 0, 40, 3.4, 35, 2.6], { round: 0.4 });
  tube(pen, S.glass, 14, 24, 4.6, 2.2);
  ring(pen, S.brass, 23, 4.6, 2.8, 2);
  pen.wire(FIGURE_HEX.brass, 1, [25, 4, 29, 0, 30, -4]);
}

function pitClaws(pen: Pen): void {
  pen.shape(S.leather, [-4, -5.6, 7, -6.4, 7, 6.4, -4, 5.6], { round: 1.6 });
  block(pen, S.dark, 5, -8, 12, 8, 1.4);
  row(pen, 8.4, 8.4, 1, -5, 1, FIGURE_HEX.brass);
  row(pen, 8.4, 8.4, 1, 5, 1, FIGURE_HEX.brass);
  for (const y of [-6, 0, 6]) {
    pen.shape(S.bone, [11, y - 1.9, 24, y - 3, 35, y * 1.2 + 2, 24, y + 1, 11, y + 1.9], { round: 0.5 });
    pen.line(FIGURE_HEX.brunCoat, 1.3, [25, y - 1, 33, y * 1.2 + 1.4]);
  }
}

function boardingPike(pen: Pen): void {
  haft(pen, S.wood, -18, 38, 3.8);
  pen.shape(S.brass, [32, -3.4, 38, -3.4, 38, 3.4, 32, 3.4], { round: 0.6 });
  pen.shape(S.pale, [37, -2, 41, -5.6, 57, 0, 41, 5.6, 37, 2], { round: 0.4 });
  pen.line(S.pale.edge, 1, [39, 0, 54, 0]);
  pen.shape(S.pennant, [18, 1.6, 32, 1.6, 30, 11, 26, 7, 21, 13], { round: 0.4 });
  pen.wire(FIGURE_HEX.brass, 1.6, [34, -3, 30, -9, 36, -8]);
  pen.wire(FIGURE_HEX.brass, 1.6, [34, 3, 30, 9, 36, 8]);
}

function hookedCable(pen: Pen): void {
  pen.limb(S.leather, [-6, 0, 11, 0], 4.6, 4.2);
  ring(pen, S.brass, 10, 0, 3.4, 2.6);
  pen.wire(FIGURE_HEX.noiseSteelPale, 2.6, [13, 0, 18, -5, 24, -7, 30, -4.6, 34, 1, 39, 5, 45, 3, 48, -2]);
  for (const [x, y, a] of [[21, -6.6, -1.9], [28, -6, -1.2], [34, 1, 2.4], [41, 5, 1.6]] as const) {
    pen.at(x, y, a, () => pen.shape(S.pale, [-1.6, -1.6, 6.4, 0, -1.6, 1.6], { round: 0.2 }));
  }
  pen.shape(S.black, [46, -1, 50, -2, 53, -9, 47, -6], { round: 0.5 });
}

const art = (paint: (pen: Pen) => void, reach: number, butt: readonly [number, number]): WeaponArt => ({ paint, butt, muzzle: [reach, 0], under: [18, 3], magazine: [12, 3] });

export const MELEE_ART = {
  reaper_scythe: art(noiseScythe, 36, [18, 0]),
  rust_cleaver: art(rustAxe, 37, [15, 0]),
  voltaic_katana: art(wiredSabre, 44, [2, 0]),
  furnace_hammer: art(furnaceSledge, 36, [14, 0]),
  cryo_halberd: art(frostHalberd, 50, [13, 0]),
  plague_claws: art(pitClaws, 34, [0, 0]),
  astral_lance: art(boardingPike, 56, [15, 0]),
  abyssal_whip: art(hookedCable, 50, [2, 0]),
} satisfies Partial<Record<WeaponId, WeaponArt>>;
