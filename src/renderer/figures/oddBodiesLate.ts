/**
 * Painted figures for the late-act odd enemies (Entrega 2):
 * - Act IV `quieto`: tall, gaunt plaster-ash scarecrow with knee-length arms and tilted head; frozen when `still`, cracked dark when moving.
 * - Act V `comensal`: worn formal dinner guest carrying a chair and napkin; calm carries the chair at his side, angry swings it as a club with a torn napkin.
 * Colours come solely from `FIGURE_HEX` (`visualPalette.ts`), zero glow (`glow: []`), zero hex literals.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, type Figure } from '../atlas/figureBodies';
import { material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, farSide, leg, ragged } from './figureParts';
import type { Motion } from './figurePose';

export interface QuietoLook {
  readonly still: boolean;
}

export interface ComensalLook {
  readonly angry: boolean;
}

const LATE_PEN: PenStyle = {
  rim: FIGURE_HEX.noiseRim,
  ink: FIGURE_HEX.ink,
  rimWidth: 1.5,
  inkWidth: 1.2,
  rimShade: 0.52,
};

const MAT = {
  plaster: material(FIGURE_HEX.oddPlasterAsh, 'rust', 0.78, 0.7),
  ash: material(FIGURE_HEX.hairAsh, 'cloth', 0.85),
  ashDark: material(FIGURE_HEX.noiseCoat, 'cloth', 0.88),
  formal: material(FIGURE_HEX.oddFormalWool, 'cloth', 0.86),
  formalDark: material(FIGURE_HEX.noiseSteelDark, 'metal', 0.94),
  shirt: material(FIGURE_HEX.bandage, 'cloth', 0.72),
  paper: material(FIGURE_HEX.noisePaper, null, 0.68),
  skin: material(FIGURE_HEX.sahriSkin, null, 0.78),
  wood: material(FIGURE_HEX.crateWood, 'rust', 0.86, 0.75),
  leather: material(FIGURE_HEX.leather, 'cloth', 0.88),
  hollow: material(FIGURE_HEX.hollow, null, 0.2),
} as const;

const swayOf = (m: Motion): number => m.breath * 0.75 + Math.sin(m.step) * 2.1 * m.stride;

const FROZEN_MOTION: Motion = {
  pose: 'idle',
  t: 0,
  breath: 0,
  step: 0,
  stride: 0,
  bob: 0,
  crouch: 0,
  lean: 0,
  wind: 0,
  strike: 0,
  recoil: 0,
  hurt: 0,
  kneel: 0,
  fall: 0,
  twitch: 0,
};

/** Draws a hand with long thin plaster fingers hanging or reaching along `rot`. */
function longHand(pen: Pen, x: number, y: number, rot: number, open: number): void {
  pen.at(x, y, rot, () => {
    for (const [fy, len] of [[-2.0, 6.2], [-0.4, 7.4], [1.2, 6.8], [2.4, 5.2]] as const) {
      pen.limb(MAT.plaster, [0, fy * 0.5, len, fy * (1 + open * 0.7)], 1.6, 1.0, 0.7);
    }
    pen.oval(MAT.plaster, 0, 0, 2.4, 2.2, 0.8);
  });
}

