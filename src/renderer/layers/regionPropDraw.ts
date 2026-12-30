/** Puts a painted object of the maps on the floor. */
import { FOOT_RATIO } from '../atlas/compactActor';
import { composeFigure, drawFigure, type Figure } from '../atlas/figureBodies';
import { PROP_RADIUS } from '../figures/props/propKit';

/** From the centre of an entity of prop size to its feet. */
export const FOOT_PX = PROP_RADIUS * FOOT_RATIO;

/** Draws a prop with its feet at (x, footY). */
export function drawRegionProp<K>(ctx: CanvasRenderingContext2D, figure: Figure<K>, look: K, lookKey: string, x: number, footY: number, clock = 0, flash = 0, flip = false): void {
  const y = footY - FOOT_PX;
  ctx.save();
  ctx.translate(x, y);
  drawFigure(ctx, { figure, look, lookKey, actor: figure, state: { pose: 'idle', clock }, facing: 0, radius: PROP_RADIUS, x, y, scaleX: flip ? -1 : 1, scaleY: 1, flash });
  ctx.restore();
}

/** The same prop for a menu, with its feet at the origin and without the atlas. */
export function drawPropAlone<K>(ctx: CanvasRenderingContext2D, figure: Figure<K>, look: K): void {
  const y = -FOOT_PX;
  ctx.save();
  ctx.translate(0, y);
  composeFigure(ctx, document.createElement('canvas'), { figure, look, lookKey: '', actor: figure, state: { pose: 'idle', clock: 0 }, facing: 0, radius: PROP_RADIUS, x: 0, y, scaleX: 1, scaleY: 1, flash: 0 }, ctx.getTransform().a);
  ctx.restore();
}
