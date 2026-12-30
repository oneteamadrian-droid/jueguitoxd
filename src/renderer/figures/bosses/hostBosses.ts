/**
 * Bosses that receive you: you with edges too clean, the man in shirtsleeves behind his table, the bell with the hollow
 * of a person and the woman who guards the door. Pieces: `src/data/bossParts.ts`.
 */
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX } from '../../../data/visualPalette';
import { mixHex } from '../figureColor';
import { material, type Pen } from '../figureKit';
import { arm, face, farSide, ragged } from '../figureParts';
import type { Motion } from '../figurePose';
import {
  bossFigure, bossLegs, bossPen, gone, hangOf, hipOf, LAMP_HEX, LAMP_HOT_HEX, MAT, openHand, reaching, ripped,
  swayOf, toppled, trunkOf, type BossLook,
} from './bossRig';

// ---------------------------------------------------------------- La Soberana de Cristal

const GLASS_HEX = mixHex(FIGURE_HEX.heroPlateLight, ELEMENTAL_LIGHT_HEX.frost, 0.3);
const GLASS = material(mixHex(GLASS_HEX, FIGURE_HEX.noiseSteel, 0.22), 'metal', 1.1, 0.35);
const GLASS_DARK = material(mixHex(GLASS_HEX, FIGURE_HEX.heroVoid, 0.55), 'metal', 1.15, 0.35);
const GLASS_SHARD = material(FIGURE_HEX.heroPlateLight, null, 1.1);

function facet(pen: Pen, pts: readonly number[]): void {
  pen.line(GLASS_SHARD.edge, 1, pts, 0.8);
}

function shards(pen: Pen, x: number, y: number, dir: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = dir + (i - (n - 1) / 2) * 0.62;
    const l = 9 + ((i * 5) % 4) * 2.4;
    pen.shape(GLASS_SHARD, [x + Math.sin(a) * 2 - 2.6, y, x + Math.cos(a) * l, y + Math.sin(a) * l, x - Math.sin(a) * 2 + 2.6, y + 2], { round: 0.2 });
  }
}

function glassRifle(pen: Pen, m: Motion): void {
  const push = -m.recoil * 4 - m.wind * 4 + m.strike * -5;
  arm(pen, farSide(GLASS), GLASS_DARK, -8, -3, 24 + push, 1, -1, 7);
  pen.shape(GLASS_DARK, [-17 + push, -4, 10 + push, -5, 10 + push, 5, -4 + push, 6, -17 + push, 7], { round: 1 });
  // Half rifle, half blade: the barrel never ends in a muzzle.
  pen.shape(GLASS_DARK, [14 + push, 3, 26 + push, 4, 22 + push, 17, 15 + push, 11], { round: 0.3 });
  pen.shape(GLASS, [8 + push, -5, 34 + push, -8.4, 82 + push, 0, 42 + push, 6.4, 8 + push, 5], { round: 0.4 });
  facet(pen, [10 + push, -1, 40 + push, -1.4, 78 + push, 0]);
  pen.shape(GLASS_SHARD, [16 + push, -4, 24 + push, -10, 30 + push, -3.6], { round: 0.3 });
  arm(pen, GLASS, GLASS_DARK, -12, 4, 3 + push, 5, 1, 7.6);
}

/** Panes of a mirror standing on its back, higher than its head: the frame you came out of. */
function mirror(pen: Pen, m: Motion, look: BossLook): void {
  const split = m.wind * 0.1 + m.strike * 0.14 + m.breath * 0.012;
  const cut = gone(look, 2);
  for (const [turn, reach, wide] of [[-1.16, 62, 9], [-0.72, 84, 11], [-0.3, 78, 12], [0.12, 92, 12], [0.5, 66, 10]] as const) {
    pen.at(-4, -34, turn * (1 + split), () => {
      const top = cut && turn > -0.8 ? -reach * 0.42 : -reach;
      pen.shape(turn < -0.5 ? farSide(GLASS_DARK) : GLASS_DARK, [-wide * 0.45, 0, -wide, top * 0.62, -wide * 0.2, top, wide, top * 0.74, wide * 0.5, 0], { round: 0.3 });
      pen.shape(GLASS, [-wide * 0.2, -14, -wide * 0.5, top * 0.6, 0, top * 0.9, wide * 0.55, top * 0.7, wide * 0.2, -14], { round: 0.2 });
      facet(pen, [-wide * 0.3, top * 0.5, wide * 0.4, top * 0.66]);
    });
  }
}