/** Act IV: Quieto — very tall thin plaster-ash body, knee-length arms, tilted head; frozen when still, cracked dark when moving. */
export const QUIETO: Figure<QuietoLook> = {
  id: 'quieto',
  height: 66,
  radius: 18,
  pen: LATE_PEN,
  glow: [],
  cell: FIGURE_HEAVY_CELL,
  body(pen, rawM, look) {
    const still = look.still && rawM.fall === 0;
    const m = still ? FROZEN_MOTION : rawM;
    const flat = rawM.fall;
    const down = m.crouch * 0.85 - m.bob * 0.9 + flat * 15;
    const crack = still ? 0 : 1 + m.wind * 0.5 + m.strike * 0.5 + m.hurt * 0.4;
    const s = swayOf(m);

    pen.at(flat * 18, flat * 4, flat * 1.28, () => {
      // Spindly tall legs
      if (flat < 0.75) {
        leg(pen, m, 1, MAT.plaster, MAT.ashDark, { hipX: -3.2, hipY: -27 + down, footX: -4.2, width: 4.8, reach: 9.5, bootSize: 0.86 });
        leg(pen, m, 0, MAT.plaster, MAT.ashDark, { hipX: 3.2, hipY: -27 + down, footX: 4.4, width: 5.0, reach: 9.5, bootSize: 0.88 });
      }
      if (crack > 0 && flat < 0.65) {
        pen.flat(FIGURE_HEX.hollow, [1.8, -16 + down * 0.5, 4.6, -15 + down * 0.5, 4.0, -9 + down * 0.5, 1.4, -10 + down * 0.5], 0.92);
      }

      pen.at(0, -27 + down, m.lean * 0.75 - m.wind * 0.16 + m.strike * 0.2 - m.recoil * 0.24, () => {
        // Far long arm hanging to the knee when still, reaching forward when moving
        const farHandX = still ? 9.5 : 13 + m.wind * -5 + m.strike * 14 + Math.sin(m.step) * 7 * m.stride;
        const farHandY = still ? 14.5 : 6 - m.wind * 12 - m.strike * 10;
        const farElbowX = still ? 8.5 : 10 + m.strike * 6;
        const farElbowY = still ? -4 : -7 - m.wind * 5;
        pen.limb(farSide(MAT.plaster), [6.2, -21, farElbowX, farElbowY, farHandX, farHandY], 3.8, 2.8);
        longHand(pen, farHandX, farHandY, still ? Math.PI * 0.48 : Math.atan2(farHandY - farElbowY, farHandX - farElbowX), crack * 0.5);

        // Tall gaunt ash-plaster trunk
        pen.shape(MAT.plaster, [-7.2, -23, -3.6, -26, 4.2, -26, 7.6, -22, 6.0, -7, 7.4 + s * 0.4, 5, -7.2 + s * 0.4, 5, -5.8, -7], { round: 2.2 });
        pen.shape(MAT.ash, [-6.4, -4, 6.4, -4, ...ragged(7.2 + s * 0.5, -7.2 + s * 0.5, 5, 3.5, 3, s * 0.4)], { round: 1.0 });

        if (still) {
          // Fine hairline plaster seams only — intact scarecrow shell
          pen.line(FIGURE_HEX.ink, 0.75, [-1.2, -24, 0.4, -14, -0.8, -5], 0.45);
          pen.line(FIGURE_HEX.ink, 0.7, [-5.2, -16, 4.6, -15], 0.4);
        } else {
          // Ash plaster cracks wide open showing hollow darkness inside
          const w = 2.0 + crack * 1.1;
          pen.shape(MAT.hollow, [-w * 0.7, -24, w, -23, w * 0.6, -14, w * 1.2, -6, -w * 0.4, -4, -w, -13], { round: 0.5, edge: false });
          pen.flat(FIGURE_HEX.hollow, [-6.4, -19, -1.2, -16.5, -2.0, -14.2, -6.0, -16.8], 0.95);
          pen.flat(FIGURE_HEX.hollow, [1.8, -11, 6.2, -13.2, 5.8, -10.8, 1.4, -8.8], 0.95);
          // Peeling plaster flakes around the split
          pen.shape(MAT.plaster, [-w - 2.6, -20, -w + 0.2, -21, -w - 0.6, -13, -w - 3.2, -15], { round: 0.6, ink: 0.85 });
          pen.shape(MAT.plaster, [w, -15, w + 3.0, -13, w + 2.4, -6, w - 0.2, -8], { round: 0.6, ink: 0.85 });
        }

        pen.occlude(0, -24, 6.8, 3.0, 0.45);

        // Near long arm hanging to the knee when still, whipping forward when moving
        const nearHandX = still ? -9.8 : -7 - m.wind * 11 + m.strike * 19 - Math.sin(m.step) * 8 * m.stride;
        const nearHandY = still ? 15.2 : 9 - m.wind * 14 - m.strike * 13 + m.hurt * 5;
        const nearElbowX = still ? -9.0 : -11 - m.wind * 4 + m.strike * 5;
        const nearElbowY = still ? -3.5 : -6 - m.wind * 5;
        pen.limb(MAT.plaster, [-6.4, -21, nearElbowX, nearElbowY, nearHandX, nearHandY], 4.0, 2.9);
        if (crack > 0) {
          pen.line(FIGURE_HEX.hollow, 1.5, [nearElbowX - 0.8, nearElbowY - 1, (nearElbowX + nearHandX) * 0.5, (nearElbowY + nearHandY) * 0.5], 0.95);
        }
        longHand(pen, nearHandX, nearHandY, still ? Math.PI * 0.52 : Math.atan2(nearHandY - nearElbowY, nearHandX - nearElbowX), crack * 0.55);

        // Long thin neck and sharply tilted head
        pen.limb(MAT.plaster, [0, -25, 1.4, -31.5], 3.4, 3.0);
        const headTilt = still ? 0.36 : 0.22 + m.lean * 0.28 + m.recoil * -0.35 + m.hurt * 0.24;
        pen.at(2.0 + (still ? 0 : m.lean * 3), -34.5 + (still ? 0 : m.recoil * 1.4), headTilt, () => {
          pen.oval(MAT.plaster, 0, -2.5, 5.4, 7.2);
          if (still) {
            pen.dot(FIGURE_HEX.ink, 1.2, -3.2, 1.0, 1.2, 0.55);
            pen.dot(FIGURE_HEX.ink, 3.8, -2.8, 0.9, 1.1, 0.55);
            pen.line(FIGURE_HEX.ink, 0.7, [-3.4, -6.2, 2.8, -5.8], 0.45);
          } else {
            // Vertical dark split down the tilted face
            pen.shape(MAT.hollow, [-0.5, -8.2, 2.6, -7.8, 3.6, -1.8, 2.0, 3.4, -0.4, 2.4, 0.8, -2.4], { round: 0.4, edge: false });
            pen.dot(FIGURE_HEX.hollow, -1.6, -3.2, 1.2, 1.4, 0.92);
          }
        });
      });
    });
  },
};

