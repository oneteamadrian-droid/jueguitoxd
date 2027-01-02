/**
 * What the actor bake needs to know about a body, and the pure rules that pick one of its frames.
 *
 * To bake a new body, describe it with a `BakedBody` and draw it with `drawBakedBody` (`actorAtlas.ts`):
 * `paint` receives a clock and a facing that are already snapped to a frame, so it must not read any other clock.
 */

/** Work area in world px and where the body origin sits in it. The stored picture is trimmed, so a roomy cell is free. */
export interface BodyCell {
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
}

/** Whose silhouette it is in the combat mask. */
export type ActorSide = 'friendly' | 'enemy';

export interface BakedBody<T> {
  /** Every input that changes the picture, except frame and facing: two bodies with the same key share frames. */
  readonly key: string;
  /**
   * Bodies that can stand in for each other while a frame waits for its bake: usually the key without the pose.
   * With a family the body never needs live painting.
   */
  readonly family?: string;
  readonly cell: BodyCell;
  readonly frames: number;
  readonly loopSec: number;
  /** Pictures per full turn. 1 for a body that never looks anywhere. */
  readonly facings: number;
  /** The whole drawing turns with the facing: the angle left over by the snapping is applied when drawing. */
  readonly turnsWhole?: boolean;
  /** Colours that give off light: pixels painted in them go to the emission channel. */
  readonly glow: readonly string[];
  /** Without a side the body is scenery and stays out of the combat mask. */
  readonly side?: ActorSide;
  paint(ctx: CanvasRenderingContext2D, subject: T, clockSec: number, facingRad: number): void;
}

const TAU = Math.PI * 2;

export function selectFrame(clockSec: number, loopSec: number, frames: number): number {
  if (frames <= 1 || !(loopSec > 0) || !Number.isFinite(clockSec)) return 0;
  const turn = clockSec / loopSec;
  return Math.min(frames - 1, Math.floor((turn - Math.floor(turn)) * frames));
}

export function selectFacing(facingRad: number, facings: number): number {
  if (facings <= 1 || !Number.isFinite(facingRad)) return 0;
  const index = Math.round((facingRad / TAU) * facings) % facings;
  return index < 0 ? index + facings : index;
}

export function facingAngle(index: number, facings: number): number {
  return (index * TAU) / Math.max(1, facings);
}

/** Camera zoom times device pixel ratio, rounded up and at most 3. The slack keeps small zoom pulses on one bake. */
export function resolveBakeScale(pixelsPerWorldPx: number): number {
  if (!Number.isFinite(pixelsPerWorldPx)) return 1;
  return Math.max(1, Math.min(3, Math.ceil(pixelsPerWorldPx - 0.15)));
}

/** How far below the step the camera of two players has to go before their pictures are baked smaller. */
const PAIR_BAKE_SLACK = 0.65;

/**
 * The same for a camera that opens and closes all the time, as the one two players share does. It keeps the pictures
 * it has while it only opens for a moment, instead of baking every body again each time it goes past the step.
 */
export function resolvePairBakeScale(pixelsPerWorldPx: number, current: number): number {
  const wanted = resolveBakeScale(pixelsPerWorldPx);
  return wanted < current && pixelsPerWorldPx >= (current - 0.85) * PAIR_BAKE_SLACK ? current : wanted;
}
