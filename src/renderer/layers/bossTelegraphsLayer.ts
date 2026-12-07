import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getBossConfig } from '../../data/bosses';
import { traceRegularPolygon } from './bossSilhouettesLayer';

/**
 * Draws sharp, high-contrast sigil telegraphs (<150ms readability) for boss windups
 * and phase transition invulnerability domes.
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
    const rr = e.radius + 26 + Math.sin(pulseClock * 18) * 4;
    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.strokeStyle = cfg.sigilColor;
    ctx.lineWidth = 3.6;
    traceRegularPolygon(ctx, 8, rr, pulseClock * 2.2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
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
  ctx.save();

  if (kind === 'blink' || kind === 'seismic') {
    const tx = e.blinkTargetX;
    const ty = e.blinkTargetY;
    ctx.strokeStyle = isHeavy ? '#d92638' : cfg.sigilColor;
    ctx.lineWidth = isHeavy ? 3.8 : 2.8;
    ctx.globalAlpha = 0.55 + progress * 0.45;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(drawX, drawY);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    const rad = kind === 'seismic' ? 78 : e.radius + 14;
    ctx.translate(tx, ty);
    traceRegularPolygon(ctx, kind === 'seismic' ? 8 : 6, rad * (1.2 - progress * 0.2), pulseClock * 2.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.stroke();
  } else if (kind === 'charge' || kind === 'sniper') {
    const len = kind === 'sniper' ? 680 : 440;
    const ex = drawX + Math.cos(e.telegraphAngle) * len;
    const ey = drawY + Math.sin(e.telegraphAngle) * len;
    ctx.strokeStyle = isHeavy ? '#d92638' : kind === 'sniper' ? cfg.accentColor : '#ef4444';
    ctx.lineWidth = (isHeavy ? 4.8 : 3) + progress * 4.2;
    ctx.globalAlpha = 0.55 + progress * 0.45;
    ctx.setLineDash([12, 6]);
    ctx.beginPath();
    ctx.moveTo(drawX, drawY);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    if (isHeavy) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8 + progress * 2.0;
      ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else {
    // Geometric sigil floor circle + directional rune spikes
    ctx.translate(drawX, drawY);
    const rad = e.radius + 22 + progress * 24;
    ctx.strokeStyle = cfg.sigilColor;
    ctx.lineWidth = 2.4 + progress * 1.8;
    ctx.globalAlpha = 0.5 + progress * 0.48;
    traceRegularPolygon(ctx, kind === 'triangle' ? 3 : 8, rad, pulseClock * 2.2);
    ctx.stroke();
    const spokes = kind === 'sigil_cross' ? 4 : kind === 'triangle' ? 3 : 8;
    for (let i = 0; i < spokes; i++) {
      const a = e.telegraphAngle + (i * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (e.radius + 8), Math.sin(a) * (e.radius + 8));
      ctx.lineTo(Math.cos(a) * (rad + 20), Math.sin(a) * (rad + 20));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Renders active BossBeamTelegraph corridors across the arena floor. */
export function drawBossBeamTelegraphs(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  if (world.bossBeams.length === 0) return;
  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    const progress = 1 - Math.max(0, b.timer / Math.max(0.01, b.maxTimer));
    const flicker = 0.78 + 0.22 * Math.sin(pulseClock * 28 + b.id);

    ctx.save();
    ctx.lineCap = 'butt';
    // Outer danger band (crimson-gold double core for 2-HP heavy beams)
    const heavyBeam = Boolean(b.isHeavyTelegraph || b.damage >= 2);
    ctx.strokeStyle = heavyBeam ? '#d92638' : b.color;
    ctx.globalAlpha = (heavyBeam ? 0.24 : 0.15) + progress * 0.36 * flicker;
    ctx.lineWidth = heavyBeam ? b.width + 4 : b.width;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    // Inner lock-on vector core
    ctx.strokeStyle = heavyBeam ? '#fbbf24' : '#ffffff';
    ctx.globalAlpha = 0.45 + progress * 0.55;
    ctx.lineWidth = (heavyBeam ? 2.6 : 1.6) + progress * 4.5;
    ctx.setLineDash(progress > 0.75 ? [] : [10, 6]);
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}