/** Wooden ladder-back dining chair; origin is at the top of the backrest where a hand grips it. */
function diningChair(pen: Pen): void {
  // Backrest stiles and rungs
  pen.shape(MAT.wood, [-5.6, -1, -3.0, -1, -2.8, 17, -5.4, 17], { round: 0.6 });
  pen.shape(MAT.wood, [3.0, -1, 5.6, -1, 5.4, 17, 2.8, 17], { round: 0.6 });
  pen.shape(MAT.wood, [-4.8, 1.2, 4.8, 1.2, 4.8, 4.0, -4.8, 4.0], { round: 0.5 });
  pen.shape(MAT.wood, [-4.6, 7.2, 4.6, 7.2, 4.6, 9.8, -4.6, 9.8], { round: 0.5 });
  // Seat
  pen.shape(MAT.wood, [-6.4, 14.5, 11.2, 14.5, 12.2, 18.2, -6.2, 18.2], { round: 0.9 });
  pen.line(FIGURE_HEX.ink, 0.8, [-5.2, 16.4, 10.6, 16.4], 0.65);
  // Four legs
  pen.limb(farSide(MAT.wood), [-4.2, 17.5, -5.4, 30.5], 2.4, 1.9, 0.8);
  pen.limb(farSide(MAT.wood), [7.6, 17.5, 8.8, 30.0], 2.4, 1.9, 0.8);
  pen.limb(MAT.wood, [-1.2, 17.8, -2.0, 31.8], 2.6, 2.0, 0.8);
  pen.limb(MAT.wood, [10.4, 17.8, 11.6, 31.4], 2.6, 2.0, 0.8);
}