/** Coat of plates down to the calves. It rings when it walks. */
function glassCoat(pen: Pen, m: Motion, lame: boolean): void {
  const s = swayOf(m) * 1.4;
  for (const [x, w, l] of lame ? [[-14, 11, 20], [-4, 10, 15]] as const : [[-15, 11, 27], [-5, 11, 31], [6, 11, 28], [14, 9, 22]] as const) {
    pen.shape(x < 0 ? GLASS_DARK : GLASS, [x - w / 2, -4, x + w / 2, -4, x + w * 0.7 + s, l * 0.72, x + s, l, x - w * 0.75 + s, l * 0.6], { round: 0.3 });
    facet(pen, [x, 0, x + s, l * 0.86]);
  }
}

function paintGlass(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const hipY = hipOf(m, lame ? -30 : -40);
  toppled(pen, m, -1.08, () => {
    if (lame) {
      pen.limb(farSide(GLASS), [-6, hipY, -15, hipY + 15, -17, -4], 11, 8);
      pen.shape(farSide(GLASS_DARK), [-22, -8, -13, -8, -8, 0.6, -23, 0.6], { round: 0.8 });
      pen.limb(GLASS, [7, hipY, 14, hipY + 10], 12, 10);
      shards(pen, 14, hipY + 12, 1.4, 4);
    } else bossLegs(pen, m, { hipY, spread: 7, width: 12, boots: 1.5, cloth: GLASS, shoe: GLASS_DARK, knee: GLASS_SHARD });
    pen.at(0, hipY, trunkOf(m), () => {
      if (m.fall < 0.65) mirror(pen, m, look);
      glassCoat(pen, m, lame);
      // Your plate and your straps. Nothing is dirty.
      pen.shape(GLASS, [-16, -44, 15, -45, 13, -4, 8, 3, -9, 3, -14, -4], { round: 0.8 });
      pen.shape(GLASS_SHARD, [-9, -43, 13, -44, 11, -23, 2, -18, -7, -24], { round: 0.6 });
      facet(pen, [-9, -43, 2, -31, 11, -23]);
      facet(pen, [2, -31, 13, -44]);
      facet(pen, [-14, -8, -2, -13, 12, -8]);
      pen.shape(GLASS_DARK, [-15, -6, 13, -6, 12, 0, -14, 0], { round: 0.6 });
      const cracks = look.phase === 1 ? 0 : look.phase === 2 ? 3 : 6;
      for (let i = 0; i < cracks; i++) pen.line(FIGURE_HEX.heroVoid, 1.3, [-11 + i * 4, -38 + (i % 3) * 9, -6 + i * 3.4, -31 + (i % 3) * 8, -9 + i * 4.4, -23 + (i % 3) * 8], 0.8);
      pen.shape(GLASS, [-36, -45, -25, -58, -9, -52, -8, -34, -26, -30], { round: 0.6 });
      facet(pen, [-34, -44, -20, -44, -10, -36]);
      const hx = 1 + m.lean * 7;
      pen.shape(GLASS_DARK, [-5, -44, 7, -44, 6, -51, -4, -51], { round: 0.6 });
      if (gone(look, 2)) {
        // Half of the helmet is off, and there is nobody.
        pen.shape(MAT.hollow, [hx - 8, -52, hx + 9, -52, hx + 11, -61, hx + 6, -70, hx - 7, -71, hx - 11, -61], { round: 2 });
        pen.shape(GLASS, [hx - 10, -50, hx + 9, -50, hx + 11, -56, hx + 5, -59, hx + 1, -55, hx - 4, -61, hx - 6, -72, hx - 12, -64], { round: 0.3 });
        shards(pen, hx - 6, -70, -1.4, 3);
      } else {
        pen.shape(GLASS, [hx - 11, -51, hx + 9, -50, hx + 12, -58, hx + 11, -68, hx + 3, -76, hx - 7, -75, hx - 13, -65], { round: 1 });
        pen.shape(MAT.hollow, [hx - 2, -66, hx + 12, -67, hx + 12, -58, hx, -58], { round: 0.8 });
        pen.flat(GLASS_SHARD.edge, [hx + 1, -64.6, hx + 8, -65.2, hx + 5, -62.4, hx + 1, -62.2], 0.6 + m.wind * 0.4);
        facet(pen, [hx - 7, -75, hx - 3, -66, hx - 11, -56]);
      }
      pen.shape(GLASS, [8, -51, 24, -57, 34, -45, 27, -31, 10, -33], { round: 0.6 });
      facet(pen, [10, -38, 21, -44, 32, -44]);
      if (gone(look, 0)) shards(pen, 18, -34, 0.6, 4);
      else if (m.fall > 0.35) pen.at(16, -30, 0.8, () => glassRifle(pen, m));
    });
  });
}

