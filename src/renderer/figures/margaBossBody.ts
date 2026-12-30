/**
 * Marga Soler when she does hold the door against you (`marga_soler`): the praetorian of the last threshold in heavy
 * honour plate, with a pike and, strapped to her back, the chair she never sat on. Colours from `visualPalette.ts`.
 */
import type { BossPhase } from '../../core/types';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, MUZZLE_WARM_WHITE_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import type { Figure } from '../atlas/figureBodies';
import { painOf } from './allyFigures';
import { ACT5_BOSS_CELL, ACT5_BOSS_PART_CELL } from './act5CastBodies';
import { mixHex } from './figureColor';
import { material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, ragged } from './figureParts';
import { footOf, jointOf, type Motion } from './figurePose';

export interface MargaBossLook { readonly phase: BossPhase; }
export const margaBossLookKey = (look: MargaBossLook): string => `act5:marga_boss:p${look.phase}`;

const WARM_WHITE_HEX = mixHex(MUZZLE_WARM_WHITE_HEX, FIGURE_HEX.nameRim, 0.35);
const PLATE_HEX = mixHex(FIGURE_HEX.heroPlateLight, WARM_WHITE_HEX, 0.35);
const TRIM_HEX = mixHex(FIGURE_HEX.brass, ACT1_LAMP_AMBER_HEX, 0.38);
const PEN: PenStyle = { rim: mixHex(WARM_WHITE_HEX, UI_ROLE_HEX, 0.28), ink: FIGURE_HEX.ink, rimWidth: 1.85, inkWidth: 1.3, rimShade: 0.46 };

const MAT = {
  plate: material(PLATE_HEX, 'metal', 0.9),
  steel: material(FIGURE_HEX.heroSuit, 'metal', 0.95),
  iron: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.95),
  tabard: material(mixHex(WARM_WHITE_HEX, FIGURE_HEX.bandage, 0.45), 'cloth', 0.62),
  wood: material(FIGURE_HEX.crateWood, 'cloth', 0.9),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  brass: material(FIGURE_HEX.brass, 'metal', 0.95),
  skin: material(FIGURE_HEX.skinPale, null, 0.74),
  hair: material(FIGURE_HEX.hairAsh, null, 0.92),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
} as const;

const UPWARDS = (facing: number): boolean => Math.sin(facing) < -0.35;

function paintLegs(pen: Pen, m: Motion, fallen: boolean, hipY: number): void {
  if (fallen) {
    pen.limb(farSide(MAT.steel), [-9, -18, -20, -6, -28, -2], 12, 9.6);
    boot(pen, farSide(MAT.iron), -28, 0, 1.5);
    pen.limb(MAT.steel, [7, -16, 18, -5, 13, -1.5], 12.6, 10);
    boot(pen, MAT.iron, 13, 0, 1.5);
    return;
  }
  for (const side of [1, 0] as const) {
    const [dx, dy] = footOf(m, side, 8.5, 4.2);
    const hipX = side ? -9 : 9;
    const fx = (side ? -16 : 16) + dx;
    const bone = (-hipY - 7) * 0.55;
    const [kx, ky] = jointOf(hipX, hipY, fx, dy - 7, bone, bone, -1);
    pen.limb(side ? farSide(MAT.steel) : MAT.steel, [hipX, hipY, kx, ky, fx, dy - 5], 13, 10);
    // Greave and knee: plate over the shin, with its rivet.
    const plate = side ? farSide(MAT.plate) : MAT.plate;
    pen.shape(plate, [kx - 5, ky - 5, kx + 6, ky - 5, fx + 5.6, dy - 8, fx - 4.6, dy - 8], { round: 2 });
    pen.oval(plate, kx + 0.6, ky - 2, 6.6, 6);
    pen.dot(TRIM_HEX, kx + 1, ky - 2, 1.5, 1.5, 0.95);
    boot(pen, side ? farSide(MAT.iron) : MAT.iron, fx, dy, 1.5);
  }
}

/** Seen from behind the shoulders: a kitchen chair, legs out. In phase 3 it has lost one. */
function paintChair(pen: Pen, phase: BossPhase): void {
  for (const [x, y, w] of [[-21, -72, 4.4], [15, -74, 4.4]] as const) pen.shape(MAT.wood, [x, y, x + w, y, x + w + 1, -18, x + 1, -18], { round: 1 });
  for (const y of [-70, -59, -48]) pen.shape(MAT.wood, [-20, y, 19, y - 1.6, 19, y + 4.2, -20, y + 5.6], { round: 1.2 });
  pen.shape(MAT.wood, [-26, -24, 22, -26, 25, -19, -29, -17], { round: 1.4 });
  pen.limb(farSide(MAT.wood), [-25, -20, -38, -10], 4.6, 3.6);
  if (phase < 3) pen.limb(MAT.wood, [-22, -23, -40, -26], 4.6, 3.6);
  else pen.shape(MAT.wood, [-22, -26, -30, -28, -26, -24.4, -31, -22.6, -22, -20.6], { round: 0.3 });
  pen.occlude(0, -34, 20, 8, 0.5);
}

function paintPike(pen: Pen, m: Motion): void {
  const push = m.strike * 14 - m.wind * 9;
  pen.shape(MAT.wood, [-46 + push, -2.3, 48 + push, -2, 48 + push, 2, -46 + push, 2.3], { round: 0.8 });
  pen.shape(MAT.iron, [-52 + push, -3, -44 + push, -3, -44 + push, 3, -52 + push, 3], { round: 1 });
  for (const x of [-14, -6, 2]) pen.strap(FIGURE_HEX.leather, 2.6, [x + push, -2.6, x + 2.4 + push, 2.6]);
  pen.shape(MAT.iron, [44 + push, -3.6, 54 + push, -3.2, 54 + push, 3.2, 44 + push, 3.6], { round: 0.8 });
  pen.shape(MAT.plate, [52 + push, -6.4, 60 + push, -7.4, 80 + push, 0, 60 + push, 7.4, 52 + push, 6.4, 56 + push, 0], { round: 0.8 });
  pen.line(FIGURE_HEX.ink, 1.1, [57 + push, 0, 74 + push, 0], 0.7);
}

