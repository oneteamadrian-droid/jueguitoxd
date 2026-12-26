/**
 * Unified All-5-Biome Baked Dark Materiality & Multi-Band AO (baked once per room, 0 ms/frame).
 * Delegates `tech` directly to `techBiomeMaterialBake.ts` (zero duplication) and bakes distinct
 * high-contrast dark commercial materiality + bold bloom-catching landmarks + 28-30px multi-band AO
 * for `lava`, `ice`, `toxic`, and `void` using pure deterministic visual hashes (zero Math.random).
 */
import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { BiomeId, ObstacleRect, RoomLayout } from '../../core/types';
import type { RoomArchitectureDescriptor } from './biomeArchitectureBake';
import { hashUnitFloat, hashVisual32 } from './depth25DMetrics';
import { bakeFloorDecor } from './floorDecor';
import { bakeTechRoomFloorAndAO, clearTechMaterialCache, getBrushedSteelPattern } from './techBiomeMaterialBake';

export type BiomeLandmarkKind = 'reactor_grate' | 'magma_fissure_grate' | 'glacial_fracture' | 'acid_trench' | 'void_rift_inlay';

export interface BiomeMaterialProfile {
  readonly biomeId: BiomeId;
  readonly floorPrimaryHex: string;
  readonly floorRaisedHex: string;
  readonly mortarRgba: string;
  readonly bevelRgba: string;
  readonly emissiveOuterHex: string;
  readonly emissiveCoreHex: string;
  readonly emissiveRgb: string;
  readonly aoRgb: string;
  readonly aoSpreadPx: number;
  readonly aoPeakAlpha: number;
  readonly landmarkKind: BiomeLandmarkKind;
}

export const BIOME_MATERIAL_PROFILES: Readonly<Record<BiomeId, BiomeMaterialProfile>> = {
  tech: {
    biomeId: 'tech', floorPrimaryHex: '#0b0f17', floorRaisedHex: '#111723',
    mortarRgba: 'rgba(4, 6, 10, 0.90)', bevelRgba: 'rgba(51, 65, 85, 0.45)',
    emissiveOuterHex: '#0ea5e9', emissiveCoreHex: '#e0f2fe', emissiveRgb: '14, 165, 233',
    aoRgb: '2, 4, 9', aoSpreadPx: 28, aoPeakAlpha: 0.68, landmarkKind: 'reactor_grate',
  },
  lava: {
    biomeId: 'lava', floorPrimaryHex: '#0d0506', floorRaisedHex: '#170909',
    mortarRgba: 'rgba(5, 2, 2, 0.92)', bevelRgba: 'rgba(120, 53, 38, 0.34)',
    emissiveOuterHex: '#ea580c', emissiveCoreHex: '#fde047', emissiveRgb: '234, 88, 12',
    aoRgb: '12, 3, 2', aoSpreadPx: 30, aoPeakAlpha: 0.72, landmarkKind: 'magma_fissure_grate',
  },
  ice: {
    biomeId: 'ice', floorPrimaryHex: '#050b16', floorRaisedHex: '#0c1829',
    mortarRgba: 'rgba(2, 6, 13, 0.88)', bevelRgba: 'rgba(125, 211, 252, 0.32)',
    emissiveOuterHex: '#38bdf8', emissiveCoreHex: '#e0f2fe', emissiveRgb: '56, 189, 248',
    aoRgb: '2, 7, 16', aoSpreadPx: 28, aoPeakAlpha: 0.66, landmarkKind: 'glacial_fracture',
  },
  toxic: {
    biomeId: 'toxic', floorPrimaryHex: '#060d07', floorRaisedHex: '#0e1910',
    mortarRgba: 'rgba(3, 7, 4, 0.92)', bevelRgba: 'rgba(113, 128, 72, 0.32)',
    emissiveOuterHex: '#65a30d', emissiveCoreHex: '#d9f99d', emissiveRgb: '101, 163, 13',
    aoRgb: '3, 9, 4', aoSpreadPx: 30, aoPeakAlpha: 0.72, landmarkKind: 'acid_trench',
  },
  void: {
    biomeId: 'void', floorPrimaryHex: '#05030d', floorRaisedHex: '#0d071c',
    mortarRgba: 'rgba(3, 1, 8, 0.94)', bevelRgba: 'rgba(168, 85, 247, 0.28)',
    emissiveOuterHex: '#a855f7', emissiveCoreHex: '#fde68a', emissiveRgb: '168, 85, 247',
    aoRgb: '4, 2, 10', aoSpreadPx: 30, aoPeakAlpha: 0.74, landmarkKind: 'void_rift_inlay',
  },
};