export const GLASS_SOVEREIGN_FIGURE = bossFigure({
  id: 'glass_sovereign', hip: -40, tall: 146, size: 1.3, pen: { ...bossPen(GLASS_HEX, 0.7), rimWidth: 2.2 }, body: paintGlass,
  arm: { at: (m) => [13 + m.lean * 9, -76 + m.crouch * 1.1 + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) glassRifle(pen, m); } },
});

// ---------------------------------------------------------------- Ilyan Voss

function candelabrum(pen: Pen, m: Motion, look: BossLook): void {
  const push = m.strike * 14 - m.wind * 8;
  reaching(pen, MAT.linen, MAT.skin, -8, 0, 21 + push, 0, 9, 1, 1);
  pen.shape(MAT.brass, [9 + push, -2, 36 + push, -2, 36 + push, 2, 9 + push, 2], { round: 1 });
  pen.shape(MAT.brass, [6 + push, -8, 11 + push, -8, 11 + push, 8, 6 + push, 8], { round: 1.6 });
  for (const y of [-14, 0, 14]) {
    pen.wire(FIGURE_HEX.brass, 2.6, [30 + push, 0, 36 + push, y * 0.85, 42 + push, y]);
    pen.shape(MAT.bone, [42 + push, y - 2.6, 54 + push, y - 2.2, 54 + push, y + 2.2, 42 + push, y + 2.6], { round: 0.8 });
    if (m.fall < 0.6) {
      pen.shape(MAT.ember, [54 + push, y - 2.6, 61 + push + m.wind * 5, y + m.breath, 54 + push, y + 2.6], { round: 0.8 });
      if (look.phase > 1 || m.wind > 0) pen.dot(LAMP_HOT_HEX, 56 + push, y, 1.7, 1.4);
    }
  }
}

