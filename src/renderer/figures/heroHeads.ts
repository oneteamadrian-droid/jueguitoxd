/** The ten heads of the hero. Centred at the origin, looking to the right. The visor is the only thing that gives light. */
import { FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import type { HeadPiece } from '../../data/heroKit';
import type { Pen } from './figureKit';
import { heroMark, plate, type HeroStuff } from './heroGear';
import { STUFF } from './weaponKit';

const VOID = FIGURE_HEX.heroVoid;
const INK = FIGURE_HEX.ink;

/** Big shell of the line helmet, shared by several heads. */
const SHELL = [-15, -6, -10, -14, 5, -15, 14, -9, 16, 5, 9, 12, -9, 12, -15, 5];

/** Radio microphone on the chin: the hero does not speak, they knock on it. */
function microphone(pen: Pen): void {
  pen.wire(FIGURE_HEX.gunmetal, 1.4, [-6, 9, 2, 13, 9, 10]);
  pen.dot(INK, 10, 9.6, 2.4);
}

/** Two round panes in their frames. */
function goggles(pen: Pen, k: HeroStuff, y: number, r: number): void {
  for (const x of [1.6, 11]) {
    pen.oval(k.dark, x, y, r + 1.5, r + 1.5);
    pen.dot(VOID, x, y, r);
    pen.dot(k.visor, x, y, r * 0.76);
    pen.dot(FIGURE_HEX.nameRim, x - r * 0.3, y - r * 0.34, r * 0.24);
  }
}

type HeadPainter = (pen: Pen, k: HeroStuff, back: boolean) => void;

const HEADS: Record<HeadPiece, HeadPainter> = {
  spartan(pen, k, back) {
    plate(pen, k, k.plate, SHELL, 6);
    pen.shape(k.second, [-6, -15.6, 6, -15.6, 7, -11, -7, -11], { round: 1.5 });
    if (back) {
      pen.line(INK, 0.9, [-13, 4, 14, 4], 0.6);
      return;
    }
    pen.shape(k.hollow, [-3, -6, 15.6, -5, 14, 4, 0, 4], { round: 3 });
    pen.flat(k.visor, [0, -3, 14, -2.4, 13, 1.4, 2, 1.4]);
    pen.oval(k.crestStuff, -9, 2, 4, 4);
    microphone(pen);
  },
  reaper(pen, k, back) {
    pen.shape(k.plate, SHELL, { round: 6 });
    pen.soft(k.cloth, [-17, 10, -19, -6, -8, -19, 8, -19, 17, -8, 11, -9, 1, -11, -6, -4, -5, 11]);
    if (back) {
      pen.soft(k.cloth, [-16, 11, -17, -6, -6, -17, 8, -17, 17, -5, 14, 11, 0, 14]);
      pen.line(INK, 0.9, [0, -16, 0, 12], 0.55);
      return;
    }
    pen.line(INK, 0.9, [-15, -3, -9, -12, 0, -15], 0.4);
    pen.shape(k.hollow, [-4, -7, 13, -6, 14, 5, 1, 7], { round: 3 });
    pen.flat(k.visor, [-1, -3, 3.6, -2, 3.4, 1, -0.6, 0.4]);
    pen.flat(k.visor, [7, -2, 12, -3, 11.6, 0.4, 7.2, 1]);
    microphone(pen);
  },
  cyber(pen, k, back) {
    plate(pen, k, k.plate, [-14, -4, -9, -15, 7, -16, 14, -6, 13, 7, 4, 13, -8, 11, -14, 5], 8);
    pen.shape(k.second, [-13, -2, -7, -4, -7, 7, -12, 6], { round: 2 });
    if (back) {
      for (const y of [-7, -1, 5]) pen.line(INK, 1, [-5, y, 9, y], 0.6);
      return;
    }
    pen.oval(STUFF.brass, 5, -1, 9, 9);
    pen.rivets(FIGURE_HEX.bandage, [-1, -5.4, 5, -8.4, 11, -5.4, 12.6, 1.4, 8, 6, 2, 6]);
    pen.dot(INK, 5, -1, 6.6);
    pen.dot(k.visor, 5, -1, 5);
    pen.dot(FIGURE_HEX.nameRim, 3, -3, 1.6);
    microphone(pen);
  },
  knight(pen, k, back) {
    plate(pen, k, k.plate, [-13, -9, -4, -16, 10, -13, 16, -2, 13, 10, -9, 12, -15, 2], 3);
    pen.shape(k.second, [-3, -19, 5, -19, 9, -12, -6, -13], { round: 1.5 });
    if (back) {
      pen.line(INK, 1, [1, -13, 0, 11], 0.6);
      return;
    }
    pen.line(INK, 5.4, [-1, -3, 15, -2]);
    pen.line(k.visor, 3, [0, -3, 15, -2]);
    pen.line(INK, 4, [8, -2, 8, 8]);
    pen.line(k.visor, 1.8, [8, -2, 8, 8]);
    microphone(pen);
  },
  oni(pen, k, back) {
    // Assault visor: riveted plate over the eyes and mail hanging over the mouth.
    plate(pen, k, k.second, SHELL, 6);
    if (back) {
      pen.line(INK, 0.9, [-13, 2, 14, 2], 0.6);
      return;
    }
    pen.shape(STUFF.dark, [-4, 1, 16, 0, 15, 10, 9, 16, 0, 16, -5, 9], { round: 1.4 });
    for (const y of [4, 7.4, 10.8, 14]) for (let x = -2 + (y % 2); x < 14 - y * 0.2; x += 3.2) pen.dot(FIGURE_HEX.nameMetal, x, y, 0.95);
    pen.shape(k.plate, [-6, -9, 7, -11, 17, -7, 17, 3, 8, 4.6, -5, 4], { round: 1.4 });
    pen.rivets(FIGURE_HEX.nameMetal, [-3.6, -6.6, 3.4, -8.2, 14.4, -5.4, -3, 2, 14.6, 1.4]);
    pen.flat(VOID, [-1.6, -3.8, 15.6, -4, 15.4, 0.4, -1.4, 0.8]);
    pen.flat(k.visor, [0, -2.8, 5, -2.9, 4.6, -0.2, 0.2, -0.1]);
    pen.flat(k.visor, [8.6, -2.9, 14.2, -3, 14, -0.6, 8.8, -0.3]);
  },
  gasmask(pen, k, back) {
    plate(pen, k, k.plate, [-15, -5, -10, -14, 5, -15, 14, -9, 14, -2, -12, 4, -15, 4], 5);
    pen.soft(STUFF.leather, [-13, 0, -6, -6, 12, -8, 17, -2, 15, 8, 6, 13, -7, 12, -13, 7]);
    if (back) {
      for (const y of [1, 6]) pen.strap(FIGURE_HEX.bandage, 1.8, [-12, y, 14, y]);
      return;
    }
    goggles(pen, k, -1.4, 3.4);
    // Filter: the only part that sticks out of the outline.
    pen.shape(STUFF.dark, [8, 6, 15, 4, 17.6, 14, 10, 16], { round: 1.4 });
    pen.shape(STUFF.brass, [9.4, 13, 18, 11, 19.4, 16.6, 10.8, 18.6], { round: 1.2 });
    for (const x of [12.6, 15.4]) pen.dot(VOID, x, 15.2 - (x - 12.6) * 0.2, 0.9);
    pen.strap(FIGURE_HEX.bandage, 1.7, [-13, 2, -4, -1]);
  },
  crew(pen, k, back) {
    // Padded leather of a tank crew: ribs over the skull and ear flaps.
    pen.soft(STUFF.leather, [-15, 7, -16, -6, -8, -16, 6, -17, 15, -8, 15, 6, 8, 13, -10, 13]);
    for (const x of [-9, -3.4, 2.2, 7.8]) {
      pen.limb(k.second, [x - 1, -13 + Math.abs(x) * 0.28, x + 1.4, -5.4], 3.8, 3.4);
    }
    if (back) {
      pen.line(INK, 1, [-13, 4, 13, 4], 0.6);
      return;
    }
    pen.shape(k.hollow, [-3, -3, 15.4, -4, 14.4, 7, 2, 8], { round: 3 });
    goggles(pen, k, 0.4, 3.2);
    pen.oval(k.crestStuff, -9, 3, 4.8, 5.4);
    pen.dot(INK, -9, 3, 2);
    microphone(pen);
  },
  bell(pen, k, back) {
    // Siege steel: one tall casting with a brim that hides the neck.
    plate(pen, k, k.plate, [-12, -7, -6, -18, 4, -20, 12, -12, 16, 6, 19, 13, -18, 13, -15, 5], 4);
    pen.shape(k.second, [-16, 7, 17.4, 7, 19.6, 13.4, -18.6, 13.4], { round: 1.4 });
    pen.shape(STUFF.dark, [-2, -22, 3, -22, 4, -18, -4, -17.6], { round: 1 });
    pen.line(INK, 1.4, [-7, -10, -3, -6, -5, -2], 0.8);
    if (back) {
      pen.line(INK, 1, [0, -17, 0, 7], 0.6);
      return;
    }
    pen.flat(VOID, [1, -5, 15, -5.6, 16, 0.4, 0, 0.6]);
    pen.flat(k.visor, [2.4, -3.4, 14.4, -3.8, 14.8, -1, 2, -0.8]);
    pen.rivets(FIGURE_HEX.nameMetal, [-13, 10.2, -5, 10.2, 4, 10.2, 13, 10.2]);
  },
  brim(pen, k, back) {
    // Wide flat helmet and a scarf up to the nose.
    pen.shape(k.dark, [-10, -4, 12, -4, 13, 8, 6, 13, -7, 13, -11, 7], { round: 4 });
    pen.soft(k.cloth, [-13, 4, -2, 5, 13, 4, 14, 11, 4, 16, -9, 15, -14, 11]);
    if (!back) {
      pen.shape(k.hollow, [-2, -5, 13, -5, 13, 3.6, -1, 3.6], { round: 1 });
      pen.flat(k.visor, [0.6, -1.4, 5, -1.6, 4.8, 1.2, 0.8, 1.2]);
      pen.flat(k.visor, [7.4, -1.6, 12, -1.6, 11.6, 1, 7.6, 1.2]);
    }
    plate(pen, k, k.plate, [-9, -12, -2, -17, 7, -16.4, 12, -10, 24, -5.4, 22, -2.4, 0, -4.4, -21, -2, -22, -5], 2.4);
    pen.line(INK, 1, [-10, -9.4, 12, -9], 0.6);
    pen.line(k.second.light, 1.4, [-9.4, -11, 11.6, -10.6], 0.8);
  },
  wrapped(pen, k, back) {
    pen.soft(STUFF.bone, [-14, 5, -14, -7, -7, -15, 6, -16, 14, -8, 15, 4, 8, 13, -8, 13]);
    for (const [x0, y0, x1, y1] of [[-13, -7, 12, -11], [-14, -1, 4, -14], [-14, 5, 15, 5.6], [-10, 11, 12, 8.6], [-12, 8, 2, 3]] as const) {
      pen.line(PROP_HEX.linenShade, 1.4, [x0, y0, x1, y1]);
      pen.line(INK, 0.7, [x0, y0 + 1, x1, y1 + 1], 0.5);
    }
    pen.wire(FIGURE_HEX.bandage, 2, [-12, 3, -20, 6, -23, 13]);
    if (back) return;
    pen.dot(FIGURE_HEX.bloodOld, -5, -8, 4, 3.2, 0.75);
    pen.dot(FIGURE_HEX.bloodOld, -4, -7, 2.2, 1.8, 0.7);
    pen.flat(VOID, [1, -5, 15, -5.4, 14.6, 1.8, 2, 2]);
    pen.dot(k.visor, 5, -1.6, 2.2, 1.9);
    pen.dot(k.visor, 11.6, -1.8, 2.2, 1.9);
  },
};

export function heroHead(pen: Pen, k: HeroStuff, back: boolean): void {
  HEADS[k.kit.head](pen, k, back);
  // The stripe crosses the helmet too: it is for being seen from a trench away.
  if (k.kit.mark === 'stripe' && k.kit.head !== 'wrapped') pen.at(back ? 0 : -5, -10, 0.1, () => heroMark(pen, k, 0.52));
}