export function getBiomeMaterialProfile(biomeId: BiomeId): BiomeMaterialProfile {
  return BIOME_MATERIAL_PROFILES[biomeId] ?? BIOME_MATERIAL_PROFILES.tech;
}

const cachedTileCanvases: Partial<Record<BiomeId, HTMLCanvasElement>> = {};
const biomePatternCache = new WeakMap<CanvasRenderingContext2D, Partial<Record<BiomeId, CanvasPattern | null>>>();

export function clearAllBiomesMaterialCache(): void {
  clearTechMaterialCache();
  delete cachedTileCanvases.lava;
  delete cachedTileCanvases.ice;
  delete cachedTileCanvases.toxic;
  delete cachedTileCanvases.void;
}

function buildBiomeFloorTileCanvas(biomeId: Exclude<BiomeId, 'tech'>): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const existing = cachedTileCanvases[biomeId];
  if (existing) return existing;

  const size = 256;
  const tile = 64;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  const prof = BIOME_MATERIAL_PROFILES[biomeId];
  g.fillStyle = prof.floorPrimaryHex;
  g.fillRect(0, 0, size, size);
  const seed = biomeId === 'lava' ? 0x4c415641 : biomeId === 'ice' ? 0x49434532 : biomeId === 'toxic' ? 0x544f5849 : 0x564f4944;

  for (let ty = 0; ty < size; ty += tile) {
    for (let tx = 0; tx < size; tx += tile) {
      const idx = (ty / tile) * 4 + (tx / tile);
      const shift = hashUnitFloat(seed, idx * 19 + 5);
      const raised = ((tx / tile + ty / tile) & 1) === 1;
      g.fillStyle = raised ? prof.floorRaisedHex : prof.floorPrimaryHex;
      g.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
      if (shift > 0.55) { g.fillStyle = 'rgba(255, 255, 255, 0.022)'; g.fillRect(tx + 2, ty + 2, tile - 4, tile - 4); }
      else if (shift < 0.32) { g.fillStyle = 'rgba(0, 0, 0, 0.24)'; g.fillRect(tx + 2, ty + 2, tile - 4, tile - 4); }

      if (biomeId === 'lava') {
        for (let k = 0; k < 12; k++) {
          const px = tx + 4 + hashUnitFloat(seed, idx * 83 + k * 5) * (tile - 10);
          const py = ty + 4 + hashUnitFloat(seed, idx * 97 + k * 7) * (tile - 10);
          g.fillStyle = (hashVisual32(idx, k, seed) & 1) ? 'rgba(90, 42, 34, 0.14)' : 'rgba(2, 1, 1, 0.36)';
          g.fillRect(px, py, 6 + (k % 5) * 2, 1.5);
        }
        if (hashUnitFloat(seed, idx * 31) > 0.45) {
          g.strokeStyle = 'rgba(4, 1, 1, 0.78)'; g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(tx + 8, ty + 14 + shift * 22); g.lineTo(tx + 30, ty + 26 + shift * 14); g.lineTo(tx + tile - 8, ty + 18 + shift * 20); g.stroke();
        }
      } else if (biomeId === 'ice') {
        if (raised) {
          g.fillStyle = 'rgba(56, 189, 248, 0.055)';
          g.beginPath(); g.moveTo(tx + 3, ty + 3); g.lineTo(tx + tile * 0.65, ty + 3); g.lineTo(tx + 3, ty + tile * 0.58); g.closePath(); g.fill();
        }
        for (let k = 0; k < 8; k++) {
          const sx = tx + 6 + hashUnitFloat(seed, idx * 67 + k * 3) * (tile - 18);
          const sy = ty + 6 + hashUnitFloat(seed, idx * 71 + k * 5) * (tile - 18);
          g.strokeStyle = 'rgba(186, 230, 253, 0.09)'; g.lineWidth = 0.9;
          g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 10, sy + 6); g.stroke();
        }
      } else if (biomeId === 'toxic') {
        if (hashUnitFloat(seed, idx * 43) > 0.35) { g.fillStyle = 'rgba(116, 62, 24, 0.14)'; g.fillRect(tx + 3, ty + tile - 10, tile - 6, 7); }
        for (let k = 0; k < 10; k++) {
          const px = tx + 6 + hashUnitFloat(seed, idx * 59 + k * 3) * (tile - 12);
          const py = ty + 6 + hashUnitFloat(seed, idx * 61 + k * 5) * (tile - 12);
          g.fillStyle = (k & 1) === 0 ? 'rgba(2, 5, 2, 0.42)' : 'rgba(101, 163, 13, 0.06)';
          g.fillRect(px, py, 3, 2);
        }
        for (const [rx, ry] of [[tx + 7, ty + 7], [tx + tile - 7, ty + 7], [tx + 7, ty + tile - 7], [tx + tile - 7, ty + tile - 7]]) {
          g.fillStyle = 'rgba(2, 5, 2, 0.9)'; g.fillRect(rx - 1.5, ry - 1.5, 3, 3);
          g.fillStyle = 'rgba(113, 128, 72, 0.42)'; g.fillRect(rx - 1, ry - 1, 1.3, 1.3);
        }
      } else {
        if (raised) { g.fillStyle = 'rgba(168, 85, 247, 0.045)'; g.fillRect(tx + 6, ty + 6, tile - 12, tile - 12); }
        if ((idx % 5) === 0) { g.strokeStyle = 'rgba(253, 230, 138, 0.12)'; g.lineWidth = 1; g.strokeRect(tx + 9, ty + 9, tile - 18, tile - 18); }
      }

      // Deep 3px slab mortar seams + crisp micro-bevel
      g.fillStyle = prof.mortarRgba; g.fillRect(tx, ty, tile, 3); g.fillRect(tx, ty, 3, tile);
      g.fillStyle = prof.bevelRgba; g.fillRect(tx + 3, ty + 3, tile - 5, 1.2); g.fillRect(tx + 3, ty + 3, 1.2, tile - 5);
      g.fillStyle = 'rgba(2, 2, 6, 0.72)'; g.fillRect(tx + 3, ty + tile - 1.5, tile - 3, 1.5); g.fillRect(tx + tile - 1.5, ty + 3, 1.5, tile - 3);
    }
  }
  cachedTileCanvases[biomeId] = c;
  return c;
}

