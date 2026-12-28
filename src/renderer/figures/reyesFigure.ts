/**
 * Sergeant Amparo Reyes, 51, who taught children to read. Straight and narrow in a knee-length coat, with a flat field
 * cap, a low bun, a notebook on her belt and a pencil behind the ear. No shield and no pack: her outline is a post with
 * a long rifle.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import { LIVING_PEN, painOf } from './allyFigures';
import { material, type Pen } from './figureKit';
import { arm, boot, face, farSide, leg } from './figureParts';
import type { Motion } from './figurePose';

const COAT = material(FIGURE_HEX.reyesCoat, 'cloth', 0.9);
const TROUSERS = material(FIGURE_HEX.reyesTrousers, 'cloth', 0.8);
const CAP = material(FIGURE_HEX.reyesCap, 'cloth', 0.9);
const HAIR = material(FIGURE_HEX.hairGrey, null, 1);
const SKIN = material(FIGURE_HEX.skinWarm, null, 0.8);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 1);
const PAPER = material(FIGURE_HEX.noisePaper, null, 0.6);

const HIP_Y = -25;

/** Bolt rifle, older than the war. The hand that holds it is at the origin. */
function rifle(pen: Pen): void {
  pen.shape(LEATHER, [-15, -0.6, -5, -2.6, 9, -2.2, 9, 2.2, -4, 2.6, -14, 5.4], { round: 1.4 });
  pen.shape(LEATHER, [8, -1.6, 24, -1.4, 24, 1.8, 8, 2.1], { round: 0.7 });
  pen.shape(STEEL, [9, -2.6, 37, -2.1, 37, -0.2, 9, -0.6], { round: 0.4 });
  pen.wire(STEEL.light, 1.2, [1, -2.4, -1.4, -5.4]);
  pen.shape(STEEL, [34, -4.4, 36, -4.4, 36, -1.8, 34, -1.8], { round: 0.3, ink: 0.7 });
  pen.strap(LEATHER.mid, 1.5, [15, -2, 15.6, 2]);
}

function head(pen: Pen, m: Motion, lying: number): void {
  const hx = 1.6 + m.lean * 4 - m.recoil * 1.6;
  const hy = -33.4 + m.recoil * 1.4;
  pen.limb(SKIN, [0, -24, hx - 0.6, hy + 5], 5.2, 5);
  // The bun sits on the neck: it is what tells her head apart from behind the cap.
  pen.oval(HAIR, hx - 8.2, hy + 3.4, 4, 3.6);
  face(pen, hx, hy, 6.2, { skin: SKIN, line: FIGURE_HEX.personLine, pain: painOf(m), eyes: lying > 0.6 ? 'closed' : 'open' });
  pen.soft(HAIR, [hx - 6.8, hy - 5.6, hx - 2.6, hy - 5.8, hx - 3.4, hy - 1, hx - 4.6, hy + 3.4, hx - 8, hy + 3.6, hx - 8, hy - 2]);
  pen.shape(CAP, [hx - 8, hy - 4.2, hx - 8.8, hy - 9.6, hx - 6.4, hy - 11, hx + 7, hy - 11.4, hx + 8.4, hy - 8.4, hx + 7.4, hy - 4.8], { round: 1.4 });
  pen.line(CAP.dark, 1, [hx - 7.6, hy - 6, hx + 7.2, hy - 6.6], 0.8);
  pen.shape(farSide(CAP), [hx + 3, hy - 5.6, hx + 11, hy - 4.6, hx + 10.6, hy - 2.8, hx + 3, hy - 3.8], { round: 0.8 });
  pen.wire(FIGURE_HEX.reyesPencil, 1.5, [hx - 7.4, hy - 3.6, hx - 0.4, hy - 1.2]);
}

