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
import { bakeFloorDecor } from './floorDecor';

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

  // Deep dark-industrial gunmetal base (#0b0f17)
  g.fillStyle = '#0b0f17';
  g.fillRect(0, 0, size, size);

  const seed = 0x54454348; // 'TECH'
  for (let ty = 0; ty < size; ty += tile) {
    for (let tx = 0; tx < size; tx += tile) {
      const idx = (ty / tile) * 4 + (tx / tile);
      const toneShift = hashUnitFloat(seed, idx * 17 + 3);
      const isRaisedSlab = ((tx / tile + ty / tile) & 1) === 1;
      // Bold value separation: primary #0b0f17 plates vs alternate raised #111723 slabs
      const baseR = Math.round((isRaisedSlab ? 16 : 10) + toneShift * 4);
      const baseG = Math.round((isRaisedSlab ? 22 : 14) + toneShift * 5);
      const baseB = Math.round((isRaisedSlab ? 33 : 22) + toneShift * 6);
      g.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      g.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);

      // Directional brushed-steel micro-grain
      for (let s = 0; s < 28; s++) {
        const ly = ty + 3 + Math.floor(hashUnitFloat(seed, idx * 101 + s * 3) * (tile - 6));
        const lx = tx + 3 + Math.floor(hashUnitFloat(seed, idx * 137 + s * 5) * (tile * 0.42));
        const lw = 12 + Math.floor(hashUnitFloat(seed, idx * 173 + s * 7) * 34);
        const bright = hashVisual32(idx, s, seed) & 1;
        g.fillStyle = bright ? 'rgba(148, 163, 184, 0.065)' : 'rgba(3, 5, 10, 0.24)';
        g.fillRect(lx, ly, Math.min(lw, tx + tile - 3 - lx), 1);
      }

      // Occasional metallic wear scratch
      if (hashUnitFloat(seed, idx * 29 + 11) > 0.35) {
        const sx = tx + 8 + hashUnitFloat(seed, idx * 41) * (tile - 20);
        const sy = ty + 10 + hashUnitFloat(seed, idx * 43) * (tile - 20);
        const ang = (hashUnitFloat(seed, idx * 47) - 0.5) * 0.9;
        const len = 8 + hashUnitFloat(seed, idx * 53) * 16;
        g.strokeStyle = 'rgba(148, 163, 184, 0.11)';
        g.lineWidth = 0.9;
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
        rg.addColorStop(0, 'rgba(3, 5, 10, 0.38)');
        rg.addColorStop(1, 'rgba(3, 5, 10, 0)');
        g.fillStyle = rg;
        g.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
      }

      // Deep 3px structural plate channels (#04060a @ 0.90) + crisp top/left micro-bevel (#334155 @ 0.45)
      g.fillStyle = 'rgba(4, 6, 10, 0.90)';
      g.fillRect(tx, ty, tile, 3);
      g.fillRect(tx, ty, 3, tile);
      g.fillStyle = 'rgba(51, 65, 85, 0.45)';
      g.fillRect(tx + 3, ty + 3, tile - 5, 1.2);
      g.fillRect(tx + 3, ty + 3, 1.2, tile - 5);
      g.fillStyle = 'rgba(4, 6, 10, 0.65)';
      g.fillRect(tx + 3, ty + tile - 1.5, tile - 3, 1.5);
      g.fillRect(tx + tile - 1.5, ty + 3, 1.5, tile - 3);

      // Corner bolts (#475569 @ 0.55) seated in dark recesses
      const rOff = 7;
      const corners = [
        [tx + rOff, ty + rOff],
        [tx + tile - rOff, ty + rOff],
        [tx + rOff, ty + tile - rOff],
        [tx + tile - rOff, ty + tile - rOff],
      ];
      for (let k = 0; k < 4; k++) {
        const rx = corners[k][0];
        const ry = corners[k][1];
        g.fillStyle = 'rgba(3, 5, 9, 0.92)';
        g.beginPath();
        g.arc(rx, ry, 2.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(71, 85, 105, 0.55)';
        g.beginPath();
        g.arc(rx - 0.3, ry - 0.4, 1.3, 0, Math.PI * 2);
        g.fill();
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
  ctx.fillStyle = '#06090f';
  ctx.fillRect(x - 5, y - 5, w + 10, h + 10);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
  ctx.fillRect(x - 5, y - 5, w + 10, 1.6);
  ctx.fillRect(x - 5, y - 5, 1.6, h + 10);

  // Deep abyssal reactor trench pit (#030509)
  ctx.fillStyle = '#030509';
  ctx.fillRect(x, y, w, h);

  // Vivid sub-floor reactor under-glow (0.55-0.75 alpha to catch PixiJS bloom through bars)
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const rg = ctx.createRadialGradient(cx, cy, 6, cx, cy, Math.max(w, h) * 0.62);
  rg.addColorStop(0, `rgba(${glowRgb}, 0.74)`);
  rg.addColorStop(0.5, `rgba(${glowRgb}, 0.42)`);
  rg.addColorStop(1, `rgba(${glowRgb}, 0.04)`);
  ctx.fillStyle = rg;
  ctx.fillRect(x, y, w, h);

  // High-luminance reactor core rail beneath the grate bars
  ctx.fillStyle = glowHex;
  ctx.globalAlpha = 0.68;
  ctx.fillRect(x + 8, cy - 4, w - 16, 8);
  ctx.fillStyle = '#e0f2fe';
  ctx.globalAlpha = 0.55;
  ctx.fillRect(x + 14, cy - 1.5, w - 28, 3);
  ctx.globalAlpha = 1;

  // Heavy dark steel grate bars with crisp top/left specular rim
  const barStep = 14;
  for (let bx = x + 8; bx < x + w - 4; bx += barStep) {
    ctx.fillStyle = '#0e141f';
    ctx.fillRect(bx, y + 1, 6, h - 2);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.fillRect(bx, y + 1, 1.2, h - 2);
  }
  // Reinforced cross brace
  ctx.fillStyle = '#131a27';
  ctx.fillRect(x + 1, cy - 3, w - 2, 6);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.26)';
  ctx.fillRect(x + 1, cy - 3, w - 2, 1.2);

  // Floor bounce glow spilling immediately around the trench rim
  const spill = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.22, cx, cy, Math.max(w, h) * 0.76);
  spill.addColorStop(0, `rgba(${glowRgb}, 0.20)`);
  spill.addColorStop(1, `rgba(${glowRgb}, 0)`);
  ctx.fillStyle = spill;
  ctx.fillRect(x - 32, y - 26, w + 64, h + 52);
}