export function getBiomeFloorTilePattern(ctx: CanvasRenderingContext2D, biomeId: BiomeId): CanvasPattern | null {
  if (biomeId === 'tech') return getBrushedSteelPattern(ctx);
  let byBiome = biomePatternCache.get(ctx);
  if (!byBiome) { byBiome = {}; biomePatternCache.set(ctx, byBiome); }
  if (biomeId in byBiome) return byBiome[biomeId] ?? null;
  const tile = buildBiomeFloorTileCanvas(biomeId);
  const pat = tile ? ctx.createPattern(tile, 'repeat') : null;
  byBiome[biomeId] = pat;
  return pat;
}

function isFloorAreaClear(room: RoomLayout, x: number, y: number, w: number, h: number, pad: number): boolean {
  const wt = ARENA_CONFIG.wallThickness;
  if (x < wt + 18 || y < wt + 18 || x + w > room.width - wt - 18 || y + h > room.height - wt - 18) return false;
  const hit = (b: ObstacleRect) => x < b.x + b.w + pad && x + w > b.x - pad && y < b.y + b.h + pad && y + h > b.y - pad;
  for (let i = 0; i < room.wallBlocks.length; i++) if (hit(room.wallBlocks[i])) return false;
  for (let i = 0; i < room.obstacles.length; i++) if (hit(room.obstacles[i])) return false;
  return true;
}

/** Deterministic recessed grate/trench landmark rectangles shared by albedo, normal, and emissive passes. */
export function getBiomeLandmarkRects(room: RoomLayout): ObstacleRect[] {
  const wt = ARENA_CONFIG.wallThickness;
  const { width, height, biomeId } = room;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const candidates: ObstacleRect[] =
    biomeId === 'lava'
      ? [
          { x: Math.round(width * 0.5 - 116), y: Math.round(height * 0.5 - 40), w: 232, h: 80 },
          { x: wt + 96, y: wt + 98, w: 132, h: 56 },
          { x: width - wt - 228, y: height - wt - 154, w: 132, h: 56 },
        ]
      : biomeId === 'toxic'
        ? [
            { x: wt + 72, y: Math.round(wt + innerH * 0.27) - 14, w: Math.max(80, innerW - 144), h: 28 },
            { x: wt + 72, y: Math.round(wt + innerH * 0.73) - 14, w: Math.max(80, innerW - 144), h: 28 },
          ]
        : [];
  const out: ObstacleRect[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (biomeId === 'toxic' || isFloorAreaClear(room, c.x, c.y, c.w, c.h, 8)) out.push(c);
  }
  return out;
}

