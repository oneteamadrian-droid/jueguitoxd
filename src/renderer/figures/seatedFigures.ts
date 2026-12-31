/** Tres and Ilsa on the floor with their backs to the wall. Nothing else of them changes: same clothes, same colours. */
import { getHeroKit } from '../../core/heroKit';
import { FIGURE_HEX } from '../../data/visualPalette';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import type { Figure } from '../atlas/figureBodies';
import { LIVING_PEN, paintIlsaTorso, type PersonLook } from './allyFigures';
import type { Material, Pen } from './figureKit';
import { arm, boot, farSide } from './figureParts';
import type { Motion } from './figurePose';
import { heroBelt, heroChest, heroScarf, heroShoulder } from './heroClothes';
import { heroEmblem, heroStuff, type HeroLook } from './heroGear';
import { heroHead } from './heroHeads';
import { paintWeapon } from './weaponArt';

/** One leg along the floor, the other bent. */
function sittingLegs(pen: Pen, near: Material, shoe: Material, knee: Material, size: number): void {
  pen.limb(farSide(near), [0, -8, 13, -18, 21, -3], 9 * size, 7 * size);
  boot(pen, farSide(shoe), 21, 0.6, 1.3 * size);
  pen.limb(near, [-3, -6, 13, -6, 28, 0.6], 10 * size, 7.6 * size);
  pen.oval(knee, 12, -6.4, 4.4 * size, 4 * size);
  boot(pen, shoe, 30, 3.6, 1.35 * size);
}

function paintSeatedHero(pen: Pen, m: Motion, look: HeroLook): void {
  const k = heroStuff(look);
  sittingLegs(pen, k.suit, k.plate, k.second, 1);
  // For once the weapon is not in his hands: it is on the floor, in front of him.
  pen.at(10, 9, 0.05, () => paintWeapon(pen, look.weapon, { mounts: getHeroKit(look.appearance), forge: look.forge, notches: look.notches }));
  pen.at(-2, 13, -0.1, () => {
    const shoulder = (side: 1 | -1): void => pen.at(side * 12, -33 + m.breath * 0.4, 0, () => {
      pen.ctx.scale(1.3, 1.3);
      heroShoulder(pen, k, side);
    });
    pen.shape(k.suit, [-10, -23, 10, -23, 9, -13, -9, -13], { round: 2 });
    heroChest(pen, k);
    heroBelt(pen, m, k);
    pen.oval(k.crestStuff, 4.6, -29, 4.8, 4.8);
    pen.at(4.6, -29, 0, () => heroEmblem(pen, k, look));
    shoulder(1);
    pen.at(0, -34, 0, () => heroScarf(pen, m, k, false));
    pen.occlude(1, -35, 13, 5, 0.6);
    // His chin on his chest, looking at the hand.
    pen.at(3, -45.5 + m.breath * 0.4, 0.2, () => heroHead(pen, k, false));
    shoulder(-1);
  });
}

const SHAKE = { frames: 8, loopSec: 0.34 } as const;

const HERO_SEATED = {
  id: 'hero_seated',
  kind: 'friendly',
  height: 50,
  radius: 16,
  pen: { rim: FIGURE_HEX.heroRim, ink: FIGURE_HEX.ink, rimWidth: 2.2, rimShade: 0.2 },
  body: paintSeatedHero,
  parts: [{
    // The hand, open on the knee. It shakes on its own.
    id: 'shaking_hand',
    facings: 1,
    key: () => '',
    loop: () => (getReduceMotionPreference() ? null : SHAKE),
    behind: () => false,
    at: (m) => [-10, -18 + m.breath * 0.3],
    paint(pen, m, look) {
      const k = heroStuff(look);
      const shake = Math.sin(m.t * Math.PI * 2) * 1.2 + Math.sin(m.t * Math.PI * 4 + 1) * 0.7;
      arm(pen, k.suit, k.second, 0, 0, 22, 11 + shake * 0.6, 1, 8);
      pen.oval(k.glove, 25, 10.4 + shake, 5, 4.4);
      for (const [dx, dy] of [[5, -2.2], [6, 0.4], [5, 2.8]] as const) pen.limb(k.glove, [26, 10.4 + shake, 26 + dx, 10.4 + dy + shake * 1.7], 2.5, 2);
    },
  }],
} satisfies Omit<Figure<HeroLook>, 'glow'>;

const seated = new Map<string, Figure<HeroLook>>();

/** The same light in the visor he had on his feet. */
export function seatedHeroFigure({ appearance: { visorColor, armorColor } }: HeroLook): Figure<HeroLook> {
  let figure = seated.get(visorColor);
  if (!figure) seated.set(visorColor, figure = { ...HERO_SEATED, glow: visorColor === armorColor ? [] : [visorColor] });
  return figure;
}

export const ILSA_SEATED: Figure<PersonLook> = {
  id: 'ilsa_seated', kind: 'friendly', height: 48, size: 0.9, radius: 14, pen: LIVING_PEN, glow: [],
  body(pen, m, k) {
    sittingLegs(pen, k.trousers, k.leather, k.metal, 0.96);
    pen.at(-1, -5, -0.07, () => paintIlsaTorso(pen, m, k, 0, 0));
  },
};
