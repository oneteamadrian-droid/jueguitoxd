/**
 * Soldiers of the line who had no body of their own (`data/lineSoldiers.ts`): the Pact's, the nine of the third post and
 * the Vigil of Salt with Veyra. Three outlines that read from afar: a short coat under a brimmed helmet, a long oilskin
 * that hangs from nobody, and a white hood down to the knee.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { LIVING_PEN, painOf } from './allyFigures';
import { mixHex } from './figureColor';
import { material, type Material, type Pen, type PenStyle } from './figureKit';
import { arm, boot, face, farSide, leg, pouch } from './figureParts';
import type { Motion } from './figurePose';

export type LineUniform = 'pacto' | 'nueve' | 'vigilia' | 'veyra';
export interface LineLook {
  readonly uniform: LineUniform;
  /** The rifle looks at the ground. */
  readonly lowered?: boolean;
}

const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 1);
const HOLLOW = material(FIGURE_HEX.hollow, null, 0.4);
const CORD = material(FIGURE_HEX.sahriCord, null, 1);
const SAHRI = material(FIGURE_HEX.sahriSkin, null, 0.72);
const HIP_Y = -24;

interface Cloth { readonly coat: Material; readonly trousers: Material; readonly hat: Material; readonly skin: Material; readonly glove: Material }

const CLOTHES: Readonly<Record<LineUniform, Cloth>> = {
  pacto: {
    coat: material(mixHex(FIGURE_HEX.reyesCoat, FIGURE_HEX.noiseCoatOlive, 0.35), 'cloth', 0.9), trousers: material(FIGURE_HEX.reyesTrousers, 'cloth', 0.8),
    hat: material(FIGURE_HEX.reyesCap, 'metal', 0.9), skin: material(FIGURE_HEX.skinWarm, null, 0.8), glove: LEATHER,
  },
  // What is left of a uniform after standing in the rain for years.
  nueve: {
    coat: material(mixHex(FIGURE_HEX.nameClothDark, FIGURE_HEX.noiseRust, 0.3), 'cloth', 0.95), trousers: material(FIGURE_HEX.noiseRustDark, 'cloth', 0.8),
    hat: material(FIGURE_HEX.noiseRust, 'rust', 0.9), skin: HOLLOW, glove: material(FIGURE_HEX.noiseBone, null, 0.7),
  },
  vigilia: {
    coat: material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.sahriFreckle, 0.55), 'cloth', 0.75), trousers: material(FIGURE_HEX.sahriCloth, 'cloth', 0.8),
    hat: material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.sahriFreckle, 0.4), 'cloth', 0.8), skin: SAHRI, glove: SAHRI,
  },
  veyra: {
    coat: material(mixHex(FIGURE_HEX.sahriCape, FIGURE_HEX.sahriFreckle, 0.7), 'cloth', 0.75), trousers: material(FIGURE_HEX.sahriCloth, 'cloth', 0.8),
    hat: material(FIGURE_HEX.sahriHair, null, 1), skin: SAHRI, glove: SAHRI,
  },
};
const isSahri = (u: LineUniform): boolean => u === 'vigilia' || u === 'veyra';

/** The hand that holds it is at the origin. The Vigil's is a hand longer and wrapped in cloth. */
function rifle(pen: Pen, u: LineUniform): void {
  const long = isSahri(u) ? 7 : 0;
  pen.shape(LEATHER, [-14, -0.6, -4, -2.5, 9, -2.1, 9, 2.1, -4, 2.5, -13, 5.2], { round: 1.4 });
  pen.shape(LEATHER, [8, -1.5, 20 + long, -1.3, 20 + long, 1.7, 8, 2], { round: 0.7 });
  pen.shape(STEEL, [9, -2.5, 32 + long, -2, 32 + long, -0.2, 9, -0.6], { round: 0.4 });
  if (isSahri(u)) for (const x of [12, 17, 22]) pen.strap(CLOTHES.vigilia.coat.mid, 1.9, [x, -2.2, x + 0.6, 1.8]);
  else pen.wire(STEEL.light, 1.1, [1, -2.4, -1.4, -5]);
}

