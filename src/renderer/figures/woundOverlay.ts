/**
 * A body that has lost something in the fight (`src/systems/wounds.ts`), over whatever figure it had: without its
 * weapon it comes with an arm stretched, without legs it crawls, without a head it walks. With reduced violence nothing
 * is cut off: the posture tells it.
 */
import { WOUND } from '../../core/woundTypes';
import { FIGURE_HEX } from '../../data/visualPalette';
import { FIGURE_HEAVY_CELL, type Figure, type FigurePart } from '../atlas/figureBodies';
import { material, type Pen } from './figureKit';
import { arm } from './figureParts';
import type { Motion } from './figurePose';

export interface WoundLook<K> {
  readonly base: K;
  readonly wound: number;
  readonly reduced: boolean;
  /** One of the living: without a weapon it gives up instead of coming at you. */
  readonly yields?: boolean;
}

const SLEEVE = material(FIGURE_HEX.sahriCloth, 'cloth', 0.8);
const HAND = material(FIGURE_HEX.skinPale, null, 0.7);
const TROUSER = material(FIGURE_HEX.sahriHair, 'cloth', 0.85);
const BOOT = material(FIGURE_HEX.leather, 'cloth', 0.9);
const FLESH = material(FIGURE_HEX.bloodOld, null, 0.5);
const GUN = material(FIGURE_HEX.gunmetal, null, 0.6);
const SACK = material(FIGURE_HEX.noiseBone, 'cloth', 0.6);
const WIDE = 400;
/** How far somebody on the knee sinks, in heights. */
const KNEEL_SINK = 0.17;

/** Paints only what is between two heights of the body, up from the feet. */
function between(pen: Pen, low: number, high: number, paint: () => void): void {
  pen.ctx.save();
  pen.ctx.beginPath();
  pen.ctx.rect(-WIDE / 2, -high, WIDE, high - low);
  pen.ctx.clip();
  paint();
  pen.ctx.restore();
}

function stump(pen: Pen, m: Motion, y: number): void {
  pen.limb(SLEEVE, [-6, y, -8.5, y + 6], 6.4, 5.4);
  pen.oval(FLESH, -8.8, y + 7, 2.9, 2.2);
  if (pen.painting) pen.line(FIGURE_HEX.bloodOld, 1.1, [-9, y + 8, -9.6, y + 13 + m.breath], 0.8);
}

/** On one knee: the legs are painted again and the rest of the body comes down onto them. */
function kneeling(pen: Pen, height: number, upper: () => void): void {
  const hip = -height * (KNEEL_SINK + 0.05);
  pen.limb(TROUSER, [-3, hip, -5, -4, -17, -3], 7, 5.6);
  pen.shape(BOOT, [-23, -6, -16, -6.4, -15, 0, -22, 0], { round: 1.4 });
  pen.limb(TROUSER, [3, hip, 13, hip - 1.4, 12.4, -4], 7.4, 6);
  pen.shape(BOOT, [8.4, -5, 15, -5, 20, -1.6, 20, 0.4, 8.4, 0.4], { round: 1.4 });
  pen.at(0, height * KNEEL_SINK, 0.1, () => between(pen, height * 0.33, height * 1.8, upper));
}

function withoutWeapon(pen: Pen, m: Motion, height: number, reduced: boolean, body: () => void, yields = false): void {
  body();
  if (m.pose === 'fall') return;
  const y = -height * 0.62 + m.crouch * 0.8 - m.bob;
  const reach = 20 + m.wind * -5 + m.strike * 7 + Math.sin(m.step) * m.stride * 2;
  if (yields) {
    // Hands where you can see them.
    arm(pen, SLEEVE, HAND, 4, y, 13, y - 19 + m.breath, 1, 6);
    if (reduced) arm(pen, SLEEVE, HAND, -6, y, -13, y - 17 - m.breath, -1, 6);
    else stump(pen, m, y);
    return;
  }
  // The hand that is left goes ahead of the body.
  arm(pen, SLEEVE, HAND, 3, y, reach, y + 1 - m.wind * 9 + m.strike * 3, 1, 6);
  if (reduced) {
    arm(pen, SLEEVE, HAND, -6, y, -3, y + 13, -1, 6);
    return;
  }
  stump(pen, m, y);
}

