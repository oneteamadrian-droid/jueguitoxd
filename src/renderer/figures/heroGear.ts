/** Everything the player can choose for the hero: helmets, back gear, shoulders and the signature of each class. */
import { CLASS_CREST_HEX, FIGURE_HEX } from '../../data/visualPalette';
import type { CharacterAppearance, WeaponId } from '../../core/types';
import type { RpgClassId } from '../../data/classes';
import { lightnessOf, mixHex, withLightness } from './figureColor';
import { material, type Material, type Pen } from './figureKit';
import type { Motion } from './figurePose';

export interface HeroLook {
  readonly appearance: CharacterAppearance;
  readonly classId: RpgClassId;
  readonly weapon: WeaponId;
  readonly dashing: boolean;
}

export interface HeroStuff {
  readonly plate: Material;
  /** Same colour the player picked, for the second row of plates and the cloth. */
  readonly second: Material;
  readonly cloth: Material;
  readonly suit: Material;
  readonly glove: Material;
  readonly dark: Material;
  readonly visor: string;
  readonly crest: string;
  readonly crestStuff: Material;
}

/** L* of the big plates: the hero reads as the lightest armed body whatever colour is picked. */
const PLATE_L = 72;
const SECOND_L = 48;

export function heroStuff({ appearance, classId }: HeroLook): HeroStuff {
  const { armorColor, visorColor } = appearance;
  const second = lightnessOf(armorColor) < SECOND_L ? withLightness(armorColor, SECOND_L) : armorColor;
  return {
    plate: material(withLightness(mixHex(armorColor, FIGURE_HEX.heroPlateLight, 0.68), PLATE_L), 'metal', 0.85),
    second: material(second, 'metal', 0.9),
    cloth: material(second, 'cloth', 0.8),
    suit: material(FIGURE_HEX.heroSuit, 'cloth', 0.8),
    glove: material(FIGURE_HEX.heroGlove, 'cloth', 0.8),
    dark: material(FIGURE_HEX.gunmetal, 'metal', 0.8),
    visor: visorColor,
    crest: CLASS_CREST_HEX[classId],
    crestStuff: material(CLASS_CREST_HEX[classId], null, 0.7),
  };
}

const VOID = FIGURE_HEX.heroVoid;

