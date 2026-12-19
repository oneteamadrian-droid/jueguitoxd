/**
 * Diegetic Dark-Sci-Fi / Occult Telegraph Primitives:
 * Two-pass rendering contract:
 * - Pass A (Ground Halo, BEFORE Y-sorted actors): ultra-subtle danger floor wash (alpha <= 0.14)
 *   and faint converging floor ring (0.8px) so the hero and enemies always stand cleanly on top.
 * - Pass B (Emissive Sightline & Rim, AFTER dramaticLightingLayer): crisp thin (1.0-1.8px)
 *   additive targeting lasers, lock-on reticle rings, corridor rails, and a brief final 0.16s
 *   impact-lock flash that stays razor-clear even when 4+ telegraphs overlap.
 */

export const DIEGETIC_TELEGRAPH_LIMITS = {
  minGroundFillAlpha: 0.06,
  maxGroundFillAlpha: 0.14,
  impactLockWindowSec: 0.16,
  minEmissiveStrokePx: 1.0,
  maxEmissiveStrokePx: 1.8,
} as const;

export const MAX_TELEGRAPH_GROUND_ALPHA = DIEGETIC_TELEGRAPH_LIMITS.maxGroundFillAlpha;
export const MIN_TELEGRAPH_GROUND_ALPHA = 0.05;

export function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

/** Ground danger fill alpha stays strictly within [0.06, 0.14] even when 4+ AoEs overlap. */
export function computeDiegeticGroundFillAlpha(progress: number, heavy: boolean): number {
  const p = clamp01(progress);
  const raw = (heavy ? 0.08 : 0.06) + p * 0.06;
  return Math.min(DIEGETIC_TELEGRAPH_LIMITS.maxGroundFillAlpha, Math.max(DIEGETIC_TELEGRAPH_LIMITS.minGroundFillAlpha, raw));
}

/** Overlap-damped ground alpha variant capped <= MAX_TELEGRAPH_GROUND_ALPHA (0.14). */
export function computeDiegeticGroundAlpha(progress: number, isHeavy = false, overlapCount = 1): number {
  const p = clamp01(progress);
  const base = isHeavy ? 0.08 + p * 0.06 : 0.05 + p * 0.06;
  const overlapScale = overlapCount > 1 ? 1 / Math.sqrt(Math.min(6, overlapCount)) : 1;
  return Math.max(MIN_TELEGRAPH_GROUND_ALPHA * 0.85, Math.min(MAX_TELEGRAPH_GROUND_ALPHA, base * overlapScale));
}

export function isImpactLockFlashActive(remainingSec?: number, lockInActive?: boolean, progress = 0): boolean {
  if (lockInActive) return true;
  if (typeof remainingSec === 'number') {
    return remainingSec >= 0 && remainingSec <= DIEGETIC_TELEGRAPH_LIMITS.impactLockWindowSec;
  }
  return progress >= 0.84;
}

/** Pass A: Ultra-subtle radial floor tint + faint inner collapsing ring (below Y-sorted actors). */
export function drawDiegeticCircleGroundHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  color: string,
  heavy: boolean,
  overlapCount = 1,
): void {
  const p = clamp01(progress);
  const fillAlpha =
    overlapCount > 1 ? computeDiegeticGroundAlpha(p, heavy, overlapCount) : computeDiegeticGroundFillAlpha(p, heavy);
  const r = Math.max(4, radius);

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = fillAlpha;
  ctx.fill();

  const convR = Math.max(5, r * (1 - p * 0.88));
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.22 + p * 0.2;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(x, y, convR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Pass A: Soft radial cone floor wash (zero opaque wedge fill) + faint inner converging arc. */
export function drawDiegeticConeGroundHalo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  progress: number,
  color: string,
  heavy: boolean,
  overlapCount = 1,
): void {
  const p = clamp01(progress);
  const fillAlpha =
    (overlapCount > 1 ? computeDiegeticGroundAlpha(p, heavy, overlapCount) : computeDiegeticGroundFillAlpha(p, heavy)) * 0.92;
  const r = Math.max(6, radius);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, startAngle, endAngle);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = fillAlpha;
  ctx.fill();

  const convR = Math.max(6, r * (1 - p * 0.86));
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.22 + p * 0.18;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(x, y, convR, startAngle, endAngle);
  ctx.stroke();
  ctx.restore();
}

/** Pass A: Translucent corridor wash on the floor (zero diagonal hatching, zero thick border). */
export function drawDiegeticLineGroundHalo(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  progress: number,
  color: string,
  heavy: boolean,
  overlapCount = 1,
): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const p = clamp01(progress);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const bandW = Math.max(6, width);
  const fillAlpha =
    (overlapCount > 1 ? computeDiegeticGroundAlpha(p, heavy, overlapCount) : computeDiegeticGroundFillAlpha(p, heavy)) * 0.85;

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.globalAlpha = fillAlpha;
  ctx.fillRect(0, -bandW * 0.5, len, bandW);
  ctx.restore();
}

