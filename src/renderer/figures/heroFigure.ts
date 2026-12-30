/** The hero: a compact line soldier. Big helmet, heavy boots and gloves, no thin limbs, own back view. */
import { FIGURE_HEX } from '../../data/visualPalette';
import type { RpgClassId } from '../../data/classes';
import { WEAPON_META_MAP } from '../../data/weapons';
import { PART_LONG_CELL, type Figure } from '../atlas/figureBodies';
import type { Pen, PenStyle } from './figureKit';
import { getHeroKit, heroKitKey } from '../../core/heroKit';
import { farSide } from './figureParts';
import { isAnimatedWeapon, paintWeapon, weaponStateKey, type WeaponState } from './weaponArt';
import type { Motion } from './figurePose';
import { heroBack } from './heroBacks';
import { heroBelt, heroChest, heroLeg, heroScarf, heroShoulder, heroSkirt } from './heroClothes';
import { heroEmblem, heroMark, heroStuff, heroTradeBack, type HeroLook, type HeroStuff } from './heroGear';
import { heroHead } from './heroHeads';

const HERO_PEN: PenStyle = { rim: FIGURE_HEX.heroRim, ink: FIGURE_HEX.ink, rimWidth: 2.2, rimShade: 0.2 };
const HERO_HEIGHT = 64;
/** Pivot of the weapon over the feet: at the waist, close to where the shots are born. */
export const HERO_GRIP_Y = -21;
export const HERO_SHOULDER_Y = -34;
export const HERO_HEAD_Y = -47;
/** Where the tool of the trade hangs: seen from behind, and from the front, clear of the near arm. */
const HERO_HIP_Y = -13;
const HIP_SPOT: Readonly<Record<RpgClassId, readonly [number, number]>> = {
  iron_vanguard: [-10, -12],
  sigil_acolyte: [-15, -13],
  abyss_stalker: [-15, 3],
  plague_alchemist: [-12, -13],
  chrono_warden: [-15, 3],
};
const WEAPON_SCALE = 1.08;
const WEAPON_LOOP = { frames: 8, loopSec: (Math.PI * 2) / 14 } as const;

function weaponStateOf(look: HeroLook): WeaponState {
  return { mounts: getHeroKit(look.appearance), forge: look.forge, notches: look.notches };
}

function armour(pen: Pen, m: Motion, k: HeroStuff, look: HeroLook, back: boolean): void {
  pen.shape(k.suit, [-10, -22, 10, -22, 8, -12, -8, -12], { round: 2 });
  heroSkirt(pen, m, k);
  heroChest(pen, k);
  pen.occlude(0, -18, 12, 3.6, 0.6);
  heroBelt(pen, m, k);
  if (back) {
    pen.line(FIGURE_HEX.ink, 0.9, [0, -36, 0, -21], 0.55);
    pen.at(0, -28, 0, () => heroMark(pen, k, 1.3));
    return;
  }
  pen.oval(k.crestStuff, 4.6, -29, 4.8, 4.8);
  pen.at(4.6, -29, 0, () => heroEmblem(pen, k, look));
}

function standing(pen: Pen, m: Motion, look: HeroLook, back: boolean, k: HeroStuff): void {
  const down = m.crouch - m.bob * 0.8;
  heroLeg(pen, m, k, 1, down);
  heroLeg(pen, m, k, 0, down);
  pen.at(0, down, 0, () => pen.at(0, -16, m.lean * 0.7, () => pen.at(0, 16, 0, () => {
    // Larger than the torso on purpose: what hangs from the back has to change the outline.
    const gear = (): void => {
      pen.at(back ? 0 : -9, HERO_SHOULDER_Y + (back ? 3 : -5), 0, () => {
        pen.ctx.scale(1.3, 1.3);
        heroBack(pen, m, k, look.dashing, back);
      });
      // On the hip: the shoulders belong to what the player chose to carry.
      if (!back) {
        const [x, y] = HIP_SPOT[look.classId];
        pen.at(x, y, 0, () => heroTradeBack(pen, m, k, look));
      }
    };
    if (!back) gear();
    armour(pen, m, k, look, back);
    if (back) gear();
    const shoulder = (side: 1 | -1): void => pen.at(side * 12, HERO_SHOULDER_Y + 1 + m.breath * 0.4, 0, () => {
      pen.ctx.scale(1.3, 1.3);
      heroShoulder(pen, k, side);
    });
    shoulder(1);
    pen.at(0, HERO_SHOULDER_Y, 0, () => heroScarf(pen, m, k, look.dashing));
    pen.occlude(1, HERO_SHOULDER_Y - 1, 13, 5, 0.6);
    pen.at(1 + m.lean * 5, HERO_HEAD_Y + m.breath * 0.35 + m.recoil * 1.6, m.recoil * -0.2 + m.hurt * 0.12, () => heroHead(pen, k, back));
    shoulder(-1);
    // Seen from behind, the trade is what is closest to the eye: that is how you know who walks in front of you.
    if (back) pen.at(18, HERO_HIP_Y - 1, 0, () => heroTradeBack(pen, m, k, look));
  })));
}

