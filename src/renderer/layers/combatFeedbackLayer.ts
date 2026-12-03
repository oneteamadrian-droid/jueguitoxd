import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { INK, lerp } from './drawUtils';

/**
 * Draws a short directional streak behind a projectile along its negative velocity vector,
 * making trajectory and danger readable in < 100ms without per-frame allocations.
 */
function drawProjectileTrail(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  vx: number,
  vy: number,
  color: string,
  width: number,
  maxLength: number,
): void {
  const speed = Math.hypot(vx, vy);
  if (speed < 40) return;
  const len = Math.min(maxLength, speed * 0.036);
  const tx = px - (vx / speed) * len;
  const ty = py - (vy / speed) * len;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.44;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(px, py);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.58;
  ctx.lineWidth = Math.max(1.2, width * 0.42);
  ctx.beginPath();
  ctx.moveTo(lerp(tx, px, 0.42), lerp(ty, py, 0.42));
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.restore();
}

/**
 * High-contrast arcade projectiles: colored halo + blazing white core + short directional trail.
 */
export function drawProjectiles(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  world.projectiles.forEachActive((proj) => {
    const px = lerp(proj.prevX, proj.x, alpha);
    const py = lerp(proj.prevY, proj.y, alpha);

    ctx.save();
    if (proj.owner === 'enemy') {
      drawProjectileTrail(ctx, px, py, proj.vx, proj.vy, proj.color, proj.radius * 1.1, 24);

      // Soft colored danger halo
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(px, py, proj.radius + 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ultra high-contrast enemy bullet: dark ring + saturated body + blazing white core
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(px, py, proj.radius + 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.6, proj.radius * 0.54), 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'slash_wave') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.98, 0.98);
      ctx.stroke();
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.82, 0.82);
      ctx.stroke();
    } else if (proj.kind === 'rocket') {
      drawProjectileTrail(ctx, px, py, proj.vx, proj.vy, '#fb923c', 7.2, 34);
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);

      // Rocket thruster flame cone
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-7, -3.5);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-7, 3.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(-9, -6.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-9, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright nose core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'plasma') {
      drawProjectileTrail(ctx, px, py, proj.vx, proj.vy, '#c084fc', proj.radius * 1.15, 28);
      ctx.fillStyle = 'rgba(192, 132, 252, 0.42)';
      ctx.beginPath();
      ctx.arc(px, py, proj.radius + 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, proj.radius * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.8, proj.radius * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sharp elongated bolt / pellet with halo + bright white core + directional streak
      const activeColor = proj.relicTint ?? proj.color;
      drawProjectileTrail(
        ctx,
        px,
        py,
        proj.vx,
        proj.vy,
        activeColor,
        proj.radius * (proj.overcharged ? 1.35 : 0.95),
        proj.overcharged ? 36 : 26,
      );
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);

      if (proj.overcharged) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, proj.radius * 1.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.34;
        ctx.fillStyle = activeColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, proj.radius * 2.1, proj.radius * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = activeColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.fillRect(-proj.radius * 1.45, -proj.radius * 0.74, proj.radius * 2.9, proj.radius * 1.48);
      ctx.strokeRect(-proj.radius * 1.45, -proj.radius * 0.74, proj.radius * 2.9, proj.radius * 1.48);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-proj.radius * 0.75, -proj.radius * 0.36, proj.radius * 1.7, proj.radius * 0.72);
    }
    ctx.restore();
  });
}

export function drawParticles(ctx: CanvasRenderingContext2D, world: World): void {
  world.particles.forEachActive((pt) => {
    const ratio = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.fillStyle = pt.color;
    const sz = pt.size * (0.45 + ratio * 0.68);
    ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
    if (ratio > 0.62 && sz >= 3.2) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = (ratio - 0.62) * 1.8;
      const core = sz * 0.44;
      ctx.fillRect(pt.x - core * 0.5, pt.y - core * 0.5, core, core);
    }
    ctx.restore();
  });
}

/**
 * Floating damage and callout numbers with snappy opening "pop" punch on crits & heavy hits.
 */
export function drawFloatingTexts(ctx: CanvasRenderingContext2D, world: World): void {
  const popWindow = FEEL.particles.damagePopDurationRatio;
  ctx.save();
  ctx.textAlign = 'center';
  world.floatingTexts.forEachActive((ft) => {
    const ratio = Math.max(0, ft.life / ft.maxLife);
    const age = 1 - ratio;

    let popMult = 1;
    if (age < popWindow) {
      const t = age / Math.max(0.01, popWindow);
      const peakBoost = ft.scale >= 1.15 ? 0.42 : 0.22;
      // Snappy ease-out from oversized birth scale down to 1.0
      popMult = 1 + peakBoost * (1 - t) * (1 - t);
    }

    const fontSize = Math.max(11, Math.round(14 * ft.scale * popMult));
    ctx.globalAlpha = Math.min(1, ratio * 1.48);
    ctx.font = `900 ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
    ctx.strokeStyle = 'rgba(4, 6, 10, 0.98)';
    ctx.lineWidth = ft.scale >= 1.15 ? 4.8 : 4.2;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  });
  ctx.restore();
}
