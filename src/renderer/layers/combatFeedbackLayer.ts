import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { INK, lerp } from './drawUtils';
import { drawExoticProjectile } from './exoticProjectilesLayer';

/**
 * Draws a razor-sharp tapered vector streak behind a projectile along its negative velocity vector,
 * giving instant trajectory readability (<100ms) with zero soft blur halos.
 */
function drawSharpTrail(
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
  const inv = 1 / speed;
  const dx = vx * inv;
  const dy = vy * inv;
  const len = Math.min(maxLength, speed * 0.038);
  const tx = px - dx * len;
  const ty = py - dy * len;
  const nx = -dy * (width * 0.5);
  const ny = dx * (width * 0.5);

  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(px + nx, py + ny);
  ctx.lineTo(px - nx, py - ny);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f5f1e6';
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = Math.max(1.2, width * 0.28);
  ctx.beginPath();
  ctx.moveTo(lerp(tx, px, 0.46), lerp(ty, py, 0.46));
  ctx.lineTo(px, py);
  ctx.stroke();
  ctx.restore();
}

/**
 * Sharp comic-ink projectiles: bold #060609 outer silhouette + bone-white hot core + tapered blade trail.
 * Two-pass rendering guarantees enemy projectiles (especially heavy 2-HP threats) ALWAYS render
 * strictly on top of player projectiles and all synergy VFX.
 */
