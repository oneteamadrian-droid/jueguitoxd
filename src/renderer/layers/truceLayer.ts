/**
 * Gestures of the truce (`systems/truceSystem.ts`): simple arms over a body that is already painted, so there are no
 * new figures nor atlas cells, the weapon Ithe leaves on the floor and the thin line of a shot. Plain primitives, the same in the three renderers.
 */
import type { EnemyEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { REYES_DRAW } from '../../data/reyes';
import { TRUCE_DRAW as DRAW } from '../../data/truce';
import { FIGURE_HEX } from '../../data/visualPalette';
import { isLevantado } from '../../systems/corpseRising';
import { getTruceDroppedWeapon, isTruceHeld } from '../../systems/truceState';
import { INK, lerp } from './drawUtils';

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

/** Arms of a held soldier, or of the Levantado that squeezes one, at the origin of the body. `clock` is the time the embrace has lasted. */
export function drawTruceGesture(ctx: CanvasRenderingContext2D, e: EnemyEntity, topPx: number, footPx: number, clock: number): void {
  const held = isTruceHeld(e) ? e.truceHold : undefined;
  const grab = held ? undefined : e.truceGrab;
  if (!grab && held?.gesture !== 'neck' && held?.gesture !== 'embrace') return;
  const h = topPx + footPx;
  const side = (grab?.x ?? held?.faceX ?? e.x) < e.x ? -1 : 1;
  const at = ([x, y]: Point): Point => [side * x * h, footPx - y * h];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (held?.gesture === 'neck') {
    drawArm(ctx, [at(DRAW.shoulder), at(DRAW.neckElbow), at(DRAW.neckHand)]);
  } else {
    // Only the dead man keeps squeezing.
    const closing = grab ? 1 : isLevantado(e) ? (clock - DRAW.embraceCloseFromSec) / (DRAW.embraceCloseToSec - DRAW.embraceCloseFromSec) : 0;
    const reach = DRAW.embraceReachPx + (DRAW.embraceClosedPx - DRAW.embraceReachPx) * Math.max(0, Math.min(1, closing));
    const [shoulderX, shoulderY] = DRAW.shoulder;
    DRAW.embraceHandHeights.forEach((height, i) => {
      drawArm(ctx, [at([i === 0 ? -shoulderX : shoulderX, shoulderY]), [side * reach, footPx - height * h]]);
    });
  }
  ctx.restore();
}

/** Thin line of a shot already given, from the muzzle to the chest. */
export function drawShotLine(ctx: CanvasRenderingContext2D, from: Vec2, to: Vec2, color: string): void {
  const muzzle = Math.min(1, REYES_DRAW.muzzlePx / (Math.hypot(to.x - from.x, to.y - from.y) || 1));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = REYES_DRAW.tracerPx;
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(lerp(from.x, to.x, muzzle), lerp(from.y, to.y, muzzle) - REYES_DRAW.chestY);
  ctx.lineTo(to.x, to.y - REYES_DRAW.chestY);
  ctx.stroke();
  ctx.restore();
}

/** Lowest foot of whoever has just fired, or null when nobody has. */
export function truceShotsFootY(world: World): number | null {
  let footY: number | null = null;
  for (const e of world.enemies) if (e.truceHold?.shot) footY = Math.max(footY ?? e.y, e.y);
  return footY;
}

export function drawTruceShots(ctx: CanvasRenderingContext2D, world: World): void {
  for (const e of world.enemies) {
    const shot = e.truceHold?.shot;
    if (shot) drawShotLine(ctx, e, { x: shot.toX, y: shot.toY }, FIGURE_HEX.noiseBone);
  }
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
