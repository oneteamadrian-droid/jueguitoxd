/**
 * Diegetic Subtle Telegraph Primitives (Two-Pass Architecture):
 * - Pass A (BELOW drawYSortedWorld): restrained dark-crimson/amber ground halos (0.05..0.14 alpha),
 *   strictly capped <= 0.14 even under heavy overlap, ZERO `///` diagonal hatching, ZERO yellow borders.
 * - Pass B (ABOVE dramaticLightingLayer): razor-thin 1.2-1.6px emissive targeting lasers (#ff6b6b / #fff6b8),
 *   subtle corridor edge rails (alpha 0.22), 4-corner reticle ticks, inward-converging timing rings,
 *   and tight bloom-catching lock flash only in the final ~0.16s.
 */
import type { UnifiedTelegraphVisual } from '../../systems/telegraphSystem';

export const MAX_TELEGRAPH_GROUND_ALPHA = 0.14;
export const MIN_TELEGRAPH_GROUND_ALPHA = 0.05;

export function computeDiegeticGroundAlpha(
  progress: number,
  isHeavy = false,
  overlapCount = 1,
): number {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const base = isHeavy ? 0.08 + p * 0.06 : 0.05 + p * 0.06;
  const overlapScale = overlapCount > 1 ? 1 / Math.sqrt(Math.min(6, overlapCount)) : 1;
  const scaled = base * overlapScale;
  return Math.max(MIN_TELEGRAPH_GROUND_ALPHA * 0.85, Math.min(MAX_TELEGRAPH_GROUND_ALPHA, scaled));
}

function drawFourCornerTicks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
): void {
  const tickLen = Math.max(5, Math.min(11, r * 0.24));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const ox = x + Math.cos(a) * (r + 2);
    const oy = y + Math.sin(a) * (r + 2);
    const ix = x + Math.cos(a) * Math.max(4, r - tickLen);
    const iy = y + Math.sin(a) * Math.max(4, r - tickLen);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ix, iy);
    ctx.stroke();
  }
  ctx.restore();
}

/** Pass A: Restrained ground halo rendered strictly BELOW Y-sorted actors (alpha <= 0.14). */
export function drawDiegeticGroundZone(
  ctx: CanvasRenderingContext2D,
  t: UnifiedTelegraphVisual,
  overlapCount = 1,
): void {
  if (t.tier === 'T3') return;
  const progress = Math.max(0, Math.min(1, t.progress));
  const isHeavy = t.tier === 'T2';
  const fillAlpha = computeDiegeticGroundAlpha(progress, isHeavy, overlapCount);
  const tint = isHeavy ? '#dc2626' : '#f59e0b';

  ctx.save();
  ctx.fillStyle = tint;
  ctx.globalAlpha = fillAlpha;

  if (t.shape === 'circle' || t.shape === 'arc') {
    const start = t.shape === 'arc' ? t.angle - (t.coneHalfAngle ?? 1.05) : 0;
    const end = t.shape === 'arc' ? t.angle + (t.coneHalfAngle ?? 1.05) : Math.PI * 2;
    ctx.beginPath();
    if (t.shape === 'arc') ctx.moveTo(t.x, t.y);
    ctx.arc(t.x, t.y, t.radius, start, end);
    if (t.shape === 'arc') ctx.closePath();
    ctx.fill();
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    const bandW = t.width ?? (isHeavy ? 24 : 14);
    const len = Math.hypot(tx - t.x, ty - t.y);
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);
    ctx.fillRect(0, -bandW * 0.5, len, bandW);
  }
  ctx.restore();
}