function crawling(pen: Pen, m: Motion, height: number, reduced: boolean, body: () => void): void {
  if (m.pose === 'fall') {
    body();
    return;
  }
  const pull = Math.sin(m.step) * m.stride * 2.4 + m.breath * 0.4;
  const y = -9 - m.bob * 0.4;
  if (!reduced) pen.shape(FLESH, [-15, -9, -8, -12, -6, -2, -14, 0, -22, -1], { round: 2 });
  // The trunk lies forward over the elbow; from the thighs down there is nothing, or it drags.
  pen.at(-10 + pull, -2, 1.14, () => between(pen, reduced ? 0 : height * 0.3, height * 1.6, body));
  const far = height * 0.42 + pull * 1.6;
  arm(pen, SLEEVE, HAND, 8 + pull, y - 4, far + 6, -2.6, 1, 6);
  // What it still fires with, close to the floor.
  if (m.wind > 0 || m.strike > 0) {
    pen.shape(GUN, [far + 5, -9, far + 16, -9, far + 16, -6.4, far + 9, -6, far + 8, -2.4, far + 5, -2.6], { round: 0.8 });
  }
}

function headless(pen: Pen, m: Motion, height: number, reduced: boolean, body: () => void): void {
  if (m.pose === 'fall') {
    body();
    return;
  }
  const down = m.crouch - m.bob;
  const neck = height * 0.76 - down;
  between(pen, -30, neck, body);
  if (reduced) {
    // A sack where the head was: it does not see either, and nothing is open.
    pen.shape(SACK, [-5, -neck + 4, -6.5, -neck - 8, -1.5, -neck - 14, 5.5, -neck - 13, 9, -neck - 7, 7.5, -neck + 4, 1, -neck + 6], { round: 3 });
    pen.strap(FIGURE_HEX.leather, 1.6, [-5, -neck + 1.5, 7.6, -neck + 1.5]);
    // It feels its way: the hand goes ahead, looking for something to touch.
    arm(pen, SLEEVE, HAND, -3, -neck + 9, 19 + Math.sin(m.step) * m.stride * 3, -neck + 2 + m.breath * 2, -1, 6);
    return;
  }
  pen.shape(SLEEVE, [-6, -neck + 5, -4.6, -neck - 0.6, 6.4, -neck - 0.8, 8, -neck + 5], { round: 1.6 });
  pen.oval(FLESH, 1, -neck - 0.8, 4.4, 2);
  if (!pen.painting) return;
  pen.dot(FIGURE_HEX.noiseBone, 1.4, -neck - 1.2, 1.4, 0.9);
  pen.line(FIGURE_HEX.bloodOld, 1.4, [4, -neck, 5.4, -neck + 9], 0.75);
  pen.line(FIGURE_HEX.bloodOld, 1.1, [-2, -neck, -2.6, -neck + 6], 0.75);
}

const cache = new WeakMap<object, unknown>();

function keepPart<K>(part: FigurePart<K>, height: number): FigurePart<WoundLook<K>> {
  return {
    ...part,
    at: (m, facing, look) => {
      const [x, y] = part.at(m.kneel ? { ...m, kneel: 0 } : m, facing, look.base);
      return [x, y + (m.kneel && !(look.wound & WOUND.legs) ? height * KNEEL_SINK : 0)];
    },
    key: part.key ? (look) => part.key!(look.base) : undefined,
    glow: part.glow ? (look) => part.glow!(look.base) : undefined,
    loop: part.loop ? (look) => part.loop!(look.base) : undefined,
    paint: (pen, m, look, facing) => part.paint(pen, m, look.base, facing),
  };
}

/** The same figure with the wound on. One wrapper per figure, so its pictures are baked once. */
export function wrapWoundedFigure<K>(figure: Figure<K>): Figure<WoundLook<K>> {
  const known = cache.get(figure) as Figure<WoundLook<K>> | undefined;
  if (known) return known;
  const wounded: Figure<WoundLook<K>> = {
    ...figure,
    id: `${figure.id}_wounded`,
    cell: (figure.cell?.width ?? 0) > FIGURE_HEAVY_CELL.width ? figure.cell : FIGURE_HEAVY_CELL,
    body(pen, m, look, back) {
      const body = (): void => figure.body(pen, m, look.base, back);
      const { height } = figure;
      if (look.wound & WOUND.legs && !(look.wound & WOUND.head)) return crawling(pen, m, height, look.reduced, body);
      const upper = (): void => {
        if (look.wound & WOUND.head) headless(pen, m, height, look.reduced, body);
        else withoutWeapon(pen, m, height, look.reduced, body, look.yields);
      };
      if (m.kneel) kneeling(pen, height, upper);
      else upper();
    },
    parts: figure.parts?.map((part) => keepPart(part, figure.height)),
  };
  cache.set(figure, wounded);
  return wounded;
}

export const woundLookKey = (baseKey: string, wound: number, reduced: boolean, yields = false): string =>
  `${baseKey}|w${wound}${reduced ? 'r' : ''}${yields ? 'y' : ''}`;

/** Who has lost the weapon or the legs carries nothing in its hands. */
export const isWoundBare = (wound: number): boolean => (wound & (WOUND.arms | WOUND.legs)) !== 0;
