/** Applies the shared actor scale around the feet, so a body gets shorter without leaving the floor. */
import { ACTOR_VISUAL_SCALE } from '../../data/actorScale';

/** The feet of every actor, in radii below its centre: where the contact shadow is. */
export const FOOT_RATIO = 0.9;

/** Where a height drawn at full size ends up. Both are world px from the centre of the actor, down is positive. */
export function compactActorY(y: number, footY: number): number {
  return footY + (y - footY) * ACTOR_VISUAL_SCALE.height;
}

/** Scales what is drawn next around a point of the floor. The caller saves and restores `ctx`. */
export function compactAround(ctx: CanvasRenderingContext2D, x: number, footY: number): void {
  ctx.translate(x, footY);
  ctx.scale(ACTOR_VISUAL_SCALE.width, ACTOR_VISUAL_SCALE.height);
  ctx.translate(-x, -footY);
}