/** Pass B: Crisp emissive circle/mortar perimeter ring + 4 reticle ticks + converging timing ring. */
export function drawDiegeticCircleEmissiveRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  color: string,
  accentColor: string,
  heavy: boolean,
  lockFlash: boolean,
  dashed = false,
): void {
  const p = clamp01(progress);
  const r = Math.max(4, radius);
  const tickLen = Math.min(9, Math.max(4, r * 0.18));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  ctx.strokeStyle = lockFlash ? '#ffffff' : color;
  ctx.lineWidth = lockFlash ? 1.7 : heavy ? 1.45 : 1.25;
  ctx.globalAlpha = lockFlash ? 0.92 : 0.68 + p * 0.24;
  if (dashed) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = heavy ? 1.35 : 1.1;
  ctx.globalAlpha = lockFlash ? 0.94 : 0.58 + p * 0.3;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    ctx.moveTo(x + cos * (r - tickLen * 0.45), y + sin * (r - tickLen * 0.45));
    ctx.lineTo(x + cos * (r + tickLen * 0.55), y + sin * (r + tickLen * 0.55));
  }
  ctx.stroke();

  const convR = Math.max(5, r * (1 - p * 0.92));
  ctx.strokeStyle = lockFlash ? '#ffffff' : accentColor;
  ctx.lineWidth = lockFlash ? 1.5 : 1.05;
  ctx.globalAlpha = lockFlash ? 0.9 : 0.46 + p * 0.38;
  ctx.beginPath();
  ctx.arc(x, y, convR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/** Pass B: Crisp emissive cone/sweep arc perimeter + radial boundary rays + converging arc. */
export function drawDiegeticConeEmissiveRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  progress: number,
  color: string,
  accentColor: string,
  heavy: boolean,
  lockFlash: boolean,
  dashed = false,
): void {
  const p = clamp01(progress);
  const r = Math.max(6, radius);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  ctx.strokeStyle = lockFlash ? '#ffffff' : color;
  ctx.lineWidth = lockFlash ? 1.65 : heavy ? 1.4 : 1.2;
  ctx.globalAlpha = lockFlash ? 0.92 : 0.66 + p * 0.24;
  if (dashed) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(startAngle) * r, y + Math.sin(startAngle) * r);
  ctx.lineTo(x, y);
  ctx.lineTo(x + Math.cos(endAngle) * r, y + Math.sin(endAngle) * r);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, startAngle, endAngle);
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);

  const convR = Math.max(6, r * (1 - p * 0.9));
  ctx.strokeStyle = lockFlash ? '#ffffff' : accentColor;
  ctx.lineWidth = 1.05;
  ctx.globalAlpha = lockFlash ? 0.88 : 0.44 + p * 0.36;
  ctx.beginPath();
  ctx.arc(x, y, convR, startAngle, endAngle);
  ctx.stroke();

  ctx.restore();
}

/** Pass B: Thin tactical laser sightline + translucent corridor rails + tightening chevrons. */
export function drawDiegeticLineEmissiveSightline(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  progress: number,
  color: string,
  accentColor: string,
  heavy: boolean,
  lockFlash: boolean,
  dashedCenter = false,
): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const p = clamp01(progress);
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const halfW = Math.max(3, width * 0.5);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(x1, y1);
  ctx.rotate(ang);

  if (width >= 8) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.0;
    ctx.globalAlpha = lockFlash ? 0.48 : 0.18 + p * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, -halfW);
    ctx.moveTo(0, halfW);
    ctx.lineTo(len, halfW);
    ctx.stroke();
  }

  ctx.strokeStyle = lockFlash ? '#ffffff' : color;
  ctx.lineWidth = lockFlash ? 1.75 : heavy ? 1.35 : 1.2;
  ctx.globalAlpha = lockFlash ? 0.96 : 0.72 + p * 0.24;
  if (dashedCenter && !lockFlash) ctx.setLineDash([9, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  if (dashedCenter && !lockFlash) ctx.setLineDash([]);

  const chevSize = Math.min(7, Math.max(4, halfW * 0.55));
  const spacing = Math.max(18, 44 * (1 - p * 0.55));
  const leadX = Math.min(len - 6, len * (0.28 + p * 0.66));
  ctx.strokeStyle = lockFlash ? '#ffffff' : accentColor;
  ctx.lineWidth = heavy ? 1.25 : 1.05;
  ctx.globalAlpha = lockFlash ? 0.92 : 0.54 + p * 0.34;
  ctx.beginPath();
  for (let c = 0; c < 3; c++) {
    const cx = leadX - c * spacing;
    if (cx < 8 || cx > len - 4) continue;
    ctx.moveTo(cx - chevSize, -chevSize * 0.72);
    ctx.lineTo(cx + 2, 0);
    ctx.lineTo(cx - chevSize, chevSize * 0.72);
  }
  ctx.stroke();

  ctx.restore();
}

/** Convenience wrapper for thin enemy windup targeting sightlines. */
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
  drawDiegeticLineEmissiveSightline(
    ctx,
    x1,
    y1,
    x2,
    y2,
    corridorWidth,
    progress,
    isHeavy ? '#f43f5e' : '#ff6b6b',
    '#fff6b8',
    isHeavy,
    lockFlash,
    !isHeavy,
  );
}

/** Pass B: Crisp contracting T3 interruptible channel ring + pulse diamond pip (no thick INK). */
export function drawDiegeticT3ChannelEmissive(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  progress: number,
  primaryColor: string,
  secondaryColor: string,
  pulseClock: number,
): void {
  const p = clamp01(progress);
  const outerR = Math.max(8, radius * (1.24 - p * 0.54));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  ctx.strokeStyle = primaryColor;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.78 + p * 0.18;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = secondaryColor;
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(9, radius * 0.62), -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
  ctx.stroke();

  const pulse = 4.2 + Math.sin(pulseClock * 20) * 1.3;
  ctx.fillStyle = primaryColor;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  ctx.moveTo(x, y - radius - 13 - pulse);
  ctx.lineTo(x + pulse, y - radius - 13);
  ctx.lineTo(x, y - radius - 13 + pulse);
  ctx.lineTo(x - pulse, y - radius - 13);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}
