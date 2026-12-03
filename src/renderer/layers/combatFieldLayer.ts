import type { HazardEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { drawContactShadow, INK } from './drawUtils';

export function drawStatusZones(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.statusZones.length; i++) {
    const z = world.statusZones[i];
    const fade = Math.min(1, z.life / 1.2);
    const isCryo = z.kind === 'cryo';
    const isFire = z.kind === 'fire';
    ctx.save();
    ctx.globalAlpha = (isFire ? 0.3 : 0.24) * fade;
    ctx.fillStyle = isCryo ? '#38bdf8' : isFire ? '#f97316' : '#84cc16';
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fill();
    if (isFire) {
      ctx.globalAlpha = 0.22 * fade;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.68 * fade;
    ctx.strokeStyle = isCryo ? '#bae6fd' : isFire ? '#fdba74' : '#bef264';
    ctx.lineWidth = isFire ? 2.4 : 2;
    ctx.setLineDash(isFire ? [6, 5] : [8, 6]);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / m.maxTimer);
    ctx.save();
    ctx.strokeStyle = m.color;
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair inside telegraph
    ctx.beginPath();
    ctx.moveTo(m.x - 10, m.y);
    ctx.lineTo(m.x + 10, m.y);
    ctx.moveTo(m.x, m.y - 10);
    ctx.lineTo(m.x, m.y + 10);
    ctx.stroke();

    ctx.fillStyle = m.color;
    ctx.globalAlpha = 0.16 + progress * 0.3;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * progress, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawHazards(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  for (let i = 0; i < world.hazards.length; i++) {
    const h: HazardEntity = world.hazards[i];
    if (h.detonated) continue;
    ctx.save();
    ctx.translate(h.x, h.y);

    drawContactShadow(ctx, 0, h.radius * 0.78, h.radius * 1.05, h.radius * 0.42, 0.58);

    if (h.kind === 'crate') {
      // Destructible Tactical Supply Crate (gives Gold + Mana/Health)
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.strokeRect(-16, -16, 32, 32);

      // Diagonal cross braces
      ctx.strokeStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#b45309';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-13, -13);
      ctx.lineTo(13, 13);
      ctx.moveTo(13, -13);
      ctx.lineTo(-13, 13);
      ctx.stroke();

      // Corner steel rivets
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-15, -15, 5, 5);
      ctx.fillRect(10, -15, 5, 5);
      ctx.fillRect(-15, 10, 5, 5);
      ctx.fillRect(10, 10, 5, 5);
    } else if (h.kind === 'explosive') {
      // Heavy Explosive Fuel Drum
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#b91c1c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(-14, -17, 28, 34);
      ctx.strokeRect(-14, -17, 28, 34);

      ctx.fillStyle = '#18181b';
      ctx.fillRect(-14, -9, 28, 4);
      ctx.fillRect(-14, 6, 28, 4);

      // Amber hazard diamond
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(6, 1);
      ctx.lineTo(0, 7);
      ctx.lineTo(-6, 1);
      ctx.closePath();
      ctx.fill();
    } else if (h.kind === 'cryo') {
      // Sharp Cryo Canister
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#0284c7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(15, -5);
      ctx.lineTo(11, 16);
      ctx.lineTo(-11, 16);
      ctx.lineTo(-15, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(7, -2);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, -2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Corrosive Bio-Vat
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.strokeRect(-15, -15, 30, 30);

      ctx.fillStyle = '#84cc16';
      ctx.fillRect(-11, -11, 22, 12);
      ctx.strokeRect(-11, -11, 22, 12);

      const bubbleY = -14 - ((pulseClock * 16 + h.id * 5) % 8);
      ctx.fillStyle = '#d9f99d';
      ctx.fillRect(-4, bubbleY, 4, 4);
      ctx.fillRect(4, bubbleY + 3, 3, 3);
    }

    ctx.restore();
  }
}

export function drawPickups(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.pickups.length; i++) {
    const p = world.pickups[i];
    const bobY = Math.sin(p.bobPhase) * 3.5;

    ctx.save();
    ctx.translate(p.x, p.y);

    const shadowScale = 1 - Math.max(0, -bobY) * 0.04;
    drawContactShadow(ctx, 0, 10, 8.5 * shadowScale, 3.6 * shadowScale, 0.54);

    ctx.translate(0, bobY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;

    if (p.kind === 'vitality') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-9, -2);
      ctx.lineTo(-5, -8);
      ctx.lineTo(0, -4);
      ctx.lineTo(5, -8);
      ctx.lineTo(9, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'mana') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 1);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Sharp Gold Coin / Ingot
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawShockwaves(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / sw.maxLife);
    ctx.save();
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = ratio * 0.9;
    ctx.lineWidth = 4.5 * ratio + 1.5;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTrackingBeamFor(ctx: CanvasRenderingContext2D, p: PlayerEntity): void {
  if (!p.trackingActive || p.hp <= 0) return;

  const locked = p.trackingLockedEnemyId !== null;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = locked ? 'rgba(52, 211, 153, 0.34)' : 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = locked ? 10 : 6;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
  ctx.stroke();

  ctx.strokeStyle = locked ? '#34d399' : '#7dd3fc';
  ctx.lineWidth = locked ? 3.2 : 1.8;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
  ctx.stroke();
  ctx.restore();
}

export function drawTrackingBeam(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.players.length; i++) {
    drawTrackingBeamFor(ctx, world.players[i]);
  }
}

export function drawSlashes(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.slashes.length; i++) {
    const s = world.slashes[i];
    const ratio = Math.max(0, s.life / s.maxLife);
    const half = s.arc * 0.5;
    const start = s.angle - half;
    const end = s.angle + half;

    ctx.save();
    ctx.translate(s.x, s.y);

    ctx.globalAlpha = ratio * 0.34;
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, start, end);
    ctx.arc(0, 0, s.radius * 0.44, end, start, true);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = Math.min(1, ratio * 1.3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5 * ratio + 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.94, start + 0.05, end - 0.05);
    ctx.stroke();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.6 * ratio + 1;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.78, start + 0.12, end - 0.12);
    ctx.stroke();

    ctx.restore();
  }
}

export function drawBeamFlashes(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.beamFlashes.length; i++) {
    const b = world.beamFlashes[i];
    const ratio = Math.max(0, b.life / b.maxLife);
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = b.color;
    ctx.globalAlpha = ratio * 0.45;
    ctx.lineWidth = b.width * 2.4 * ratio;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = ratio;
    ctx.lineWidth = b.width * 0.8 * ratio;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.restore();
  }
}
