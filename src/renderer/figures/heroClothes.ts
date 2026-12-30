/** Shoulders, chest, legs and belt of the hero. */
import type { BeltPiece, ChestPiece, LegPiece, ShoulderPiece } from '../../data/heroKit';
import { FIGURE_HEX, PROP_HEX } from '../../data/visualPalette';
import type { Material, Pen } from './figureKit';
import { leg, pouch } from './figureParts';
import { footOf, type Motion } from './figurePose';
import { heroMark, plate, type HeroStuff } from './heroGear';
import { STUFF } from './weaponKit';

const INK = FIGURE_HEX.ink;

interface ShoulderPose {
  /** -1 is the near one, on the left of a body that looks to the right. */
  readonly side: 1 | -1;
  readonly m: Material;
  x(v: number): number;
}

const SHOULDERS: Record<ShoulderPiece, (pen: Pen, k: HeroStuff, p: ShoulderPose) => void> = {
  heavy(pen, k, { m, x }) {
    plate(pen, k, m, [x(-1), -5, x(8), -7, x(14), -1, x(13), 8, x(3), 7], 2.6);
    pen.shape(k.second, [x(3), 6, x(12.6), 7, x(11.4), 12, x(4), 11], { round: 1.4 });
    pen.rivets(FIGURE_HEX.nameMetal, [x(4.4), 9, x(10.6), 9.8]);
  },
  spiked(pen, k, { m, x }) {
    plate(pen, k, m, [x(-1), -5, x(8), -6, x(12.6), 1, x(9), 8, x(1), 7], 2);
    // Barbed wire: three turns with their knots.
    for (const [y, from, knots] of [[-7, 0, [3, 9]], [-1, -2, [0, 6, 12]], [5, -1, [3, 9]]] as const) {
      pen.wire(FIGURE_HEX.nameMetal, 1, [x(from), y + 2, x(6), y, x(13), y + 2.4]);
      for (const at of knots) {
        pen.line(FIGURE_HEX.ink, 1.7, [x(at) - 1.7, y - 1.6, x(at) + 1.7, y + 3.2]);
        pen.wire(FIGURE_HEX.nameMetal, 0.7, [x(at) - 1.7, y - 1.6, x(at) + 1.7, y + 3.2]);
      }
    }
  },
  scarf(pen, k, { m, x }) {
    plate(pen, k, m, [x(0), -4, x(7), -4.6, x(10.6), 1, x(8), 6, x(1), 5], 2.4);
  },
  sleek(pen, k, { m, x }) {
    plate(pen, k, m, [x(-1), -5, x(7), -5.4, x(11), 0, x(10), 5.6, x(1), 5], 3);
    pen.line(k.crest, 1.2, [x(3), 3, x(9.4), 3.4], 0.9);
  },
  fur(pen, k, { m, x }) {
    plate(pen, k, m, [x(0), -3, x(7), -4, x(10.6), 1, x(8), 7, x(1), 6], 2.4);
    pen.shape(STUFF.bone, [x(-3), -6, x(1), -9, x(4), -7.4, x(8), -8.6, x(11), -4.4, x(15), -3, x(13), 1, x(14.6), 4, x(10.4), 3.4, x(8), 6, x(5), 2.6, x(1.6), 4, x(-1), 0.6], { round: 1.4 });
    for (const [a, b] of [[1.6, -4], [5.6, -4.6], [9.6, -2], [4, -0.6], [8.4, 1]] as const) pen.line(PROP_HEX.linenShade, 1, [x(a), b, x(a + 1.6), b + 2.2]);
  },
  rope(pen, k, { m, x, side }) {
    plate(pen, k, m, [x(-1), -5, x(7), -5.4, x(11), 0, x(10), 5.6, x(1), 5], 3);
    if (side > 0) return;
    for (const [r, tone] of [[9, STUFF.leather], [6.4, STUFF.bone]] as const) {
      const ring: number[] = [];
      for (let i = 0; i <= 10; i++) ring.push(x(6) + Math.cos(i * 0.628) * r * 0.72, 5 + Math.sin(i * 0.628) * r);
      pen.wire(tone.mid, 2.5, ring);
    }
    for (let i = 0; i < 8; i++) pen.line(INK, 0.7, [x(6) + Math.cos(i * 0.785) * 5.4, 5 + Math.sin(i * 0.785) * 7.8, x(6) + Math.cos(i * 0.785 + 0.2) * 7.2, 5 + Math.sin(i * 0.785 + 0.2) * 9.8], 0.6);
  },
  shield(pen, k, { m, x, side }) {
    if (side > 0) {
      pen.soft(k.cloth, [x(-1), -5, x(7), -5, x(9.6), 1, x(8), 7, x(1), 6]);
      return;
    }
    plate(pen, k, m, [x(-3), -11, x(9), -13, x(15), -8, x(16), 6, x(9), 15, x(0), 10], 2.4);
    pen.line(INK, 0.9, [x(-1), 6, x(14.6), 3.6], 0.6);
    pen.rivets(FIGURE_HEX.nameMetal, [x(0), -8, x(8), -9.8, x(13), -6, x(13.6), 5, x(8), 11.4, x(1.6), 7.6]);
  },
  bare(pen, k, { x }) {
    pen.soft(k.cloth, [x(-1), -5, x(5), -5.4, x(8.6), -1, x(8), 6, x(2), 7, x(-1), 3]);
    pen.line(INK, 0.8, [x(2), 0, x(7), 1.6], 0.5);
  },
};