/** Razor-thin 1.2-1.6px emissive laser sightline + optional corridor edge rails. */
export function drawDiegeticLaserSightline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  progress: number,
  isHeavy: boolean,
  lockFlash: boolean,
  corridorWidth = 0,
): void {
  const p = Math.max(0, Math.min(1, progress));
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 2) return;

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);

  // Subtle corridor edge rails (alpha 0.22) when attacking a lane
  if (corridorWidth > 4) {
    const hw = corridorWidth * 0.5;
    ctx.strokeStyle = isHeavy ? '#ff6b6b' : '#f59e0b';
    ctx.globalAlpha = lockFlash ? 0.42 : 0.22;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -hw);
    ctx.lineTo(len, -hw);
    ctx.moveTo(0, hw);
    ctx.lineTo(len, hw);
    ctx.stroke();
  }

  // Razor-thin emissive outer beam (1.6px) + blazing inner sightline core (1.2px)
  ctx.strokeStyle = lockFlash ? '#fff6b8' : '#ff6b6b';
  ctx.globalAlpha = lockFlash ? 0.96 : 0.58 + p * 0.36;
  ctx.lineWidth = isHeavy ? 1.6 : 1.3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();

  if (isHeavy || lockFlash) {
    ctx.strokeStyle = '#fff6b8';
    ctx.globalAlpha = lockFlash ? 0.98 : 0.45 + p * 0.45;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  }

  // Converging lock-on chevron sliding smoothly toward firing lock
  const cx = len * (0.18 + p * 0.78);
  ctx.strokeStyle = lockFlash ? '#ffffff' : '#fff6b8';
  ctx.globalAlpha = lockFlash ? 0.98 : 0.72;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 7, -5);
  ctx.lineTo(cx + 3, 0);
  ctx.lineTo(cx - 7, 5);
  ctx.stroke();
  ctx.restore();
}

/** Pass B: Crisp emissive sightlines, converging rings, and 4-corner reticle ticks ABOVE darkness mask. */
export function drawDiegeticEmissiveTelegraph(
  ctx: CanvasRenderingContext2D,
  t: UnifiedTelegraphVisual,
  pulseClock: number,
): void {
  const progress = Math.max(0, Math.min(1, t.progress));
  const lockFlash = Boolean(t.lockInActive) || progress >= 0.86;
  ctx.save();

  if (t.tier === 'T3') {
    const outerR = Math.max(10, t.radius * (1.18 - progress * 0.5));
    ctx.strokeStyle = '#38bdf8';
    ctx.globalAlpha = 0.75 + 0.2 * Math.sin(pulseClock * 18);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(t.x, t.y, outerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#e879f9';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(t.x, t.y, Math.max(8, t.radius * 0.58), -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();
    drawFourCornerTicks(ctx, t.x, t.y, outerR, '#e0f2fe', 0.82);
    ctx.restore();
    return;
  }

  const isHeavy = t.tier === 'T2';
  const primary = lockFlash ? '#fff6b8' : isHeavy ? '#ff6b6b' : '#fb923c';

  if (t.shape === 'circle' || t.shape === 'arc') {
    const start = t.shape === 'arc' ? t.angle - (t.coneHalfAngle ?? 1.05) : 0;
    const end = t.shape === 'arc' ? t.angle + (t.coneHalfAngle ?? 1.05) : Math.PI * 2;

    // Crisp outer boundary rim (1.3-1.6px)
    ctx.strokeStyle = primary;
    ctx.globalAlpha = lockFlash ? 0.96 : 0.62 + progress * 0.28;
    ctx.lineWidth = isHeavy ? 1.6 : 1.3;
    ctx.beginPath();
    if (t.shape === 'arc') ctx.moveTo(t.x, t.y);
    ctx.arc(t.x, t.y, t.radius, start, end);
    if (t.shape === 'arc') ctx.closePath();
    ctx.stroke();

    // Inward-converging timing ring: radius * (1 - progress)
    const convR = Math.max(6, t.radius * (1 - progress));
    ctx.strokeStyle = lockFlash ? '#ffffff' : '#fff6b8';
    ctx.globalAlpha = lockFlash ? 0.98 : 0.55 + progress * 0.35;
    ctx.lineWidth = lockFlash ? 1.6 : 1.2;
    ctx.beginPath();
    ctx.arc(t.x, t.y, convR, start, end);
    ctx.stroke();

    drawFourCornerTicks(ctx, t.x, t.y, t.radius, primary, lockFlash ? 0.96 : 0.72);
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    const corridorW = t.width ?? (isHeavy ? 22 : 0);
    drawDiegeticLaserSightline(ctx, t.x, t.y, tx, ty, progress, isHeavy, lockFlash, corridorW);
  }

  ctx.restore();
}
