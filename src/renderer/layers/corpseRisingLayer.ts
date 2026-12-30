/**
 * Visual presentation of rising corpses during the 4.11 s Rift window (`src/systems/corpseRising.ts`).
 * - Renders ALL rising corpses with their faction uniform coat, double-beat chest swell, opening seam,
 *   and the canonical subtle hand-to-neck pulse gesture (not only Teru).
 * - Renders a distinct understated double-beat ring when the rising corpse is Reyes (`risenAs === 'reyes'`)
 *   or a recognized Name (`isRecognizedName` / `nameId` / `isName`).
 *
 * Plain GpuPen-compatible Canvas2D primitives using `visualPalette.ts` tokens only — zero hardcoded hexes.
 */
import type { RisingCorpse } from '../../core/factionTypes';
import { CORPSE_RULES } from '../../data/levantados';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import type { InfectionPhase } from '../../data/infection';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import { findFusingCorpses } from '../../systems/infectionState';
import { getBodySprite, stampSprite } from '../figures/remainsArt';
import { FLESH_HEX } from '../figures/infectedBodies';
import { drawLevantadoNeckPulseGesture } from '../figures/levantadoOverlay';

/** Distance along the killing blow where a fallen body settles, in radii. */
export const RISING_CORPSE_FALL_OFFSET = 0.38;

export interface RisingCorpseDrawOptions {
  /** True when the rising corpse belongs to a recognized Name. */
  readonly isRecognizedName?: boolean;
  /** Respects reduced-violence presentation preference. */
  readonly reducedViolence?: boolean;
}

/** Optional Name metadata that a rising corpse record may carry at runtime or in tests. */
export type NamedRisingCorpse = RisingCorpse & {
  readonly nameId?: string | null;
  readonly isName?: boolean;
};

/** True when a rising corpse is Sergeant Reyes or a recognized Name. */
export function isNamedRisingCorpse(corpse: NamedRisingCorpse, options?: RisingCorpseDrawOptions): boolean {
  return Boolean(
    options?.isRecognizedName ||
    corpse.risenAs !== undefined ||
    corpse.isName ||
    (typeof corpse.nameId === 'string' && corpse.nameId.length > 0),
  );
}

function corpseFootRadius(radius: number): number {
  return Math.max(10, Math.min(28, radius * 0.82));
}

/**
 * Distinct understated double-beat ring reserved for Reyes or a recognized Name.
 * Two thin concentric rings breathe out-of-phase in bone-white and muted Rift violet — never loud neon.
 */