export function heroShoulder(pen: Pen, k: HeroStuff, side: 1 | -1): void {
  const far = side > 0 ? 0.84 : 1;
  SHOULDERS[k.kit.shoulders](pen, k, { side, m: side < 0 ? k.plate : k.second, x: (v) => v * side * far });
  if (side < 0 && k.kit.shoulders !== 'spiked' && k.kit.shoulders !== 'rope') pen.at(-6.4, k.kit.shoulders === 'fur' ? 1.6 : 0.6, 0, () => heroMark(pen, k, 0.78));
}

/** Scarf over the collar, with a loose end behind. */
export function heroScarf(pen: Pen, m: Motion, k: HeroStuff, dashing: boolean): void {
  if (k.kit.shoulders !== 'scarf') return;
  const s = m.breath + Math.sin(m.step) * 2.4 * m.stride;
  const back = m.stride * 7 + (dashing ? 8 : 0);
  pen.shape(k.cloth, [-7, -5, -11, 3, -19 - back, 9 - back * 0.5 + s, -15 - back, 15 - back * 0.6 + s, -8, 8, -3, 0], { round: 1.4 });
  pen.soft(k.cloth, [-9, -6, 0, -8, 9, -6, 9, 0, 1, 3.4, -9, 1]);
  pen.line(INK, 0.8, [-7, -2, 1, 0.6, 8, -2], 0.55);
}

const TORSO = [-14, -37, 14, -37, 12, -20, 0, -16.5, -12, -20];

