/** The night shift of the well: helmet with its lamp out, coat stiff with dust, arms hanging. They do not breathe. */
import { FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import type { Figure } from '../atlas/figureBodies';
import { mixHex } from './figureColor';
import { material, type Material, type Pen } from './figureKit';
import { arm, face, farSide, leg } from './figureParts';
import type { Motion } from './figurePose';

export interface MinerLook {
  readonly variant: number;
}

const COATS: readonly Material[] = [FIGURE_HEX.noiseCoat, FIGURE_HEX.noiseCoatBrown, FIGURE_HEX.noiseCoatOlive, FIGURE_HEX.noiseCoatBlue].map((hex) => material(mixHex(hex, FIGURE_HEX.noiseBone, 0.16), 'cloth', 0.95));
const TROUSERS = material(FIGURE_HEX.reyesTrousers, 'cloth', 0.9);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
/** Forty years without sun. */
const SKIN = material(mixHex(FIGURE_HEX.skinPale, FIGURE_HEX.noiseBone, 0.6), null, 0.85);
const HELMET = material(PROP_HEX.ironDark, 'metal', 0.95);
const BRASS = material(FIGURE_HEX.brass, 'metal', 0.8);
const WOOD = material(PROP_HEX.woodDark, 'rust', 0.9);

function body(pen: Pen, m: Motion, { variant }: MinerLook, back: boolean): void {
  const coat = COATS[variant % COATS.length];
  const slump = 2 + (variant % 3);
  leg(pen, m, 1, TROUSERS, LEATHER, { hipX: -2.6, hipY: -21, footX: -5, width: 7.2, reach: 5 });
  leg(pen, m, 0, TROUSERS, LEATHER, { hipX: 2.6, hipY: -21, footX: 5, width: 7.6, reach: 5 });
  pen.at(0, -19, 0.03 * slump, () => {
    arm(pen, farSide(coat), SKIN, 8, -18, 10, 4, -1, 6.4);
    pen.shape(coat, [-11, -20, -6, -25, 6, -25, 11, -20, 10, -4, 12, 9, 3, 11, -4, 9, -11, 11, -10, -4], { round: 2.4 });
    pen.strap(FIGURE_HEX.leather, 2.4, [-10, -3, 10, -3]);
    if (back) pen.line(FIGURE_HEX.ink, 1, [0, -22, 0, 8], 0.45);
    else {
      pen.line(FIGURE_HEX.ink, 1, [2, -23, 2, 9], 0.55);
      // The token he should have hung on the board.
      pen.oval(BRASS, -5, -12, 2.6, 2.6, 0.7);
    }
    for (let i = 0; i < 6; i++) pen.dot(FIGURE_HEX.noiseBone, -8 + ((i * 7) % 17), -20 + ((i * 11) % 26), 2.2, 1.2, 0.28);
    if (variant === 1) {
      pen.limb(WOOD, [-11, 6, -15, 25], 2.6, 2.6);
      pen.shape(HELMET, [-24, 20, -15, 22, -6, 27, -15, 26], { round: 1 });
    }
    arm(pen, coat, SKIN, -9, -18, -11, 5, 1, 6.6);
    const hy = -31 + slump;
    pen.limb(SKIN, [0, -23, 1.6, hy + 4], 5, 4.6);
    if (back) pen.oval(SKIN, 1, hy, 5.8, 6.2);
    else {
      face(pen, 2, hy, 5.8, { skin: SKIN, line: FIGURE_HEX.personLine, pain: 0 });
      // Dust where the eyes should shine.
      for (const x of [2.6, 6]) pen.dot(FIGURE_HEX.hollow, x, hy - 0.6, 1.5, 1.7, 0.95);
    }
    pen.shape(HELMET, [-7.6, hy - 2.4, -6.4, hy - 8.6, 0.6, hy - 11.4, 7.6, hy - 8.4, 9.4, hy - 2.8, 1, hy - 4], { round: 2 });
    if (!back) {
      pen.oval(BRASS, 5.2, hy - 7, 2.8, 2.8);
      pen.dot(FIGURE_HEX.hollow, 5.6, hy - 7, 1.7, 1.7);
    }
  });
}

export const MINER_FIGURE: Figure<MinerLook> = {
  id: 'pozo_miner', height: 58, size: 0.92, radius: 14, pen: { rim: FIGURE_HEX.noiseRim, ink: FIGURE_HEX.ink, rimWidth: 0.7 }, glow: [], hasBack: true, body,
};
