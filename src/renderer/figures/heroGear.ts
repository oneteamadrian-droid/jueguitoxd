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
  /** Inside of the visor slot. */
  readonly hollow: Material;
  readonly visor: string;
  readonly crest: string;
  readonly crestStuff: Material;
}

/** L* range of the big plates: the picked colour stays itself, and the hero stays lighter than the Noise. */
const PLATE_MIN_L = 54;
const PLATE_MAX_L = 66;
const SECOND_L = 48;

export function heroStuff({ appearance, classId }: HeroLook): HeroStuff {
  const { armorColor, visorColor } = appearance;
  const second = lightnessOf(armorColor) < SECOND_L ? withLightness(armorColor, SECOND_L) : armorColor;
  return {
    plate: material(withLightness(mixHex(armorColor, FIGURE_HEX.heroPlateLight, 0.12), Math.min(PLATE_MAX_L, Math.max(PLATE_MIN_L, lightnessOf(armorColor)))), 'metal', 0.85),
    second: material(second, 'metal', 0.9),
    cloth: material(second, 'cloth', 0.8),
    suit: material(FIGURE_HEX.heroSuit, 'cloth', 0.8),
    glove: material(FIGURE_HEX.heroGlove, 'cloth', 0.8),
    dark: material(FIGURE_HEX.gunmetal, 'metal', 0.8),
    hollow: material(FIGURE_HEX.heroVoid, null, 0.4),
    visor: visorColor,
    crest: CLASS_CREST_HEX[classId],
    crestStuff: material(CLASS_CREST_HEX[classId], null, 0.7),
  };
}

const VOID = FIGURE_HEX.heroVoid;

/** Big shell of the line helmet, shared by every head. */
const SHELL = [-15, -6, -10, -14, 5, -15, 14, -9, 16, 5, 9, 12, -9, 12, -15, 5];

/** Radio microphone on the chin: the hero does not speak, they knock on it. */
function microphone(pen: Pen): void {
  pen.wire(FIGURE_HEX.gunmetal, 1.4, [-6, 9, 2, 13, 9, 10]);
  pen.dot(FIGURE_HEX.ink, 10, 9.6, 2.4);
}

