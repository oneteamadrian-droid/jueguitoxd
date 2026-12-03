import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import type { PointerState } from '../../engine/InputManager';
import { INK, lerp } from './drawUtils';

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
  g.addColorStop(0.55, color);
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

  // 1. Player tactical lantern / visor aura
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    const tint = p.slot === world.localSlot ? world.appearance.visorColor : p.appearance.visorColor;
    drawLightPool(ctx, p.x, p.y, p.hyperReflexTimer > 0 ? 185 : 138, tint, p.hyperReflexTimer > 0 ? 0.2 : 0.11);
  }

  // 2. Active weapon muzzle flash floor bounce light
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / mf.maxLife);
    drawLightPool(ctx, mf.x, mf.y, mf.radius * 3.8, mf.color, 0.28 * ratio);
  }

  // 3. Exit portal glow when unlocked
  if (world.room.exitGate.unlocked) {
    const g = world.room.exitGate;
    drawLightPool(
      ctx,
      g.x + g.width * 0.5,
      g.y + g.height * 0.5,
      130 + Math.sin(pulseClock * 5) * 14,
      palette.accent,
      0.18,
    );
  }

  // 4. NPC Forge / Healer lantern & Sanctuary landmarks
  if (world.room.npc) {
    const flicker = 0.14 + Math.sin(pulseClock * 9.5) * 0.03;
    drawLightPool(
      ctx,
      world.room.npc.x,
      world.room.npc.y,
      125,
      world.room.npc.kind === 'blacksmith' ? '#fb923c' : '#34d399',
      flicker,
    );
  }
  if (world.room.bonusAltar && !world.room.bonusAltar.used) {
    drawLightPool(ctx, world.room.bonusAltar.x, world.room.bonusAltar.y, 130, '#c084fc', 0.16);
  }
  if (world.room.gashapon && !world.room.gashapon.exploded) {
    drawLightPool(ctx, world.room.gashapon.x, world.room.gashapon.y, 115, '#38bdf8', 0.14);
  }
  if (world.room.challengeObelisk && world.room.challengeObelisk.state !== 'completed') {
    drawLightPool(ctx, world.room.challengeObelisk.x, world.room.challengeObelisk.y, 135, '#f43f5e', 0.16);
  }

  // 5. Boss intimidating ground aura
  const boss = world.getLivingBoss();
  if (boss) {
    drawLightPool(
      ctx,
      boss.x,
      boss.y,
      boss.bossPhase === 2 ? 210 : 155,
      boss.bossPhase === 2 ? '#ef4444' : '#a855f7',
      boss.bossPhase === 2 ? 0.22 + Math.sin(pulseClock * 11) * 0.05 : 0.15,
    );
  }

  // 6. Bright projectiles casting dynamic light onto the floor (capped for mobile 60fps)
  let projLightCount = 0;
  world.projectiles.forEachActive((proj) => {
    if (projLightCount >= 18) return;
    projLightCount += 1;
    const rad = proj.kind === 'rocket' || proj.kind === 'plasma' ? 68 : 42;
    drawLightPool(ctx, proj.x, proj.y, rad, proj.color, proj.owner === 'enemy' ? 0.14 : 0.12);
  });

  ctx.restore();
}

