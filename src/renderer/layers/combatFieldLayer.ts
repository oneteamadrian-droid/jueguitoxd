import type { HazardEntity, PickupEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { computePickupVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import {
  drawDiegeticCircleEmissiveRim,
  drawDiegeticCircleGroundHalo,
  isImpactLockFlashActive,
} from './diegeticTelegraphPrimitives';
import { PLAYER_SLASH_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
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

/** Pass A (Ground Halo): Ultra-subtle mortar floor tint rendered BEFORE Y-sorted actors. */
export function drawMortarTelegraphsGround(ctx: CanvasRenderingContext2D, world: World): void {
  const count = world.mortarTelegraphs.length;
  for (let i = 0; i < count; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    const heavyMortar = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    drawDiegeticCircleGroundHalo(
      ctx,
      m.x,
      m.y,
      m.radius,
      progress,
      heavyMortar ? '#e11d48' : m.color,
      heavyMortar,
      count,
    );
  }
}

/** Pass B (Emissive Rim): Crisp mortar perimeter + 4 reticle ticks + converging ring AFTER dramaticLightingLayer. */
export function drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
  const occultArena = world.room.biomeId === 'void' || world.room.isBossRoom;

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / Math.max(0.01, m.maxTimer));
    const heavyMortar = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    const lockFlash = isImpactLockFlashActive(m.timer, false, progress);
    const rimColor = heavyMortar ? '#f43f5e' : m.color;
    const accentColor = heavyMortar ? '#fbbf24' : '#e5dfd2';

    drawDiegeticCircleEmissiveRim(ctx, m.x, m.y, m.radius, progress, rimColor, accentColor, heavyMortar, lockFlash, false);

    if (occultArena) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 + progress * 0.28;
      drawRitualSigil(ctx, m.x, m.y, Math.max(8, m.radius * (1 - progress * 0.85)), progress * 1.4, accentColor, 1);
      ctx.restore();
    }
  }
}

const PROP_SHADE_EDGE = 'rgba(6, 8, 14, 0.55)';
const PROP_TOP_SPEC = 'rgba(226, 232, 240, 0.16)';

export function drawSingleHazard(
  ctx: CanvasRenderingContext2D,
  h: HazardEntity,
  pulseClock: number,
): void {
  if (h.detonated) return;
  ctx.save();
  ctx.translate(h.x, h.y);

  drawContactShadow(ctx, 0, h.radius * 0.78, h.radius * 1.12, h.radius * 0.46, 0.62);

  if (h.kind === 'crate') {
    // Grounded industrial steel/timber supply crate with tonal bevels & soft shadow
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#4a311e';
    ctx.fillRect(-16, -16, 32, 32);
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#644228';
    ctx.fillRect(-14, -14, 28, 22);
    ctx.fillStyle = 'rgba(5, 6, 10, 0.36)';
    ctx.fillRect(-16, 6, 32, 10);

    ctx.strokeStyle = h.hitFlashTimer > 0 ? '#ffffff' : 'rgba(138, 92, 52, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -12);
    ctx.lineTo(12, 12);
    ctx.moveTo(12, -12);
    ctx.lineTo(-12, 12);
    ctx.stroke();

    ctx.fillStyle = PROP_TOP_SPEC;
    ctx.fillRect(-15, -15, 30, 1.5);
    ctx.fillStyle = '#9c7d42';
    ctx.fillRect(-15, -15, 4, 4);
    ctx.fillRect(11, -15, 4, 4);
    ctx.fillRect(-15, 11, 4, 4);
    ctx.fillRect(11, 11, 4, 4);

    ctx.strokeStyle = PROP_SHADE_EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(-16, -16, 32, 32);
  } else if (h.kind === 'explosive') {
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#7a1924';
    ctx.fillRect(-14, -17, 28, 34);
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#962230';
    ctx.fillRect(-12, -15, 24, 18);
    ctx.fillStyle = 'rgba(5, 6, 10, 0.35)';
    ctx.fillRect(-14, 6, 28, 11);

    ctx.fillStyle = '#1b1e28';
    ctx.fillRect(-14, -9, 28, 3.5);
    ctx.fillRect(-14, 6, 28, 3.5);
    ctx.fillStyle = PROP_TOP_SPEC;
    ctx.fillRect(-13, -16, 26, 1.5);

    ctx.fillStyle = '#e5dfd2';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(5.5, 1);
    ctx.lineTo(0, 6.5);
    ctx.lineTo(-5.5, 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PROP_SHADE_EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(-14, -17, 28, 34);
  } else if (h.kind === 'cryo') {
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1b5a5c';
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(15, -5);
    ctx.lineTo(11, 16);
    ctx.lineTo(-11, 16);
    ctx.lineTo(-15, -5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(6.5, -2);
    ctx.lineTo(0, 7.5);
    ctx.lineTo(-6.5, -2);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = h.hitFlashTimer > 0 ? '#ffffff' : '#1d2218';
    ctx.fillRect(-15, -15, 30, 30);
    ctx.fillStyle = PROP_TOP_SPEC;
    ctx.fillRect(-14, -14, 28, 1.5);

    ctx.fillStyle = '#84a326';
    ctx.fillRect(-11, -11, 22, 12);
    ctx.strokeStyle = PROP_SHADE_EDGE;
    ctx.lineWidth = 1;
    ctx.strokeRect(-15, -15, 30, 30);

    const bubbleY = -14 - ((pulseClock * 16 + h.id * 5) % 8);
    ctx.fillStyle = '#d9f99d';
    ctx.fillRect(-4, bubbleY, 3.5, 3.5);
    ctx.fillRect(4, bubbleY + 3, 2.5, 2.5);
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
    ctx.fillStyle = s.hostile ? PLAYER_THREAT_HEX : PLAYER_SLASH_HEX;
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

    ctx.strokeStyle = s.hostile ? '#c9973e' : '#7dd3fc';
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
