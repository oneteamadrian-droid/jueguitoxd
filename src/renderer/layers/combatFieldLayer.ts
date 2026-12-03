import type { HazardEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { drawContactShadow, INK } from './drawUtils';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';
import { getComicHatchPattern } from './surfaceCache';

export function drawStatusZones(ctx: CanvasRenderingContext2D, world: World): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 8, 1.5);

  for (let i = 0; i < world.statusZones.length; i++) {
    const z = world.statusZones[i];
    const fade = Math.min(1, z.life / 1.2);
    const isCryo = z.kind === 'cryo';
    const isFire = z.kind === 'fire';
    const baseColor = isCryo ? '#2ea893' : isFire ? '#d93829' : '#9eb82e';
    const rimColor = isCryo ? '#d8e2dc' : isFire ? '#e5a44c' : '#cde05a';

    ctx.save();
    ctx.globalAlpha = (isFire ? 0.24 : 0.2) * fade;
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fill();

    // Cached diagonal comic ink hatching inside hazard zone
    if (hatch) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = 0.45 * fade;
      ctx.fillStyle = hatch;
      ctx.fillRect(z.x - z.radius, z.y - z.radius, z.radius * 2, z.radius * 2);
      ctx.restore();
    }

    // Functional inner status sigil
    ctx.globalAlpha = 0.56 * fade;
    drawRitualSigil(ctx, z.x, z.y, z.radius * 0.72, z.life * 0.4, rimColor, 1);

    // Ink-cased perimeter rim
    ctx.globalAlpha = 0.8 * fade;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 2;
    ctx.setLineDash(isFire ? [7, 4] : [9, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export function drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 7, 1.5);

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / m.maxTimer);

    ctx.save();
    // Comic hatched impact zone fill
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fillStyle = m.color;
    ctx.globalAlpha = 0.1 + progress * 0.14;
    ctx.fill();

    if (hatch) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = hatch;
      ctx.fillRect(m.x - m.radius, m.y - m.radius, m.radius * 2, m.radius * 2);
      ctx.restore();
    }

    // Heavy ink ring casing + bright warning perimeter
    ctx.globalAlpha = 0.94;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = m.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Functional closing ritual sigil + center Y2K lock brackets
    ctx.globalAlpha = 0.72 + progress * 0.25;
    drawRitualSigil(ctx, m.x, m.y, Math.max(10, m.radius * progress), progress * 1.4, '#e5dfd2', 2);
    drawCrosshairBrackets(ctx, m.x, m.y, Math.max(8, m.radius * 0.28), m.color, 1.8);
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

    drawContactShadow(ctx, 0, h.radius * 0.78, h.radius * 1.06, h.radius * 0.42, 0.72);

    if (h.kind === 'crate') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#6b3e1b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.strokeRect(-16, -16, 32, 32);

      ctx.strokeStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#9c5d28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-13, -13);
      ctx.lineTo(13, 13);
      ctx.moveTo(13, -13);
      ctx.lineTo(-13, 13);
      ctx.stroke();

      ctx.fillStyle = '#c9973e';
      ctx.fillRect(-15, -15, 5, 5);
      ctx.fillRect(10, -15, 5, 5);
      ctx.fillRect(-15, 10, 5, 5);
      ctx.fillRect(10, 10, 5, 5);
    } else if (h.kind === 'explosive') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#9e1b29';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.fillRect(-14, -17, 28, 34);
      ctx.strokeRect(-14, -17, 28, 34);

      ctx.fillStyle = INK;
      ctx.fillRect(-14, -9, 28, 4);
      ctx.fillRect(-14, 6, 28, 4);

      ctx.fillStyle = '#e5dfd2';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(6, 1);
      ctx.lineTo(0, 7);
      ctx.lineTo(-6, 1);
      ctx.closePath();
      ctx.fill();
    } else if (h.kind === 'cryo') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1f6c68';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(15, -5);
      ctx.lineTo(11, 16);
      ctx.lineTo(-11, 16);
      ctx.lineTo(-15, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e5dfd2';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(7, -2);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, -2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1f2319';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.strokeRect(-15, -15, 30, 30);

      ctx.fillStyle = '#9cb82e';
      ctx.fillRect(-11, -11, 22, 12);
      ctx.strokeRect(-11, -11, 22, 12);

      const bubbleY = -14 - ((pulseClock * 16 + h.id * 5) % 8);
      ctx.fillStyle = '#e5dfd2';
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
    drawContactShadow(ctx, 0, 10, 8.5 * shadowScale, 3.6 * shadowScale, 0.68);

    ctx.translate(0, bobY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;

    if (p.kind === 'vitality') {
      ctx.fillStyle = '#d92638';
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
      ctx.fillStyle = '#d4dde6';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 1);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#d4a23a';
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

/** Crisp ink-cased expanding shockwaves & Pulse [C] functional sigil rings. */
export function drawShockwaves(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / sw.maxLife);
    ctx.save();

    // Heavy comic ink outer casing
    ctx.strokeStyle = INK;
    ctx.globalAlpha = ratio * 0.85;
    ctx.lineWidth = 6.5 * ratio + 2.4;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Bright razor core ring
    ctx.strokeStyle = sw.color;
    ctx.globalAlpha = ratio * 0.95;
    ctx.lineWidth = 3.5 * ratio + 1.4;
    ctx.stroke();

    // Functional expanding geometric sigil on major shockwaves / Pulse [C]
    if (sw.radius >= 38) {
      ctx.globalAlpha = ratio * 0.62;
      drawRitualSigil(ctx, sw.x, sw.y, sw.radius * 0.92, (1 - ratio) * 1.1, sw.color, sw.radius >= 110 ? 2 : 1);
    }
    ctx.restore();
  }
}

