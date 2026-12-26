/** The hero: a compact line soldier. Big helmet, heavy boots and gloves, no thin limbs, own back view. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { Figure } from '../atlas/figureBodies';
import { drawHeldWeaponSprite, isAnimatedWeapon } from '../weaponSprites';
import type { Pen, PenStyle } from './figureKit';
import { farSide, leg, pouch } from './figureParts';
import type { Motion } from './figurePose';
import { heroBackGear, heroClassBack, heroCrest, heroEmblem, heroHelmet, heroScarf, heroShoulder, heroStuff, type HeroLook, type HeroStuff } from './heroGear';

const HERO_PEN: PenStyle = { rim: FIGURE_HEX.heroRim, ink: FIGURE_HEX.ink, rimWidth: 1.9, rimShade: 0.2 };
const HERO_HEIGHT = 64;
/** Pivot of the weapon over the feet: at the waist, close to where the shots are born. */
export const HERO_GRIP_Y = -21;
export const HERO_SHOULDER_Y = -34;
export const HERO_HEAD_Y = -47;
const WEAPON_SCALE = 1.06;
const WEAPON_LOOP = { frames: 8, loopSec: (Math.PI * 2) / 14 } as const;

function armour(pen: Pen, k: HeroStuff, look: HeroLook, back: boolean): void {
  pen.shape(k.suit, [-10, -22, 10, -22, 8, -12, -8, -12], { round: 2 });
  pen.shape(k.plate, [-14, -37, 14, -37, 12, -20, 0, -16.5, -12, -20], { round: 4 });
  pen.occlude(0, -18, 12, 3.6, 0.6);
  pen.strap(FIGURE_HEX.leather, 3.6, [-11, -18, 11, -18]);
  if (back) {
    pen.line(FIGURE_HEX.ink, 0.9, [0, -36, 0, -21], 0.55);
    return;
  }
  pouch(pen, k.suit, -11, -18, 6, 5);
  // Resonator stone: the light of the chosen visor in the class setting.
  pen.oval(k.crestStuff, 2.6, -27, 5.6, 5.6);
  pen.at(2.6, -27, 0, () => heroEmblem(pen, k, look));
  pen.dot(k.visor, 2.6, -27, 1.6);
}

function standing(pen: Pen, m: Motion, look: HeroLook, back: boolean, k: HeroStuff): void {
  const down = m.crouch - m.bob * 0.8;
  leg(pen, m, 1, k.suit, k.second, { hipX: 4, hipY: -16 + down, footX: 7, width: 9.6, reach: 7, bootSize: 1.4, knee: k.second });
  leg(pen, m, 0, k.suit, k.plate, { hipX: -4, hipY: -16 + down, footX: -6, width: 10.4, reach: 7, bootSize: 1.5, knee: k.plate });
  pen.at(0, down, 0, () => pen.at(0, -16, m.lean * 0.7, () => pen.at(0, 16, 0, () => {
    // Larger than the torso on purpose: what hangs from the back has to change the outline.
    const gear = (): void => {
      pen.at(back ? 0 : -9, HERO_SHOULDER_Y - 5, 0, () => {
        pen.ctx.scale(1.3, 1.3);
        heroBackGear(pen, m, k, look, back);
      });
      pen.at(back ? 0 : -8, HERO_SHOULDER_Y - 4, 0, () => heroClassBack(pen, m, k, look));
    };
    if (!back) gear();
    armour(pen, k, look, back);
    if (back) gear();
    pen.at(12, HERO_SHOULDER_Y + 1 + m.breath * 0.4, 0, () => {
      pen.ctx.scale(1.3, 1.3);
      heroShoulder(pen, k, look, 1);
    });
    pen.at(0, HERO_SHOULDER_Y, 0, () => heroScarf(pen, m, k, look));
    pen.occlude(1, HERO_SHOULDER_Y - 1, 13, 5, 0.6);
    pen.at(1 + m.lean * 5, HERO_HEAD_Y + m.breath * 0.35 + m.recoil * 1.6, m.recoil * -0.2 + m.hurt * 0.12, () => {
      heroHelmet(pen, k, look, back);
      heroCrest(pen, m, k, look);
    });
    pen.at(-12, HERO_SHOULDER_Y + 1 + m.breath * 0.4, 0, () => {
      pen.ctx.scale(1.3, 1.3);
      heroShoulder(pen, k, look, -1);
    });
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
    key: (look) => look.weapon,
    glow: (look) => [WEAPON_META_MAP[look.weapon]?.color ?? look.appearance.visorColor],
    loop: (look) => (isAnimatedWeapon(look.weapon) ? WEAPON_LOOP : null),
    at: (m) => [2 + m.lean * 6 - m.wind * 2, HERO_GRIP_Y + m.crouch - m.bob * 0.8 + m.breath * 0.3],
    behind: (facing) => Math.sin(facing) < -0.42,
    paint(pen, m, look, facing) {
      const k = heroStuff(look);
      pen.oval(farSide(k.glove), 20, 3, 4.2, 4);
      pen.foreign(() => {
        pen.ctx.scale(WEAPON_SCALE, WEAPON_SCALE);
        drawHeldWeaponSprite(pen.ctx, look.weapon, look.appearance.visorColor, m.t * WEAPON_LOOP.loopSec, 0);
      });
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

export function heroLookKey({ appearance: a, classId, weapon, dashing }: HeroLook, fallen: boolean): string {
  return `${a.helmet}|${a.backGear}|${a.shoulderStyle}|${a.armorColor}|${a.visorColor}|${classId}|${dashing ? 'd' : ''}|${fallen ? weapon : ''}`;
}