function drawOilSheenPool(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#070c14';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.08, -ry * 0.08, rx * 0.86, ry * 0.82, 0.22, -Math.PI * 0.85, -Math.PI * 0.15);
  ctx.stroke();
  ctx.restore();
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
  // Multi-band smooth AO skirt tapering across ~28px
  const steps = 5;
  for (let s = steps; s >= 1; s--) {
    const t = s / steps;
    const pad = spread * t;
    const a = peakAlpha * (1 - t * 0.76) * 0.44;
    ctx.fillStyle = `rgba(2, 4, 9, ${a.toFixed(3)})`;
    ctx.fillRect(x - pad, y - pad * 0.65, w + pad * 2, h + pad * 1.95);
  }
}

/** Bay frame, cable bundles, oil, reactor grates and worn hazard paint of the deck. */
function drawTechFloorDecor(ctx: CanvasRenderingContext2D, room: RoomLayout, desc: RoomArchitectureDescriptor, seed: number): void {
  const { width, height, obstacles, exitGate } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const useAmber = desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate';
  const glowHex = useAmber ? '#f59e0b' : '#0ea5e9';
  const glowRgb = useAmber ? '245, 158, 11' : '14, 165, 233';

  // Subtle recessed architectural bay frame inset from perimeter walls
  ctx.strokeStyle = 'rgba(4, 7, 13, 0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(wt + 40, wt + 40, innerW - 80, innerH - 80);
  ctx.strokeStyle = useAmber ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(wt + 43, wt + 43, innerW - 86, innerH - 86);

  // 3. Thick bundled floor cables (4-6px #070a10 + #334155 clamps + #38bdf8 pulse nodes)
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const goNorth = cy < height * 0.5;
    const targetY = goNorth ? wt : height - wt;
    const topY = Math.min(cy, targetY);
    const len = Math.abs(targetY - cy);
    ctx.fillStyle = 'rgba(3, 5, 10, 0.85)';
    ctx.fillRect(cx - 7, topY, 14, len);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(cx - 5, topY, 4.5, len);
    ctx.fillRect(cx + 0.5, topY, 4.5, len);
    // Steel clamps + emissive pulse nodes along cable bundle
    for (let cyStep = topY + 22; cyStep < topY + len - 18; cyStep += 38) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 7, cyStep, 14, 4);
      ctx.fillStyle = useAmber ? '#fbbf24' : '#38bdf8';
      ctx.fillRect(cx - 1.5, cyStep + 1, 3, 2);
    }
  }

  // Subtle dark oil / coolant sheen pools catching rim light
  for (let i = 0; i < 3; i++) {
    const px = wt + 90 + hashUnitFloat(seed, 510 + i * 19) * Math.max(40, innerW - 180);
    const py = wt + 80 + hashUnitFloat(seed, 560 + i * 23) * Math.max(40, innerH - 160);
    const rx = 26 + hashUnitFloat(seed, 610 + i * 29) * 28;
    const ry = 14 + hashUnitFloat(seed, 640 + i * 31) * 16;
    if (isAreaClear(room, px - rx, py - ry, rx * 2, ry * 2, 10)) {
      drawOilSheenPool(ctx, px, py, rx, ry);
    }
  }

  // 4. Bold 2-3 tile recessed glowing sub-floor reactor grates
  const grateSpecs: Array<{ x: number; y: number; w: number; h: number }> = [
    { x: Math.round(width * 0.5 - 128), y: Math.round(height * 0.5 - 46), w: 256, h: 92 },
    { x: wt + 108, y: wt + 102, w: 148, h: 64 },
    { x: width - wt - 256, y: wt + 102, w: 148, h: 64 },
    { x: wt + 108, y: height - wt - 166, w: 148, h: 64 },
    { x: width - wt - 256, y: height - wt - 166, w: 148, h: 64 },
  ];
  for (let i = 0; i < grateSpecs.length; i++) {
    const gs = grateSpecs[i];
    if (!isAreaClear(room, gs.x, gs.y, gs.w, gs.h, 8)) continue;
    drawSubFloorReactorGrate(ctx, gs.x, gs.y, gs.w, gs.h, glowHex, glowRgb);
    if (i === 0) {
      drawHazardChevronStrip(ctx, gs.x - 4, gs.y - 11, gs.w + 8, 6, 0.16);
      drawHazardChevronStrip(ctx, gs.x - 4, gs.y + gs.h + 5, gs.w + 8, 6, 0.16);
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
  const { width, height, obstacles, wallBlocks } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;

  // 1. Brushed dark-steel base pattern (#0b0f17)
  ctx.fillStyle = '#0b0f17';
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

  bakeFloorDecor(ctx, width, height, (decor) => drawTechFloorDecor(decor, room, desc, seed));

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
    drawSoftRectAO(ctx, wb.x, wb.y, wb.w, wb.h, 28, 0.68);
  }
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    drawSoftRectAO(ctx, ob.x, ob.y, ob.w, ob.h, 28, 0.68);
  }

  ctx.restore();
}