/** Head centred at the origin, looking to the right. The ids are the saved ones; the shapes are the line soldier's. */
export function heroHelmet(pen: Pen, k: HeroStuff, look: HeroLook, back: boolean): void {
  switch (look.appearance.helmet) {
    case 'reaper': {
      // Field hood over the shell.
      pen.shape(k.plate, SHELL, { round: 6 });
      pen.soft(k.cloth, [-17, 10, -19, -6, -8, -19, 8, -19, 17, -8, 11, -9, 1, -11, -6, -4, -5, 11]);
      if (back) {
        pen.soft(k.cloth, [-16, 11, -17, -6, -6, -17, 8, -17, 17, -5, 14, 11, 0, 14]);
        pen.line(FIGURE_HEX.ink, 0.9, [0, -16, 0, 12], 0.55);
        return;
      }
      pen.shape(k.hollow, [-4, -7, 13, -6, 14, 5, 1, 7], { round: 3 });
      pen.flat(k.visor, [-1, -3, 3.6, -2, 3.4, 1, -0.6, 0.4]);
      pen.flat(k.visor, [7, -2, 12, -3, 11.6, 0.4, 7.2, 1]);
      microphone(pen);
      return;
    }
    case 'cyber': {
      // Sapper's diving helmet with its porthole.
      pen.shape(k.plate, [-14, -4, -9, -15, 7, -16, 14, -6, 13, 7, 4, 13, -8, 11, -14, 5], { round: 8 });
      pen.shape(k.second, [-13, -2, -7, -4, -7, 7, -12, 6], { round: 2 });
      if (back) {
        for (const y of [-7, -1, 5]) pen.line(FIGURE_HEX.ink, 1, [-5, y, 9, y], 0.6);
        return;
      }
      pen.oval(k.crestStuff, 5, -1, 9, 9);
      pen.dot(FIGURE_HEX.ink, 5, -1, 6.6);
      pen.dot(k.visor, 5, -1, 5);
      pen.dot(FIGURE_HEX.nameRim, 3, -3, 1.6);
      microphone(pen);
      return;
    }
    case 'knight': {
      // Watchman: angled shell, crest fin and a T-shaped visor.
      pen.shape(k.plate, [-13, -9, -4, -16, 10, -13, 16, -2, 13, 10, -9, 12, -15, 2], { round: 3 });
      pen.shape(k.second, [-3, -19, 5, -19, 9, -12, -6, -13], { round: 1.5 });
      if (back) {
        pen.line(FIGURE_HEX.ink, 1, [1, -13, 0, 11], 0.6);
        return;
      }
      pen.line(FIGURE_HEX.ink, 5.4, [-1, -3, 15, -2]);
      pen.line(k.visor, 3, [0, -3, 15, -2]);
      pen.line(FIGURE_HEX.ink, 4, [8, -2, 8, 8]);
      pen.line(k.visor, 1.8, [8, -2, 8, 8]);
      microphone(pen);
      return;
    }
    case 'oni': {
      for (const x of [-7, 8]) pen.shape(k.crestStuff, [x - 3.4, -11, x + (x < 0 ? -6 : 6), -22, x + 3.4, -12], { round: 0.7 });
      pen.shape(k.second, SHELL, { round: 6 });
      if (back) {
        pen.line(FIGURE_HEX.ink, 0.9, [-13, 2, 14, 2], 0.6);
        return;
      }
      pen.shape(k.plate, [-3, -8, 6, -9, 15, -6, 15, 6, 8, 12, -2, 11, -4, 3], { round: 3 });
      pen.flat(VOID, [-1, -5, 5, -2, 4, 1.6, -1.6, 0]);
      pen.flat(VOID, [7.6, -2, 14, -5, 13.4, 0.6, 8, 1.6]);
      pen.flat(k.visor, [0, -3, 4.4, -1.2, 3.8, 0.6, 0, -0.4]);
      pen.flat(k.visor, [8.4, -1.2, 13, -3.2, 12.4, -0.4, 8.6, 0.6]);
      pen.flat(VOID, [0, 5, 12, 5, 10, 9, 2, 9]);
      for (const x of [2, 8]) pen.flat(FIGURE_HEX.nameRim, [x, 9, x + 1.2, 3.6, x + 2.4, 9]);
      return;
    }
    default: {
      // Dike helmet: the line issue.
      pen.shape(k.plate, SHELL, { round: 6 });
      pen.shape(k.second, [-6, -15.6, 6, -15.6, 7, -11, -7, -11], { round: 1.5 });
      if (back) {
        pen.line(FIGURE_HEX.ink, 0.9, [-13, 4, 14, 4], 0.6);
        return;
      }
      pen.shape(k.hollow, [-3, -6, 15.6, -5, 14, 4, 0, 4], { round: 3 });
      pen.flat(k.visor, [0, -3, 14, -2.4, 13, 1.4, 2, 1.4]);
      pen.oval(k.crestStuff, -9, 2, 4, 4);
      microphone(pen);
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
    pen.shape(k.crestStuff, [1, -15, -2, -20, -9, -20.6, -16 - s, -15, -18 - s, -6, -13, -9, -8, -14], { round: 1.4 });
    for (const x of [-5, -10]) pen.line(FIGURE_HEX.ink, 0.7, [x, -20, x - 1, -15], 0.5);
  } else if (classId === 'abyss_stalker') pen.shape(k.crestStuff, [4, -13, 9, -22, 10, -11], { round: 0.5 });
  else if (classId === 'plague_alchemist') pen.oval(k.crestStuff, 9, -13, 2.6, 2.4);
}