function drawRecessedBiomeGrate(
  ctx: CanvasRenderingContext2D, r: ObstacleRect, outerHex: string, coreHex: string, glowRgb: string, barColor: string, barStep: number,
): void {
  const cx = r.x + r.w * 0.5;
  const cy = r.y + r.h * 0.5;
  ctx.fillStyle = '#050406'; ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
  ctx.fillStyle = 'rgba(220, 200, 185, 0.22)'; ctx.fillRect(r.x - 5, r.y - 5, r.w + 10, 1.5); ctx.fillRect(r.x - 5, r.y - 5, 1.5, r.h + 10);
  ctx.fillStyle = '#030204'; ctx.fillRect(r.x, r.y, r.w, r.h);

  const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(r.w, r.h) * 0.58);
  rg.addColorStop(0, `rgba(${glowRgb}, 0.78)`); rg.addColorStop(0.55, `rgba(${glowRgb}, 0.36)`); rg.addColorStop(1, `rgba(${glowRgb}, 0.04)`);
  ctx.fillStyle = rg; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = outerHex; ctx.globalAlpha = 0.72; ctx.fillRect(r.x + 8, cy - 4, r.w - 16, 8);
  ctx.fillStyle = coreHex; ctx.globalAlpha = 0.65; ctx.fillRect(r.x + 14, cy - 1.5, r.w - 28, 3);
  ctx.globalAlpha = 1;

  for (let bx = r.x + 8; bx < r.x + r.w - 4; bx += barStep) {
    ctx.fillStyle = barColor; ctx.fillRect(bx, r.y + 1, 6, r.h - 2);
    ctx.fillStyle = 'rgba(210, 218, 228, 0.2)'; ctx.fillRect(bx, r.y + 1, 1.2, r.h - 2);
  }
  ctx.fillStyle = barColor; ctx.fillRect(r.x + 1, cy - 2.5, r.w - 2, 5);
}

export function drawMultiBandRectAO(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spreadPx: number, peakAlpha: number, aoRgb: string,
): void {
  const steps = 5;
  for (let s = steps; s >= 1; s--) {
    const t = s / steps;
    const pad = spreadPx * t;
    const a = peakAlpha * (1 - t * 0.76) * 0.44;
    ctx.fillStyle = `rgba(${aoRgb}, ${a.toFixed(3)})`;
    ctx.fillRect(x - pad, y - pad * 0.65, w + pad * 2, h + pad * 1.95);
  }
}

