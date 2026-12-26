/** The hero: light plates over a dark suit, own back view, and both arms on the weapon. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { Figure } from '../atlas/figureBodies';
import { drawHeldWeaponSprite, isAnimatedWeapon } from '../weaponSprites';
import type { Pen, PenStyle } from './figureKit';
import { arm, farSide, leg, pouch } from './figureParts';
import type { Motion } from './figurePose';
import { heroBackGear, heroClassBack, heroCrest, heroEmblem, heroHelmet, heroScarf, heroShoulder, heroStuff, type HeroLook, type HeroStuff } from './heroGear';

const HERO_PEN: PenStyle = { rim: FIGURE_HEX.heroRim, ink: FIGURE_HEX.ink, rimWidth: 1.9, rimShade: 0.2 };
const HERO_HEIGHT = 64;
/** Pivot of the weapon over the feet: at the waist, close to where the shots are born. */
export const HERO_GRIP_Y = -25;
export const HERO_SHOULDER_Y = -41;
export const HERO_HEAD_Y = -51;
const WEAPON_SCALE = 1.12;
const WEAPON_LOOP = { frames: 8, loopSec: (Math.PI * 2) / 14 } as const;

function armour(pen: Pen, m: Motion, k: HeroStuff, look: HeroLook, back: boolean): void {
  // Waist, skirt plates and chest, from the bottom.
  pen.shape(k.suit, [-7, -26, 8, -26, 8.6, -20, 4, -17, -4, -17, -8, -20], { round: 2 });
  pen.shape(k.second, [-9.4, -25, -2.4, -25, -3, -16, -9, -17.6], { round: 1.4 });
  pen.shape(k.second, [3, -25, 9.6, -25, 9.4, -17.6, 4, -16], { round: 1.4 });
  pen.shape(k.plate, [-11.6, -41, -5, -44, 6, -44, 11.6, -41, 10.6, -33, 7.6, -25.6, -7, -25.6, -10.4, -33], { round: 3 });
  pen.occlude(0, -25, 11, 3.6, 0.6);
  pen.line(FIGURE_HEX.ink, 0.9, [-9.4, -32, 0, -29.8, 9.6, -32], 0.6);
  pen.strap(FIGURE_HEX.leather, 2.8, [-8, -25.4, 8.4, -25.4]);
  if (back) {
    pen.line(FIGURE_HEX.ink, 0.9, [0, -43, 0, -30], 0.55);
    return;
  }
  pouch(pen, k.suit, -8.6, -25, 5, 5.4);
  pen.shape(k.second, [-3.4, -43, 6.4, -43, 8, -37, 3, -31.4, -3.4, -36], { round: 1.4 });
  pen.at(2.2, -38, 0, () => heroEmblem(pen, k, look));
}

function standing(pen: Pen, m: Motion, look: HeroLook, back: boolean, k: HeroStuff): void {
  const down = m.crouch - m.bob * 0.8;
  leg(pen, m, 1, k.suit, k.dark, { hipX: 4, hipY: -21 + down, footX: 8, width: 8, reach: 8, bootSize: 1.05, knee: k.second });
  leg(pen, m, 0, k.suit, k.dark, { hipX: -4, hipY: -21 + down, footX: -6, width: 8.6, reach: 8, bootSize: 1.12, knee: k.plate });
  pen.at(0, down, 0, () => pen.at(0, -20, m.lean * 0.7, () => pen.at(0, 20, 0, () => {
    const gear = (): void => pen.at(0, HERO_SHOULDER_Y, 0, () => {
      heroClassBack(pen, m, k, look);
      heroBackGear(pen, m, k, look, back);
    });
    if (!back) gear();
    armour(pen, m, k, look, back);
    if (back) gear();
    pen.at(9.4, HERO_SHOULDER_Y + 1 + m.breath * 0.4, 0, () => heroShoulder(pen, k, look, 1));
    pen.at(0, HERO_SHOULDER_Y, 0, () => heroScarf(pen, m, k, look));
    pen.occlude(1, HERO_SHOULDER_Y - 1, 9, 3.6, 0.55);
    pen.at(1.6 + m.lean * 5, HERO_HEAD_Y + m.breath * 0.35 + m.recoil * 1.6, m.recoil * -0.2 + m.hurt * 0.12, () => {
      heroHelmet(pen, k, look, back);
      heroCrest(pen, m, k, look);
    });
    pen.at(-9.4, HERO_SHOULDER_Y + 1 + m.breath * 0.4, 0, () => heroShoulder(pen, k, look, -1));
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
  pen.at(-8 + flat * 6, 2 - flat * 6, 0, () => pen.foreign(() => {
    pen.ctx.scale(WEAPON_SCALE, WEAPON_SCALE);
    drawHeldWeaponSprite(pen.ctx, look.weapon, look.appearance.visorColor, 0, 0);
  }));
  pen.at(-6 - flat * 18, knees * 6 * (1 - flat) - flat * 7, flat * 1.42, () => {
    standing(pen, { ...m, crouch: knees * 9 * (1 - flat * 0.7), lean: 0.2 * knees }, look, false, k);
    pen.at(0, -26 + knees * 9 * (1 - flat * 0.7), 0, () => arm(pen, k.suit, k.glove, -10, -12, -4 + flat * 12, 6 - flat * 28, 1, 7));
  });
}

/** Shoulders in the frame of the weapon, which is turned and mirrored with the look. */
function toGrip(x: number, y: number, facing: number): readonly [number, number] {
  const left = Math.cos(facing) < 0;
  const wx = left ? -x : x;
  const c = Math.cos(facing);
  const s = Math.sin(facing);
  return [c * wx + s * y, (-s * wx + c * y) * (left ? -1 : 1)];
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
    key: (look) => look.weapon,
    glow: (look) => [WEAPON_META_MAP[look.weapon]?.color ?? look.appearance.visorColor],
    loop: (look) => (isAnimatedWeapon(look.weapon) ? WEAPON_LOOP : null),
    at: (m) => [2 + m.lean * 6 - m.wind * 2, HERO_GRIP_Y + m.crouch - m.bob * 0.8 + m.breath * 0.3],
    behind: (facing) => Math.sin(facing) < -0.42,
    paint(pen, m, look, facing) {
      const k = heroStuff(look);
      const drop = HERO_SHOULDER_Y - HERO_GRIP_Y + 4;
      arm(pen, farSide(k.suit), k.dark, ...toGrip(8, drop, facing), 21, 1.6, -1, 6.4);
      pen.foreign(() => {
        pen.ctx.scale(WEAPON_SCALE, WEAPON_SCALE);
        drawHeldWeaponSprite(pen.ctx, look.weapon, look.appearance.visorColor, m.t * WEAPON_LOOP.loopSec, 0);
      });
      arm(pen, k.suit, k.glove, ...toGrip(-12, drop, facing), 9, 3, 1, 7);
      pen.oval(k.glove, 21, 3, 3, 2.8);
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

export function heroLookKey({ appearance: a, classId, weapon, dashing }: HeroLook, fallen: boolean): string {
  return `${a.helmet}|${a.backGear}|${a.shoulderStyle}|${a.armorColor}|${a.visorColor}|${classId}|${dashing ? 'd' : ''}|${fallen ? weapon : ''}`;
}
