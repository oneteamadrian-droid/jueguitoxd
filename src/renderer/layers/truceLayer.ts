/**
 * Gestures of the truce (`systems/truceSystem.ts`): simple arms over a body that is already painted, so there are no
 * new figures nor atlas cells, and the weapon Ithe leaves on the floor. Plain primitives, the same in the three renderers.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { TRUCE_DRAW as DRAW } from '../../data/truce';
import { FIGURE_HEX } from '../../data/visualPalette';
import { isLevantado } from '../../systems/corpseRising';
import { getTruceDroppedWeapon, isTruceHeld } from '../../systems/truceState';
import { INK } from './drawUtils';

type Point = readonly [number, number];

/** Lowers from the feet whoever kneels. Returns the height left, 1 for everybody else. */
export function bendForTruce(ctx: CanvasRenderingContext2D, e: EnemyEntity, footPx: number): number {
  if (!isTruceHeld(e) || e.truceHold?.gesture !== 'kneel') return 1;
  ctx.translate(0, footPx * (1 - DRAW.kneelScaleY));
  ctx.scale(1, DRAW.kneelScaleY);
  return DRAW.kneelScaleY;
}

function drawArm(ctx: CanvasRenderingContext2D, joints: readonly Point[]): void {
  const [x, y] = joints[joints.length - 1];
  ctx.beginPath();
  ctx.moveTo(joints[0][0], joints[0][1]);
  for (const [jx, jy] of joints.slice(1)) ctx.lineTo(jx, jy);
  ctx.strokeStyle = INK;
  ctx.lineWidth = DRAW.armPx + DRAW.armEdgePx * 2;
  ctx.stroke();
  ctx.strokeStyle = FIGURE_HEX.noiseCoat;
  ctx.lineWidth = DRAW.armPx;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, DRAW.handRadiusPx, 0, Math.PI * 2);
  ctx.fillStyle = FIGURE_HEX.noiseBone;
  ctx.fill();
}

/** Arms of a held soldier, at the origin of his body. `clock` is the time the embrace has lasted. */
export function drawTruceGesture(ctx: CanvasRenderingContext2D, e: EnemyEntity, topPx: number, footPx: number, clock: number): void {
  const held = isTruceHeld(e) ? e.truceHold : undefined;
  if (!held || (held.gesture !== 'neck' && held.gesture !== 'embrace')) return;
  const h = topPx + footPx;
  const side = held.faceX < e.x ? -1 : 1;
  const at = ([x, y]: Point): Point => [side * x * h, footPx - y * h];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (held.gesture === 'neck') {
    drawArm(ctx, [at(DRAW.shoulder), at(DRAW.neckElbow), at(DRAW.neckHand)]);
  } else {
    // Only the dead man keeps squeezing.
    const closing = isLevantado(e) ? (clock - DRAW.embraceCloseFromSec) / (DRAW.embraceCloseToSec - DRAW.embraceCloseFromSec) : 0;
    const reach = DRAW.embraceReachPx + (DRAW.embraceClosedPx - DRAW.embraceReachPx) * Math.max(0, Math.min(1, closing));
    const [shoulderX, shoulderY] = DRAW.shoulder;
    DRAW.embraceHandHeights.forEach((height, i) => {
      drawArm(ctx, [at([i === 0 ? -shoulderX : shoulderX, shoulderY]), [side * reach, footPx - height * h]]);
    });
  }
  ctx.restore();
}

export function drawTruceDroppedWeapon(ctx: CanvasRenderingContext2D, world: World): void {
  const weapon = getTruceDroppedWeapon(world);
  if (!weapon) return;
  const [length, width] = DRAW.weaponPx;
  ctx.save();
  ctx.translate(weapon.x, weapon.y + DRAW.weaponOffsetY);
  ctx.rotate(DRAW.weaponAngle);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(-length / 2, -width / 2, length, width);
  ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
  ctx.fillRect(-length / 2, -width / 2, length, 1);
  ctx.restore();
}