/** Head centred at the origin, looking to the right. */
export function heroHelmet(pen: Pen, k: HeroStuff, look: HeroLook, back: boolean): void {
  switch (look.appearance.helmet) {
    case 'spartan': {
      pen.shape(k.plate, [-9.6, -4, -7, -10, 1, -12, 8, -9.4, 10, -2, 9.4, 8, 4, 11, -5, 10, -9.6, 5], { round: 3 });
      if (back) {
        pen.shape(k.second, [-3, -12.6, 3, -12.6, 3.4, 8, -3.4, 8], { round: 1.4 });
        pen.line(FIGURE_HEX.ink, 0.9, [-8.6, 3, 8.6, 3], 0.6);
        return;
      }
      pen.shape(k.second, [-7, -10.4, 0, -13.6, 8.6, -10.4, 10, -5.6, 1, -7.4, -8, -5], { round: 1.6 });
      pen.flat(VOID, [-3.6, -4.6, 10, -4.2, 9.4, 1.6, 5, 2, 4.4, 9.6, 1.8, 9.6, 1.2, 2, -3, 1.4]);
      pen.flat(k.visor, [-2.4, -3, 9, -2.8, 8.6, -0.2, -2, -0.3]);
      return;
    }
    case 'reaper': {
      pen.soft(k.cloth, [-10.6, 10, -12, -3, -4, -13.6, 5, -14.6, 10.6, -4, 11, 9.6, 0, 13]);
      if (back) {
        pen.line(FIGURE_HEX.ink, 0.9, [2, -13, 0, 11], 0.55);
        return;
      }
      pen.line(k.cloth.light, 0.9, [-6.6, -8, 2, -12.4, 7, -7], 0.9);
      pen.flat(VOID, [-4.6, -5, 2, -9, 8, -4.4, 8.6, 5, 3, 9.6, -3.4, 6]);
      pen.flat(k.visor, [-2.4, -2.4, 1.8, -1.4, 1.8, 0.8, -2, 0.2]);
      pen.flat(k.visor, [4.2, -1.4, 8, -2.4, 7.8, 0.2, 4.4, 0.8]);
      pen.shape(k.plate, [-2.4, 4.4, 7.6, 4, 5.4, 9.4, 1, 10.6, -1.8, 8.4], { round: 1 });
      return;
    }
    case 'cyber': {
      pen.wire(FIGURE_HEX.gunmetal, 1.6, [-8, -4, -9.6, -17]);
      pen.shape(k.plate, [-10, -3, -8, -10, 4, -11.4, 10, -7, 10.6, 3, 6, 10, -5, 10, -10, 5], { round: 3.4 });
      pen.oval(k.second, -7.6, 1, 3.2, 5);
      if (back) {
        for (const y of [-6, -1, 4]) pen.line(FIGURE_HEX.ink, 1, [-4, y, 7, y], 0.6);
        return;
      }
      pen.flat(VOID, [-4.4, -5.4, 10, -5, 10.4, 1.8, -3.6, 1.8]);
      pen.flat(k.visor, [-3.2, -3.2, 9.4, -3, 9.4, -0.6, -3, -0.6]);
      pen.line(FIGURE_HEX.ink, 0.8, [0, 5, 7, 4.8], 0.6);
      return;
    }
    case 'knight': {
      pen.shape(k.plate, [-9.4, -3, -7, -9.6, 1, -13.6, 8, -9.6, 12.6, -1, 8.6, 7, 4, 11, -6, 10, -9.8, 4], { round: 2 });
      pen.shape(k.second, [-7.6, -9.6, -1, -16.6, 4, -14.6, 3, -8.6, -1, -9.6], { round: 1.4 });
      if (back) {
        pen.line(FIGURE_HEX.ink, 1, [1, -12, 0, 10], 0.6);
        return;
      }
      pen.line(FIGURE_HEX.ink, 1, [3.4, -10, 4.4, 10], 0.7);
      pen.flat(VOID, [-3, -4, 11.4, -3, 11.6, 0.6, -2.4, 0.2]);
      pen.flat(k.visor, [-2, -2.8, 10.6, -2, 10.8, -0.2, -1.8, -0.6]);
      for (const x of [6.4, 8.4]) pen.line(VOID, 0.9, [x, 3, x - 0.4, 6.4]);
      return;
    }
    default: {
      // Oni: mask with tusks and two short horns.
      for (const x of [-5, 6]) pen.shape(k.crestStuff, [x - 2.6, -8, x + (x < 0 ? -4.6 : 4.6), -18, x + 2.6, -9], { round: 0.7 });
      pen.shape(k.second, [-9.6, -3, -7, -10.6, 2, -12, 9, -8.6, 10, 2, 6, 9.6, -5, 10, -9.6, 5], { round: 3 });
      if (back) {
        pen.line(FIGURE_HEX.ink, 0.9, [-8.6, 2, 9, 2], 0.6);
        return;
      }
      pen.shape(k.plate, [-3.6, -6, 3, -7.4, 10, -5.4, 10.4, 3, 7, 9.6, 0, 10.4, -3.4, 4], { round: 1.6 });
      pen.flat(VOID, [-2.4, -3.8, 2.4, -1.8, 2, 1, -2, 0]);
      pen.flat(VOID, [5, -1.8, 9.6, -3.8, 9.2, 0, 5.2, 1]);
      pen.flat(k.visor, [-1.6, -2.4, 1.8, -1, 1.4, 0.3, -1.3, -0.4]);
      pen.flat(k.visor, [5.6, -1, 8.9, -2.4, 8.6, -0.4, 5.8, 0.3]);
      pen.flat(VOID, [-0.6, 4.6, 7.6, 4.4, 6.2, 7.6, 1, 7.8]);
      for (const x of [1, 5]) pen.flat(FIGURE_HEX.nameRim, [x, 7.4, x + 0.8, 3.4, x + 1.6, 7.4]);
    }
  }
}