function paintVoss(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const top = -38 + m.crouch * 0.6 + m.hurt * 3 + m.fall * 14;
  const step = Math.cos(m.step) * 5 * m.stride;
  toppled(pen, m, 0.62, () => {
    pen.at(0, 0, lame ? 0.13 : 0, () => {
      // He stands behind the table: it goes with him, set for the two of you.
      pen.limb(MAT.black, [-3 - step, top, -5 - step, -3], 11, 8);
      pen.limb(farSide(MAT.black), [9 + step, top, 11 + step, -3], 11, 8);
      pen.at(-2, top, trunkOf(m), () => {
        const flap = swayOf(m);
        if (gone(look, 2)) {
          pen.shape(MAT.bone, [-18, -34, -25, -28, -21, -22, -27, -18, -17, -14], { round: 0.4 });
        } else {
          // Rolled plans on his back. One has come undone.
          for (const [x, l, r] of [[-22, 48, -0.62], [-17, 54, -0.36], [-11, 50, -0.12]] as const) {
            pen.at(x, -28, r, () => {
              pen.shape(MAT.bone, [-4.4, 8, 4.4, 8, 4.4, -l + 12, -4.4, -l + 12], { round: 1.4 });
              pen.dot(FIGURE_HEX.ink, 0, -l + 12, 2.4, 1.2, 0.8);
              pen.line(FIGURE_HEX.bloodOld, 1.8, [-4, -10, 4, -10]);
            });
          }
          pen.shape(MAT.bone, [-24, -30, -36 - flap, -36, -44 - flap, -18, -31, -8, -20, -12], { round: 1.4 });
          for (const k of [0, 1, 2]) pen.line(FIGURE_HEX.noiseCoatBlue, 0.9, [-26 - k * 4, -28 + k, -29 - k * 4, -14 - k], 0.8);
        }
        pen.shape(MAT.black, [-14, -42, 13, -42, 12, 6, -13, 6], { round: 3 });
        pen.shape(MAT.linen, [-5, -44, 9, -44, 7, -14, 1, -9, -4, -16], { round: 1.6 });
        pen.shape(MAT.black, [0, -43, 5, -43, 5.6, -22, 2.6, -17, 0, -22], { round: 0.8 });
        pen.wire(FIGURE_HEX.brass, 1, [6, -14, 10, -10, 12, -15]);
        // Shirtsleeves, rolled up. He has been waiting for a while.
        pen.limb(farSide(MAT.linen), [-13, -38, -21, -23, -11, -12], 9.4, 8);
        pen.limb(farSide(MAT.skin), [-11, -12, 0, -4], 6, 5);
        openHand(pen, farSide(MAT.skin), 1, -3, 0.5, 1, 0.1);
        pen.shape(MAT.linen, [-8, -42, 9, -42, 7, -49, -5, -49], { round: 1.4 });
        const hx = 2 + m.lean * 6;
        face(pen, hx, -57, 8.8, { skin: MAT.skin, line: FIGURE_HEX.personLine, pain: Math.max(m.recoil, m.fall), eyes: m.fall > 0.6 ? 'closed' : 'open' });
        pen.soft(MAT.bone, [hx - 10, -52, hx - 11, -63, hx - 4, -70, hx + 7, -70, hx + 9.6, -63, hx + 1, -65, hx - 5, -58, hx - 6, -50]);
        if (look.phase === 3) for (const x of [2, 7.6]) pen.dot(FIGURE_HEX.hollow, hx + x, -57, 1.8, 2.4);
        pen.limb(MAT.linen, [11, -38, 17, -32], 9.6, 9);
      });
      const cloth = [-52, top + 2, 56, top + 2, 58, top + 17, ...ragged(56, -52, top + 15, look.phase * 3 + 1, 9, swayOf(m)), -54, top + 17];
      for (const [x, i] of [[-44, 0], [45, 1]] as const) {
        if (lame && i === 1) { pen.shape(MAT.wood, [40, -5, 60, -10, 62, -5, 42, 1], { round: 0.8 }); continue; }
        const lift = -Math.max(0, Math.sin(m.step + i * Math.PI)) * 4 * m.stride;
        pen.shape(MAT.wood, [x, top + 6, x + 7, top + 6, x + 5, 1 + lift, x + 1.6, 1 + lift], { round: 0.8 });
      }
      pen.shape(MAT.linen, cloth, { round: 1.4 });
      pen.shape(MAT.linen, [-55, top - 4, 58, top - 4, 60, top + 3, -57, top + 3], { round: 1.6 });
      for (const x of [-34, -14, 12, 36]) pen.line(FIGURE_HEX.ink, 1, [x, top + 4, x + 2, top + 15], 0.35);
      // Two plates. One is clean.
      for (const x of [-32, 32]) {
        pen.oval(MAT.ironPale, x, top - 5, 13, 3.6);
        pen.dot(FIGURE_HEX.nameRim, x, top - 5.4, 8, 1.8, 0.5);
        pen.wire(FIGURE_HEX.noiseSteelPale, 1.2, [x + 16, top - 4, x + 17, top - 13]);
      }
      pen.shape(MAT.leather, [-12, top - 4, -4, top - 4, -5, top - 15, -11, top - 15], { round: 1 });
    });
    if (gone(look, 0)) pen.at(12, top - 34, 0.5, () => reaching(pen, MAT.linen, MAT.skin, 0, 0, 20, 4, 8, 1, 0));
    else if (m.fall > 0.35) pen.at(22, top - 24, 0.7, () => candelabrum(pen, m, look));
  });
}