function paintHead(pen: Pen, m: Motion, u: LineUniform, lying: number): void {
  const { hat, skin } = CLOTHES[u];
  const x = 1.4 + m.lean * 4 - m.recoil * 1.6;
  const y = -32 + m.recoil * 1.4;
  pen.limb(skin, [0, -23, x - 0.6, y + 5], 5.4, 5.2);
  if (u === 'nueve') {
    // Nobody looks out from under it.
    pen.oval(HOLLOW, x + 0.6, y + 0.4, 5.4, 6);
  } else {
    face(pen, x, y, isSahri(u) ? 5.4 : 6, { skin, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
  }
  if (u === 'vigilia') {
    pen.soft(hat, [x - 8.6, y + 7.4, x - 9.4, y - 4, x - 5, y - 10.8, x + 4.6, y - 10.4, x + 7.6, y - 5, x + 2.6, y - 6.4, x - 2.6, y - 4, x - 3.8, y + 5]);
    pen.soft(hat, [x - 3.6, y + 3, x + 6, y + 2.8, x + 5.2, y + 8.6, x - 3.6, y + 9]);
  } else if (u === 'veyra') {
    pen.soft(hat, [x - 6.4, y + 2.4, x - 7, y - 5.4, x - 2, y - 9.4, x + 5.4, y - 8.4, x + 6, y - 4.6, x + 0.6, y - 6, x - 3, y - 2.8]);
    pen.line(FIGURE_HEX.sahriFreckle, 1.2, [x - 4.8, y - 7.2, x - 1, y - 8.6], 0.8);
  } else {
    pen.shape(hat, [x - 7.8, y - 3.4, x - 7.4, y - 8.6, x - 3, y - 11.8, x + 3.6, y - 11.8, x + 7.4, y - 8.4, x + 7.8, y - 3.6], { round: 3 });
    pen.shape(hat, [x - 10, y - 4.4, x + 10.4, y - 4.8, x + 11, y - 2.4, x - 10, y - 2], { round: 1 });
    if (u === 'nueve') pen.line(FIGURE_HEX.noiseRustDark, 1, [x - 5, y - 9, x - 3.4, y - 4.6], 0.8);
  }
}

function paintBody(pen: Pen, m: Motion, { uniform: u }: LineLook): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  const c = CLOTHES[u];
  const down = m.crouch - m.bob;
  pen.at(28 * lying, -8 * lying, -1.45 * lying, () => {
    if (lying > 0.3) {
      pen.limb(farSide(c.trousers), [-2, HIP_Y, 5, -14, 1, -5], 7.2, 5.4);
      boot(pen, farSide(LEATHER), 2, 0, 0.95);
      pen.limb(c.trousers, [1, HIP_Y, 10, -16, 7, -6], 7.6, 5.6);
      boot(pen, LEATHER, 8, -1, 1);
    } else {
      leg(pen, m, 1, c.trousers, LEATHER, { hipX: -3, hipY: HIP_Y + down, footX: -4.6, width: 7.2, reach: 6.4 });
      leg(pen, m, 0, c.trousers, LEATHER, { hipX: 3, hipY: HIP_Y + down, footX: 4.6, width: 7.6, reach: 6.4 });
    }
    pen.at(0, HIP_Y + down, m.lean * 0.55, () => {
      // The nine do not breathe.
      const breath = u === 'nueve' ? 0 : m.breath;
      const sway = breath * 0.7 + m.stride * Math.sin(m.step) * 2;
      const chest = 1 + breath * 0.025;
      const hem = isSahri(u) ? 15 : u === 'nueve' ? 14 : 5;
      if (lying <= 0.3) arm(pen, farSide(c.coat), c.glove, 6, -18, 12 + (m.wind + m.strike) * 3, -12 - m.wind * 4, -1, 6.2);
      pen.shape(c.coat, [
        -9.6 * chest, -20, -5, -24, 5.4, -24, 9.6 * chest, -20, 8.8, -4, 10.4 + sway * 0.5, hem * 0.5, 10 + sway, hem, -10.6 + sway, hem, -10.4, hem * 0.4, -8.8, -4,
      ], { round: isSahri(u) ? 5 : 2.2 });
      pen.line(c.coat.dark, 1, [2.4, -22, 2, -4, 3 + sway, hem - 1], 0.8);
      pen.line(c.coat.light, 0.8, [-4.6, -19, -5, -5], 0.5);
      if (isSahri(u)) {
        // The cord of the Vigil has no knots.
        pen.line(FIGURE_HEX.ink, 2.6, [-8, -18, 0, -11, 8.4, -6], 0.7);
        pen.line(CORD.mid, 1.6, [-8, -18, 0, -11, 8.4, -6]);
      } else {
        pen.strap(LEATHER.mid, 2.4, [-8.8, -4, 9, -4]);
        pen.strap(LEATHER.mid, 2, [-7, -21, 7.6, -5]);
        pouch(pen, LEATHER, -8.4, -3.4, 5, 5.4);
        pouch(pen, LEATHER, 2.6, -3.4, 5, 5.4);
        // Blanket roll across the back.
        pen.limb(farSide(c.coat), [-9.4, -20, -10.6, -9], 5, 4.6);
      }
      pen.occlude(0, -19, 9, 4, 0.4);
      if (lying > 0.3) arm(pen, c.coat, c.glove, -5, -18, 9, -12, 1, 6.4);
      paintHead(pen, m, u, lying);
    });
  });
  if (lying > 0.3) pen.at(-4, 2, 0.06, () => rifle(pen, u));
}

const DEAD_PEN: PenStyle = { rim: FIGURE_HEX.nameRim, ink: FIGURE_HEX.ink, rimWidth: 1.5, rimShade: 0.42 };

function lineFigure(uniform: LineUniform): Figure<LineLook> {
  const c = CLOTHES[uniform];
  return {
    id: `line_${uniform}`, kind: 'friendly', height: 60, size: 0.92, radius: 14, glow: [], cell: FIGURE_HEAVY_CELL,
    pen: uniform === 'nueve' ? DEAD_PEN : LIVING_PEN, body: paintBody,
    parts: [{
      id: 'rifle', facings: 8, turns: true, cell: PART_LONG_CELL,
      at: (m) => [4 + m.lean * 5 - m.strike * 5 + m.wind * 2, -38 + m.crouch - m.bob],
      behind: (facing) => Math.sin(facing) < -0.3,
      key: (look) => (look.lowered ? 'down' : 'up'),
      paint(pen, m, look) {
        pen.at(0, look.lowered ? 3 : 0, look.lowered ? 0.95 : 0, () => {
          rifle(pen, uniform);
          arm(pen, c.coat, c.glove, -7, 2, 11 + m.wind * 2, 1.4, 1, 6.2);
        });
      },
    }],
  };
}

export const LINE_FIGURES: Readonly<Record<LineUniform, Figure<LineLook>>> = {
  pacto: lineFigure('pacto'), nueve: lineFigure('nueve'), vigilia: lineFigure('vigilia'), veyra: lineFigure('veyra'),
};
