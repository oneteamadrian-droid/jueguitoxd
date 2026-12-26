/** Corporal Brun and the storeroom he locked himself in: he sits against his crates because he cannot stand up. */
import { BRUN_ROLE_HEX, ELEMENTAL_LIGHT_HEX, FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, type Figure } from '../atlas/figureBodies';
import { LIVING_PEN, painOf } from './allyFigures';
import { material, type Pen } from './figureKit';
import { arm, boot, face, farSide, pouch } from './figureParts';
import type { Motion } from './figurePose';

export interface BrunLook {
  /** At home he is bandaged clean and keeps the accounts; in the storeroom he holds his wound. */
  readonly home: boolean;
}

const COAT = material(FIGURE_HEX.brunCoat, 'cloth', 0.9);
const TROUSERS = material(FIGURE_HEX.brunTrousers, 'cloth', 0.8);
const SKIN = material(FIGURE_HEX.skinWarm, null, 0.8);
const HAIR = material(FIGURE_HEX.hairGrey, null, 0.9);
const LEATHER = material(FIGURE_HEX.leather, 'cloth', 0.9);
const BANDAGE = material(FIGURE_HEX.bandage, 'cloth', 0.7);
const CRATE = material(FIGURE_HEX.crateWood, 'rust', 0.9);
const PAPER = material(FIGURE_HEX.noisePaper, null, 0.6);
const STEEL = material(FIGURE_HEX.gunmetal, 'metal', 0.9);

function crate(pen: Pen, x: number, y: number, w: number, h: number): void {
  pen.shape(CRATE, [x, y - h, x + w, y - h, x + w, y, x, y], { round: 0.8 });
  for (const v of [0.33, 0.66]) pen.line(FIGURE_HEX.ink, 0.9, [x + 1, y - h * v, x + w - 1, y - h * v], 0.7);
  pen.strap(FIGURE_HEX.gunmetal, 2, [x + 3, y - h + 0.6, x + 3, y - 0.6]);
  pen.strap(FIGURE_HEX.gunmetal, 2, [x + w - 3, y - h + 0.6, x + w - 3, y - 0.6]);
}

function paintBrun(pen: Pen, m: Motion, { home }: BrunLook): void {
  const down = m.pose === 'fall' ? m.fall : 0;
  const pain = home ? 0 : painOf(m);
  crate(pen, -29, 0, 23, 25);
  crate(pen, -26, -25, 14, 9);
  pen.at(0, 0, 0, () => {
    // The good leg, bent; the other ends above the knee, in bandage.
    pen.limb(farSide(TROUSERS), [-3, -8, 10, -17, 17, -5], 9.4, 7);
    boot(pen, farSide(LEATHER), 18, 0, 1.1);
    pen.limb(TROUSERS, [-5, -6, 7, -5.4], 10.4, 9.4);
    pen.shape(BANDAGE, [5, -10.6, 14, -9.6, 16.4, -5, 14, -0.8, 5, -0.4], { round: 3 });
    for (const x of [7.6, 10.4, 13]) pen.line(FIGURE_HEX.ink, 0.7, [x, -9.8, x - 1.6, -0.9], 0.4);
    if (!home) pen.dot(FIGURE_HEX.bloodOld, 14, -4.4, 2, 2.6, 0.85);
    pen.at(-6 + down * 3, -7 + down * 3, down * 1.05 + 0.06 + m.breath * 0.012 + m.recoil * -0.08, () => {
      arm(pen, farSide(COAT), SKIN, 8, -18, home ? 18 : 13, home ? -8 : -2, 1, 7);
      // Heavy quartermaster coat, open over the jumper.
      pen.shape(COAT, [-12, -20, -6, -25, 7, -25, 13, -19 - m.breath * 0.5, 12, -6, 13, 4, -12, 5, -13, -6], { round: 4 });
      pen.shape(STEEL, [0, -24, 7, -24, 8.6, -12, 7, 1, 1.4, 1, 0.6, -12], { round: 1.4 });
      pen.line(FIGURE_HEX.ink, 0.9, [-7, -20, -5, 3], 0.4);
      pen.strap(FIGURE_HEX.leather, 2.4, [-10, -21, 9, -5]);
      pen.line(BRUN_ROLE_HEX, 1.5, [-12, -13.4, -6.6, -12]);
      pen.line(BRUN_ROLE_HEX, 1.5, [-12, -10.6, -6.6, -9.2]);
      pouch(pen, LEATHER, -10.6, -3, 6, 6);
      if (home) {
        // Ledger on his lap and a pencil.
        pen.shape(LEATHER, [8, -9, 24, -12, 26, -4, 10, -1], { round: 0.8 });
        pen.shape(PAPER, [9, -9.6, 23, -12.4, 24.4, -5.4, 10.6, -2.6], { round: 0.4, ink: 0.7 });
        for (const y of [0, 2, 4]) pen.line(FIGURE_HEX.noiseSteelDark, 0.6, [11.4 + y * 0.2, -8.2 + y, 21.6 + y * 0.2, -10.2 + y], 0.8);
        arm(pen, COAT, SKIN, -8, -18, 13 + m.breath * 1.4, -7, 1, 8);
        pen.wire(BRUN_ROLE_HEX, 1, [13 + m.breath * 1.4, -7, 16 + m.breath * 1.4, -13]);
      } else {
        pen.dot(FIGURE_HEX.bloodOld, 6, -5, 4, 4.6, 0.8);
        arm(pen, COAT, SKIN, -8, -18, 6, -5, 1, 8);
      }
      // Head: cap, moustache, grey at the temples.
      const hx = 2.4 + m.recoil * -2;
      const hy = -32 + m.breath * 0.4 + (pain > 0.5 ? 1.6 : 0);
      pen.limb(SKIN, [0, -24, hx - 1, hy + 5], 6.4, 6);
      face(pen, hx, hy, 7, { skin: SKIN, line: FIGURE_HEX.personLine, pain, eyes: down > 0.4 ? 'closed' : 'open' });
      pen.soft(HAIR, [hx - 7.6, hy - 5, hx - 4, hy - 5, hx - 5, hy + 3, hx - 8, hy + 3], 0.7);
      pen.soft(HAIR, [hx - 1, hy + 3, hx + 3, hy + 1.8, hx + 7.6, hy + 3, hx + 7, hy + 5.4, hx + 3, hy + 4.6, hx - 0.6, hy + 5.4], 0.7);
      pen.shape(COAT, [hx - 8.6, hy - 4.4, hx - 7.4, hy - 10, hx + 1, hy - 12, hx + 7.6, hy - 9.4, hx + 8, hy - 4.6], { round: 2.6 });
      pen.shape(LEATHER, [hx, hy - 6, hx + 11.4, hy - 4.6, hx + 11, hy - 2.6, hx + 1, hy - 3.6], { round: 1 });
      pen.dot(BRUN_ROLE_HEX, hx + 4, hy - 8, 1.3);
    });
  });
}