export const ABYSS_ARCHITECT_FIGURE = bossFigure({
  id: 'abyss_architect', tall: 110, size: 1.24, pen: bossPen(FIGURE_HEX.nameRim, 0.32), body: paintVoss,
  arm: { at: (m) => [15 + m.lean * 9, -72 + m.crouch * 0.6 + m.hurt * 3], paint: (pen, m, look) => { if (!gone(look, 0)) candelabrum(pen, m, look); } },
});

// ---------------------------------------------------------------- El Campanero Hueco

function mallet(pen: Pen, m: Motion): void {
  const push = m.strike * 11 - m.wind * 10;
  pen.at(0, 0, -m.wind * 0.55 + m.strike * 0.3, () => {
    pen.shape(MAT.wood, [-20, -3, 40 + push, -3, 40 + push, 3, -20, 3], { round: 1 });
    pen.shape(MAT.black, [32 + push, -23, 55 + push, -23, 55 + push, 23, 32 + push, 23], { round: 2 });
    for (const y of [-17, 17]) pen.shape(MAT.brass, [30 + push, y - 3, 57 + push, y - 3, 57 + push, y + 3, 30 + push, y + 3], { round: 1 });
    reaching(pen, MAT.bronze, MAT.dead, -12, 6, 13, 1, 11, -1, 1);
  });
}

function paintBell(pen: Pen, m: Motion, look: BossLook): void {
  const lame = gone(look, 1);
  const hipY = hipOf(m, lame ? -25 : -33);
  toppled(pen, m, -0.7, () => {
    if (lame) {
      pen.limb(farSide(MAT.dead), [-12, hipY, -19, hipY + 12, -20, -4], 13, 10);
      openHand(pen, farSide(MAT.dead), -20, -2, 0.1, 1.5, 0);
      ripped(pen, 13, hipY + 8, 8, 8);
    } else bossLegs(pen, m, { hipY, spread: 14, width: 13, boots: 1.7, cloth: MAT.dead, shoe: MAT.dead });
    pen.at(0, hipY, trunkOf(m) + hangOf(m) * 0.5 + (lame ? 0.12 : 0), () => {
      pen.shape(MAT.black, [-12, -86, 13, -86, 9, -101, -8, -101], { round: 4 });
      pen.shape(MAT.hollow, [-4, -90, 5, -90, 4, -96, -3, -96], { round: 2, edge: false });
      pen.shape(MAT.bronze, [-19, -88, 20, -88, 30, -62, 34, -22, 48, 2, 46, 9, -45, 9, -47, 2, -33, -22, -29, -62], { round: 5 });
      pen.strap(FIGURE_HEX.brass, 3.6, [-26, -72, 27, -72]);
      pen.strap(FIGURE_HEX.brass, 5, [-44, 4, 45, 4]);
      for (const x of [-34, -23, 24, 35]) pen.line(FIGURE_HEX.ink, 1.1, [x, -1, x * 0.92, -10], 0.6);
      // The hollow of whoever was standing here when it was cast.
      pen.oval(MAT.hollow, 0, -53, 9, 10.4, 0.9);
      pen.shape(MAT.hollow, [-6, -45, 6, -45, 16, -39, 18, -12, 12, -10, 12, 9, 2, 9, 0, -4, -2, 9, -12, 9, -12, -10, -18, -12, -16, -39], { round: 3 });
      pen.line(MAT.bronze.light, 1.2, [-16, -38, -17.6, -14], 0.7);
      if (gone(look, 2)) pen.wire(FIGURE_HEX.noiseSteelPale, 1.8, [0, -50, 2 + hangOf(m) * 18, -36]);
      else {
        pen.at(0, -46, m.breath * 0.12 + Math.sin(m.step) * 0.3 * m.stride - m.strike * 0.5 + m.recoil * 0.5, () => {
          pen.wire(FIGURE_HEX.noiseSteelPale, 2.4, [0, 0, 0, 24]);
          pen.oval(MAT.brass, 0, 29, 7.4, 8);
          // The clapper wears a wedding ring. It is a fist.
          for (const x of [-3.6, 0, 3.6]) pen.line(FIGURE_HEX.ink, 1.1, [x, 31, x, 36], 0.7);
        });
      }
      if (look.phase >= 2) for (const pts of [[-24, -58, -17, -48, -23, -36, -18, -26], [26, -30, 21, -20, 28, -10]] as const) pen.line(FIGURE_HEX.hollow, 2, pts, 0.95);
      if (look.phase === 3) { pen.line(FIGURE_HEX.hollow, 2.4, [18, -80, 12, -68, 21, -56, 17, -44], 0.95); pen.dot(LAMP_HEX, 1, -54, 1.8, 2.4, 0.9); }
      if (gone(look, 0)) ripped(pen, 26, -50, 8, 9);
      else if (m.fall > 0.35) pen.at(24, -46, 0.8, () => mallet(pen, m));
    });
  });
}

