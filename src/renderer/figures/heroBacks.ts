/** What hangs from the back of the hero: the ten pieces of the wardrobe. The origin is the middle of the shoulders. */
import type { BackPiece } from '../../data/heroKit';
import { FIGURE_HEX, PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import type { Pen } from './figureKit';
import type { Motion } from './figurePose';
import { plate, type HeroStuff } from './heroGear';
import { STUFF } from './weaponKit';

const INK = FIGURE_HEX.ink;

interface BackPose {
  /** Swing of what hangs, in px. */
  readonly sway: number;
  /** How far the cloth is blown behind. */
  readonly blown: number;
  readonly back: boolean;
}

type BackPainter = (pen: Pen, k: HeroStuff, p: BackPose) => void;

const BACKS: Record<BackPiece, BackPainter> = {
  jetpack(pen, k, { back }) {
    for (const x of back ? [-10, 3] : [-17, 9.6]) {
      pen.shape(STUFF.brass, [x + 2, -13, x + 5.4, -13, x + 5.4, -7, x + 2, -7], { round: 0.6 });
      pen.shape(k.dark, [x, -5, x + 3.4, -9, x + 7.4, -5, x + 7.6, 13, x + 5.6, 16, x + 1.6, 16, x - 0.2, 13], { round: 1.8 });
      pen.strap(k.second.mid, 2.6, [x + 0.6, 1, x + 7, 1]);
      pen.strap(FIGURE_HEX.leather, 1.8, [x + 0.4, 9, x + 7.2, 9]);
    }
    if (back) pen.shape(k.second, [-4, -4, 4, -4, 4, 9, -4, 9], { round: 1.4 });
    else pen.wire(FIGURE_HEX.gunmetal, 1.6, [-13, -13, -8, -16, -2, -10]);
  },
  cape(pen, k, { sway: s, blown, back }) {
    const flare = back ? 13 : 9;
    const left = -flare - 4 - blown;
    // Ragged hem: four bites.
    pen.shape(k.cloth, [
      -11, -4, back ? 11 : 6, -4, flare - blown * 0.6, 24 + s, flare - 4 - blown * 0.7, 21 + s, 1 - blown * 0.8, 29,
      -3 - blown, 24, -8 - blown, 28 - s, -10 - blown, 23 - s, left, 26 - s,
    ], { round: 1.2 });
    for (const x of back ? [-5, 1, 6] : [-8, -3]) pen.line(INK, 0.9, [x, 1, x * 1.3 - blown * 0.7, 22], 0.5);
    pen.line(k.cloth.light, 0.9, [-9.6, 0, -flare - 2 - blown * 0.8, 21 - s], 0.7);
    pen.flat(k.suit.mid, [-9 - blown * 0.5, 12, -3 - blown * 0.5, 11, -3 - blown * 0.6, 17, -9 - blown * 0.6, 18]);
    pen.line(FIGURE_HEX.bandage, 0.7, [-9 - blown * 0.5, 12, -3 - blown * 0.5, 11], 0.8);
  },
  katana(pen, k) {
    for (const dir of [1, -1]) {
      pen.at(dir * 1.5, 3, dir * 0.72, () => {
        pen.shape(STUFF.leather, [-3, -11, 3, -11, 4.4, 18, 0, 23, -3, 20], { round: 0.8 });
        pen.shape(STUFF.dark, [-4, -13.4, 4, -13.4, 4, -11, -4, -11], { round: 0.6 });
        pen.shape(STUFF.wood, [-1.9, -22, 1.9, -22.6, 2.2, -13, -1.8, -13], { round: 0.8 });
        pen.rivets(FIGURE_HEX.brass, [0, -20, 0, -16], 0.8);
        pen.strap(k.second.mid, 2, [-3, -4, 3.4, -4]);
      });
    }
  },
  halo_ring(pen, k, { sway }) {
    // Cable drum: two cheeks and the turns of the wire.
    pen.at(-3, -4, 0, () => {
      pen.oval(STUFF.wood, 0, 0, 18, 18);
      for (const r of [14.6, 12, 9.4]) pen.dot(r === 12 ? k.second.mid : INK, 0, 0, r);
      pen.dot(k.second.dark, 0, 0, 9);
      pen.dot(PROP_HEX.wood, 0, 0, 6.4);
      pen.dot(INK, 0, 0, 2.6);
      for (let i = 0; i < 6; i++) pen.dot(FIGURE_HEX.nameMetal, Math.cos(i * 1.047) * 16.2, Math.sin(i * 1.047) * 16.2, 0.9);
      pen.wire(k.second.mid, 1.7, [-13, 8, -18, 16, -16 + sway, 25]);
    });
  },
  core(pen, k, { back, sway }) {
    const x = back ? 0 : -12;
    pen.wire(FIGURE_HEX.noiseSteelPale, 1.3, [x - 4, -6, x - 6, -17, x - 5 - sway, -25]);
    pen.shape(k.second, back ? [-3, -12, 3, -12, 4, -4, -4, -4] : [-15, -12, -10, -10, -9, 0, -14, 1], { round: 1 });
    plate(pen, k, k.dark, back ? [-9, -5, 9, -5, 9, 11, -9, 11] : [-17, -4, -6, -6, -5, 11, -16, 11], 2);
    pen.dot(INK, x, 3, 4, 4.6);
    pen.dot(k.visor, x, 3, 2.4, 3);
  },
  bedroll(pen, k, { back }) {
    pen.shape(STUFF.leather, back ? [-9, -4, 9, -4, 10, 13, -10, 13] : [-17, -4, -5, -5, -5, 13, -18, 12], { round: 3 });
    pen.flat(INK, back ? [-9, 3, 9, 3, 9, 4, -9, 4] : [-17, 3, -5, 2.4, -5, 3.4, -17, 4], 0.6);
    // The roll is wider than the shoulders: it is the outline of somebody who sleeps outside.
    pen.shape(k.cloth, [-19, -13, 13, -14, 14, -4, -19, -3], { round: 4.6 });
    pen.oval(k.cloth, -18, -8, 4, 5.2);
    pen.line(INK, 1, [-20, -9, -17, -10.4, -16, -7.4, -18.6, -6.2], 0.7);
    for (const x of [-9, 5]) pen.strap(FIGURE_HEX.leather, 2.4, [x, -13.6, x, -3.6]);
  },
  shovel(pen, k) {
    pen.at(-1, 2, 0.66, () => {
      pen.shape(STUFF.wood, [-1.7, -14, 1.7, -14, 1.7, 24, -1.7, 24], { round: 0.8 });
      plate(pen, k, STUFF.steel, [-5.6, -14, 5.6, -14, 6, -24, 0, -30, -6, -24], 1.6);
    });
    pen.at(-3, 2, -0.7, () => {
      pen.shape(STUFF.wood, [-1.7, -17, 1.7, -17, 1.7, 22, -1.7, 22], { round: 0.8 });
      pen.shape(STUFF.dark, [-14, -14, -3, -20, 3, -20, 13, -16, 12, -14, 2, -16, -3, -15.6, -13, -11], { round: 0.8 });
    });
  },
  beltbox(pen, k, { back }) {
    const x = back ? 0 : -9;
    plate(pen, k, STUFF.olive, [x - 9, -10, x + 8, -11, x + 8, 12, x - 9, 12], 1.6);
    pen.flat(FIGURE_HEX.bandage, [x - 6, -1, x + 5, -1.4, x + 5, 3, x - 6, 3.4], 0.8);
    pen.line(INK, 0.9, [x - 9, -5, x + 8, -5.6], 0.7);
    // The belt goes over the shoulder to the weapon.
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      pen.at(x + 5 + t * (back ? 7 : 16), -13 + Math.sin(t * Math.PI) * -5 + t * 12, t * 1.2, () => {
        pen.shape(STUFF.brass, [-1.3, -3.6, 1.3, -3.6, 1.3, 3.2, -1.3, 3.2], { round: 0.5 });
        pen.flat(FIGURE_HEX.bloodOld, [-0.8, -3.4, 0.8, -3.4, 0.6, -1.8, -0.6, -1.8]);
      });
    }
  },
  stretcher(pen, k) {
    pen.at(-5, 0, 0.2, () => {
      for (const x of [-5.4, 5.4]) pen.shape(STUFF.wood, [x - 1.6, -31, x + 1.6, -31, x + 1.6, 25, x - 1.6, 25], { round: 1 });
      pen.shape(STUFF.bone, [-4, -24, 4, -24, 5, 19, -5, 19], { round: 2.4 });
      pen.dot(FIGURE_HEX.bloodOld, 0, 8, 3.6, 5, 0.65);
      for (const y of [-17, -4, 13]) pen.strap(k.second.mid, 2.4, [-5.4, y, 5.4, y]);
    });
  },
  lantern(pen, k, { sway }) {
    pen.shape(STUFF.leather, [-14, -4, -5, -5, -5, 11, -14, 11], { round: 2 });
    pen.wire(FIGURE_HEX.gunmetal, 1.8, [-8, -2, -13, -20, -22, -22]);
    pen.at(-22, -21, sway * 0.05, () => {
      pen.shape(STUFF.brass, [-3.6, 2, 3.6, 2, 4.6, 5, -4.6, 5], { round: 0.6 });
      pen.shape(STUFF.dark, [-4.4, 5, 4.4, 5, 4.4, 15, -4.4, 15], { round: 1 });
      pen.flat(PROP_GLOW_HEX.flame, [-3, 6, 3, 6, 3, 14, -3, 14]);
      pen.flat(PROP_GLOW_HEX.flameCore, [0, 7.4, 1.8, 11.6, 0, 13.6, -1.8, 11.6]);
      pen.shape(STUFF.brass, [-5, 15, 5, 15, 4, 18, -4, 18], { round: 0.6 });
    });
    pen.strap(k.second.mid, 2, [-14, 3, -5, 2.4]);
  },
};

export function heroBack(pen: Pen, m: Motion, k: HeroStuff, dashing: boolean, back: boolean): void {
  BACKS[k.kit.back](pen, k, {
    sway: m.breath * 0.8 + Math.sin(m.step) * 2 * m.stride,
    blown: (dashing ? 9 : 0) + m.stride * 5,
    back,
  });
}