const CHESTS: Record<ChestPiece, (pen: Pen, k: HeroStuff) => void> = {
  line(pen, k) {
    plate(pen, k, k.plate, TORSO, 4);
  },
  vest(pen, k) {
    pen.shape(k.cloth, TORSO, { round: 4 });
    for (const [x, y] of [[-12, -31], [-4.6, -31], [-11.4, -24.6], [-4, -24.6]] as const) {
      pen.shape(STUFF.leather, [x, y, x + 6.4, y, x + 6.4, y + 5.6, x, y + 5.6], { round: 0.8 });
      pen.line(INK, 0.8, [x + 0.4, y + 2, x + 6, y + 2], 0.8);
      pen.dot(FIGURE_HEX.brass, x + 3.2, y + 2.6, 0.7);
    }
    for (const x of [-9, 8]) pen.strap(FIGURE_HEX.leather, 2.6, [x, -37, x * 0.92, -31]);
  },
  tunic(pen, k) {
    pen.shape(k.cloth, [-14, -37, 14, -37, 13, -17, 1, -14, -13, -16], { round: 3 });
    pen.flat(k.cloth.dark, [-1, -37, 7, -37, 3, -30]);
    pen.line(INK, 0.9, [3, -30, 2.4, -15], 0.7);
    for (const y of [-29, -25.4, -21.8]) pen.dot(FIGURE_HEX.brass, 0.4, y, 1.1);
    pen.strap(FIGURE_HEX.leather, 2.6, [-12, -34, 8, -18]);
  },
  bands(pen, k) {
    pen.shape(k.suit, TORSO, { round: 4 });
    for (let i = 0; i < 4; i++) {
      const y = -22 - i * 4.6;
      const w = 11.6 + i * 0.8;
      plate(pen, k, i % 2 ? k.second : k.plate, [-w, y - 3, w, y - 3, w - 0.6, y + 2.2, 0, y + 3.8, 0.6 - w, y + 2.2], 1);
      pen.rivets(FIGURE_HEX.nameMetal, [2.4 - w, y - 0.6]);
    }
  },
  apron(pen, k) {
    plate(pen, k, k.second, TORSO, 4);
    pen.shape(STUFF.leather, [-9, -33, 10, -33, 11, -16, 13, -5, -13, -5, -11, -17], { round: 1.4 });
    pen.line(INK, 0.9, [-9, -13, 11, -13], 0.5);
    for (const [x, y, r] of [[-6, -10, 1.6], [4, -8.4, 1.2], [-3, -28, 1.3]] as const) pen.dot(INK, x, y, r, r * 0.8, 0.6);
    for (const x of [-8, 9]) pen.strap(FIGURE_HEX.leather, 2.2, [x, -37, x, -32]);
  },
  bandolier(pen, k) {
    pen.shape(k.cloth, TORSO, { round: 4 });
    for (const dir of [-1, 1]) {
      pen.strap(FIGURE_HEX.leather, 4.6, [dir * 12, -36, dir * -10, -19]);
      for (let i = 0; i < 6; i++) {
        const x = dir * (10 - i * 3.8);
        const y = -34 + i * 2.95;
        pen.flat(FIGURE_HEX.brass, [x - 0.9, y - 2.4, x + 0.9, y - 2.4, x + 0.9, y + 2.2, x - 0.9, y + 2.2]);
        pen.dot(PROP_HEX.copper, x, y - 2.4, 0.9);
      }
    }
  },
  welded(pen, k) {
    plate(pen, k, k.plate, [-15, -38, 2, -38, 0, -26, -14, -24], 1.4);
    plate(pen, k, k.second, [0, -38, 15, -38, 14, -24, -2, -26], 1.4);
    plate(pen, k, k.dark, [-14, -26, 14, -25, 12, -18, 0, -15, -13, -18], 1.4);
    // Weld beads.
    for (let i = 0; i < 7; i++) pen.dot(FIGURE_HEX.nameMetal, -13 + i * 4.3, -25.4 + (i % 2) * 0.6, 1);
    for (let i = 0; i < 4; i++) pen.dot(FIGURE_HEX.nameMetal, 1.2 - i * 0.4, -36 + i * 3, 0.9);
  },
};

export function heroChest(pen: Pen, k: HeroStuff): void {
  CHESTS[k.kit.chest](pen, k);
}

const LEG_STUFF: Partial<Record<LegPiece, (k: HeroStuff) => readonly [cloth: Material, shoe: Material]>> = {
  waders: () => [STUFF.olive, STUFF.black],
  puttees: () => [STUFF.bone, STUFF.leather],
};