/** What hangs from the back. The origin is the middle of the shoulders. */
export function heroBackGear(pen: Pen, m: Motion, k: HeroStuff, look: HeroLook, back: boolean): void {
  const s = m.breath * 0.8 + Math.sin(m.step) * 2 * m.stride;
  const blown = (look.dashing ? 9 : 0) + m.stride * 5;
  switch (look.appearance.backGear) {
    case 'jetpack': {
      for (const x of back ? [-10, 3] : [-17, 9.6]) {
        pen.flat(k.visor, [x + 1.4, 15, x + 5.8, 15, x + 3.6, 20 + Math.abs(s) + (look.dashing ? 12 : 2)]);
        pen.shape(k.dark, [x, -5, x + 3.4, -9, x + 7.4, -5, x + 7.6, 13, x + 5.6, 16, x + 1.6, 16, x - 0.2, 13], { round: 1.8 });
        pen.strap(k.second.mid, 2.6, [x + 0.6, 1, x + 7, 1]);
      }
      if (back) pen.shape(k.second, [-4, -4, 4, -4, 4, 9, -4, 9], { round: 1.4 });
      return;
    }
    case 'cape': {
      const flare = back ? 13 : 9;
      pen.shape(k.cloth, [-11, -4, back ? 11 : 6, -4, flare - blown * 0.6, 24 + s, -2 - blown, 30 - blown * 0.3, -flare - 4 - blown, 25 - s], { round: 2 });
      for (const x of back ? [-5, 1, 6] : [-8, -3]) pen.line(FIGURE_HEX.ink, 0.9, [x, 1, x * 1.3 - blown * 0.7, 24], 0.5);
      pen.line(k.cloth.light, 0.9, [-9.6, 0, -flare - 2 - blown * 0.8, 21 - s], 0.7);
      pen.line(k.visor, 1.1, [flare - blown * 0.6, 21 + s, -2 - blown, 27 - blown * 0.3, -flare - 3 - blown, 22 - s], 0.9);
      return;
    }
    case 'katana': {
      for (const dir of [1, -1]) {
        pen.at(dir * 1.5, 3, dir * 0.72, () => {
          pen.shape(k.dark, [-2, -11, 2, -11, 2, 21, 0, 23, -2, 21], { round: 0.8 });
          pen.shape(k.crestStuff, [-3.6, -13, 3.6, -13, 3.6, -11, -3.6, -11], { round: 0.6 });
          pen.shape(k.second, [-1.6, -22, 1.6, -22, 1.6, -13, -1.6, -13], { round: 0.6 });
          for (const y of [-19.6, -16.4]) pen.line(k.visor, 0.9, [-1.4, y, 1.4, y + 1]);
        });
      }
      return;
    }
    case 'halo_ring': {
      const r = 19;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.047 + 0.2 + m.breath * 0.05;
        pen.limb(i % 2 ? k.second : k.plate, [Math.cos(a) * r, -4 + Math.sin(a) * r, Math.cos(a + 0.42) * r * 1.02, -4 + Math.sin(a + 0.42) * r * 1.02, Math.cos(a + 0.84) * r, -4 + Math.sin(a + 0.84) * r], 3.4, 3.4, 0.9);
        pen.dot(k.visor, Math.cos(a + 0.42) * r, -4 + Math.sin(a + 0.42) * r, 1);
      }
      return;
    }
    default: {
      // Energy core: a box with a fin.
      pen.shape(k.second, back ? [-3, -14, 3, -14, 4, -4, -4, -4] : [-17, -14, -11, -10, -9, 0, -14, 1], { round: 1 });
      pen.shape(k.dark, back ? [-9, -5, 9, -5, 9, 11, -9, 11] : [-16, -4, -7, -6, -6, 11, -15, 11], { round: 2 });
      const x = back ? 0 : -12;
      pen.dot(FIGURE_HEX.ink, x, 3, 4, 4.6);
      pen.dot(k.visor, x, 3, 2.4, 3 + m.breath * 0.3);
    }
  }
}

