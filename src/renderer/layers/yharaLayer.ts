/**
 * Yhara Dal (`systems/yharaSystem.ts`) in the room of the truce. Plain primitives and the figure kit, the same in the
 * three renderers. No ring, no call sign, no bar and no marker: she is nobody's ally and nobody's target.
 */
import type { World } from '../../core/World';
import { FIGURE_HEX } from '../../data/visualPalette';
import { isYharaDrawn, type YharaRunState } from '../../systems/yharaState';
import { drawFigure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { walkPose, type PoseState } from '../figures/figurePose';
import { YHARA_FIGURE, type YharaLook } from '../figures/yharaFigure';
import { lerp } from './drawUtils';
import { drawShotLine } from './truceLayer';

function lookOf(y: YharaRunState): YharaLook {
  return { kneeling: y.phase === 'kneeling', armed: y.phase === 'beside' || (y.phase === 'leaving' && y.manner === 'fire') };
}

/** `pose` forces one, for the debug lineup. */
export function drawStandingYhara(ctx: CanvasRenderingContext2D, y: YharaRunState, alpha: number, clock: number, pose?: PoseState): void {
  const atX = lerp(y.prevX, y.x, alpha);
  const atY = lerp(y.prevY, y.y, alpha);
  const state = pose ?? (y.tracer ? { pose: 'strike', clock: 0 } : { pose: walkPose(Math.hypot(y.vx, y.vy) > 14, false), clock });
  const look = lookOf(y);
  ctx.save();
  ctx.translate(atX, atY);
  // The shadow sets its own alpha.
  drawAnchoredShadow(ctx, 0, y.radius * 0.92, y.radius * 1.35, y.radius * 0.5, 0, 0.74 * y.fade);
  ctx.globalAlpha = y.fade;
  drawFigure(ctx, {
    figure: YHARA_FIGURE, look, lookKey: `${look.kneeling ? 'kneeling' : 'standing'}-${look.armed ? 'armed' : 'slung'}`,
    actor: y, state, facing: y.facing, radius: y.radius, x: atX, y: atY, scaleX: 1, scaleY: 1,
    flash: state.pose === 'hit' && state.clock < 0.5 ? 1 : 0, bare: !look.armed,
  });
  ctx.restore();
}

export function drawYhara(ctx: CanvasRenderingContext2D, world: World, alpha: number, clock: number): void {
  const { yhara } = world.runtime;
  if (!yhara || !isYharaDrawn(world)) return;
  drawStandingYhara(ctx, yhara, alpha, clock);
  const { tracer } = yhara;
  if (tracer) drawShotLine(ctx, { x: tracer.fromX, y: tracer.fromY }, { x: tracer.toX, y: tracer.toY }, FIGURE_HEX.noiseBone);
}