function drawBiomeBakedLandmarks(ctx: CanvasRenderingContext2D, room: RoomLayout, prof: BiomeMaterialProfile, seed: number): void {
  const wt = ARENA_CONFIG.wallThickness;
  const { width, height, biomeId } = room;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const cx = width * 0.5;
  const cy = height * 0.5;

  if (biomeId === 'lava') {
    for (const g of getBiomeLandmarkRects(room)) drawRecessedBiomeGrate(ctx, g, prof.emissiveOuterHex, prof.emissiveCoreHex, prof.emissiveRgb, '#181010', 14);
    for (let f = 0; f < 6; f++) {
      const fx = wt + 100 + hashUnitFloat(seed, 30 + f) * Math.max(40, innerW - 200);
      const fy = wt + 90 + hashUnitFloat(seed, 50 + f) * Math.max(40, innerH - 180);
      const ash = ctx.createRadialGradient(fx, fy, 8, fx, fy, 68);
      ash.addColorStop(0, 'rgba(6, 2, 2, 0.55)'); ash.addColorStop(1, 'rgba(6, 2, 2, 0)');
      ctx.fillStyle = ash; ctx.fillRect(fx - 68, fy - 68, 136, 136);
      ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(234, 88, 12, 0.85)'; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(fx - 46, fy - 12); ctx.lineTo(fx - 10, fy + 8); ctx.lineTo(fx + 22, fy - 6); ctx.lineTo(fx + 54, fy + 14); ctx.stroke();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  } else if (biomeId === 'ice') {
    for (let p = 0; p < 4; p++) {
      const px = wt + 110 + hashUnitFloat(seed, 190 + p * 7) * Math.max(40, innerW - 220);
      const py = wt + 95 + hashUnitFloat(seed, 210 + p * 9) * Math.max(40, innerH - 190);
      const rx = 44 + hashUnitFloat(seed, 230 + p) * 34; const ry = 24 + hashUnitFloat(seed, 240 + p) * 18;
      ctx.fillStyle = 'rgba(14, 38, 66, 0.52)'; ctx.beginPath(); ctx.ellipse(px, py, rx, ry, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.34)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(px - rx * 0.08, py - ry * 0.08, rx * 0.82, ry * 0.78, 0.25, -Math.PI * 0.82, -Math.PI * 0.14); ctx.stroke();
    }
    for (let c = 0; c < 6; c++) {
      const sx = wt + 80 + hashUnitFloat(seed, 80 + c) * Math.max(40, innerW - 160);
      const sy = wt + 80 + hashUnitFloat(seed, 95 + c) * Math.max(40, innerH - 160);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(sx - 52, sy + 14); ctx.lineTo(sx, sy - 6); ctx.lineTo(sx + 48, sy + 18); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 16, sy - 42); ctx.stroke();
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.1; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)'; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let s = 0; s < 6; s++) { const a = (s * Math.PI) / 3; const hx = cx + Math.cos(a) * 86; const hy = cy + Math.sin(a) * 86; if (s === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy); }
    ctx.closePath(); ctx.stroke();
    const frost = ctx.createLinearGradient(0, wt, 0, wt + 22);
    frost.addColorStop(0, 'rgba(186, 230, 253, 0.18)'); frost.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = frost; ctx.fillRect(wt, wt, innerW, 22);
  } else if (biomeId === 'toxic') {
    for (const t of getBiomeLandmarkRects(room)) drawRecessedBiomeGrate(ctx, t, prof.emissiveOuterHex, prof.emissiveCoreHex, prof.emissiveRgb, '#111a12', 20);
    for (let m = 0; m < 6; m++) {
      const mx = wt + 75 + hashUnitFloat(seed, 120 + m) * Math.max(40, innerW - 150);
      const my = wt + 75 + hashUnitFloat(seed, 140 + m) * Math.max(40, innerH - 150);
      const rg = ctx.createRadialGradient(mx, my, 4, mx, my, 34);
      rg.addColorStop(0, 'rgba(101, 163, 13, 0.28)'); rg.addColorStop(1, 'rgba(3, 9, 4, 0)');
      ctx.fillStyle = rg; ctx.fillRect(mx - 34, my - 34, 68, 68);
    }
  } else {
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.75)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.65)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, cy, 84, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.24)'; ctx.lineWidth = 2; ctx.strokeRect(wt + 34, wt + 34, innerW - 68, innerH - 68);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.22)'; ctx.lineWidth = 1.1;
    for (let k = 0; k < 4; k++) {
      const rx = k % 2 === 0 ? wt + 44 : width - wt - 44; const ry = k < 2 ? wt + 44 : height - wt - 44;
      ctx.beginPath(); ctx.moveTo(rx, ry - 10); ctx.lineTo(rx + 10, ry); ctx.lineTo(rx, ry + 10); ctx.lineTo(rx - 10, ry); ctx.closePath(); ctx.stroke();
    }
    for (let f = 0; f < 4; f++) {
      const fx = wt + 110 + hashUnitFloat(seed, 310 + f) * Math.max(40, innerW - 220);
      const fy = wt + 95 + hashUnitFloat(seed, 330 + f) * Math.max(40, innerH - 190);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.72)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(fx - 36, fy - 14); ctx.lineTo(fx, fy + 4); ctx.lineTo(fx + 34, fy - 10); ctx.stroke();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
}

/** Landmarks, rings, cracks and loose stones of the floor. */
function drawBiomeFloorDecor(ctx: CanvasRenderingContext2D, room: RoomLayout, prof: BiomeMaterialProfile, seed: number): void {
  const { width, height, floorDetails } = room;
  drawBiomeBakedLandmarks(ctx, room, prof, seed);
  if (room.isBonusRoom) {
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.42)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(width * 0.5, height * 0.5, 102, 0, Math.PI * 2); ctx.stroke();
  }

  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rotation);
    if (d.variant === 'crack') {
      ctx.strokeStyle = `rgba(${prof.aoRgb}, 0.78)`; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-d.size * 0.5, 0); ctx.lineTo(-d.size * 0.1, -d.size * 0.2); ctx.lineTo(d.size * 0.45, d.size * 0.14); ctx.stroke();
    } else if (d.variant === 'stone') {
      ctx.fillStyle = prof.floorRaisedHex; ctx.fillRect(-d.size * 0.45, -d.size * 0.28, d.size * 0.9, d.size * 0.56);
    }
    ctx.restore();
  }
}