export const MITHRIX_COLOSSUS_FIGURE = bossFigure({
  id: 'mithrix_colossus', hip: -33, tall: 136, size: 1.24, pen: bossPen(FIGURE_HEX.brass, 0.22), body: paintBell,
  arm: { at: (m) => [25 + m.lean * 8, -77 + m.crouch * 1.1 + m.hurt * 4], paint: (pen, m, look) => { if (!gone(look, 0)) mallet(pen, m); } },
});

// ---------------------------------------------------------------- Marga Soler

const TABARD = material(mixHex(FIGURE_HEX.nameRim, FIGURE_HEX.bandage, 0.45), 'cloth', 0.62);
const PLATE = material(FIGURE_HEX.heroPlateLight, 'metal', 0.9);
const STEEL = material(FIGURE_HEX.heroSuit, 'metal', 0.95);

/** Seen from behind the shoulders: a kitchen chair, legs out. In phase 3 it has lost one. */
function chair(pen: Pen, look: BossLook): void {
  for (const [x, y] of [[-24, -78], [15, -80]] as const) pen.shape(MAT.wood, [x, y, x + 5, y, x + 6, -18, x + 1, -18], { round: 1 });
  for (const y of [-76, -64, -52]) pen.shape(MAT.wood, [-23, y, 20, y - 1.6, 20, y + 5, -23, y + 6.4], { round: 1.2 });
  pen.shape(MAT.wood, [-28, -24, 23, -26, 26, -18, -31, -16], { round: 1.4 });
  pen.limb(farSide(MAT.wood), [-27, -20, -42, -9], 5, 4);
  if (look.phase < 3) pen.limb(MAT.wood, [-24, -23, -44, -27], 5, 4);
  else pen.shape(MAT.wood, [-24, -26, -32, -28, -28, -24.4, -33, -22.6, -24, -20.6], { round: 0.3 });
  pen.occlude(0, -34, 20, 8, 0.5);
}