/** Act V: Comensal — worn formal dinner guest carrying a chair and a napkin; calm walks beside chair, angry holds it as a club with torn napkin. */
export const COMENSAL: Figure<ComensalLook> = {
  id: 'comensal',
  height: 58,
  radius: 18,
  pen: LATE_PEN,
  glow: [],
  cell: FIGURE_HEAVY_CELL,
  body(pen, m, look) {
    const angry = look.angry;
    const flat = m.fall;
    const s = swayOf(m);
    const down = m.crouch * 0.9 - m.bob * 0.85 + (angry ? 2.5 : 0) + flat * 15;

    pen.at(flat * 12, flat * 3, flat * 1.18, () => {
      if (flat < 0.65) {
        leg(pen, m, 1, MAT.formal, MAT.formalDark, { hipX: -4.2, hipY: -20 + down, footX: -6.8 - (angry ? 2 : 0), width: 6.4, reach: angry ? 8 : 5.5, bootSize: 0.96 });
        leg(pen, m, 0, MAT.formal, MAT.formalDark, { hipX: 4.2, hipY: -20 + down, footX: 6.6 + (angry ? 2.5 : 0), width: 6.8, reach: angry ? 8 : 5.5, bootSize: 1.0 });
      } else {
        pen.limb(farSide(MAT.formal), [-3, -10, 4, -5, 2, -1], 6.0, 4.6);
        boot(pen, farSide(MAT.formalDark), 3, 0, 0.9);
        pen.limb(MAT.formal, [2, -9, 9, -4, 6, -1], 6.4, 4.8);
        boot(pen, MAT.formalDark, 7, 0, 0.94);
      }

      const trunkRot = (angry ? 0.22 : 0.04) + m.lean * 0.55 - m.wind * (angry ? 0.24 : 0.08) + m.strike * 0.22 - m.recoil * 0.2;
      pen.at(0, -20 + down, trunkRot, () => {
        // Far arm: calm holds neat folded napkin over forearm; angry grips raised chair
        if (!angry) {
          arm(pen, farSide(MAT.formal), MAT.skin, 7.5, -18, 13 + m.wind * 2, -8 + s * 0.5, -1, 5.6);
          // Neat folded white napkin draped cleanly over the far forearm
          pen.shape(MAT.shirt, [8.5, -10, 15.8, -10.4, 15.4, -0.5 + s * 0.4, 8.2, -0.8 + s * 0.4], { round: 0.8 });
          pen.line(FIGURE_HEX.ink, 0.75, [11.8, -9.8, 11.6, -1.0 + s * 0.4], 0.5);
        } else {
          const swingX = 11 - m.wind * 9 + m.strike * 10;
          const swingY = -30 - m.wind * 7 + m.strike * 10;
          arm(pen, farSide(MAT.formal), MAT.skin, 7.5, -18, swingX, swingY, -1, 5.8);
        }

        // Worn formal tailcoat tails behind legs
        pen.shape(MAT.formal, [-9.5, -5, -2, -5, -3.5 + s * 0.8, 13, -11.5 + s * 0.9, 12], { round: 1.4 });
        pen.shape(MAT.formal, [1.5, -5, 9.2, -5, 10.2 + s * 0.7, 11, 2.5 + s * 0.7, 12], { round: 1.4 });

        // Formal jacket torso + pale shirt front + crooked tie
        pen.shape(MAT.formal, [-10.5, -19, -5.5, -23.5, 5.8, -23.5, 10.5, -19, 9.2, -3, -9.2, -3], { round: 2.6 });
        pen.shape(MAT.shirt, [-3.8, -22.5, 4.4, -22.5, 2.6, -7.5, -2.0, -7.5], { round: 0.8, ink: 0.8 });
        pen.shape(MAT.formalDark, [-1.0, -21.5, 1.4, -21.5, 2.0, -10.5, 0.2, -8.5, -1.4, -10.5], { round: 0.4, ink: 0.6 });
        pen.line(FIGURE_HEX.ink, 0.9, [-5.4, -22, -2.4, -10], 0.7);
        pen.line(FIGURE_HEX.ink, 0.9, [5.8, -22, 3.0, -10], 0.7);
        pen.dot(FIGURE_HEX.hairAsh, -6.5, -7, 2.4, 1.8, 0.42);
        pen.dot(FIGURE_HEX.hairAsh, 5.6, 5, 2.6, 2.0, 0.4);

        // Napkin at collar: neat folded corner when calm, torn ragged strips when angry
        if (!angry) {
          pen.shape(MAT.paper, [-5.4, -21.5, 0.2, -21.2, -1.4, -15.6, -6.2, -16.8], { round: 0.6, ink: 0.75 });
        } else {
          pen.shape(MAT.shirt, [-6.2, -22, 3.2, -21.6, ...ragged(4.4 - s * 1.1, -9.5 - s * 1.4, -10.5, 6.2, 3, -1.8 - s)], { round: 0.6, ink: 0.8 });
          pen.wire(FIGURE_HEX.bandage, 1.5, [-5.4, -19, -12.5 - s, -14.5, -17.5 - s * 1.4, -10.5]);
          pen.wire(FIGURE_HEX.noisePaper, 1.2, [2.2, -19, 8.5 + s * 0.6, -15.5, 12.2 + s, -12.2]);
        }

        pen.occlude(0, -21, 9.5, 3.4, 0.46);

        // Gaunt pale formal guest head
        const hx = 1.6 + m.lean * 3.4 + (angry ? 1.8 : 0);
        const hy = -30.5 + m.recoil * 1.4 + (angry ? 1.2 : 0);
        pen.limb(MAT.skin, [0, -23, hx - 0.4, hy + 4.8], 4.6, 4.4);
        pen.oval(MAT.skin, hx, hy, 5.4, 6.2);
        pen.soft(MAT.ash, [hx - 6.0, hy - 0.6, hx - 5.6, hy - 6.8, hx + 0.4, hy - 8.2, hx + 5.8, hy - 5.6, hx + 5.4, hy - 3.2, hx - 0.8, hy - 4.4, hx - 3.8, hy - 1.4]);
        pen.dot(FIGURE_HEX.hollow, hx + 0.6, hy - 0.6, 1.1, 1.2, 0.88);
        pen.dot(FIGURE_HEX.hollow, hx + 3.6, hy - 0.7, 1.0, 1.2, 0.88);
        if (angry) pen.dot(FIGURE_HEX.hollow, hx + 2.1, hy + 3.1, 2.0, 1.5, 0.92);
        else pen.line(FIGURE_HEX.ink, 0.85, [hx + 0.4, hy + 3.0, hx + 3.6, hy + 2.8], 0.8);

        // Chair and near arm: calm carries it gently at his side; angry wields it raised as a club
        if (flat > 0.55) {
          arm(pen, MAT.formal, MAT.skin, -8, -17, 4, -8, 1, 6.0);
        } else if (!angry) {
          const carryX = -11.5 - m.wind * 2.5 + m.strike * 5 + Math.sin(m.step) * 3.5 * m.stride;
          const carryY = -2.0 - m.wind * 3.0;
          arm(pen, MAT.formal, MAT.skin, -8.2, -18, carryX, carryY, 1, 6.0);
          pen.at(carryX, carryY + 1, 0.08 + s * 0.04 - m.wind * 0.16 + m.strike * 0.2, () => diningChair(pen));
        } else {
          const clubX = -4 - m.wind * 10 + m.strike * 14;
          const clubY = -27 - m.wind * 8 + m.strike * 11;
          const clubRot = -2.35 - m.wind * 0.48 + m.strike * 1.45 - m.recoil * 0.3;
          pen.at(clubX + 4, clubY - 2, clubRot, () => diningChair(pen));
          arm(pen, MAT.formal, MAT.skin, -8.4, -18, clubX, clubY, 1, 6.2);
        }
      });
    });

    if (flat > 0.45) {
      pen.at(16 + flat * 6, -4, 1.38, () => diningChair(pen));
    }
  },
};