/** Bakes dark commercial floor materiality, biome landmarks, and 28-30px multi-band AO for ANY biome. */
export function bakeAllBiomesRoomFloorAndAO(
  ctx: CanvasRenderingContext2D, room: RoomLayout, desc: RoomArchitectureDescriptor, palette: BiomePalette, seed: number,
): void {
  if (room.biomeId === 'tech' && !room.isBonusRoom) { bakeTechRoomFloorAndAO(ctx, room, desc, palette, seed); return; }

  const prof = getBiomeMaterialProfile(room.biomeId);
  const wt = ARENA_CONFIG.wallThickness;
  const { width, height, obstacles, wallBlocks } = room;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;

  ctx.fillStyle = prof.floorPrimaryHex; ctx.fillRect(wt, wt, innerW, innerH);
  const pat = getBiomeFloorTilePattern(ctx, room.biomeId);
  if (pat) { ctx.fillStyle = pat; ctx.fillRect(wt, wt, innerW, innerH); }

  ctx.save();
  ctx.beginPath(); ctx.rect(wt, wt, innerW, innerH); ctx.clip();

  for (let i = 0; i < 8; i++) {
    const mx = wt + hashUnitFloat(seed, 300 + i * 7) * innerW;
    const my = wt + hashUnitFloat(seed, 340 + i * 11) * innerH;
    const mr = 135 + hashUnitFloat(seed, 380 + i * 13) * 175;
    const rg = ctx.createRadialGradient(mx, my, 12, mx, my, mr);
    rg.addColorStop(0, i % 3 === 0 ? `rgba(${prof.emissiveRgb}, 0.055)` : `rgba(${prof.aoRgb}, 0.36)`);
    rg.addColorStop(1, `rgba(${prof.aoRgb}, 0)`);
    ctx.fillStyle = rg; ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  bakeFloorDecor(ctx, width, height, (decor) => drawBiomeFloorDecor(decor, room, prof, seed));

  // Heavy 28-30px multi-band base AO around all 4 perimeter walls, wallBlocks, and pillars
  const ao = prof.aoSpreadPx;
  const nAO = ctx.createLinearGradient(0, wt, 0, wt + ao + 16);
  nAO.addColorStop(0, `rgba(${prof.aoRgb}, 0.84)`); nAO.addColorStop(0.45, `rgba(${prof.aoRgb}, 0.38)`); nAO.addColorStop(1, `rgba(${prof.aoRgb}, 0)`);
  ctx.fillStyle = nAO; ctx.fillRect(wt, wt, innerW, ao + 16);

  const wAO = ctx.createLinearGradient(wt, 0, wt + ao, 0);
  wAO.addColorStop(0, `rgba(${prof.aoRgb}, 0.66)`); wAO.addColorStop(1, `rgba(${prof.aoRgb}, 0)`);
  ctx.fillStyle = wAO; ctx.fillRect(wt, wt, ao, innerH);

  const eAO = ctx.createLinearGradient(width - wt, 0, width - wt - ao, 0);
  eAO.addColorStop(0, `rgba(${prof.aoRgb}, 0.62)`); eAO.addColorStop(1, `rgba(${prof.aoRgb}, 0)`);
  ctx.fillStyle = eAO; ctx.fillRect(width - wt - ao, wt, ao, innerH);

  const sAO = ctx.createLinearGradient(0, height - wt, 0, height - wt - ao);
  sAO.addColorStop(0, `rgba(${prof.aoRgb}, 0.64)`); sAO.addColorStop(1, `rgba(${prof.aoRgb}, 0)`);
  ctx.fillStyle = sAO; ctx.fillRect(wt, height - wt - ao, innerW, ao);

  for (let i = 0; i < wallBlocks.length; i++) {
    const wb = wallBlocks[i]; drawMultiBandRectAO(ctx, wb.x, wb.y, wb.w, wb.h, ao, prof.aoPeakAlpha, prof.aoRgb);
  }
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i]; drawMultiBandRectAO(ctx, ob.x, ob.y, ob.w, ob.h, ao, prof.aoPeakAlpha, prof.aoRgb);
  }
  ctx.restore();
}
