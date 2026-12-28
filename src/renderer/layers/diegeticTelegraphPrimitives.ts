/**
 * Danger marks: one shape per attack, in two passes.
 * - Pass A (floor, BEFORE the actors): the whole area in a faint wash, and the part that time has already eaten.
 *   When the fill reaches the edge, it hits. That is the only clock.
 * - Pass B (after the darkness): the outline of that same area, thin for a light hit and thick for a heavy one.
 *   It firms up in the last instant. No ticks, rails, chevrons or second colours.
 */

export const DIEGETIC_TELEGRAPH_LIMITS = {
  minGroundFillAlpha: 0.05,
  maxGroundFillAlpha: 0.14,
  impactLockWindowSec: 0.16,
} as const;

const OUTLINE_PX = { light: 1.2, heavy: 2.2, lockExtra: 0.8 } as const;
/** Below this width a corridor is a shot: it is drawn as a single line, not as a box. */
const THIN_LANE_PX = 12;

export type DangerShape =
  | { readonly kind: 'circle'; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: 'cone'; readonly x: number; readonly y: number; readonly radius: number; readonly angle: number; readonly halfAngle: number }
  | { readonly kind: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly width: number };

export function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

/** Floor wash alpha. Overlapping areas share it, so five shells on one spot do not paint the floor solid. */
export function computeDiegeticGroundFillAlpha(progress: number, heavy: boolean, overlapCount = 1): number {
  const raw = (heavy ? 0.08 : 0.06) + clamp01(progress) * 0.06;
  const shared = overlapCount > 1 ? raw / Math.sqrt(Math.min(6, overlapCount)) : raw;
  return Math.min(DIEGETIC_TELEGRAPH_LIMITS.maxGroundFillAlpha, Math.max(DIEGETIC_TELEGRAPH_LIMITS.minGroundFillAlpha, shared));
}

export function isImpactLockFlashActive(remainingSec?: number, lockInActive?: boolean, progress = 0): boolean {
  if (lockInActive) return true;
  if (typeof remainingSec === 'number') {
    return remainingSec >= 0 && remainingSec <= DIEGETIC_TELEGRAPH_LIMITS.impactLockWindowSec;
  }
  return progress >= 0.84;
}

/** Traces the area, or the part of it reached so far (`reach` from 0 to 1, growing from its origin). */
function traceDanger(ctx: CanvasRenderingContext2D, shape: DangerShape, reach = 1): void {
  ctx.beginPath();
  if (shape.kind === 'circle') {
    ctx.arc(shape.x, shape.y, Math.max(2, shape.radius * reach), 0, Math.PI * 2);
    return;
  }
  if (shape.kind === 'cone') {
    ctx.moveTo(shape.x, shape.y);
    ctx.arc(shape.x, shape.y, Math.max(2, shape.radius * reach), shape.angle - shape.halfAngle, shape.angle + shape.halfAngle);
    ctx.closePath();
    return;
  }
  const { x1, y1, width } = shape;
  const x2 = x1 + (shape.x2 - x1) * reach;
  const y2 = y1 + (shape.y2 - y1) * reach;
  const len = Math.max(1, Math.hypot(shape.x2 - x1, shape.y2 - y1));
  const nx = (-(shape.y2 - y1) / len) * width * 0.5;
  const ny = ((shape.x2 - x1) / len) * width * 0.5;
  ctx.moveTo(x1 + nx, y1 + ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.lineTo(x2 - nx, y2 - ny);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.closePath();
}

/** Pass A: the threatened floor, filling up as the hit approaches. */
export function drawDangerFloor(
  ctx: CanvasRenderingContext2D,
  shape: DangerShape,
  progress: number,
  color: string,
  heavy: boolean,
  overlapCount = 1,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = computeDiegeticGroundFillAlpha(progress, heavy, overlapCount);
  traceDanger(ctx, shape);
  ctx.fill();
  traceDanger(ctx, shape, clamp01(progress));
  ctx.fill();
  ctx.restore();
}

/** Pass B: the edge of that floor, readable in the dark. */
export function drawDangerOutline(
  ctx: CanvasRenderingContext2D,
  shape: DangerShape,
  progress: number,
  color: string,
  heavy: boolean,
  locked: boolean,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.lineWidth = (heavy ? OUTLINE_PX.heavy : OUTLINE_PX.light) + (locked ? OUTLINE_PX.lockExtra : 0);
  ctx.globalAlpha = locked ? 1 : 0.42 + clamp01(progress) * 0.4;
  if (shape.kind === 'line' && shape.width < THIN_LANE_PX) {
    ctx.beginPath();
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
  } else {
    traceDanger(ctx, shape);
  }
  ctx.stroke();
  ctx.restore();
}

/** A ring that closes on its centre: something to interrupt, or someone about to arrive. */
export function drawClosingRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  color: string,
  lineWidth: number,
): void {
  const p = clamp01(progress);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = 0.5 + p * 0.4;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(6, radius * (1.25 - p * 0.65)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
