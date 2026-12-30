/** What the hero is made of: the stuff of each layer, painted plates with their wear, and the signature of each trade. */
import { getHeroKit } from '../../core/heroKit';
import type { CharacterAppearance, WeaponId } from '../../core/types';
import type { RpgClassId } from '../../data/classes';
import type { HeroKit } from '../../data/heroKit';
import { CLASS_CREST_HEX, FIGURE_HEX } from '../../data/visualPalette';
import { lightnessOf, mixHex, withLightness } from './figureColor';
import { material, type Material, type Pen, type Pts } from './figureKit';
import type { Motion } from './figurePose';
import { STUFF } from './weaponKit';

export interface HeroLook {
  readonly appearance: CharacterAppearance;
  readonly classId: RpgClassId;
  readonly weapon: WeaponId;
  readonly dashing: boolean;
  /** Levels from the forge and notches of the weapon in the hands. */
  readonly forge?: number;
  readonly notches?: number;
}

export interface HeroStuff {
  readonly kit: HeroKit;
  readonly plate: Material;
  /** Second colour: second row of plates and the cloth. */
  readonly second: Material;
  readonly cloth: Material;
  readonly suit: Material;
  readonly glove: Material;
  readonly dark: Material;
  /** Inside of the visor slot. */
  readonly hollow: Material;
  readonly visor: string;
  readonly crest: string;
  readonly crestStuff: Material;
  /** Paint of the camouflage and of the marks. */
  readonly camo: string;
  readonly mark: string;
}

const STICK = material(FIGURE_HEX.reyesPencil, 'cloth', 0.9);

/** L* range of the big plates: the picked colour stays itself, and the hero stays lighter than the Noise. */
const PLATE_MIN_L = 54;
const PLATE_MAX_L = 66;
const SECOND_L = 48;
/** The colour of a trade is paint on steel, not a lamp. */
const CREST_DUST = 0.24;

const within = (hex: string, min: number, max: number): string => withLightness(hex, Math.min(max, Math.max(min, lightnessOf(hex))));

export function heroStuff({ appearance, classId }: HeroLook): HeroStuff {
  const { armorColor, visorColor } = appearance;
  const kit = getHeroKit(appearance);
  const second = lightnessOf(kit.second) < SECOND_L ? withLightness(kit.second, SECOND_L) : kit.second;
  const plate = withLightness(mixHex(armorColor, FIGURE_HEX.heroPlateLight, 0.12), Math.min(PLATE_MAX_L, Math.max(PLATE_MIN_L, lightnessOf(armorColor))));
  const crest = mixHex(CLASS_CREST_HEX[classId], FIGURE_HEX.heroSuit, CREST_DUST);
  const plateL = lightnessOf(plate);
  return {
    kit,
    plate: material(plate, 'metal', 0.85),
    second: material(second, 'metal', 0.9),
    cloth: material(second, 'cloth', 0.8),
    suit: material(FIGURE_HEX.heroSuit, 'cloth', 0.8),
    glove: material(FIGURE_HEX.heroGlove, 'cloth', 0.8),
    dark: material(FIGURE_HEX.gunmetal, 'metal', 0.8),
    hollow: material(FIGURE_HEX.heroVoid, null, 0.4),
    visor: visorColor,
    crest,
    crestStuff: material(crest, null, 0.7),
    // Camouflage must be seen on its plate even when both colours are the same.
    camo: within(kit.second, plateL - 34, plateL - 17),
    mark: mixHex(FIGURE_HEX.bandage, plate, 0.08),
  };
}

