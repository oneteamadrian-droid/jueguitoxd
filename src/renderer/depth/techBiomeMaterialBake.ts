/**
 * Act I (`tech` — Bastión Quebrado) Procedural Baked Materiality.
 * Generates a cached deterministic 256x256 brushed dark-steel tile pattern (zero Math.random),
 * recessed glowing sub-floor reactor grates, hazard chevron bands, power conduits,
 * and soft perimeter/wallBlock/pillar Ambient Occlusion (AO) baked once per room.
 */
import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';
import type { RoomArchitectureDescriptor } from './biomeArchitectureBake';
import { hashUnitFloat, hashVisual32 } from './depth25DMetrics';

let cachedSteelCanvas: HTMLCanvasElement | null = null;
const steelPatternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

export function clearTechMaterialCache(): void {
  cachedSteelCanvas = null;
}

function buildBrushedSteelTileCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedSteelCanvas) return cachedSteelCanvas;

  const size = 256;
  const tile = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  // Deep dark-industrial gunmetal base
  g.fillStyle = '#12161f';
  g.fillRect(0, 0, size, size);

  const seed = 0x54454348; // 'TECH'
  for (let ty = 0; ty < size; ty += tile) {
    for (let tx = 0; tx < size; tx += tile) {
      const idx = (ty / tile) * 4 + (tx / tile);
      const toneShift = hashUnitFloat(seed, idx * 17 + 3);
      // Slight per-plate oil/soot/alloy variation
      const baseR = Math.round(15 + toneShift * 9);
      const baseG = Math.round(19 + toneShift * 10);
      const baseB = Math.round(26 + toneShift * 12);
      g.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      g.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);

      // Directional brushed-steel micro-grain
      for (let s = 0; s < 30; s++) {
        const ly = ty + 2 + Math.floor(hashUnitFloat(seed, idx * 101 + s * 3) * (tile - 4));
        const lx = tx + 2 + Math.floor(hashUnitFloat(seed, idx * 137 + s * 5) * (tile * 0.42));
        const lw = 12 + Math.floor(hashUnitFloat(seed, idx * 173 + s * 7) * 34);
        const bright = hashVisual32(idx, s, seed) & 1;
        g.fillStyle = bright ? 'rgba(170, 198, 228, 0.038)' : 'rgba(3, 5, 10, 0.14)';
        g.fillRect(lx, ly, Math.min(lw, tx + tile - 2 - lx), 1);
      }

      // Occasional hairline metallic scratch
      if (hashUnitFloat(seed, idx * 29 + 11) > 0.35) {
        const sx = tx + 8 + hashUnitFloat(seed, idx * 41) * (tile - 20);
        const sy = ty + 10 + hashUnitFloat(seed, idx * 43) * (tile - 20);
        const ang = (hashUnitFloat(seed, idx * 47) - 0.5) * 0.9;
        const len = 8 + hashUnitFloat(seed, idx * 53) * 16;
        g.strokeStyle = 'rgba(186, 212, 238, 0.065)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        g.stroke();
      }

      // Subtle oil / soot vignette inside select plates
      if (hashUnitFloat(seed, idx * 61) > 0.48) {
        const ox = tx + tile * (0.28 + hashUnitFloat(seed, idx * 67) * 0.44);
        const oy = ty + tile * (0.28 + hashUnitFloat(seed, idx * 71) * 0.44);
        const rg = g.createRadialGradient(ox, oy, 2, ox, oy, 22);
        rg.addColorStop(0, 'rgba(4, 6, 10, 0.28)');
        rg.addColorStop(1, 'rgba(4, 6, 10, 0)');
        g.fillStyle = rg;
        g.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
      }

      // Recessed beveled panel seam (dark trough + 1px cool specular lip)
      g.fillStyle = 'rgba(3, 5, 10, 0.78)';
      g.fillRect(tx, ty, tile, 1.5);
      g.fillRect(tx, ty, 1.5, tile);
      g.fillStyle = 'rgba(150, 182, 216, 0.08)';
      g.fillRect(tx + 2, ty + 1.5, tile - 3, 1);
      g.fillRect(tx + 1.5, ty + 2, 1, tile - 3);
      g.fillStyle = 'rgba(4, 6, 11, 0.45)';
      g.fillRect(tx + 2, ty + tile - 1.5, tile - 2, 1.5);
      g.fillRect(tx + tile - 1.5, ty + 2, 1.5, tile - 2);

      // Darkened corner rivets with pinpoint metallic glint
      const rOff = 6;
      const corners = [
        [tx + rOff, ty + rOff],
        [tx + tile - rOff, ty + rOff],
        [tx + rOff, ty + tile - rOff],
        [tx + tile - rOff, ty + tile - rOff],
      ];
      for (let k = 0; k < 4; k++) {
        const rx = corners[k][0];
        const ry = corners[k][1];
        g.fillStyle = 'rgba(3, 5, 9, 0.8)';
        g.beginPath();
        g.arc(rx, ry, 1.7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(176, 206, 236, 0.16)';
        g.fillRect(rx - 0.8, ry - 1.0, 1.1, 1.1);
      }
    }
  }

  cachedSteelCanvas = c;
  return c;
}