function paintHero(pen: Pen, m: Motion, look: HeroLook, back: boolean): void {
  const k = heroStuff(look);
  if (m.pose !== 'fall') {
    standing(pen, m, look, back, k);
    return;
  }
  // First the knees, then the whole body to the front; the weapon stays where it fell.
  const knees = Math.min(1, m.fall * 2.2);
  const flat = Math.max(0, (m.fall - 0.4) / 0.6);
  pen.at(-8 + flat * 6, 2 - flat * 6, 0, () => paintWeapon(pen, look.weapon, weaponStateOf(look)));
  pen.at(-6 - flat * 18, knees * 6 * (1 - flat) - flat * 7, flat * 1.42, () => {
    standing(pen, { ...m, crouch: knees * 9 * (1 - flat * 0.7), lean: 0.2 * knees }, look, false, k);
    pen.oval(k.glove, -4 + flat * 14, -20 - flat * 24, 4.6, 4.4);
  });
}

const HERO_BODY = {
  id: 'hero',
  kind: 'friendly',
  height: HERO_HEIGHT,
  radius: 16,
  pen: HERO_PEN,
  hasBack: true,
  body: paintHero,
  parts: [{
    id: 'weapon',
    facings: 12,
    turns: true,
    cell: PART_LONG_CELL,
    key: (look) => `${look.weapon}|${weaponStateKey(weaponStateOf(look))}`,
    glow: (look) => [WEAPON_META_MAP[look.weapon]?.color ?? look.appearance.visorColor],
    loop: (look) => (isAnimatedWeapon(look.weapon) ? WEAPON_LOOP : null),
    at: (m) => [2 + m.lean * 6 - m.wind * 2, HERO_GRIP_Y + m.crouch - m.bob * 0.8 + m.breath * 0.3],
    behind: (facing) => Math.sin(facing) < -0.42,
    paint(pen, m, look, facing) {
      const k = heroStuff(look);
      pen.oval(farSide(k.glove), 20, 3, 4.2, 4);
      pen.ctx.save();
      pen.ctx.scale(WEAPON_SCALE, WEAPON_SCALE);
      paintWeapon(pen, look.weapon, weaponStateOf(look), m.t);
      pen.ctx.restore();
      // One heavy gauntlet with its cuff, close to the body.
      pen.oval(k.second, 3, 2.4, 3.6, 5);
      pen.oval(k.glove, 8, 2.6, 5.6, 5.2);
    },
  }],
} satisfies Omit<Figure<HeroLook>, 'glow'>;

const figures = new Map<string, Figure<HeroLook>>();

/** The hero with the light of the chosen visor. */
export function heroFigure(look: HeroLook): Figure<HeroLook> {
  const { visorColor, armorColor } = look.appearance;
  let figure = figures.get(visorColor);
  if (!figure) figures.set(visorColor, figure = { ...HERO_BODY, glow: visorColor === armorColor ? [] : [visorColor] });
  return figure;
}

export function heroLookKey({ appearance: a, classId, weapon, dashing, forge, notches }: HeroLook, fallen: boolean): string {
  return `${heroKitKey(a)}|${a.armorColor}|${a.visorColor}|${classId}|${dashing ? 'd' : ''}|${fallen ? `${weapon}${weaponStateKey({ forge, notches })}` : ''}`;
}