export function drawProjectiles(ctx: CanvasRenderingContext2D, world: World, alpha: number, clock = 0): void {
  const drawOne = (proj: Parameters<Parameters<World['projectiles']['forEachActive']>[0]>[0]): void => {
    const px = lerp(proj.prevX, proj.x, alpha);
    const py = lerp(proj.prevY, proj.y, alpha);

    ctx.save();
    if (proj.owner === 'enemy') {
      const isHeavy = Boolean(proj.isHeavyTelegraph || proj.damageAmount >= 2);
      const boltColor = isHeavy ? '#f43f5e' : proj.color;
      drawSharpTrail(ctx, px, py, proj.vx, proj.vy, boltColor, proj.radius * (isHeavy ? 1.25 : 1.0), isHeavy ? 26 : 20);

      const ang = Math.atan2(proj.vy, proj.vx);
      const r = proj.radius + (isHeavy ? 1.4 : 0.8);
      ctx.translate(px, py);
      ctx.rotate(ang);

      // Subtle dark contrast halo so bright cores stay crisp over player VFX (no thick cartoon INK ring)
      ctx.fillStyle = 'rgba(4, 6, 12, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, 0, r * 1.45, r * 0.98, 0, 0, Math.PI * 2);
      ctx.fill();

      // Focused glowing plasma/energy bolt sheath (elongated along velocity)
      ctx.fillStyle = boltColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.32, r * 0.64, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tight saturated mid-ring + hot white-hot emissive core (triggers selective bloom cleanly)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = isHeavy ? '#fb923c' : boltColor;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.ellipse(r * 0.16, 0, Math.max(2.2, r * 0.64), Math.max(1.5, r * 0.34), 0, 0, Math.PI * 2);
      ctx.fill();

      // Sleek thin golden reticle ring on heavy 2-HP telegraphed shots
      if (isHeavy) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.35;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    } else if (proj.kind === 'slash_wave') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 10.5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.98, 0.98);
      ctx.stroke();
      ctx.strokeStyle = '#d92638';
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.94, 0.94);
      ctx.stroke();
      ctx.strokeStyle = '#f5f1e6';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.82, 0.82);
      ctx.stroke();
    } else if (proj.kind === 'rocket') {
      drawSharpTrail(ctx, px, py, proj.vx, proj.vy, '#c26c38', 7.4, 34);
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);

      ctx.fillStyle = '#e5dfd2';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-7, -3.5);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-7, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d92638';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-9, -6.8);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-9, 6.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(1, -2, 6, 4);
    } else if (proj.kind === 'plasma') {
      drawSharpTrail(ctx, px, py, proj.vx, proj.vy, '#e5dfd2', proj.radius * 1.1, 28);
      const ang = Math.atan2(proj.vy, proj.vx);
      const r = proj.radius * 1.15;
      ctx.translate(px, py);
      ctx.rotate(ang);

      // Sharp faceted hex-diamond plasma spear (zero blurry neon ball)
      ctx.fillStyle = proj.relicTint ?? '#be1847';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(r * 0.35, -r * 0.9);
      ctx.lineTo(-r * 1.1, -r * 0.52);
      ctx.lineTo(-r * 1.35, 0);
      ctx.lineTo(-r * 1.1, r * 0.52);
      ctx.lineTo(r * 0.35, r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(-r * 0.55, -r * 0.28, r * 1.3, r * 0.56);
    } else if (proj.kind === 'stinger') {
      const activeColor = proj.relicTint ?? '#e879f9';
      drawSharpTrail(ctx, px, py, proj.vx, proj.vy, activeColor, proj.radius * 0.95, 30);
      const ang = Math.atan2(proj.vy, proj.vx);
      const r = proj.radius;
      ctx.translate(px, py);
      ctx.rotate(ang);

      // Barbed crystalline bone needle with crisp comic ink contour
      ctx.fillStyle = activeColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(r * 2.35, 0);
      ctx.lineTo(0, -r * 0.85);
      ctx.lineTo(r * 0.35, -r * 0.25);
      ctx.lineTo(-r * 1.45, 0);
      ctx.lineTo(r * 0.35, r * 0.25);
      ctx.lineTo(0, r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fdf4ff';
      ctx.fillRect(-r * 0.4, -1.2, r * 2.0, 2.4);
    } else if (drawExoticProjectile(ctx, proj, px, py, clock)) {
      // Exotic projectile rendered by exoticProjectilesLayer
    } else {
      // Player primary bolt: razor spearhead dart + dark ink outline + bright bone core
      const activeColor = proj.relicTint ?? proj.color;
      drawSharpTrail(
        ctx,
        px,
        py,
        proj.vx,
        proj.vy,
        activeColor,
        proj.radius * (proj.overcharged ? 1.3 : 0.95),
        proj.overcharged ? 36 : 26,
      );
      const ang = Math.atan2(proj.vy, proj.vx);
      const r = proj.radius;
      ctx.translate(px, py);
      ctx.rotate(ang);

      if (proj.overcharged) {
        // Crisp geometric diamond sigil ring for overcharged shots
        ctx.strokeStyle = '#c9973e';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(r * 2.15, 0);
        ctx.lineTo(0, -r * 1.55);
        ctx.lineTo(-r * 2.15, 0);
        ctx.lineTo(0, r * 1.55);
        ctx.closePath();
        ctx.stroke();
      }

      // Tight kinetic halo + tapered plasma bolt
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = activeColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = activeColor;
      ctx.beginPath();
      ctx.moveTo(r * 1.9, 0);
      ctx.lineTo(-r * 0.7, -r * 0.7);
      ctx.lineTo(-r * 1.5, 0);
      ctx.lineTo(-r * 0.7, r * 0.7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(r * 0.25, 0, r * 0.85, Math.max(1.8, r * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // Pass 1: player projectiles
  world.projectiles.forEachActive((proj) => {
    if (proj.owner === 'player') drawOne(proj);
  });
  // Pass 2: standard enemy projectiles
  world.projectiles.forEachActive((proj) => {
    if (proj.owner === 'enemy' && !proj.isHeavyTelegraph && proj.damageAmount < 2) drawOne(proj);
  });
  // Pass 3: heavy 2-HP telegraphed enemy projectiles strictly on top
  world.projectiles.forEachActive((proj) => {
    if (proj.owner === 'enemy' && (proj.isHeavyTelegraph || proj.damageAmount >= 2)) drawOne(proj);
  });
}

export function drawParticles(ctx: CanvasRenderingContext2D, world: World): void {
  world.particles.forEachActive((pt) => {
    const ratio = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = ratio;
    const sz = pt.size * (0.45 + ratio * 0.68);
    if (sz >= 3.4) {
      ctx.fillStyle = INK;
      ctx.fillRect(pt.x - sz * 0.5 - 1, pt.y - sz * 0.5 - 1, sz + 2, sz + 2);
    }
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
    if (ratio > 0.64 && sz >= 3.4) {
      ctx.fillStyle = '#f5f1e6';
      ctx.globalAlpha = (ratio - 0.64) * 1.8;
      const core = sz * 0.42;
      ctx.fillRect(pt.x - core * 0.5, pt.y - core * 0.5, core, core);
    }
    ctx.restore();
  });
}

/**
 * Floating damage and callout numbers with heavy #060609 comic stroke and snappy impact pop.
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
      popMult = 1 + peakBoost * (1 - t) * (1 - t);
    }

    const fontSize = Math.max(11, Math.round(14 * ft.scale * popMult));
    ctx.globalAlpha = Math.min(1, ratio * 1.48);
    ctx.font = `800 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.strokeStyle = INK;
    ctx.lineWidth = ft.scale >= 1.15 ? 5.2 : 4.4;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  });
  ctx.restore();
}