function paintMargaBoss(pen: Pen, m: Motion, { phase }: MargaBossLook): void {
  const flat = m.fall;
  const hipY = -42 + m.crouch + m.hurt * 3.2 + flat * 20 - m.bob * 0.6;
  const sway = m.breath * 0.7 + Math.sin(m.step) * 1.9 * m.stride;
  pen.at(flat * 14, flat * 5, -flat * 0.6, () => {
    if (flat < 0.65) pen.at(-4, hipY - 2, m.lean * 0.3 + m.hurt * 0.06, () => paintChair(pen, phase));
    paintLegs(pen, m, flat >= 0.65, hipY);
    pen.at(0, hipY, m.lean * 0.3 - m.wind * 0.08 + m.strike * 0.12 - m.recoil * 0.1 + m.hurt * 0.06, () => {
      // White tabard under the plate: torn from phase 2.
      pen.shape(MAT.tabard, phase === 1
        ? [-15, -10, 15, -10, 18 + sway, 24, 6 + sway, 27, -6 + sway, 26, -18 + sway, 24]
        : [-15, -10, 15, -10, 18 + sway, 18, ...ragged(17 + sway, -17 + sway, 21, 6, 6, sway), -18 + sway, 18], { round: 1.6 });
      pen.line(TRIM_HEX, 2.2, [0, -8, sway * 0.6, 20], 0.9);
      pen.shape(MAT.steel, [-19, -46, 19, -46, 16, -2, -16, -2], { round: 3 });
      pen.shape(MAT.plate, [-20, -48, -9, -54, 10, -54, 21, -48, 18, -18, 0, -13, -18, -18], { round: 3 });
      pen.line(FIGURE_HEX.ink, 1.3, [0, -52, 0, -15], 0.6);
      pen.strap(TRIM_HEX, 2.4, [-18, -20, 0, -15, 18, -20]);
      pen.strap(FIGURE_HEX.leather, 4.2, [-17, -5, 17, -5]);
      // The straps of the chair cross over the honour.
      pen.strap(FIGURE_HEX.leather, 3.4, [-14, -51, 13, -17]);
      pen.strap(FIGURE_HEX.leather, 3.4, [15, -51, -12, -17]);
      pen.rivets(MAT.brass.light, [-15, -45, 16, -45, -14, -23, 14, -23], 1.15);
      if (phase >= 2) pen.line(FIGURE_HEX.hollow, 1.7, [-16, -38, -10, -34, -12, -28, -6, -24], 0.85);
      if (phase === 3) pen.line(FIGURE_HEX.hollow, 1.9, [17, -40, 10, -36, 13, -30], 0.85);
      for (const dir of [-1, 1] as const) {
        pen.shape(dir < 0 ? farSide(MAT.plate) : MAT.plate, [dir * 12, -55, dir * 26, -52, dir * 31, -42, dir * 28, -34, dir * 15, -38], { round: 3 });
        pen.shape(dir < 0 ? farSide(MAT.steel) : MAT.steel, [dir * 17, -39, dir * 30, -36, dir * 28, -27, dir * 18, -29], { round: 2.4 });
      }
      arm(pen, farSide(MAT.steel), MAT.iron, -20, -40, -6, -20, 1, 9);
      const hx = 2 + m.lean * 4;
      const hy = -66 + m.recoil * 1.6;
      pen.shape(MAT.plate, [-11, -53, 12, -53, 10, -60, -9, -60], { round: 2 });
      pen.occlude(0, -53, 14, 4, 0.5);
      face(pen, hx, hy, 9.4, { skin: MAT.skin, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: flat > 0.6 ? 'closed' : 'open' });
      pen.soft(MAT.hair, [hx - 12, hy + 5, hx - 12, hy - 10, hx - 2, hy - 15.4, hx + 9.6, hy - 11.6, hx + 9.8, hy - 6, hx + 1, hy - 8, hx - 6.6, hy - 2.4, hx - 7.4, hy + 7]);
      pen.oval(MAT.hair, hx - 12.6, hy - 1, 4.6, 5.2);
    });
  });
  if (flat > 0.35) {
    pen.at(20, -5, 0.14, () => paintPike(pen, m));
    pen.at(-30, 12, 0.5, () => pen.shape(MAT.wood, [-14, -8, 12, -10, 14, -2, -12, 0], { round: 1.2 }));
  }
}

export const MARGA_BOSS_FIGURE: Figure<MargaBossLook> = {
  id: 'marga_soler_boss', height: 128, radius: 42, pen: PEN, glow: [], cell: ACT5_BOSS_CELL, body: paintMargaBoss,
  parts: [{
    id: 'marga_boss_pike', facings: 12, turns: true, cell: ACT5_BOSS_PART_CELL, key: (look) => `p${look.phase}`, behind: UPWARDS,
    at: (m) => [12 + m.lean * 6 - m.wind * 6 + m.strike * 9, -64 + m.crouch + m.hurt * 3.2 - m.bob * 0.6],
    paint(pen, m) {
      pen.at(0, 0, -m.wind * 0.12 + m.strike * 0.06, () => {
        paintPike(pen, m);
        arm(pen, MAT.steel, MAT.iron, -16, 5, 6 + m.strike * 10 - m.wind * 6, 2, 1, 9.6);
      });
    },
  }],
};
