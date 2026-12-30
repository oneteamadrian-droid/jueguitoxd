import type { ShockwaveEffect, StatusZoneEntity } from '../../core/types';
import type { World } from '../../core/World';
import { SYNERGY_VFX_POLICY } from '../../data/synergyBalance';
import { PROP_GLOW_HEX } from '../../data/visualPalette';
import { INK } from './drawUtils';
import { drawRitualSigil } from './sigilArt';

const MAX_ZONE_ALPHA = SYNERGY_VFX_POLICY.maxContinuousAreaOpacity;

function isPoisonColor(hex: string): boolean {
  const c = hex.toLowerCase();
  return c === '#84cc16' || c === '#a3e635' || c === '#9eb82e' || c === '#b8cc2e' || c === '#65a30d';
}

function isCryoColor(hex: string): boolean {
  const c = hex.toLowerCase();
  return c === '#38bdf8' || c === '#7dd3fc' || c === '#2ea893' || c === '#67e8f9';
}

function isFireOrBlastColor(hex: string): boolean {
  const c = hex.toLowerCase();
  return c === '#f97316' || c === '#fb7185' || c === '#ef4444' || c === '#d92638' || c === '#ea580c';
}

function isPulseColor(hex: string): boolean {
  const c = hex.toLowerCase();
  return c === '#00f0ff' || c === '#22d3ee' || c === '#e5dfd2';
}

/**
 * Renders organic billowing poison gas clouds (multi-lobe drifting vapor puffs + rising bubbles),
 * faceted crystalline cryo frost sheets, and jagged flickering ember/flame patches.
 */
export function drawOrganicStatusZones(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  for (let i = 0; i < world.statusZones.length; i++) {
    const z: StatusZoneEntity = world.statusZones[i];
    const fade = Math.min(1, z.life / 1.15);
    if (z.kind === 'poison') {
      drawPoisonGasCloud(ctx, z, fade, pulseClock, i);
    } else if (z.kind === 'cryo') {
      drawCryoFrostSheet(ctx, z, fade, pulseClock, i);
    } else {
      drawFireEmberPatch(ctx, z, fade, pulseClock, i);
    }
  }
}