/** One leg with what it wears below the knee. */
export function heroLeg(pen: Pen, m: Motion, k: HeroStuff, side: 0 | 1, down: number): void {
  const main = side ? k.second : k.plate;
  const { legs } = k.kit;
  const [cloth, shoe] = LEG_STUFF[legs]?.(k) ?? [k.suit, main];
  const o = side
    ? { hipX: 4, hipY: -16 + down, footX: 7, width: 9.6, reach: 7, bootSize: 1.4 }
    : { hipX: -4, hipY: -16 + down, footX: -6, width: 10.4, reach: 7, bootSize: 1.5 };
  leg(pen, m, side, cloth, shoe, legs === 'line' || legs === 'greaves' ? { ...o, knee: main } : o);
  const [dx, dy] = footOf(m, side, 7);
  pen.at(o.footX + dx, dy, 0, () => {
    if (legs === 'waders') pen.shape(STUFF.olive, [-7, -15, 6, -15, 5, -11, -6.4, -11], { round: 1.4 });
    else if (legs === 'puttees') for (const y of [-12, -9.4, -6.8]) pen.line(INK, 0.9, [-5.6, y, 4.8, y - 1.8], 0.7);
    else if (legs === 'greaves') {
      plate(pen, k, main, [-6.6, -14, 5.6, -15, 6.6, -4, 0.6, -2.4, -6, -4], 1.6);
      pen.line(INK, 0.9, [0.4, -14, 1.4, -3.4], 0.6);
    }
  });
}

/** Plates that hang from the belt, over the thighs. */
export function heroSkirt(pen: Pen, m: Motion, k: HeroStuff): void {
  if (k.kit.legs !== 'skirt') return;
  const s = Math.sin(m.step) * 1.6 * m.stride;
  for (const [i, x] of [-13, -4.4, 4.2].entries()) plate(pen, k, i % 2 ? k.second : k.plate, [x, -19, x + 9, -19, x + 10.4 + s, -5.4, x + 4.6 + s, -3, x - 1.2 + s, -5.4], 1.2);
}

const BELTS: Record<BeltPiece, (pen: Pen, k: HeroStuff, sway: number) => void> = {
  line(pen, k) {
    pouch(pen, k.suit, -11, -18, 6, 5);
  },
  grenades(pen, _k, s) {
    for (const x of [-12.4, -7.6]) {
      pen.shape(STUFF.wood, [x - 1, -18, x + 1, -18, x + 1 + s * 0.3, -9.6, x - 1 + s * 0.3, -9.6], { round: 0.5 });
      pen.shape(STUFF.olive, [x - 2.2 + s * 0.3, -10, x + 2.2 + s * 0.3, -10, x + 2.2 + s * 0.4, -4, x - 2.2 + s * 0.4, -4], { round: 1 });
    }
  },
  tags(pen, _k, s) {
    for (const [x, y] of [[-12, -9], [-9.4, -6.8], [-6.6, -9.6], [-4, -7.4]] as const) {
      pen.line(FIGURE_HEX.nameMetal, 0.7, [x, -18, x + s * 0.4, y]);
      pen.oval(STUFF.pale, x + s * 0.4, y, 1.9, 2.5, 0.8);
    }
  },
  tools(pen, _k, s) {
    pen.shape(STUFF.steel, [-13, -18, -10.6, -18, -10.4 + s * 0.3, -8, -8.6 + s * 0.3, -5, -11 + s * 0.3, -6.4, -13.4 + s * 0.3, -4.6, -13 + s * 0.3, -8], { round: 0.5 });
    pen.shape(STUFF.wood, [-6.8, -18, -5, -18, -5, -9, -6.8, -9], { round: 0.5 });
    pen.shape(STUFF.dark, [-9, -9.4, -3, -9.4, -3, -6, -9, -6], { round: 0.6 });
  },
  canteen(pen, k, s) {
    pen.oval(k.cloth, -9 + s * 0.3, -10, 5, 5.8);
    pen.shape(STUFF.dark, [-10.4 + s * 0.3, -18, -7.6 + s * 0.3, -18, -7.6 + s * 0.3, -15, -10.4 + s * 0.3, -15], { round: 0.5 });
    pen.line(k.cloth.light, 1, [-12 + s * 0.3, -11, -9 + s * 0.3, -14], 0.8);
  },
};

export function heroBelt(pen: Pen, m: Motion, k: HeroStuff): void {
  pen.strap(FIGURE_HEX.leather, 3.6, [-11, -18, 11, -18]);
  // Big enough to come out from under the arm and the weapon.
  pen.at(-9, -17, 0, () => {
    pen.ctx.scale(1.4, 1.4);
    pen.at(9, 17, 0, () => BELTS[k.kit.belt](pen, k, m.breath * 0.6 + Math.sin(m.step) * 3 * m.stride));
  });
}