export function getBrushedSteelPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (steelPatternCache.has(ctx)) return steelPatternCache.get(ctx) ?? null;
  const tile = buildBrushedSteelTileCanvas();
  if (!tile) return null;
  const pat = ctx.createPattern(tile, 'repeat');
  steelPatternCache.set(ctx, pat);
  return pat;
}

function rectsOverlap(ax: number, ay: number, aw: number, ah: number, b: ObstacleRect, pad: number): boolean {
  return ax < b.x + b.w + pad && ax + aw > b.x - pad && ay < b.y + b.h + pad && ay + ah > b.y - pad;
}

function isAreaClear(room: RoomLayout, x: number, y: number, w: number, h: number, pad: number): boolean {
  const wt = ARENA_CONFIG.wallThickness;
  if (x < wt + 18 || y < wt + 18 || x + w > room.width - wt - 18 || y + h > room.height - wt - 18) return false;
  for (let i = 0; i < room.wallBlocks.length; i++) {
    if (rectsOverlap(x, y, w, h, room.wallBlocks[i], pad)) return false;
  }
  for (let i = 0; i < room.obstacles.length; i++) {
    if (rectsOverlap(x, y, w, h, room.obstacles[i], pad)) return false;
  }
  return true;
}

function drawHazardChevronStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.22,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = `rgba(18, 16, 12, ${alpha + 0.14})`;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = `rgba(217, 148, 38, ${alpha})`;
  const step = 16;
  for (let sx = x - h; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + step * 0.48, y + h);
    ctx.lineTo(sx + h * 0.65 + step * 0.48, y);
    ctx.lineTo(sx + h * 0.65, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSubFloorReactorGrate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  glowHex: string,
  glowRgb: string,
): void {
  // Beveled steel collar recessed into deck plate
  ctx.fillStyle = '#090d14';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = 'rgba(154, 186, 220, 0.16)';
  ctx.fillRect(x - 4, y - 4, w + 8, 1.5);
  ctx.fillRect(x - 4, y - 4, 1.5, h + 8);

  // Abyssal shaft beneath grate
  ctx.fillStyle = '#020408';
  ctx.fillRect(x, y, w, h);

  // Recessed reactor / coolant under-glow bleeding through steel bars
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, h) * 0.58);
  rg.addColorStop(0, `rgba(${glowRgb}, 0.52)`);
  rg.addColorStop(0.55, `rgba(${glowRgb}, 0.19)`);
  rg.addColorStop(1, `rgba(${glowRgb}, 0)`);
  ctx.fillStyle = rg;
  ctx.fillRect(x, y, w, h);

  // Thin bright sub-floor conduit bar under the center of the grate
  ctx.fillStyle = glowHex;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(x + 8, cy - 2, w - 16, 4);
  ctx.globalAlpha = 1;

  // Heavy steel grate slat bars with 1px cold rim
  const barStep = 14;
  for (let bx = x + 8; bx < x + w - 4; bx += barStep) {
    ctx.fillStyle = '#181f2b';
    ctx.fillRect(bx, y + 1, 5.5, h - 2);
    ctx.fillStyle = 'rgba(164, 194, 226, 0.13)';
    ctx.fillRect(bx, y + 1, 1.1, h - 2);
  }
  // Cross brace
  ctx.fillStyle = '#1d2533';
  ctx.fillRect(x + 1, cy - 2.5, w - 2, 5);
  ctx.fillStyle = 'rgba(164, 194, 226, 0.14)';
  ctx.fillRect(x + 1, cy - 2.5, w - 2, 1);

  // Subtle floor bounce glow spilling immediately around the grate rim
  const spill = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.25, cx, cy, Math.max(w, h) * 0.75);
  spill.addColorStop(0, `rgba(${glowRgb}, 0.11)`);
  spill.addColorStop(1, `rgba(${glowRgb}, 0)`);
  ctx.fillStyle = spill;
  ctx.fillRect(x - 28, y - 24, w + 56, h + 48);
}