function upright(pen: Pen, m: Motion, lying: number): void {
  const down = m.crouch - m.bob;
  if (lying > 0.3) {
    // On her side, with the knees drawn up.
    pen.limb(farSide(TROUSERS), [-2, HIP_Y, 5, -14, 1, -5], 7, 5);
    boot(pen, farSide(LEATHER), 2, 0, 0.9);
    pen.limb(TROUSERS, [1, HIP_Y, 10, -16, 7, -6], 7.4, 5.4);
    boot(pen, LEATHER, 8, -1, 0.95);
  } else {
    leg(pen, m, 1, TROUSERS, LEATHER, { hipX: -2.6, hipY: HIP_Y + down, footX: -4, width: 6.8, reach: 6 });
    leg(pen, m, 0, TROUSERS, LEATHER, { hipX: 2.6, hipY: HIP_Y + down, footX: 4, width: 7.2, reach: 6 });
  }
  // Straight back, whatever happens: she bends half as much as anybody.
  pen.at(0, HIP_Y + down, m.lean * 0.5, () => {
    const sway = m.breath * 0.7 + m.stride * Math.sin(m.step) * 1.8;
    const chest = 1 + m.breath * 0.02;
    arm(pen, farSide(COAT), SKIN, 5.4, -20, lying > 0.3 ? 13 : 11 + m.wind * 3 + m.strike * 3, lying > 0.3 ? -9 : -13 - m.wind * 4, -1, 5.8);
    // Coat to the knee in one piece, narrow at the shoulders.
    pen.shape(COAT, [
      -8.6 * chest, -21.6, -4.6, -25, 4.8, -25, 8.6 * chest, -21.6, 7.4, -5, 9.6 + sway * 0.6, 8, 10 + sway, 13.4,
      -10 + sway, 13.4, -9.6 + sway * 0.6, 8, -7.4, -5,
    ], { round: 2 });
    pen.line(COAT.dark, 1, [2.4, -23, 1.8, -4, 2.8 + sway, 12.6], 0.85);
    pen.line(COAT.light, 0.8, [3.8, -21, 3.2, -6], 0.55);
    pen.rivets(STEEL.edge, [4.4, -17.6, 4.2, -12.4, 4, -7.4], 0.65);
    pen.occlude(0, -1.6, 9, 4, 0.5);
    pen.strap(LEATHER.mid, 2.4, [-7.6, -4, 7.8, -4]);
    // Sergeant's stripes, sewn by herself.
    pen.line(PAPER.mid, 1.1, [-7.6, -15.6, -5.6, -14, -3.6, -15.6], 0.9);
    pen.line(PAPER.mid, 1.1, [-7.6, -13, -5.6, -11.4, -3.6, -13], 0.9);
    pen.at(-9.4, -3.4, 0.08 + sway * 0.05, () => {
      pen.wire(LEATHER.light, 0.9, [1.6, -1.4, 0, 2]);
      pen.shape(PAPER, [-3.4, 2.4, 3.8, 2.4, 3.8, 11, -3.4, 11], { round: 0.5, ink: 0.7 });
      pen.shape(LEATHER, [-4.4, 1.6, 2.8, 1.6, 2.8, 10.4, -4.4, 10.4], { round: 0.8 });
      pen.line(FIGURE_HEX.reyesPencil, 1, [-2.8, 4.6, 1.2, 4.6], 0.9);
    });
    // The near arm only shows when no rifle covers it.
    if (lying > 0.3) arm(pen, COAT, SKIN, -5, -20, 9, -14, 1, 6.2);
    head(pen, m, lying);
  });
  pen.occlude(0, HIP_Y + 12 + down, 9, 3, 0.35);
}

function paintReyes(pen: Pen, m: Motion): void {
  const lying = m.pose === 'fall' ? m.fall : 0;
  pen.at(30 * lying, -9 * lying, -1.5 * lying, () => upright(pen, m, lying));
  // It fell from her hands, in front of her.
  if (lying > 0.3) pen.at(-4, 2, 0.06, () => rifle(pen));
}

function reyesFigure(id: string, isEnemy: boolean): Figure<null> {
  return {
    id,
    kind: isEnemy ? undefined : 'friendly',
    height: 62,
    size: 0.9,
    radius: 14,
    pen: LIVING_PEN,
    glow: [],
    body: paintReyes,
    parts: [{
      id: 'rifle',
      facings: 8,
      turns: true,
      cell: PART_LONG_CELL,
      at: (m) => [4 + m.lean * 5 - m.strike * 5 + m.wind * 2, -40 + m.crouch - m.bob],
      behind: (facing) => Math.sin(facing) < -0.3,
      paint(pen, m) {
        rifle(pen);
        arm(pen, COAT, SKIN, -7, 2, 12 + m.wind * 2, 1.4, 1, 6);
      },
    }],
  };
}

export const REYES_FIGURE = reyesFigure('reyes', false);
/** The same woman on the other side: the lights of the renderer treat her like every other enemy. */
export const RISEN_REYES_FIGURE = reyesFigure('reyes_risen', true);