export function drawDashGhosts(ctx: CanvasRenderingContext2D, world: World): void {
  if (world.dashGhosts.length === 0) return;
  for (let i = 0; i < world.dashGhosts.length; i++) {
    const g = world.dashGhosts[i];
    const ratio = Math.max(0, g.life / g.maxLife);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.globalAlpha = ratio * 0.36;
    ctx.fillStyle = g.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, world.player.radius * (0.75 + ratio * 0.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

export function drawMuzzleFlashes(ctx: CanvasRenderingContext2D, world: World): void {
  if (world.muzzleFlashes.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < world.muzzleFlashes.length; i++) {
    const mf = world.muzzleFlashes[i];
    const ratio = Math.max(0, mf.life / mf.maxLife);
    const len = mf.radius * (0.7 + ratio * 0.65);
    const spread = mf.radius * 0.42 * ratio;

    ctx.save();
    ctx.translate(mf.x, mf.y);
    ctx.rotate(mf.angle);
    ctx.globalAlpha = ratio * 0.92;

    // Directional 3-spike geometric flash
    ctx.fillStyle = mf.color;
    ctx.beginPath();
    ctx.moveTo(len * 1.15, 0);
    ctx.lineTo(0, -spread);
    ctx.lineTo(len * 0.3, 0);
    ctx.lineTo(0, spread);
    ctx.closePath();
    ctx.fill();

    // Hot white inner core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(len * 0.14, 0, Math.max(2.5, spread * 0.55), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
  ctx.restore();
}

export function drawProjectiles(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  world.projectiles.forEachActive((proj) => {
    const px = lerp(proj.prevX, proj.x, alpha);
    const py = lerp(proj.prevY, proj.y, alpha);

    ctx.save();
    if (proj.owner === 'enemy') {
      // Ultra high-contrast enemy bullet: dark ring + bright neon core + pure white center
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, proj.radius + 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2.2, proj.radius * 0.48), 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'slash_wave') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-6, 0, 16, -0.8, 0.8);
      ctx.stroke();
    } else if (proj.kind === 'rocket') {
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = '#f43f5e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-9, -6.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-9, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (proj.kind === 'plasma') {
      ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
      ctx.beginPath();
      ctx.arc(px, py, proj.radius + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, proj.radius * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Sharp elongated bolt / pellet
      const ang = Math.atan2(proj.vy, proj.vx);
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-proj.radius * 1.4, -proj.radius * 0.72, proj.radius * 2.8, proj.radius * 1.44);
      ctx.strokeRect(-proj.radius * 1.4, -proj.radius * 0.72, proj.radius * 2.8, proj.radius * 1.44);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-proj.radius * 0.6, -proj.radius * 0.32, proj.radius * 1.4, proj.radius * 0.64);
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
    const sz = pt.size * (0.45 + ratio * 0.65);
    ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
    ctx.restore();
  });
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
    ctx.globalAlpha = m.alpha * pulse;

    if (biome === 'lava') {
      // Glowing volcanic embers drifting upward
      ctx.fillStyle = i % 3 === 0 ? '#fde047' : '#f97316';
      ctx.fillRect(m.x, m.y, m.size * 1.25, m.size * 1.6);
    } else if (biome === 'ice') {
      // Crystalline snow/frost diamonds
      ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(Math.PI * 0.25 + m.phase * 0.25);
      ctx.fillRect(-m.size * 0.65, -m.size * 0.65, m.size * 1.3, m.size * 1.3);
      ctx.restore();
    } else if (biome === 'toxic') {
      // Floating toxic spores with halo ring
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * 0.85, 0, Math.PI * 2);
      ctx.fill();
    } else if (biome === 'void') {
      // Purple/indigo arcane wisps
      ctx.fillStyle = i % 2 === 0 ? '#c084fc' : '#60a5fa';
      ctx.fillRect(m.x, m.y, m.size * 1.4, m.size * 0.9);
    } else {
      // Tech cyber micro-sparks
      ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : theme.moteColor;
      ctx.fillRect(m.x, m.y, m.size * 1.5, m.size * 0.75);
    }
  }
  ctx.restore();
}

export function drawFloatingTexts(ctx: CanvasRenderingContext2D, world: World): void {
  ctx.save();
  ctx.textAlign = 'center';
  world.floatingTexts.forEachActive((ft) => {
    const ratio = Math.max(0, ft.life / ft.maxLife);
    ctx.globalAlpha = Math.min(1, ratio * 1.45);
    ctx.font = `900 ${Math.round(14 * ft.scale)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.strokeStyle = 'rgba(6, 6, 10, 0.96)';
    ctx.lineWidth = 4.2;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  });
  ctx.restore();
}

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
  const vig = ctx.createRadialGradient(cx, cy, outerR * 0.5, cx, cy, outerR);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, theme.vignetteTint);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewportWidth, viewportHeight);

  // Subtle dramatic low-HP heartbeat rim pulse
  if (world.player.hp > 0 && world.player.hp <= 2) {
    const beat = 0.5 + 0.5 * Math.sin(pulseClock * 7.2);
    const lowVig = ctx.createRadialGradient(cx, cy, outerR * 0.45, cx, cy, outerR);
    lowVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    lowVig.addColorStop(1, `rgba(225, 29, 72, ${(0.18 + beat * 0.18).toFixed(3)})`);
    ctx.fillStyle = lowVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  } else if (world.getLivingBoss()) {
    const bossBeat = 0.5 + 0.5 * Math.sin(pulseClock * 4.2);
    const bossVig = ctx.createRadialGradient(cx, cy, outerR * 0.56, cx, cy, outerR);
    bossVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bossVig.addColorStop(1, `rgba(139, 92, 246, ${(0.14 + bossBeat * 0.1).toFixed(3)})`);
    ctx.fillStyle = bossVig;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);
  }
}

export function drawReticle(
  ctx: CanvasRenderingContext2D,
  world: World,
  pointer: PointerState,
  theme: AestheticThemeConfig,
): void {
  const x = pointer.screenX;
  const y = pointer.screenY;
  const w = world.player.activeWeapon;
  const color =
    w === 'sniper'
      ? '#fbbf24'
      : w === 'rocket'
        ? '#f43f5e'
        : w === 'shotgun'
          ? '#fb923c'
          : w === 'plasma'
            ? '#c084fc'
            : theme.accentOverride;

  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  const r = w === 'shotgun' ? 14 : w === 'sniper' ? 9 : 11;

  ctx.beginPath();
  ctx.moveTo(-r - 5, 0);
  ctx.lineTo(-r + 3, 0);
  ctx.moveTo(r - 3, 0);
  ctx.lineTo(r + 5, 0);
  ctx.moveTo(0, -r - 5);
  ctx.lineTo(0, -r + 3);
  ctx.moveTo(0, r - 3);
  ctx.lineTo(0, r + 5);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.restore();
}
