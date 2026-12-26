/** Live bodies of `arc_weaver` and `chrono_bulwark`, from the Voltaic Shrine region. */
import type { EnemyEntity } from '../../core/types';
import { shadeHex } from './enemyArticulatedGear';

const EDGE_DARK = 'rgba(5, 8, 14, 0.78)';

function drawEmissiveCore(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, hotCore = '#f8fafc'): void {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hotCore;
  ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, Math.PI * 2); ctx.fill();
}

function computeStride(e: EnemyEntity, clock: number, speedScale = 14): number {
  return Math.sin(clock * speedScale + e.id * 1.9) * Math.min(1, Math.hypot(e.vx, e.vy) / 160);
}

export function drawArcWeaver(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const hover = Math.sin(clock * 7 + e.id) * 2.6;

  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;
  ctx.save(); ctx.rotate(lookAng);
  for (const side of [-1, 1]) {
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e293b';
    ctx.fillRect(-r * 0.35, side * r * 0.56 - 3, r * 1.15, 6);
    ctx.strokeRect(-r * 0.35, side * r * 0.56 - 3, r * 1.15, 6);
    if (!isHitFlash) drawEmissiveCore(ctx, r * 0.82, side * r * 0.56, 3.6, '#38bdf8', '#f0f9ff');
  }
  ctx.restore();

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.04 + hover); ctx.lineTo(r * 0.78, -r * 0.2); ctx.lineTo(r * 0.58, r * 0.84);
  ctx.lineTo(0, r * 0.64); ctx.lineTo(-r * 0.58, r * 0.84); ctx.lineTo(-r * 0.78, -r * 0.2);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) drawEmissiveCore(ctx, Math.cos(lookAng) * 3, Math.sin(lookAng) * 2.4 + hover * 0.4, r * 0.3, '#67e8f9', '#ffffff');
}

export function drawChronoBulwark(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 34);
  const stride = computeStride(e, clock, 8);
  const orbitAng = clock * 2.4 + e.id;

  ctx.save(); ctx.rotate(e.angle);
  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.4;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#141a26';
  ctx.fillRect(-r * 0.58 + stride * 3.5, -r * 0.74, r * 0.66, r * 0.32);
  ctx.fillRect(-r * 0.58 - stride * 3.5, r * 0.42, r * 0.66, r * 0.32);

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.82, -r * 0.72); ctx.lineTo(r * 0.48, -r * 0.88); ctx.lineTo(r * 0.86, -r * 0.42);
  ctx.lineTo(r * 0.86, r * 0.42); ctx.lineTo(r * 0.48, r * 0.88); ctx.lineTo(-r * 0.82, r * 0.72);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.fillRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96); ctx.strokeRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96);

  if (!isHitFlash) {
    ctx.fillStyle = light; ctx.fillRect(-r * 0.4, -r * 0.4, r * 0.42, r * 0.8);
    drawEmissiveCore(ctx, 0, 0, r * 0.28, '#a855f7', '#f5d0fe');
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(orbitAng) * r * 0.42, Math.sin(orbitAng) * r * 0.42); ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.fillRect(r * 0.56, -r * 0.26, 3.2, r * 0.52);
  }
  ctx.restore();
}
