import type { HazardEntity, PickupEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { computePickupVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import { computeDiegeticGroundAlpha } from './diegeticTelegraphPrimitives';
import { drawContactShadow, INK } from './drawUtils';
import { drawOrganicShockwaves, drawOrganicStatusZones } from './organicVfxLayer';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

export function drawStatusZones(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock = 0,
): void {
  drawOrganicStatusZones(ctx, world, pulseClock);
}

/** Pass A (BEFORE drawYSortedWorld): restrained mortar ground halos (<= 0.14 alpha). */
export function drawMortarTelegraphsUnderlay(ctx: CanvasRenderingContext2D, world: World): void {
  const count = world.mortarTelegraphs.length;
  for (let i = 0; i < count; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    const heavyMortar = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    ctx.save();
    ctx.fillStyle = heavyMortar ? '#dc2626' : m.color;
    ctx.globalAlpha = computeDiegeticGroundAlpha(progress, heavyMortar, count);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Pass B (AFTER dramaticLightingLayer): crisp converging mortar reticles (zero /// hatching or yellow borders). */
export function drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
  const occultArena = world.room.biomeId === 'void' || world.room.isBossRoom;

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    const heavyMortar = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    const lockFlash = m.timer <= 0.16;
    const primary = lockFlash ? '#fff6b8' : heavyMortar ? '#ff6b6b' : m.color;

    ctx.save();
    ctx.globalAlpha = lockFlash ? 0.96 : 0.68 + progress * 0.28;
    ctx.strokeStyle = primary;
    ctx.lineWidth = heavyMortar ? 1.6 : 1.3;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inward-converging timing ring (radius * (1 - progress))
    const innerR = Math.max(6, m.radius * (1 - progress));
    if (occultArena) {
      drawRitualSigil(ctx, m.x, m.y, innerR, progress * 1.4, '#fff6b8', 1);
    } else {
      ctx.strokeStyle = lockFlash ? '#ffffff' : '#fff6b8';
      ctx.lineWidth = lockFlash ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, innerR, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawCrosshairBrackets(ctx, m.x, m.y, Math.max(8, m.radius * 0.28), primary, 1.4);
    ctx.restore();
  }
}

export function drawSingleHazard(
  ctx: CanvasRenderingContext2D,
  h: HazardEntity,
  pulseClock: number,
): void {
  if (h.detonated) return;
  ctx.save();
  ctx.translate(h.x, h.y);

  drawContactShadow(ctx, 0, h.radius * 0.78, h.radius * 1.06, h.radius * 0.42, 0.72);

    const propEdge = 'rgba(5, 8, 14, 0.6)';
    if (h.kind === 'crate') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#262d3b';
      ctx.strokeStyle = propEdge;
      ctx.lineWidth = 1.1;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.strokeRect(-16, -16, 32, 32);
      // Top specular rim + metallic cross-brace
      ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
      ctx.fillRect(-15, -16, 30, 1.5);
      ctx.strokeStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#3b4559';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.lineTo(12, 12);
      ctx.moveTo(12, -12);
      ctx.lineTo(-12, 12);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-14, -14, 3.5, 3.5);
      ctx.fillRect(10.5, -14, 3.5, 3.5);
      ctx.fillRect(-14, 10.5, 3.5, 3.5);
      ctx.fillRect(10.5, 10.5, 3.5, 3.5);
    } else if (h.kind === 'explosive') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#6f1824';
      ctx.strokeStyle = propEdge;
      ctx.lineWidth = 1.1;
      ctx.fillRect(-14, -17, 28, 34);
      ctx.strokeRect(-14, -17, 28, 34);
      ctx.fillStyle = 'rgba(248, 113, 113, 0.42)';
      ctx.fillRect(-13, -17, 26, 1.5);
      ctx.fillStyle = '#141821';
      ctx.fillRect(-14, -9, 28, 3.5);
      ctx.fillRect(-14, 6, 28, 3.5);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(5.5, 1);
      ctx.lineTo(0, 7);
      ctx.lineTo(-5.5, 1);
      ctx.closePath();
      ctx.fill();
    } else if (h.kind === 'cryo') {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#164e63';
      ctx.strokeStyle = propEdge;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(15, -5);
      ctx.lineTo(11, 16);
      ctx.lineTo(-11, 16);
      ctx.lineTo(-15, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(6.5, -2);
      ctx.lineTo(0, 8);
      ctx.lineTo(-6.5, -2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1a2018';
      ctx.strokeStyle = propEdge;
      ctx.lineWidth = 1.1;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.strokeRect(-15, -15, 30, 30);
      ctx.fillStyle = 'rgba(190, 242, 100, 0.35)';
      ctx.fillRect(-14, -15, 28, 1.5);
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(-11, -11, 22, 12);
      const bubbleY = -14 - ((pulseClock * 16 + h.id * 5) % 8);
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(-4, bubbleY, 3.5, 3.5);
      ctx.fillRect(4, bubbleY + 3, 2.8, 2.8);
    }

    ctx.restore();
}

export function drawHazards(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  for (let i = 0; i < world.hazards.length; i++) {
    drawSingleHazard(ctx, world.hazards[i], pulseClock);
  }
}

export function drawSinglePickup(ctx: CanvasRenderingContext2D, p: PickupEntity): void {
  const z = computePickupVisualZ(p.bobPhase);

  ctx.save();
  ctx.translate(p.x, p.y);
  drawAnchoredShadow(ctx, 0, 10, 8.8, 3.8, z, 0.7);
  ctx.translate(0, -z + 4.5);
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

export function drawPickups(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.pickups.length; i++) {
    drawSinglePickup(ctx, world.pickups[i]);
  }
}

/** Element-aware organic shockwaves (poison vapor puffs, frost bursts, blast waves, Pulse [C]). */
export function drawShockwaves(ctx: CanvasRenderingContext2D, world: World): void {
  drawOrganicShockwaves(ctx, world);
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
