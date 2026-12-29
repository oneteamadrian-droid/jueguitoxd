import type { AestheticThemeConfig } from '../../core/config';
import type { World } from '../../core/World';
import { MUZZLE_WARM_WHITE_HEX } from '../../data/visualPalette';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import type { PointerState } from '../../engine/InputManager';
import { INK } from './drawUtils';

export function drawDashGhosts(ctx: CanvasRenderingContext2D, world: World): void {
  if (world.dashGhosts.length === 0) return;
  for (let i = 0; i < world.dashGhosts.length; i++) {
    const g = world.dashGhosts[i];
    const ratio = Math.max(0, g.life / g.maxLife);
    const rad = world.player.radius * (0.78 + ratio * 0.24);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.globalAlpha = ratio * 0.42;
    ctx.fillStyle = g.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    // Sharp angular dash silhouette diamond
    ctx.beginPath();
    ctx.moveTo(0, -rad);
    ctx.lineTo(rad * 0.85, 0);
    ctx.lineTo(0, rad);
    ctx.lineTo(-rad * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function drawMuzzleFlashes(ctx: CanvasRenderingContext2D, world: World): void {
  if (world.muzzleFlashes.length === 0) return;
  ctx.save();
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / mf.maxLife);
    const peakFrame = ratio > 0.58;
    const len = mf.radius * (0.76 + ratio * 0.72);
    const spread = mf.radius * 0.44 * ratio;

    // 1-frame warm-white room illumination flash around the muzzle
    if (peakFrame) {
      const impact = mf.weaponId ? getWeaponImpact(mf.weaponId) : null;
      const roomR = impact ? impact.flashLightRadius * 0.78 : mf.radius * 3.4;
      const g = ctx.createRadialGradient(mf.x, mf.y, 2, mf.x, mf.y, roomR);
      g.addColorStop(0, MUZZLE_WARM_WHITE_HEX);
      g.addColorStop(0.35, mf.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (impact ? impact.flashLightIntensity : 0.28) * ratio;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mf.x, mf.y, roomR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(mf.x, mf.y);
    ctx.rotate(mf.angle);
    ctx.globalAlpha = ratio * 0.96;

    // Sharp warm-white primary flash spike
    ctx.fillStyle = peakFrame ? MUZZLE_WARM_WHITE_HEX : mf.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(len * 1.22, 0);
    ctx.lineTo(0, -spread);
    ctx.lineTo(len * 0.26, 0);
    ctx.lineTo(0, spread);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = MUZZLE_WARM_WHITE_HEX;
    ctx.fillRect(0, -Math.max(1.8, spread * 0.42), len * 0.52, Math.max(3.6, spread * 0.84));
    ctx.restore();
  }
  ctx.restore();
}

export function drawAmbientMotes(
  ctx: CanvasRenderingContext2D,
  world: World,
  theme: AestheticThemeConfig,
): void {
  const biome = world.room.biomeId;
  ctx.save();
  for (let i = 0; i < world.ambientMotes.length; i++) {
    const m = world.ambientMotes[i];
    const pulse = 0.55 + 0.45 * Math.sin(m.phase);
    ctx.globalAlpha = m.alpha * pulse * 0.85;

    if (biome === 'lava') {
      // Basalt forge cinders & ash flakes
      ctx.fillStyle = i % 3 === 0 ? '#c9973e' : '#dc2626';
      ctx.fillRect(m.x, m.y, m.size * 1.2, m.size * 1.5);
    } else if (biome === 'ice') {
      // Cold bone-crypt dust & necrotic teal flecks
      ctx.fillStyle = i % 2 === 0 ? '#dad5c7' : '#2ea893';
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(Math.PI * 0.25 + m.phase * 0.2);
      ctx.fillRect(-m.size * 0.55, -m.size * 0.55, m.size * 1.1, m.size * 1.1);
      ctx.restore();
    } else if (biome === 'toxic') {
      // Sulfurous dust specks
      ctx.fillStyle = i % 2 === 0 ? '#b8cc2e' : '#b8943a';
      ctx.fillRect(m.x, m.y, m.size, m.size);
    } else if (biome === 'void') {
      // Dry carmine & pale bone obsidian shards (zero pastel neon)
      ctx.fillStyle = i % 2 === 0 ? '#be1847' : '#e0dbd0';
      ctx.fillRect(m.x, m.y, m.size * 1.35, m.size * 0.85);
    } else {
      // Industrial iron rust & concrete dust
      ctx.fillStyle = i % 3 === 0 ? '#c26c38' : theme.moteColor;
      ctx.fillRect(m.x, m.y, m.size * 1.4, m.size * 0.75);
    }
  }
  ctx.restore();
}

/**
 * Reticle: four ticks in the colour of the weapon, open as wide as it spreads, and a bone-white centre.
 */
export function drawReticle(
  ctx: CanvasRenderingContext2D,
  world: World,
  pointer: PointerState,
  _theme: AestheticThemeConfig,
): void {
  const x = pointer.screenX;
  const y = pointer.screenY;
  const player = world.getLocalPlayer();
  const impact = getWeaponImpact(player.activeWeapon);
  const color = impact.ammoColor;
  const braced = player.trackingActive || Math.hypot(player.vx, player.vy) < 40;
  const heatBloom = (player.triggerHeat ?? 0) * 4.5;
  const r = Math.max(8, impact.reticleRadius * (braced ? 0.84 : 1.0) + heatBloom);

  ctx.save();
  ctx.translate(x, y);

  // Fine cardinal rangefinder ticks
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-r - 5, 0);
  ctx.lineTo(-r + 1, 0);
  ctx.moveTo(r - 1, 0);
  ctx.lineTo(r + 5, 0);
  ctx.moveTo(0, -r - 5);
  ctx.lineTo(0, -r + 1);
  ctx.moveTo(0, r - 1);
  ctx.lineTo(0, r + 5);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Crisp bone-white center pip
  ctx.fillStyle = INK;
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.fillStyle = '#f5f1e6';
  ctx.fillRect(-1.25, -1.25, 2.5, 2.5);
  ctx.restore();
}