function paintCamo(pen: Pen, k: HeroStuff, x: number, y: number, w: number, h: number): void {
  const c = k.camo;
  switch (k.kit.camo) {
    case 'bands':
      for (let i = -1; i < 4; i++) pen.line(c, 3.4, [x + i * 8.4, y + h + 2, x + i * 8.4 + h * 0.8, y - 2], 0.9);
      return;
    case 'splinter':
      pen.flat(c, [x - 1, y - 1, x + w * 0.46, y - 1, x + w * 0.2, y + h * 0.5], 0.92);
      pen.flat(c, [x + w * 0.5, y + h * 0.34, x + w + 1, y + h * 0.1, x + w * 0.72, y + h + 1], 0.92);
      pen.flat(c, [x + w * 0.06, y + h * 0.74, x + w * 0.44, y + h * 0.56, x + w * 0.32, y + h + 1], 0.92);
      return;
    case 'blotch':
      for (const [u, v, r] of [[0.14, 0.2, 3.6], [0.56, 0.08, 2.8], [0.86, 0.42, 3.8], [0.4, 0.58, 3.4], [0.08, 0.86, 2.8], [0.72, 0.94, 3.2]] as const) {
        pen.dot(c, x + w * u, y + h * v, r * 1.25, r * 0.86, 0.9);
      }
      return;
    case 'mud':
      pen.flat(FIGURE_HEX.noiseRustDark, [x - 1, y + h * 0.56, x + w * 0.2, y + h * 0.4, x + w * 0.42, y + h * 0.62, x + w * 0.7, y + h * 0.36, x + w + 1, y + h * 0.58, x + w + 1, y + h + 1, x - 1, y + h + 1], 0.86);
      pen.dot(FIGURE_HEX.noiseRustDark, x + w * 0.3, y + h * 0.24, 1.1);
      return;
    case 'snow':
      pen.flat(FIGURE_HEX.nameCloth, [x - 1, y - 1, x + w + 1, y - 1, x + w + 1, y + h * 0.4, x + w * 0.74, y + h * 0.56, x + w * 0.5, y + h * 0.34, x + w * 0.24, y + h * 0.6, x - 1, y + h * 0.42], 0.86);
      return;
    case 'checks':
      for (let i = 0; i * 4.4 < w; i++) for (let j = i % 2; j * 4.4 < h; j += 2) pen.flat(c, [x + i * 4.4, y + j * 4.4, x + i * 4.4 + 4.4, y + j * 4.4, x + i * 4.4 + 4.4, y + j * 4.4 + 4.4, x + i * 4.4, y + j * 4.4 + 4.4], 0.9);
      return;
    default:
  }
}

function paintWear(pen: Pen, k: HeroStuff, m: Material, x: number, y: number, w: number, h: number): void {
  const { wear } = k.kit;
  if (wear === 'issue') return;
  const scratch = (u: number, v: number, du: number, dv: number): void => {
    const pts = [x + w * u, y + h * v, x + w * (u + du), y + h * (v + dv)];
    pen.line(FIGURE_HEX.ink, 1.5, pts, 0.42);
    pen.line(m.edge, 0.8, pts, 0.95);
  };
  scratch(0.16, 0.36, 0.18, 0.2);
  scratch(0.62, 0.2, 0.2, 0.1);
  if (wear === 'used') return;
  if (wear === 'battered') {
    scratch(0.42, 0.66, 0.24, 0.16);
    pen.flat(FIGURE_HEX.noiseRust, [x + w * 0.66, y + h * 0.56, x + w + 1, y + h * 0.44, x + w + 1, y + h + 1, x + w * 0.74, y + h * 0.86], 0.85);
    pen.flat(FIGURE_HEX.noiseRustDark, [x + w * 0.82, y + h * 0.66, x + w + 1, y + h * 0.6, x + w + 1, y + h + 1], 0.8);
    pen.dot(FIGURE_HEX.ink, x + w * 0.3, y + h * 0.7, 1.5, 1.3, 0.8);
    pen.dot(m.edge, x + w * 0.3 - 0.5, y + h * 0.7 - 0.5, 0.6);
    return;
  }
  pen.flat(FIGURE_HEX.ink, [x - 1, y + h * 0.5, x + w * 0.22, y + h * 0.3, x + w * 0.4, y + h * 0.52, x + w * 0.62, y + h * 0.2, x + w * 0.8, y + h * 0.46, x + w + 1, y + h * 0.3, x + w + 1, y + h + 1, x - 1, y + h + 1], 0.6);
  pen.flat(FIGURE_HEX.ink, [x - 1, y + h * 0.78, x + w * 0.5, y + h * 0.66, x + w + 1, y + h * 0.74, x + w + 1, y + h + 1, x - 1, y + h + 1], 0.5);
}

/** A big plate of the armour, with the camouflage and the wear the player chose. */
export function plate(pen: Pen, k: HeroStuff, m: Material, pts: Pts, round = 1.2): void {
  pen.shape(m, pts, { round });
  if (!pen.painting || (k.kit.camo === 'plain' && k.kit.wear === 'issue')) return;
  const xs = pts.filter((_, i) => i % 2 === 0);
  const ys = pts.filter((_, i) => i % 2 === 1);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x;
  const h = Math.max(...ys) - y;
  pen.inside(pts, round, () => {
    paintCamo(pen, k, x, y, w, h);
    paintWear(pen, k, m, x, y, w, h);
  });
}