/** One shoulder; `side` -1 is the near one, on the left of a body that looks to the right. */
export function heroShoulder(pen: Pen, k: HeroStuff, look: HeroLook, side: 1 | -1): void {
  const m = side < 0 ? k.plate : k.second;
  const far = side > 0 ? 0.84 : 1;
  const x = (v: number): number => v * side * far;
  const heavy = look.classId === 'iron_vanguard' ? 1.12 : 1;
  switch (look.appearance.shoulderStyle) {
    case 'heavy':
      pen.shape(m, [x(-1), -5 * heavy, x(8), -7 * heavy, x(14 * heavy), -1, x(13 * heavy), 8 * heavy, x(3), 7], { round: 2.6 });
      pen.shape(k.second, [x(3), 6, x(12.6), 7, x(11.4), 12, x(4), 11], { round: 1.4 });
      pen.line(k.crest, 1.6, [x(3.6), 1, x(11), 2.4], 0.95);
      return;
    case 'spiked':
      pen.shape(k.dark, [x(5), -5, x(11), -16, x(10.6), -4], { round: 0.5 });
      pen.shape(k.dark, [x(9), -3, x(19), -8, x(12), 3], { round: 0.5 });
      pen.shape(m, [x(-1), -5, x(8), -6, x(12.6), 1, x(9), 7, x(1), 6], { round: 2 });
      return;
    case 'scarf':
      pen.shape(m, [x(0), -4, x(7), -4.6, x(10.6), 1, x(8), 6, x(1), 5], { round: 2.4 });
      return;
    default:
      pen.shape(m, [x(-1), -5, x(7), -5.4, x(11), 0, x(10), 5.6, x(1), 5], { round: 3 });
      pen.line(k.crest, 1.2, [x(3), 3, x(9.4), 3.4], 0.9);
  }
}

/** Scarf of the `scarf` shoulders: over the collar, with a loose end behind. */
export function heroScarf(pen: Pen, m: Motion, k: HeroStuff, look: HeroLook): void {
  if (look.appearance.shoulderStyle !== 'scarf') return;
  const s = m.breath + Math.sin(m.step) * 2.4 * m.stride;
  const back = m.stride * 7 + (look.dashing ? 8 : 0);
  pen.shape(k.cloth, [-7, -5, -11, 3, -19 - back, 9 - back * 0.5 + s, -15 - back, 15 - back * 0.6 + s, -8, 8, -3, 0], { round: 1.4 });
  pen.soft(k.cloth, [-9, -6, 0, -8, 9, -6, 9, 0, 1, 3.4, -9, 1]);
  pen.line(FIGURE_HEX.ink, 0.8, [-7, -2, 1, 0.6, 8, -2], 0.55);
}

