import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { MUZZLE_WARM_WHITE_HEX } from '../../data/visualPalette';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import type { PointerState } from '../../engine/InputManager';
import { INK } from './drawUtils';

function drawLightPool(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawDynamicLighting(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Tight hero focal light (keeps deep ink atmosphere intact)
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    drawLightPool(
      ctx,
      p.x,
      p.y,
      p.hyperReflexTimer > 0 ? 155 : 112,
      p.hyperReflexTimer > 0 ? '#e5dfd2' : palette.pillarHighlight,
      p.hyperReflexTimer > 0 ? 0.14 : 0.075,
    );
  }

  // 2. Active weapon muzzle flash floor bounce light
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / mf.maxLife);
    drawLightPool(ctx, mf.x, mf.y, mf.radius * 3.2, mf.color, 0.22 * ratio);
  }

  // 3. Exit portal threshold light when unlocked
  if (world.room.exitGate.unlocked) {
    const g = world.room.exitGate;
    drawLightPool(
      ctx,
      g.x + g.width * 0.5,
      g.y + g.height * 0.5,
      108 + Math.sin(pulseClock * 5) * 10,
      palette.accent,
      0.13,
    );
  }

  // 4. Functional landmark bounce light (matched to brutalist mineral palette)
  if (world.room.npc) {
    const flicker = 0.1 + Math.sin(pulseClock * 9.5) * 0.025;
    drawLightPool(
      ctx,
      world.room.npc.x,
      world.room.npc.y,
      102,
      world.room.npc.kind === 'blacksmith' ? '#c26c38' : '#2ea893',
      flicker,
    );
  }
  if (world.room.bonusAltar && !world.room.bonusAltar.used) {
    drawLightPool(ctx, world.room.bonusAltar.x, world.room.bonusAltar.y, 108, '#d92638', 0.12);
  }
  if (world.room.challengeObelisk && world.room.challengeObelisk.state !== 'completed') {
    drawLightPool(ctx, world.room.challengeObelisk.x, world.room.challengeObelisk.y, 112, '#d92638', 0.12);
  }

  // 5. Boss pressure floor pool
  const boss = world.getLivingBoss();
  if (boss) {
    const p3 = boss.bossPhase === 3;
    const p2 = boss.bossPhase === 2;
    drawLightPool(
      ctx,
      boss.x,
      boss.y,
      p3 ? 210 : p2 ? 170 : 135,
      p3 ? '#d92638' : palette.accent,
      p3 ? 0.22 + Math.sin(pulseClock * 15) * 0.05 : p2 ? 0.16 + Math.sin(pulseClock * 11) * 0.04 : 0.11,
    );
  }

  // 6. High-impact projectiles only (rocket/plasma/enemy heavy) — keeps screen sharp
  let projLightCount = 0;
  world.projectiles.forEachActive((proj) => {
    if (projLightCount >= 14) return;
    if (proj.kind !== 'rocket' && proj.kind !== 'plasma' && proj.owner !== 'enemy') return;
    projLightCount += 1;
    const rad = proj.kind === 'rocket' || proj.kind === 'plasma' ? 54 : 32;
    drawLightPool(ctx, proj.x, proj.y, rad, proj.color, proj.owner === 'enemy' ? 0.1 : 0.09);
  });

  ctx.restore();
}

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

/** Dry comic-ink screen edge vignette + crisp Y2K corner registration ticks. */
export function drawVignette(
  ctx: CanvasRenderingContext2D,
  world: World,
  theme: AestheticThemeConfig,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): void {
  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const outerR = Math.hypot(cx, cy);
  const vig = ctx.createRadialGradient(cx, cy, outerR * 0.48, cx, cy, outerR);
  vig.addColorStop(0, 'rgba(6, 6, 9, 0)');
  vig.addColorStop(0.78, 'rgba(6, 6, 9, 0.24)');
  vig.addColorStop(1, theme.vignetteTint);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  // Subtle low-HP crimson heartbeat rim or boss dry-crimson tension frame
  if (world.player.hp > 0 && world.player.hp <= 2) {
    const beat = 0.5 + 0.5 * Math.sin(pulseClock * 7.2);
    const lowVig = ctx.createRadialGradient(cx, cy, outerR * 0.44, cx, cy, outerR);
    lowVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    lowVig.addColorStop(1, `rgba(217, 38, 56, ${(0.2 + beat * 0.2).toFixed(3)})`);
    ctx.fillStyle = lowVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  } else if (world.getLivingBoss()) {
    const bossBeat = 0.5 + 0.5 * Math.sin(pulseClock * 4.2);
    const bossVig = ctx.createRadialGradient(cx, cy, outerR * 0.54, cx, cy, outerR);
    bossVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bossVig.addColorStop(1, `rgba(148, 22, 44, ${(0.16 + bossBeat * 0.12).toFixed(3)})`);
    ctx.fillStyle = bossVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  }

  // Subtle architectural frame border ticks at viewport corners
  ctx.save();
  ctx.strokeStyle = 'rgba(229, 223, 210, 0.16)';
  ctx.lineWidth = 1;
  const m = 10;
  const t = 14;
  ctx.beginPath();
  ctx.moveTo(m, m + t);
  ctx.lineTo(m, m);
  ctx.lineTo(m + t, m);
  ctx.moveTo(viewportWidth - m - t, m);
  ctx.lineTo(viewportWidth - m, m);
  ctx.lineTo(viewportWidth - m, m + t);
  ctx.moveTo(m, viewportHeight - m - t);
  ctx.lineTo(m, viewportHeight - m);
  ctx.lineTo(m + t, viewportHeight - m);
  ctx.moveTo(viewportWidth - m - t, viewportHeight - m);
  ctx.lineTo(viewportWidth - m, viewportHeight - m);
  ctx.lineTo(viewportWidth - m, viewportHeight - m - t);
  ctx.stroke();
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