/** What was painted by hand on the near shoulder and on the back. The origin is the middle of the mark. */
export function heroMark(pen: Pen, k: HeroStuff, size = 1): void {
  const c = k.mark;
  const s = (pts: Pts): number[] => pts.map((v) => v * size);
  switch (k.kit.mark) {
    case 'three':
      pen.line(c, 1.5 * size, s([-2.4, -3.6, 1.6, -3.6, -0.4, -0.6, 2, 0.8, 1.4, 3, -2.4, 3.4]));
      return;
    case 'stripe':
      pen.flat(c, s([-2, -9, 1.6, -9, 2.4, 9, -1.4, 9]), 0.95);
      return;
    case 'bell':
      pen.flat(c, s([-1.2, -4, 1.2, -4, 2.4, 0.6, 3.6, 2.4, -3.6, 2.4, -2.4, 0.6]));
      pen.dot(c, 0, 3.6 * size, 1.1 * size);
      return;
    case 'key':
      pen.dot(c, 0, -2.6 * size, 2.2 * size);
      pen.dot(FIGURE_HEX.ink, 0, -2.6 * size, 0.9 * size);
      pen.line(c, 1.3 * size, s([0, -1, 0, 4, 2.2, 4]));
      pen.line(c, 1.1 * size, s([0, 2, 1.8, 2]));
      return;
    case 'gear':
      for (let i = 0; i < 6; i++) pen.dot(c, Math.cos(i * 1.047) * 3 * size, Math.sin(i * 1.047) * 3 * size, 1.1 * size);
      pen.dot(c, 0, 0, 2.8 * size);
      pen.dot(FIGURE_HEX.ink, 0, 0, 1.2 * size);
      return;
    case 'wave':
      for (const y of [-2.8, 0, 2.8]) pen.line(c, 1.1 * size, s([-3.6, y + 0.8, -1.8, y - 0.8, 0, y + 0.8, 1.8, y - 0.8, 3.6, y + 0.8]));
      return;
    case 'tally':
      for (const x of [-2.4, -0.8, 0.8, 2.4]) pen.line(c, 1 * size, s([x, -3, x, 3]));
      pen.line(c, 1 * size, s([-3.8, 2, 3.8, -2]));
      return;
    case 'cross':
      pen.flat(c, s([-4, -4, 4, -4, 4, 4, -4, 4]));
      pen.flat(FIGURE_HEX.reyesPencil, s([-1.1, -3.2, 1.1, -3.2, 1.1, -1.1, 3.2, -1.1, 3.2, 1.1, 1.1, 1.1, 1.1, 3.2, -1.1, 3.2, -1.1, 1.1, -3.2, 1.1, -3.2, -1.1, -1.1, -1.1]));
      return;
    default:
  }
}