/** Signature of the class behind the head and shoulders. The origin is the middle of the shoulders. */
export function heroClassBack(pen: Pen, m: Motion, k: HeroStuff, { classId }: HeroLook): void {
  const s = m.breath + Math.sin(m.step) * 2 * m.stride;
  if (classId === 'sigil_acolyte') {
    // Broken halo of seals.
    for (let i = 0; i < 5; i++) {
      const a = -2.75 + i * 0.6;
      const r = 17;
      pen.limb(k.crestStuff, [Math.cos(a) * r, -9 + Math.sin(a) * r, Math.cos(a + 0.42) * r, -9 + Math.sin(a + 0.42) * r], 2.6, 2.6, 0.9);
    }
  } else if (classId === 'abyss_stalker') {
    // Two long tails.
    const far = m.stride * 8;
    pen.shape(k.crestStuff, [-6, -5, -10, 2, -22 - far, 12 - far * 0.6 + s, -18 - far, 17 - far * 0.6 + s, -7, 7], { round: 1 });
    pen.shape(k.crestStuff, [-6, 0, -14 - far * 0.7, 20 - far * 0.5 - s, -9 - far * 0.7, 23 - far * 0.5 - s, -2, 6], { round: 1 });
  } else if (classId === 'plague_alchemist') {
    for (const x of [-15.6, -9.6]) {
      pen.shape(k.dark, [x - 2.8, -10, x + 2.8, -10, x + 2.8, 6, x - 2.8, 6], { round: 1.4 });
      pen.flat(k.crest, [x - 1.5, -5 + m.breath * 0.6, x + 1.5, -5 + m.breath * 0.6, x + 1.5, 4, x - 1.5, 4]);
      pen.shape(k.plate, [x - 2, -13, x + 2, -13, x + 2, -10, x - 2, -10], { round: 0.6 });
    }
  } else if (classId === 'chrono_warden') {
    // Clock ring at the back, with its two hands.
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      pen.limb(k.crestStuff, [Math.cos(a) * 15, -2 + Math.sin(a) * 17, Math.cos(a + 0.6) * 15, -2 + Math.sin(a + 0.6) * 17], 2.4, 2.4, 0.9);
    }
  }
}

/** Emblem on the chest; every class has its own sign. The origin is the middle of the chest. */
export function heroEmblem(pen: Pen, k: HeroStuff, { classId }: HeroLook): void {
  const c = k.crest;
  if (classId === 'iron_vanguard') {
    pen.flat(c, [-4.4, 1.4, 0, -3, 4.4, 1.4, 4.4, 4.4, 0, 0.4, -4.4, 4.4]);
  } else if (classId === 'sigil_acolyte') {
    pen.flat(c, [0, -4.4, 3.4, 0, 0, 4.4, -3.4, 0]);
    pen.dot(VOID, 0, 0, 1.2);
  } else if (classId === 'abyss_stalker') {
    pen.flat(c, [-4, -3.4, -0.4, 0, -4, 4, -2, 0]);
    pen.flat(c, [4, -3.4, 0.4, 0, 4, 4, 2, 0]);
  } else if (classId === 'plague_alchemist') {
    pen.dot(c, 0, 1, 3.2, 3.4);
    pen.flat(c, [-1.2, -4.6, 1.2, -4.6, 1.2, 0, -1.2, 0]);
    pen.dot(VOID, 0.6, 1.8, 1, 1);
  } else {
    pen.dot(c, 0, 0, 4, 4);
    pen.dot(VOID, 0, 0, 2.8, 2.8);
    pen.line(c, 1, [0, -2.4, 0, 0, 1.8, 1]);
  }
}

/** Crest over the helmet: the mark that tells the class from above. The origin is the centre of the head. */
export function heroCrest(pen: Pen, m: Motion, k: HeroStuff, { classId }: HeroLook): void {
  if (classId === 'iron_vanguard') {
    const s = Math.sin(m.step) * 1.4 * m.stride;
    pen.shape(k.crestStuff, [3, -10, 1, -16, -5, -17.6, -11 - s, -13, -14 - s, -4, -9.6, -6, -5, -11], { round: 1.4 });
    for (const x of [-2, -6]) pen.line(FIGURE_HEX.ink, 0.7, [x, -16, x - 1, -11], 0.5);
  } else if (classId === 'abyss_stalker') pen.shape(k.crestStuff, [1, -11, 3, -18, 5, -10], { round: 0.5 });
  else if (classId === 'plague_alchemist') pen.oval(k.crestStuff, 4, -11, 2, 1.8);
}