function drawPoisonGasCloud(
  ctx: CanvasRenderingContext2D,
  z: StatusZoneEntity,
  fade: number,
  clock: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(z.x, z.y);

  // Soft toxic vapor mist base (layered organic cloud lobes, never a rigid geometric circle)
  const lobeCount = 7;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let k = 0; k < lobeCount; k++) {
      const a = (k / lobeCount) * Math.PI * 2 + clock * (pass === 0 ? 0.24 : -0.18) + seed * 0.9;
      const dist = z.radius * (pass === 0 ? 0.42 : 0.28) + Math.sin(clock * 1.9 + k * 2.1 + seed) * 6;
      const lx = Math.cos(a) * dist;
      const ly = Math.sin(a) * dist;
      const lr = z.radius * (pass === 0 ? 0.56 : 0.44) + Math.cos(clock * 2.4 + k * 1.7) * 5;
      ctx.moveTo(lx + lr, ly);
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    }
    ctx.fillStyle = pass === 0 ? 'rgba(92, 132, 24, 0.28)' : 'rgba(163, 230, 53, 0.18)';
    ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, fade * MAX_ZONE_ALPHA);
    ctx.fill();
  }

  // Wispy outer drifting gas tendrils (broken organic contour instead of solid dashed circle)
  ctx.strokeStyle = 'rgba(190, 242, 100, 0.55)';
  ctx.lineWidth = 2;
  ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, 0.45 * fade);
  for (let k = 0; k < 5; k++) {
    const startA = (k / 5) * Math.PI * 2 + clock * 0.35 + seed;
    const rad = z.radius * (0.86 + 0.12 * Math.sin(clock * 2.2 + k * 1.6));
    ctx.beginPath();
    ctx.arc(0, 0, rad, startA, startA + 0.68);
    ctx.stroke();
  }

  // Rising toxic vapor bubbles drifting upward through the cloud
  for (let b = 0; b < 6; b++) {
    const phase = (clock * 0.65 + b * 0.19 + seed * 0.31) % 1;
    const ang = b * 1.17 + seed * 2.3;
    const rad = z.radius * (0.18 + ((b * 37) % 58) / 100);
    const bx = Math.cos(ang) * rad + Math.sin(clock * 3 + b) * 4;
    const by = Math.sin(ang) * rad - phase * 18;
    const br = (2.5 + (b % 3) * 1.6) * (1 - phase * 0.45);
    ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, (1 - phase) * 0.45 * fade);
    ctx.fillStyle = '#d9f99d';
    ctx.strokeStyle = '#365314';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawCryoFrostSheet(
  ctx: CanvasRenderingContext2D,
  z: StatusZoneEntity,
  fade: number,
  clock: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(z.x, z.y);

  // Irregular faceted frost crystal polygon
  const sides = 9;
  ctx.beginPath();
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2 + seed * 0.4;
    const jagged = s % 2 === 0 ? 1.03 : 0.84;
    const rx = Math.cos(a) * z.radius * jagged;
    const ry = Math.sin(a) * z.radius * jagged;
    if (s === 0) ctx.moveTo(rx, ry);
    else ctx.lineTo(rx, ry);
  }
  ctx.closePath();

  ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, 0.24 * fade);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();

  ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, 0.45 * fade);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Internal crystalline fracture veins & frost star glints
  ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, 0.38 * fade);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 1.4;
  for (let v = 0; v < 6; v++) {
    const a = (v * Math.PI) / 3 + seed * 0.25;
    const len = z.radius * (0.52 + (v % 2) * 0.22);
    const mx = Math.cos(a) * len * 0.55;
    const my = Math.sin(a) * len * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(a + 0.65) * 14, my + Math.sin(a + 0.65) * 14);
    ctx.moveTo(mx, my);
    ctx.lineTo(mx + Math.cos(a - 0.65) * 14, my + Math.sin(a - 0.65) * 14);
    ctx.stroke();
  }

  // Shimmering ice crystal flecks
  const glint = 0.45 + 0.55 * Math.sin(clock * 5.2 + seed);
  ctx.globalAlpha = Math.min(MAX_ZONE_ALPHA, glint * 0.45 * fade);
  ctx.fillStyle = '#f0f9ff';
  for (let g = 0; g < 4; g++) {
    const ga = g * 1.6 + seed;
    const gx = Math.cos(ga) * z.radius * 0.52;
    const gy = Math.sin(ga) * z.radius * 0.52;
    ctx.fillRect(gx - 2, gy - 2, 4, 4);
  }
  ctx.restore();
}

/** Burnt ground with tongues of fire on it, each with its own beat. */
function drawFireEmberPatch(
  ctx: CanvasRenderingContext2D,
  z: StatusZoneEntity,
  fade: number,
  clock: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.globalAlpha = MAX_ZONE_ALPHA * fade;
  ctx.fillStyle = INK;
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + z.id;
    const out = z.radius * (0.3 + (k % 3) * 0.14);
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * out, Math.sin(a) * out * 0.8, z.radius * 0.42, z.radius * 0.3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // From the back to the front, so the near ones cover the far ones.
  const count = Math.max(5, Math.min(13, Math.round(z.radius / 5)));
  for (let k = 0; k < count; k++) {
    const row = k / (count - 1);
    const y = z.radius * (row * 1.5 - 0.75);
    const half = Math.sqrt(Math.max(0, 1 - (y / z.radius) ** 2)) * z.radius * 0.8;
    const x = (((k * 0.618 + z.id * 0.37) % 1) * 2 - 1) * half;
    const beat = Math.sin(clock * (7 + (k % 3) * 1.7) + k * 2.1 + seed);
    const h = (12 + ((k * 7) % 10) + beat * 4) * (0.45 + 0.55 * fade);
    const lean = Math.sin(clock * 3.1 + k) * 3;
    ctx.globalAlpha = 0.88 * fade;
    for (const [color, w, tall] of [[PROP_GLOW_HEX.flame, 6.5, 1], [PROP_GLOW_HEX.flameCore, 3, 0.55]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w * 1.1, y - h * tall * 0.5, x + lean * tall, y - h * tall);
      ctx.quadraticCurveTo(x + w * 1.2, y - h * tall * 0.4, x + w, y);
      ctx.quadraticCurveTo(x, y + w * 0.6, x - w, y);
      ctx.fill();
    }
  }
  ctx.fillStyle = PROP_GLOW_HEX.flameCore;
  for (let k = 0; k < 4; k++) {
    const rise = (clock * 0.8 + k * 0.27 + z.id * 0.11) % 1;
    ctx.globalAlpha = (1 - rise) * 0.8 * fade;
    ctx.fillRect(Math.cos(k * 1.9 + z.id) * z.radius * 0.5 + Math.sin(clock * 4 + k) * 3, -8 - rise * 34, 1.8, 1.8);
  }
  ctx.restore();
}