/** The tool of the trade on the back: it changes the outline and it is what [Q] leaves on the floor. Origin: between the shoulders. */
export function heroTradeBack(pen: Pen, m: Motion, k: HeroStuff, { classId }: HeroLook): void {
  const s = m.breath + Math.sin(m.step) * 2 * m.stride;
  if (classId === 'iron_vanguard') {
    // Folded parapet: two sheets of corrugated iron.
    pen.at(-6, -3, -0.16, () => {
      pen.shape(k.dark, [-13, -15, 1, -17, 2, 12, -12, 13], { round: 1.4 });
      for (const x of [-9.4, -5.6, -1.8]) pen.line(FIGURE_HEX.ink, 1.2, [x, -14, x + 0.6, 11], 0.7);
      pen.shape(k.crestStuff, [-13, -15, 1, -17, 1.2, -12, -12.8, -10], { round: 0.8 });
      pen.rivets(FIGURE_HEX.nameMetal, [-11, -12.6, -1, -14]);
    });
  } else if (classId === 'sigil_acolyte') {
    // Whip antenna with its pennant and the beacon box.
    const bend = s * 1.4 - m.stride * 5;
    pen.wire(FIGURE_HEX.noiseSteelPale, 1.5, [-9, -4, -11, -18, -14 + bend, -33]);
    pen.shape(k.crestStuff, [-12.6 + bend * 0.6, -28, -24 + bend, -26 + s, -21 + bend, -22 + s, -12, -21], { round: 0.6 });
    pen.shape(k.dark, [-15, -8, -4, -9, -4, 5, -15, 5], { round: 1.4 });
    pen.dot(k.visor, -11, -3, 1.6);
  } else if (classId === 'abyss_stalker') {
    // Leg trap hung open, and the rope that holds it.
    pen.wire(FIGURE_HEX.leather, 1.8, [0, -8, -8, -5, -15, -8]);
    pen.at(-15, -11 + s * 0.4, 0.3 + m.stride * 0.2, () => {
      pen.ctx.scale(1.25, 1.25);
      for (const side of [1, -1]) {
        pen.at(0, 0, 0, () => pen.shape(k.dark, [0, -2, 3, -8, 8, -10, 7, -6, 9.6, -5, 6.4, -2, 8, 1, 3, 2], { round: 0.4 }), side < 0);
      }
      pen.oval(k.crestStuff, 0, 0, 3, 3);
    });
  } else if (classId === 'plague_alchemist') {
    // Sack of quicklime with a scoop.
    pen.wire(FIGURE_HEX.crateWood, 2.2, [-9, -14, -15, -27]);
    pen.shape(STUFF.pale, [-18, -33, -12, -31, -13, -25, -18, -26], { round: 1.4 });
    pen.soft(STUFF.bone, [-23, -13, -16, -20, -5, -17, -3, 0, -9, 7, -22, 4]);
    pen.strap(FIGURE_HEX.leather, 2.4, [-20.6, -13.4, -5, -14.6]);
    pen.flat(k.crest, [-16, -10, -13, -10, -13, -7, -10, -7, -10, -4, -13, -4, -13, -1, -16, -1, -16, -4, -19, -4, -19, -7, -16, -7]);
  } else {
    // Timed charge: sticks of dynamite, brass dial and two wires.
    pen.at(-4, -8, 0, () => {
      for (const x of [-22, -16.6, -4.8]) pen.shape(STICK, [x, -9, x + 5, -9, x + 5, 10, x, 10], { round: 1.2 });
      pen.strap(FIGURE_HEX.bandage, 2.4, [-22, 7, 0, 7]);
      pen.wire(FIGURE_HEX.bloodOld, 1.3, [-10, -12, -5, -19, 1, -12]);
      pen.wire(FIGURE_HEX.brass, 1.3, [-14, -11, -11, -18, -4, -13]);
      pen.oval(STUFF.brass, -11, -3, 9.4, 9.4);
      pen.dot(FIGURE_HEX.ink, -11, -3, 6.6);
      pen.dot(FIGURE_HEX.bandage, -11, -3, 5.8);
      pen.line(FIGURE_HEX.ink, 1.3, [-11, -3, -11, -7]);
      pen.line(k.crest, 1.5, [-11, -3, -8, -1.4]);
    });
  }
}

/** Badge on the chest. The origin is the middle of the badge. */
export function heroEmblem(pen: Pen, k: HeroStuff, { classId }: HeroLook): void {
  const c = FIGURE_HEX.ink;
  if (classId === 'iron_vanguard') {
    pen.flat(c, [-3.4, 1, 0, -3, 3.4, 1, 3.4, 3.4, 0, 0, -3.4, 3.4]);
  } else if (classId === 'sigil_acolyte') {
    pen.line(c, 1.2, [0, 3.4, 0, -1.6]);
    pen.line(c, 1.1, [-3, -1, -1.4, -3.2, 1.4, -3.2, 3, -1]);
  } else if (classId === 'abyss_stalker') {
    pen.line(c, 1.3, [-3, -2.4, 0, 1, 3, -2.4]);
    pen.line(c, 1.3, [-3, 0.6, 0, 4, 3, 0.6]);
  } else if (classId === 'plague_alchemist') {
    pen.flat(c, [-1.2, -3.4, 1.2, -3.4, 1.2, -1.2, 3.4, -1.2, 3.4, 1.2, 1.2, 1.2, 1.2, 3.4, -1.2, 3.4, -1.2, 1.2, -3.4, 1.2, -3.4, -1.2, -1.2, -1.2]);
  } else {
    pen.dot(c, 0, 0, 3.4);
    pen.dot(k.crest, 0, 0, 2.2);
    pen.line(c, 1, [0, -2, 0, 0, 1.6, 1]);
  }
}