export function drawRisingCorpseDoubleBeatRing(
  ctx: CanvasRenderingContext2D,
  radius: number,
  beat: number,
  progress: number,
): void {
  const palette = getPalette('tech');
  const outerR = radius * (1.28 + progress * 0.24 + beat * 0.26);
  const innerR = radius * (0.94 + beat * 0.16);

  ctx.save();
  ctx.strokeStyle = FIGURE_HEX.nameRim;
  ctx.lineWidth = 1.2 + beat * 0.8;
  ctx.globalAlpha = 0.18 + progress * 0.16 + beat * 0.3;
  ctx.beginPath();
  ctx.ellipse(0, 0, outerR, outerR * 0.58, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
  ctx.lineWidth = 1.0 + beat * 0.6;
  ctx.globalAlpha = 0.14 + beat * 0.34;
  ctx.beginPath();
  ctx.ellipse(0, 0, innerR, innerR * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle top notch along the ring marking a recognized Name
  ctx.fillStyle = palette.ui;
  ctx.globalAlpha = 0.24 + beat * 0.36;
  ctx.beginPath();
  ctx.arc(0, -outerR * 0.58, 1.5 + beat * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws a grounded beating corpse during the 4.11 s rise window:
 * faction silhouette, chest swell, rising seam, hand-to-neck pulse gesture on ALL corpses,
 * and understated double-beat ring for Reyes or a recognized Name.
 */
export function drawRisingCorpse(
  ctx: CanvasRenderingContext2D,
  corpse: NamedRisingCorpse,
  options?: RisingCorpseDrawOptions,
): void {
  const reduced = Boolean(options?.reducedViolence);
  const isPact = corpse.risenAs === 'reyes';
  const named = isNamedRisingCorpse(corpse, options);
  const r = corpseFootRadius(corpse.radius);
  const beat = evaluateRiftDoubleBeat(corpse.elapsed / CORPSE_RULES.beatSec);
  const progress = Math.max(0, Math.min(1, corpse.elapsed / CORPSE_RULES.riseSec));
  const swell = 1 + beat * 0.34;
  const cx = corpse.x + Math.cos(corpse.angle) * corpse.radius * RISING_CORPSE_FALL_OFFSET;
  const cy = corpse.y + Math.sin(corpse.angle) * corpse.radius * RISING_CORPSE_FALL_OFFSET;

  ctx.save();
  ctx.translate(cx, cy);

  if (named) {
    drawRisingCorpseDoubleBeatRing(ctx, r, beat, progress);
  }

  ctx.rotate(corpse.angle);

  // Ground shadow under the beating torso
  ctx.globalAlpha = reduced ? 0.5 : 0.78;
  ctx.fillStyle = FIGURE_HEX.hollow;
  ctx.beginPath();
  ctx.ellipse(0, 1.5, r * 1.2, r * 0.6 * swell, 0, 0, Math.PI * 2);
  ctx.fill();

  // The same body it would leave as remains, with a chest that swells in two knocks
  ctx.globalAlpha = 1;
  const body = getBodySprite(isPact ? 'pact' : 'sahri', reduced ? 'clean' : 'shot');
  if (body) {
    ctx.save();
    ctx.scale(1 + beat * 0.03, 0.84 * (1 + beat * 0.14));
    stampSprite(ctx, body, corpse.radius / 19);
    ctx.restore();
  }

  // Rising Rift seam opening over the chest
  ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.4 + beat * 1.6;
  ctx.globalAlpha = 0.3 + progress * 0.3 + beat * 0.4;
  const seam = r * (0.16 + progress * 0.3);
  ctx.beginPath();
  ctx.moveTo(r * 0.08 - seam, 0);
  ctx.lineTo(r * 0.08 + seam, 0);
  ctx.stroke();

  // Subtle hand-to-neck pulse gesture on ALL rising corpses during the 4.11 s window
  drawLevantadoNeckPulseGesture(ctx, {
    radius: r,
    progress,
    beat,
    sleeveColor: isPact ? FIGURE_HEX.reyesCoat : FIGURE_HEX.sahriCloth,
    handColor: isPact ? FIGURE_HEX.skinWarm : FIGURE_HEX.sahriSkin,
  });

  ctx.restore();
}

/**
 * Bodies that will get up as one reach for each other first: a cord from each to the next, tighter as the time runs
 * out. Cutting one of them breaks its cord, so the danger is seen before it stands.
 */
export function drawFusingCords(ctx: CanvasRenderingContext2D, corpses: readonly RisingCorpse[], phase: InfectionPhase): void {
  if (phase < 3 || corpses.length < 2) return;
  const first = corpses.reduce((a, b) => (b.elapsed > a.elapsed ? b : a));
  const grown = Math.min(1, first.elapsed / (CORPSE_RULES.riseSec * 0.55));
  const beat = evaluateRiftDoubleBeat(first.elapsed / CORPSE_RULES.beatSec);
  ctx.save();
  ctx.lineCap = 'round';
  for (const c of findFusingCorpses(first, corpses, phase)) {
    const dx = (first.x - c.x) * grown;
    const dy = (first.y - c.y) * grown;
    const sag = (1 - grown * 0.7) * 26;
    for (const [side, width] of [[-0.4, 2.2], [0.5, 3.4], [1.3, 1.8]] as const) {
      for (const [color, w] of [[FIGURE_HEX.ink, width + 2], [FLESH_HEX, width + beat]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(c.x + side * 5, c.y + side * 3);
        ctx.bezierCurveTo(c.x + dx * 0.3, c.y + dy * 0.3 + sag * side, c.x + dx * 0.7, c.y + dy * 0.7 - sag * side * 0.6, c.x + dx, c.y + dy);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * Overlay helper for painted fallen characters (such as Sergeant Reyes in `reyesLayer.ts`) during their 4.11 s beat:
 * draws the understated double-beat ring (when named) and the subtle hand-to-neck pulse gesture over the body.
 */
export function drawNamedCorpsePulseOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  elapsed: number,
  facing: number,
  isNamed: boolean,
): void {
  const beat = evaluateRiftDoubleBeat(elapsed / CORPSE_RULES.beatSec);
  const progress = Math.max(0, Math.min(1, elapsed / CORPSE_RULES.riseSec));
  const r = corpseFootRadius(radius);

  ctx.save();
  ctx.translate(x, y);
  if (isNamed) {
    drawRisingCorpseDoubleBeatRing(ctx, r * 1.15, beat, progress);
  }
  const dir = Math.cos(facing) < 0 ? -1 : 1;
  ctx.scale(dir, 1);
  drawLevantadoNeckPulseGesture(ctx, {
    radius: r * 1.1,
    progress,
    beat,
    sleeveColor: FIGURE_HEX.reyesCoat,
    handColor: FIGURE_HEX.skinWarm,
  });
  ctx.restore();
}