function drawTrackingBeamFor(ctx: CanvasRenderingContext2D, p: PlayerEntity): void {
  if (!p.trackingActive || p.hp <= 0) return;

  const locked = p.trackingLockedEnemyId !== null;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = INK;
  ctx.lineWidth = locked ? 7 : 4.5;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.trackingBeamEndX, p.trackingBeamEndY);
  ctx.stroke();

  ctx.strokeStyle = locked ? '#b8cc2e' : '#e5dfd2';
  ctx.lineWidth = locked ? 3.2 : 1.8;
  ctx.stroke();
  if (locked) {
    drawCrosshairBrackets(ctx, p.trackingBeamEndX, p.trackingBeamEndY, 16, '#b8cc2e', 1.8);
  }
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

    // Comic ink slash backing crescent
    ctx.globalAlpha = ratio * 0.58;
    ctx.fillStyle = '#060609';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius + 3, start, end);
    ctx.arc(0, 0, s.radius * 0.44, end, start, true);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = ratio * 0.46;
    ctx.fillStyle = '#d92638';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, start, end);
    ctx.arc(0, 0, s.radius * 0.46, end, start, true);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = Math.min(1, ratio * 1.35);
    ctx.strokeStyle = '#f5f1e6';
    ctx.lineWidth = 5 * ratio + 2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 0, s.radius * 0.94, start + 0.05, end - 0.05);
    ctx.stroke();

    ctx.strokeStyle = '#c9973e';
    ctx.lineWidth = 2.4 * ratio + 1;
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
    ctx.strokeStyle = INK;
    ctx.globalAlpha = ratio * 0.85;
    ctx.lineWidth = b.width * 2.1 * ratio + 3;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();

    ctx.strokeStyle = b.color;
    ctx.globalAlpha = ratio * 0.85;
    ctx.lineWidth = b.width * 1.45 * ratio;
    ctx.stroke();

    ctx.strokeStyle = '#f5f1e6';
    ctx.globalAlpha = ratio;
    ctx.lineWidth = Math.max(1.5, b.width * 0.65 * ratio);
    ctx.stroke();
    ctx.restore();
  }
}