export const BRUN: Figure<BrunLook> = { id: 'brun', kind: 'friendly', height: 45, radius: 14, pen: LIVING_PEN, glow: [], body: paintBrun };

export interface StoreroomLook {
  /** The same door whoever is behind it: closed, it says nothing. */
  readonly state: 'closed' | 'lived' | 'empty';
}

const WALL = material(FIGURE_HEX.storeroomWall, 'metal', 0.8);
const FRAME = material(FIGURE_HEX.storeroomFrame, 'rust', 0.9);

export const STOREROOM: Figure<StoreroomLook> = {
  id: 'storeroom',
  kind: 'prop',
  height: 78,
  radius: 14,
  pen: { rim: FIGURE_HEX.storeroomFrame, ink: FIGURE_HEX.ink, rimWidth: 1 },
  glow: [ELEMENTAL_LIGHT_HEX.shock],
  cell: FIGURE_HEAVY_CELL,
  body(pen, _m, { state }) {
    pen.shape(WALL, [-46, -70, -38, -78, 38, -78, 46, -70, 46, 0, -46, 0], { round: 2 });
    pen.shape(FRAME, [-31, -66, 31, -66, 31, 0, -31, 0], { round: 2 });
    pen.rivets(FIGURE_HEX.noiseBone, [-41, -66, -41, -36, -41, -6, 41, -66, 41, -36, 41, -6], 1);
    // Caged lamp over the lintel.
    pen.shape(STEEL, [-8, -76, 8, -76, 7, -69, -7, -69], { round: 1.4 });
    pen.dot(state === 'empty' ? FIGURE_HEX.gunmetal : ELEMENTAL_LIGHT_HEX.shock, 0, -72, 4.4, 1.7);
    if (state === 'closed') {
      pen.shape(STEEL, [-26, -61, 26, -61, 26, 0, -26, 0], { round: 1 });
      for (const y of [-48, -34, -20, -6]) pen.line(FIGURE_HEX.ink, 1.2, [-24, y, 24, y], 0.75);
      pen.oval(FRAME, 16, -28, 5, 5);
      pen.line(FIGURE_HEX.noiseBone, 1.6, [12, -28, 20, -28]);
      return;
    }
    pen.shape(material(FIGURE_HEX.storeroomInside, null, 0.5), [-26, -61, 26, -61, 26, 0, -26, 0], { round: 1, edge: false });
    // Half of the shutter still hangs from the lintel.
    pen.shape(STEEL, [-26, -61, 26, -61, 26, -54, -26, -54], { round: 0.6 });
    for (const y of [-41, -26]) pen.shape(CRATE, [-25, y, 25, y, 25, y + 2.6, -25, y + 2.6], { round: 0.4, ink: 0.8 });
    if (state === 'empty') {
      // Too tidy: three tins in a row and nobody's blanket.
      for (const x of [-16, -8, 0]) pen.shape(STEEL, [x, -47, x + 5, -47, x + 5, -41, x, -41], { round: 0.8 });
      return;
    }
    for (const [x, w, h] of [[-23, 7, 9], [-14, 5, 6], [-7, 9, 10], [6, 5, 7], [13, 10, 8]] as const) pen.shape(x % 2 ? CRATE : STEEL, [x, -41 - h, x + w, -41 - h, x + w, -41, x, -41], { round: 0.8, ink: 0.9 });
    for (const [x, w, h] of [[-22, 10, 9], [10, 13, 10]] as const) pen.shape(x > 0 ? PAPER : LEATHER, [x, -26 - h, x + w, -26 - h, x + w, -26, x, -26], { round: 0.8, ink: 0.9 });
  },
};