function drawSoftRectAO(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spread: number,
  peakAlpha: number,
): void {
  // Multi-band smooth AO skirt (fast, zero shadowBlur, visually seamless)
  const steps = 4;
  for (let s = steps; s >= 1; s--) {
    const t = s / steps;
    const pad = spread * t;
    const a = peakAlpha * (1 - t * 0.72) * 0.42;
    ctx.fillStyle = `rgba(2, 4, 9, ${a.toFixed(3)})`;
    ctx.fillRect(x - pad, y - pad * 0.65, w + pad * 2, h + pad * 1.95);
  }
}

/**
 * Bakes the entire Act I (`tech`) floor: brushed steel deck plates, low-frequency tonal mottling,
 * recessed glowing reactor grates, hazard chevrons, floor power conduits, and true soft AO gradients.
 */
export function bakeTechRoomFloorAndAO(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  desc: RoomArchitectureDescriptor,
  _palette: BiomePalette,
  seed: number,
): void {
  const { width, height, obstacles, wallBlocks, exitGate } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const useAmber = desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate';
  const glowHex = useAmber ? '#f59e0b' : '#38bdf8';
  const glowRgb = useAmber ? '245, 158, 11' : '56, 189, 248';

  // 1. Brushed dark-steel base pattern
  ctx.fillStyle = '#12161f';
  ctx.fillRect(wt, wt, innerW, innerH);
  const steelPattern = getBrushedSteelPattern(ctx);
  if (steelPattern) {
    ctx.fillStyle = steelPattern;
    ctx.fillRect(wt, wt, innerW, innerH);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(wt, wt, innerW, innerH);
  ctx.clip();

  // 2. Low-frequency tonal mottling to break tile repetition across the room
  for (let i = 0; i < 9; i++) {
    const mx = wt + hashUnitFloat(seed, 300 + i * 7) * innerW;
    const my = wt + hashUnitFloat(seed, 340 + i * 11) * innerH;
    const mr = 140 + hashUnitFloat(seed, 380 + i * 13) * 180;
    const isCoolLift = i % 3 === 0;
    const rg = ctx.createRadialGradient(mx, my, 12, mx, my, mr);
    rg.addColorStop(0, isCoolLift ? 'rgba(64, 98, 136, 0.085)' : 'rgba(3, 6, 12, 0.34)');
    rg.addColorStop(1, 'rgba(3, 6, 12, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Subtle recessed architectural bay frame inset from perimeter walls
  ctx.strokeStyle = 'rgba(4, 7, 13, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(wt + 40, wt + 40, innerW - 80, innerH - 80);
  ctx.strokeStyle = useAmber ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(wt + 43, wt + 43, innerW - 86, innerH - 86);

  // 3. Floor power conduits linking pillars toward perimeter walls
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const goNorth = cy < height * 0.5;
    const targetY = goNorth ? wt : height - wt;
    ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
    ctx.fillRect(cx - 5, Math.min(cy, targetY), 10, Math.abs(targetY - cy));
    ctx.fillStyle = '#202836';
    ctx.fillRect(cx - 2.5, Math.min(cy, targetY), 5, Math.abs(targetY - cy));
    ctx.fillStyle = `rgba(${glowRgb}, 0.24)`;
    ctx.fillRect(cx - 0.8, Math.min(cy, targetY) + 12, 1.6, Math.max(0, Math.abs(targetY - cy) - 24));
  }

  // 4. Recessed glowing industrial sub-floor reactor grates
  const grateSpecs: Array<{ x: number; y: number; w: number; h: number }> = [
    { x: Math.round(width * 0.5 - 110), y: Math.round(height * 0.5 - 38), w: 220, h: 76 },
    { x: wt + 116, y: wt + 110, w: 124, h: 52 },
    { x: width - wt - 240, y: wt + 110, w: 124, h: 52 },
    { x: wt + 116, y: height - wt - 162, w: 124, h: 52 },
    { x: width - wt - 240, y: height - wt - 162, w: 124, h: 52 },
  ];
  for (let i = 0; i < grateSpecs.length; i++) {
    const gs = grateSpecs[i];
    if (!isAreaClear(room, gs.x, gs.y, gs.w, gs.h, 8)) continue;
    drawSubFloorReactorGrate(ctx, gs.x, gs.y, gs.w, gs.h, glowHex, glowRgb);
    if (i === 0) {
      drawHazardChevronStrip(ctx, gs.x - 4, gs.y - 12, gs.w + 8, 7, 0.2);
      drawHazardChevronStrip(ctx, gs.x - 4, gs.y + gs.h + 5, gs.w + 8, 7, 0.2);
    }
  }

  // Worn hazard chevron warning strip near the exit gate approach
  if (exitGate.direction === 'north' || exitGate.direction === 'south') {
    const stripY = exitGate.direction === 'north' ? exitGate.y + exitGate.height + 6 : exitGate.y - 16;
    drawHazardChevronStrip(ctx, exitGate.x - 10, stripY, exitGate.width + 20, 10, 0.24);
  } else {
    const stripX = exitGate.direction === 'west' ? exitGate.x + exitGate.width + 6 : exitGate.x - 16;
    drawHazardChevronStrip(ctx, stripX, exitGate.y - 10, 10, exitGate.height + 20, 0.24);
  }

  // 5. True soft Ambient Occlusion (AO) anchoring perimeter walls, wallBlocks, and pillars
  const northAO = ctx.createLinearGradient(0, wt, 0, wt + 44);
  northAO.addColorStop(0, 'rgba(2, 4, 9, 0.80)');
  northAO.addColorStop(0.45, 'rgba(2, 4, 9, 0.34)');
  northAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = northAO;
  ctx.fillRect(wt, wt, innerW, 44);

  const westAO = ctx.createLinearGradient(wt, 0, wt + 28, 0);
  westAO.addColorStop(0, 'rgba(2, 4, 9, 0.62)');
  westAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = westAO;
  ctx.fillRect(wt, wt, 28, innerH);

  const eastAO = ctx.createLinearGradient(width - wt, 0, width - wt - 24, 0);
  eastAO.addColorStop(0, 'rgba(2, 4, 9, 0.56)');
  eastAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = eastAO;
  ctx.fillRect(width - wt - 24, wt, 24, innerH);

  const southAO = ctx.createLinearGradient(0, height - wt, 0, height - wt - 22);
  southAO.addColorStop(0, 'rgba(2, 4, 9, 0.58)');
  southAO.addColorStop(1, 'rgba(2, 4, 9, 0)');
  ctx.fillStyle = southAO;
  ctx.fillRect(wt, height - wt - 22, innerW, 22);

  for (let i = 0; i < wallBlocks.length; i++) {
    const wb = wallBlocks[i];
    drawSoftRectAO(ctx, wb.x, wb.y, wb.w, wb.h, 24, 0.78);
  }
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    drawSoftRectAO(ctx, ob.x, ob.y, ob.w, ob.h, 22, 0.82);
  }

  ctx.restore();
}