/**
 * Element-aware organic shockwaves: dispersing poison gas cloud rings, crystalline cryo bursts,
 * jagged fire blast petals, crisp tactical Pulse [C] arcs, and occult sigils only for void/boss blasts.
 */
export function drawOrganicShockwaves(ctx: CanvasRenderingContext2D, world: World): void {
  const isOccultArena = world.room.biomeId === 'void' || world.room.isBossRoom;

  for (let i = 0; i < world.shockwaves.length; i++) {
    const sw: ShockwaveEffect = world.shockwaves[i];
    const ratio = Math.max(0, sw.life / Math.max(0.01, sw.maxLife));
    ctx.save();
    ctx.translate(sw.x, sw.y);

    if (isPoisonColor(sw.color)) {
      // Dispersing ring of organic toxic gas puffs instead of a geometric circle
      const puffs = 10;
      for (let p = 0; p < puffs; p++) {
        const a = (p / puffs) * Math.PI * 2 + (1 - ratio) * 0.7;
        const px = Math.cos(a) * sw.radius * (0.9 + (p % 2) * 0.14);
        const py = Math.sin(a) * sw.radius * (0.9 + (p % 2) * 0.14);
        const pr = (8 + (p % 3) * 4) * (0.65 + ratio * 0.6);
        ctx.globalAlpha = ratio * 0.42;
        ctx.fillStyle = p % 2 === 0 ? '#84cc16' : '#bef264';
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isCryoColor(sw.color)) {
      // Expanding crystalline frost starburst polygon
      const spikes = 12;
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2 * ratio + 1.6;
      ctx.beginPath();
      for (let s = 0; s < spikes; s++) {
        const a = (s / spikes) * Math.PI * 2;
        const rad = sw.radius * (s % 2 === 0 ? 1.06 : 0.88);
        if (s === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.2 * ratio + 1;
      ctx.stroke();
    } else if (isFireOrBlastColor(sw.color)) {
      // Jagged pressure-wave blast ring + radiating scorch darts
      ctx.globalAlpha = ratio * 0.88;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5 * ratio + 2;
      ctx.beginPath();
      const segs = 16;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const rad = sw.radius * (s % 2 === 0 ? 1.05 : 0.93);
        if (s === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.6 * ratio + 1.2;
      ctx.stroke();
    } else if (isPulseColor(sw.color)) {
      // Crisp Y2K tactical Pulse [C] segmented wave (clean sci-fi clarity, zero pentagram clutter)
      ctx.globalAlpha = ratio * 0.9;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.2 * ratio + 2;
      ctx.beginPath();
      ctx.arc(0, 0, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.8 * ratio + 1.2;
      ctx.setLineDash([18, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = INK;
      ctx.globalAlpha = ratio * 0.8;
      ctx.lineWidth = 5.5 * ratio + 2;
      ctx.beginPath();
      ctx.arc(0, 0, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = ratio * 0.92;
      ctx.lineWidth = 3 * ratio + 1.2;
      ctx.stroke();
      if (isOccultArena && sw.radius >= 48) {
        ctx.globalAlpha = ratio * 0.55;
        drawRitualSigil(ctx, 0, 0, sw.radius * 0.9, (1 - ratio) * 1.1, sw.color, sw.radius >= 110 ? 2 : 1);
      }
    }

    ctx.restore();
  }
}
