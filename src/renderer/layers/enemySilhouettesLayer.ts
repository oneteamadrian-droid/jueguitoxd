import type { EnemyEntity } from '../../core/types';
import { INK } from './drawUtils';

/**
 * Aggressive, angular, adult/mature enemy silhouettes (Hades / Gungeon / Cyber-Occult fusion)
 * with bold figure-ground ink borders and full-silhouette crisp white hit-flash.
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
  ctx.lineWidth = e.isBoss ? 3.8 : 2.9;

  if (e.archetype === 'boss') {
    if (e.bossPhase === 2) {
      ctx.save();
      ctx.strokeStyle = isHitFlash ? '#ffffff' : 'rgba(244, 63, 94, 0.78)';
      ctx.lineWidth = 4;
      const rr = r + 12 + Math.sin(pulseClock * 16) * 3;
      ctx.beginPath();
      for (let s = 0; s < 8; s++) {
        const a = (s * Math.PI) / 4 + pulseClock * 1.8;
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Massive swept steel horns
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#334155';
    ctx.beginPath();
    ctx.moveTo(-r * 0.65, -r * 0.3);
    ctx.lineTo(-r * 1.32, -r * 1.02);
    ctx.lineTo(-r * 0.28, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.65, -r * 0.3);
    ctx.lineTo(r * 1.32, -r * 1.02);
    ctx.lineTo(r * 0.28, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faceted Octagonal Warlord Chassis
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    for (let s = 0; s < 8; s++) {
      const a = (s * Math.PI) / 4 + Math.PI / 8;
      const rad = s % 2 === 0 ? r * 1.06 : r * 0.94;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iron Crown Spikes
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-20, -r * 0.82);
    ctx.lineTo(-16, -r - 16);
    ctx.lineTo(-5, -r * 0.92);
    ctx.lineTo(0, -r - 22);
    ctx.lineTo(5, -r * 0.92);
    ctx.lineTo(16, -r - 16);
    ctx.lineTo(20, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      // Slit visor + glowing predator eyes
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.moveTo(-24 + ex * 0.4, -10 + ey * 0.4);
      ctx.lineTo(24 + ex * 0.4, -10 + ey * 0.4);
      ctx.lineTo(18 + ex * 0.4, 4 + ey * 0.4);
      ctx.lineTo(-18 + ex * 0.4, 4 + ey * 0.4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = e.bossPhase === 2 ? '#fde047' : '#f43f5e';
      ctx.fillRect(-16 + ex, -5 + ey, 11, 5);
      ctx.fillRect(5 + ex, -5 + ey, 11, 5);
    }
    return;
  }

  if (e.archetype === 'sniper') {
    // Diamond Optical Sniper Construct
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.12);
    ctx.lineTo(r * 1.05, 0);
    ctx.lineTo(0, r * 1.12);
    ctx.lineTo(-r * 1.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = '#09090d';
      ctx.fillRect(-r * 0.52, -5, r * 1.04, 10);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4 + ex * 1.2, -3 + ey * 0.5, 8, 6);
    }
    return;
  }

  if (e.archetype === 'zigzag') {
    // Razor-Blade Interceptor Chevron
    ctx.save();
    ctx.rotate(e.angle);
    ctx.beginPath();
    ctx.moveTo(r * 1.25, 0);
    ctx.lineTo(-r * 0.9, -r * 0.95);
    ctx.lineTo(-r * 0.35, 0);
    ctx.lineTo(-r * 0.9, r * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, -2.5, r * 0.65, 5);
    }
    ctx.restore();
    return;
  }

  if (e.archetype === 'swarmer') {
    // Razor-Winged Stalker
    const flap = Math.sin(pulseClock * 22 + e.id) * 6;
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#312e81';
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, 0);
    ctx.lineTo(-r * 1.65, -8 + flap);
    ctx.lineTo(-r * 0.9, 9 + flap * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.4, 0);
    ctx.lineTo(r * 1.65, -8 + flap);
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
    // Heavy Chamfered Juggernaut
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
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = '#09090d';
      ctx.fillRect(-r * 0.68, -5, r * 1.36, 8);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-9 + ex * 0.7, -2.5, 6, 3.5);
      ctx.fillRect(3 + ex * 0.7, -2.5, 6, 3.5);
    }
    return;
  } else if (e.archetype === 'blinker') {
    // Sharp Hooded Wraith-Assassin
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.25);
    ctx.lineTo(r * 0.95, 0);
    ctx.lineTo(r * 0.65, r * 0.95);
    ctx.lineTo(0, r * 0.6);
    ctx.lineTo(-r * 0.65, r * 0.95);
    ctx.lineTo(-r * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.lineTo(r * 0.48, 2);
      ctx.lineTo(-r * 0.48, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(-6 + ex * 0.7, -4 + ey * 0.5, 4, 3);
      ctx.fillRect(2 + ex * 0.7, -4 + ey * 0.5, 4, 3);
    }
    return;
  } else if (e.archetype === 'mortar') {
    // Hexagonal Heavy Artillery Turret-Beast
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
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#fde047';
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
    ctx.stroke();
  }

  if (!isHitFlash) {
    // Glowing sharp slit eyes (serious, never cutesy)
    const eyeSep = Math.max(4.5, r * 0.34);
    ctx.fillStyle = '#09090d';
    ctx.fillRect(-eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillRect(eyeSep - 3 + ex, -4 + ey, 6, 4.5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);
    ctx.fillRect(eyeSep - 1.5 + ex, -2.5 + ey, 3.5, 2.2);
  }

  if (e.isElite) {
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#fbbf24';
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