/** The door she held for nine minutes. She took it off its hinges and carries it on her shoulder. */
function doorLeaf(pen: Pen, look: BossLook): void {
  pen.shape(MAT.wood, [-26, -62, 24, -64, 26, 58, -25, 60], { round: 1.4 });
  for (const x of [-13, 0, 13]) pen.line(FIGURE_HEX.ink, 1.3, [x, -62, x, 58], 0.65);
  for (const y of [-46, 40]) {
    pen.shape(MAT.ironDark, [-31, y - 4, 12, y - 3, 17, y + 1, 12, y + 5, -31, y + 5], { round: 1 });
    pen.rivets(MAT.ironPale.light, [-22, y, -8, y, 6, y], 1.3);
  }
  pen.shape(MAT.hollow, [-6, -28, 9, -28, 9, -21, -6, -21], { round: 0.8 });
  pen.oval(MAT.brass, 17, 2, 2.8, 2.8);
  // What hit it from the other side.
  for (let i = 0; i < look.phase * 2; i++) pen.dot(FIGURE_HEX.hollow, -17 + ((i * 11) % 34), -12 + ((i * 17) % 44), 2.2, 2, 0.95);
  pen.strap(FIGURE_HEX.leather, 4, [-25, 18, 25, 14]);
}

function pike(pen: Pen, m: Motion): void {
  const push = m.strike * 14 - m.wind * 9;
  pen.shape(MAT.wood, [-48 + push, -2.4, 48 + push, -2.2, 48 + push, 2.2, -48 + push, 2.4], { round: 0.8 });
  pen.shape(MAT.ironDark, [-54 + push, -3.2, -46 + push, -3.2, -46 + push, 3.2, -54 + push, 3.2], { round: 1 });
  for (const x of [-14, -6, 2]) pen.strap(FIGURE_HEX.leather, 2.6, [x + push, -2.6, x + 2.4 + push, 2.6]);
  pen.shape(MAT.ironDark, [44 + push, -3.8, 54 + push, -3.4, 54 + push, 3.4, 44 + push, 3.8], { round: 0.8 });
  pen.shape(PLATE, [52 + push, -7, 60 + push, -8, 82 + push, 0, 60 + push, 8, 52 + push, 7, 56 + push, 0], { round: 0.8 });
  pen.line(FIGURE_HEX.ink, 1.1, [57 + push, 0, 76 + push, 0], 0.7);
}

function pikeArm(pen: Pen, m: Motion, look: BossLook): void {
  pen.at(0, 0, -m.wind * 0.12 + m.strike * 0.06, () => {
    if (gone(look, 0)) {
      // Without the pike she holds the door with what is left of the pole.
      pen.shape(MAT.wood, [-24, -2.4, 17, -2.2, 23, -4, 19, 0, 25, 2, 16, 2.4, -24, 2.4], { round: 0.4 });
      arm(pen, STEEL, MAT.ironDark, -14, 5, 6 + m.strike * 8, 1, 1, 9.6);
      return;
    }
    pike(pen, m);
    arm(pen, STEEL, MAT.ironDark, -16, 5, 6 + m.strike * 10 - m.wind * 6, 2, 1, 9.6);
  });
}

