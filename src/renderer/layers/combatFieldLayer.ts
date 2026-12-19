import type { BiomeId, HazardEntity, PickupEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getPalette } from '../../data/visualPalette';
import { computePickupVisualZ } from '../depth/depth25DMetrics';
import {
  drawArchitectPickup,
  drawArchitectTerminalChassis,
} from './architectPropsPrimitives';
import { INK } from './drawUtils';
import { drawOrganicShockwaves, drawOrganicStatusZones } from './organicVfxLayer';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';
import { getComicHatchPattern } from './surfaceCache';

export function drawStatusZones(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock = 0,
): void {
  drawOrganicStatusZones(ctx, world, pulseClock);
}

export function drawMortarTelegraphs(ctx: CanvasRenderingContext2D, world: World): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 7, 1.5);
  const occultArena = world.room.biomeId === 'void' || world.room.isBossRoom;

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    const progress = 1 - Math.max(0, m.timer / m.maxTimer);

    ctx.save();
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.fillStyle = m.color;
    ctx.globalAlpha = 0.1 + progress * 0.14;
    ctx.fill();

    if (hatch) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = hatch;
      ctx.fillRect(m.x - m.radius, m.y - m.radius, m.radius * 2, m.radius * 2);
      ctx.restore();
    }

    const heavyMortar = Boolean(m.isHeavyTelegraph || m.damage >= 2);
    ctx.globalAlpha = 0.94;
    ctx.strokeStyle = INK;
    ctx.lineWidth = heavyMortar ? 6.2 : 4.6;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = heavyMortar ? '#d92638' : m.color;
    ctx.lineWidth = heavyMortar ? 3.4 : 2.4;
    ctx.stroke();

    if (heavyMortar) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 0.76 + progress * 0.22;
    if (occultArena) {
      drawRitualSigil(ctx, m.x, m.y, Math.max(10, m.radius * progress), progress * 1.4, '#e5dfd2', 2);
    } else {
      // Crisp closing tactical mortar lock ring + crosshair axes
      const innerR = Math.max(8, m.radius * progress);
      ctx.strokeStyle = '#e5dfd2';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(m.x, m.y, innerR, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawCrosshairBrackets(ctx, m.x, m.y, Math.max(8, m.radius * 0.28), m.color, 1.8);
    ctx.restore();
  }
}

export function drawSingleHazard(
  ctx: CanvasRenderingContext2D,
  h: HazardEntity,
  pulseClock: number,
  biomeId: BiomeId = 'tech',
): void {
  if (h.detonated) return;
  const pal = getPalette(biomeId);
  const stripColor =
    h.kind === 'explosive'
      ? pal.danger
      : h.kind === 'cryo'
        ? '#bae6fd'
        : h.kind === 'crate'
          ? pal.pickup
          : '#d9f99d';

  drawArchitectTerminalChassis(ctx, h.x, h.y, biomeId, pulseClock, {
    active: true,
    width: h.kind === 'crate' ? 32 : 28,
    height: h.kind === 'explosive' ? 28 : 24,
    heightPx: 12,
    stripColor,
    hitFlash: h.hitFlashTimer > 0,
  });
}

export function drawHazards(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  for (let i = 0; i < world.hazards.length; i++) {
    drawSingleHazard(ctx, world.hazards[i], pulseClock, world.room.biomeId);
  }
}

export function drawSinglePickup(
  ctx: CanvasRenderingContext2D,
  p: PickupEntity,
  biomeId: BiomeId = 'tech',
  pulseClock = 0,
): void {
  drawArchitectPickup(ctx, p.x, p.y, p.kind, computePickupVisualZ(p.bobPhase), biomeId, pulseClock);
}

export function drawPickups(ctx: CanvasRenderingContext2D, world: World, pulseClock = 0): void {
  for (let i = 0; i < world.pickups.length; i++) {
    drawSinglePickup(ctx, world.pickups[i], world.room.biomeId, pulseClock);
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
