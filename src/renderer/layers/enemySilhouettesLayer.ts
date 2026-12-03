import type { EnemyEntity } from '../../core/types';
import { drawBossSilhouette } from './bossSilhouettesLayer';
import { INK } from './drawUtils';

/**
 * Heavy-ink comic A enemy silhouettes (Darkest Dungeon / Hades / Hyper Light Drifter fusion)
 * with thick #060609 ink borders, flat ink bevel shadows, and crisp white hit-flash.
 */
export function drawAggressiveEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
): void {
  const r = e.radius;
  const lookAng = Math.atan2(toPlayerY, toPlayerX);
  const ex = Math.cos(lookAng) * Math.min(4.2, r * 0.18);
  const ey = Math.sin(lookAng) * Math.min(3.4, r * 0.15);

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = e.isBoss ? 4.0 : 3.2;

  if (e.archetype === 'boss') {
    drawBossSilhouette(ctx, e, fill, toPlayerX, toPlayerY, pulseClock, isHitFlash);
    return;
  }

  if (e.archetype === 'sniper') {
    // Diamond Optical Sniper Construct
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.14);
    ctx.lineTo(r * 1.06, 0);
    ctx.lineTo(0, r * 1.14);
    ctx.lineTo(-r * 1.06, 0);
    ctx.closePath();
    ctx.fill();
    if (!isHitFlash) {
      ctx.fillStyle = 'rgba(6, 6, 9, 0.32)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 1.06, 0);
      ctx.lineTo(0, r * 1.14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.54, -5, r * 1.08, 10);
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(-4 + ex * 1.2, -3 + ey * 0.5, 8, 6);
    }
    return;
  }

  if (e.archetype === 'zigzag') {
    // Razor-Blade Interceptor Chevron
    ctx.save();
    ctx.rotate(e.angle);
    ctx.beginPath();
    ctx.moveTo(r * 1.28, 0);
    ctx.lineTo(-r * 0.92, -r * 0.96);
    ctx.lineTo(-r * 0.35, 0);
    ctx.lineTo(-r * 0.92, r * 0.96);
    ctx.closePath();
    ctx.fill();
    if (!isHitFlash) {
      ctx.fillStyle = 'rgba(6, 6, 9, 0.35)';
      ctx.beginPath();
      ctx.moveTo(r * 1.28, 0);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.92, r * 0.96);
      ctx.closePath();
      ctx.fill();
    }
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(0, -2.5, r * 0.65, 5);
    }
    ctx.restore();
    return;
  }

  if (e.archetype === 'swarmer') {
    // Razor-Winged Iron Stalker
    const flap = Math.sin(pulseClock * 22 + e.id) * 6;
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#252730';
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, 0);
    ctx.lineTo(-r * 1.68, -8 + flap);
    ctx.lineTo(-r * 0.9, 9 + flap * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(r * 1.68, -8 + flap);
    ctx.lineTo(r * 0.9, 9 + flap * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (e.archetype === 'bulwark') {
    // Heavy Chamfered Concrete Juggernaut
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r);
    ctx.lineTo(r * 0.72, -r);
    ctx.lineTo(r * 1.08, -r * 0.4);
    ctx.lineTo(r * 1.08, r * 0.65);
    ctx.lineTo(r * 0.65, r);
    ctx.lineTo(-r * 0.65, r);
    ctx.lineTo(-r * 1.08, r * 0.65);
    ctx.lineTo(-r * 1.08, -r * 0.4);
    ctx.closePath();
    ctx.fill();
    if (!isHitFlash) {
      ctx.fillStyle = 'rgba(6, 6, 9, 0.38)';
      ctx.fillRect(-r * 1.02, r * 0.25, r * 2.04, r * 0.72);
    }
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.68, -5, r * 1.36, 8);
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(-9 + ex * 0.7, -2.5, 6, 3.5);
      ctx.fillRect(3 + ex * 0.7, -2.5, 6, 3.5);
    }
    return;
  } else if (e.archetype === 'blinker') {
    // Sharp Hooded Occult Wraith-Assassin
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.26);
    ctx.lineTo(r * 0.96, 0);
    ctx.lineTo(r * 0.66, r * 0.96);
    ctx.lineTo(0, r * 0.6);
    ctx.lineTo(-r * 0.66, r * 0.96);
    ctx.lineTo(-r * 0.96, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.56);
      ctx.lineTo(r * 0.48, 2);
      ctx.lineTo(-r * 0.48, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d92638';
      ctx.fillRect(-6 + ex * 0.7, -4 + ey * 0.5, 4, 3);
      ctx.fillRect(2 + ex * 0.7, -4 + ey * 0.5, 4, 3);
    }
    return;
  } else if (e.archetype === 'mortar') {
    // Hexagonal Heavy Artillery Construct
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      const px = Math.cos(a) * r * 1.08;
      const py = Math.sin(a) * r * 0.95;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#c9973e';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeRect(-6, -6, 12, 12);
  } else {
    // Feinter: Sharp Hex-Blade Sentinel
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.12);
    ctx.lineTo(r * 0.95, -r * 0.35);
    ctx.lineTo(r * 0.78, r * 0.88);
    ctx.lineTo(-r * 0.78, r * 0.88);
    ctx.lineTo(-r * 0.95, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    if (!isHitFlash) {
      ctx.fillStyle = 'rgba(6, 6, 9, 0.34)';
      ctx.fillRect(-r * 0.75, r * 0.25, r * 1.5, r * 0.6);
    }
    ctx.stroke();
  }

  if (!isHitFlash) {
    const eyeSep = Math.max(4.5, r * 0.34);
    ctx.fillStyle = INK;
    ctx.fillRect(-eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillRect(eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(-eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);
    ctx.fillRect(eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);
  }

  if (e.isElite) {
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#c9973e';
    ctx.beginPath();
    ctx.moveTo(-7, -r - 2);
    ctx.lineTo(-5, -r - 10);
    ctx.lineTo(0, -r - 5);
    ctx.lineTo(5, -r - 10);
    ctx.lineTo(7, -r - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}