function paintMarga(pen: Pen, m: Motion, look: BossLook): void {
  const { phase } = look;
  const lame = gone(look, 1);
  const hipY = hipOf(m, lame ? -36 : -42);
  const sway = swayOf(m);
  toppled(pen, m, -0.86, () => {
    if (m.fall < 0.65 && !gone(look, 2)) pen.at(-45, Math.min(hipY - 24, -62), -0.09 + m.lean * 0.1 + m.strike * 0.05, () => doorLeaf(pen, look));
    if (m.fall < 0.65) pen.at(-5, hipY - 2, m.lean * 0.3 + m.hurt * 0.06, () => chair(pen, look));
    bossLegs(pen, m, { hipY, spread: 9, width: 13, boots: 1.5, cloth: lame ? MAT.linen : STEEL, shoe: MAT.ironDark, knee: lame ? undefined : PLATE });
    if (lame && !m.kneel) for (const y of [-19, -13, -8]) pen.strap(FIGURE_HEX.bloodOld, 3, [5, y, 18, y + 1.4]);
    pen.at(0, hipY, trunkOf(m), () => {
      pen.shape(TABARD, phase === 1
        ? [-15, -10, 15, -10, 18 + sway, 24, 6 + sway, 27, -6 + sway, 26, -18 + sway, 24]
        : [-15, -10, 15, -10, 18 + sway, 18, ...ragged(17 + sway, -17 + sway, 21, 6, 6, sway), -18 + sway, 18], { round: 1.6 });
      pen.line(FIGURE_HEX.brass, 2.2, [0, -8, sway * 0.6, 20], 0.9);
      pen.shape(STEEL, [-19, -46, 19, -46, 16, -2, -16, -2], { round: 3 });
      pen.shape(PLATE, [-20, -48, -9, -54, 10, -54, 21, -48, 18, -18, 0, -13, -18, -18], { round: 3 });
      pen.line(FIGURE_HEX.ink, 1.3, [0, -52, 0, -15], 0.6);
      pen.strap(FIGURE_HEX.brass, 2.4, [-18, -20, 0, -15, 18, -20]);
      pen.strap(FIGURE_HEX.leather, 4.2, [-17, -5, 17, -5]);
      // The straps of the chair cross over the honour.
      pen.strap(FIGURE_HEX.leather, 3.4, [-14, -51, 13, -17]);
      pen.strap(FIGURE_HEX.leather, 3.4, [15, -51, -12, -17]);
      pen.rivets(MAT.brass.light, [-15, -45, 16, -45, -14, -23, 14, -23], 1.15);
      if (phase >= 2) pen.line(FIGURE_HEX.hollow, 1.7, [-16, -38, -10, -34, -12, -28, -6, -24], 0.85);
      if (phase === 3) pen.line(FIGURE_HEX.hollow, 1.9, [17, -40, 10, -36, 13, -30], 0.85);
      for (const dir of [1, -1] as const) {
        if (dir < 0 && gone(look, 2)) {
          pen.limb(MAT.linen, [-15, -46, -24, -36], 11, 9);
          pen.strap(FIGURE_HEX.bloodOld, 4, [-24, -45, -14, -38]);
          continue;
        }
        pen.shape(dir > 0 ? farSide(PLATE) : PLATE, [dir * 12, -57, dir * 27, -55, dir * 34, -43, dir * 30, -33, dir * 15, -38], { round: 3 });
        pen.shape(dir > 0 ? farSide(STEEL) : STEEL, [dir * 17, -39, dir * 31, -36, dir * 28, -26, dir * 18, -29], { round: 2.4 });
        pen.line(FIGURE_HEX.brass, 1.6, [dir * 16, -53, dir * 28, -50, dir * 31, -42], 0.9);
      }
      arm(pen, farSide(STEEL), MAT.ironDark, -20, -40, -6, -20, 1, 9);
      const hx = 2 + m.lean * 4;
      const hy = -66 + m.recoil * 1.6;
      pen.shape(PLATE, [-11, -53, 12, -53, 10, -60, -9, -60], { round: 2 });
      pen.occlude(0, -53, 14, 4, 0.5);
      face(pen, hx, hy, 9.4, { skin: MAT.skin, line: FIGURE_HEX.personLine, pain: Math.max(m.hurt, m.recoil, m.fall), eyes: m.fall > 0.6 ? 'closed' : 'open' });
      const hair = MAT.leather;
      pen.soft(hair, [hx - 12, hy + 5, hx - 12, hy - 10, hx - 2, hy - 15.4, hx + 9.6, hy - 11.6, hx + 9.8, hy - 6, hx + 1, hy - 8, hx - 6.6, hy - 2.4, hx - 7.4, hy + 7]);
      pen.oval(hair, hx - 12.6, hy - 1, 4.6, 5.2);
      if (m.fall > 0.35) pen.at(12, -18, 0.8, () => pikeArm(pen, m, look));
    });
  });
}

export const MARGA_BOSS_FIGURE = bossFigure({
  id: 'marga_soler', hip: -42, tall: 128, size: 1.12, pen: bossPen(FIGURE_HEX.nameRim, 0.5), body: paintMarga,
  arm: { at: (m) => [12 + m.lean * 6 - m.wind * 6 + m.strike * 9, -64 + m.crouch * 1.1 + m.hurt * 4 - m.bob * 0.6], paint: pikeArm },
});
