import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getBossConfig } from '../../data/bosses';
import { traceRegularPolygon } from './bossSilhouettesLayer';
import {
  drawDiegeticCircleEmissiveRim,
  drawDiegeticLineEmissiveSightline,
  drawDiegeticLineGroundHalo,
  isImpactLockFlashActive,
} from './diegeticTelegraphPrimitives';

/**
 * Draws sharp, diegetic sigil telegraphs (<150ms readability) for boss windups
 * and phase transition invulnerability domes using thin emissive strokes.
 */
export function drawBossTelegraphsAndSigils(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  drawX: number,
  drawY: number,
  pulseClock: number,
): void {
  const cfg = getBossConfig(e.bossArchetype);

  if (e.phaseTransitionTimer > 0) {
    const rr = e.radius + 26 + Math.sin(pulseClock * 18) * 3.5;
    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = cfg.sigilColor;
    ctx.lineWidth = 1.8;
    traceRegularPolygon(ctx, 8, rr, pulseClock * 2.2);
    ctx.fill();
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    traceRegularPolygon(ctx, 3, rr * 0.88, -pulseClock * 3.1);
    ctx.stroke();
    traceRegularPolygon(ctx, 3, rr * 0.88, -pulseClock * 3.1 + Math.PI);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (e.attackState !== 'windup') return;

  const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
  const kind = e.bossTelegraphKind ?? 'ring';
  const isHeavy = Boolean(e.isHeavyTelegraph);
  const lockFlash = isImpactLockFlashActive(e.attackTimer, false, progress);
  ctx.save();

  if (kind === 'blink' || kind === 'seismic') {
    const tx = e.blinkTargetX;
    const ty = e.blinkTargetY;
    const col = isHeavy ? '#f43f5e' : cfg.sigilColor;
    const rad = kind === 'seismic' ? 78 : e.radius + 14;
    drawDiegeticLineEmissiveSightline(ctx, drawX, drawY, tx, ty, 6, progress, col, '#fbbf24', isHeavy, lockFlash, true);
    drawDiegeticCircleEmissiveRim(ctx, tx, ty, rad, progress, col, isHeavy ? '#fbbf24' : cfg.accentColor, isHeavy, lockFlash, false);
  } else if (kind === 'charge' || kind === 'sniper') {
    const len = kind === 'sniper' ? 680 : 440;
    const ex = drawX + Math.cos(e.telegraphAngle) * len;
    const ey = drawY + Math.sin(e.telegraphAngle) * len;
    const col = isHeavy ? '#f43f5e' : kind === 'sniper' ? cfg.accentColor : '#ef4444';
    const width = kind === 'sniper' ? 12 : 28;
    drawDiegeticLineEmissiveSightline(ctx, drawX, drawY, ex, ey, width, progress, col, '#fbbf24', isHeavy, lockFlash, !isHeavy);
  } else {
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(drawX, drawY);
    const rad = e.radius + 22 + progress * 22;
    ctx.strokeStyle = lockFlash ? '#ffffff' : cfg.sigilColor;
    ctx.lineWidth = lockFlash ? 1.7 : 1.35;
    ctx.globalAlpha = lockFlash ? 0.92 : 0.55 + progress * 0.35;
    traceRegularPolygon(ctx, kind === 'triangle' ? 3 : 8, rad, pulseClock * 2.2);
    ctx.stroke();
    const spokes = kind === 'sigil_cross' ? 4 : kind === 'triangle' ? 3 : 8;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < spokes; i++) {
      const a = e.telegraphAngle + (i * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (e.radius + 8), Math.sin(a) * (e.radius + 8));
      ctx.lineTo(Math.cos(a) * (rad + 16), Math.sin(a) * (rad + 16));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Pass A (Ground Halo): Subtle boss beam corridor wash rendered BEFORE Y-sorted actors. */
export function drawBossBeamTelegraphsGround(
  ctx: CanvasRenderingContext2D,
  world: World,
  _pulseClock: number,
): void {
  if (world.bossBeams.length === 0) return;
  const count = world.bossBeams.length;
  for (let i = 0; i < count; i++) {
    const b = world.bossBeams[i];
    const progress = 1 - Math.max(0, b.timer / Math.max(0.01, b.maxTimer));
    const heavyBeam = Boolean(b.isHeavyTelegraph || b.damage >= 2);
    drawDiegeticLineGroundHalo(
      ctx,
      b.x1,
      b.y1,
      b.x2,
      b.y2,
      b.width,
      progress,
      heavyBeam ? '#e11d48' : b.color,
      heavyBeam,
      count,
    );
  }
}

/** Pass B (Emissive Sightline): Crisp boss beam targeting lasers & rails rendered AFTER dramaticLightingLayer. */
export function drawBossBeamTelegraphs(
  ctx: CanvasRenderingContext2D,
  world: World,
  _pulseClock: number,
): void {
  if (world.bossBeams.length === 0) return;
  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    const progress = 1 - Math.max(0, b.timer / Math.max(0.01, b.maxTimer));
    const heavyBeam = Boolean(b.isHeavyTelegraph || b.damage >= 2);
    const lockFlash = isImpactLockFlashActive(b.timer, false, progress);
    drawDiegeticLineEmissiveSightline(
      ctx,
      b.x1,
      b.y1,
      b.x2,
      b.y2,
      b.width,
      progress,
      heavyBeam ? '#f43f5e' : b.color,
      heavyBeam ? '#fbbf24' : '#ffffff',
      heavyBeam,
      lockFlash,
      progress < 0.72,
    );
  }
}
