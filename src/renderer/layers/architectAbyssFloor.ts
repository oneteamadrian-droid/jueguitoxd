/**
 * Architect Blueprint Abyss Floor (Canvas2D, zero `pixi.js` import, zero `ctx.shadowBlur`).
 * Provides the deep `#040710` void, cached per-room 2-tier blueprint grid & drafting schematics,
 * zero-alloc drifting ambient motes, and recessed abyssal floor grates.
 */
import type { BiomeId, RoomLayout } from '../../core/types';
import { getPalette } from '../../data/visualPalette';
import {
  BLUEPRINT_GRID_MAJOR_PX,
  BLUEPRINT_GRID_MINOR_PX,
  hexToRgba,
} from './blueprintStylePrimitives';

export const ABYSS_BASE_VOID = '#040710';
const MAX_CACHED_DRAFTING_ROOMS = 3;
const AMBIENT_MOTE_COUNT = 20;

export interface AbyssFloorPalette {
  readonly voidHex: string;
  readonly draftingHex: string;
  readonly moteHex: string;
}

const ABYSS_PALETTES: Record<BiomeId, AbyssFloorPalette> = {
  tech: { voidHex: '#040710', draftingHex: '#1e334d', moteHex: '#2e4c70' },
  lava: { voidHex: '#090608', draftingHex: '#45261e', moteHex: '#5c3529' },
  ice: { voidHex: '#040a10', draftingHex: '#1c3a44', moteHex: '#285461' },
  toxic: { voidHex: '#050908', draftingHex: '#2c3d1e', moteHex: '#3e542a' },
  void: { voidHex: '#050611', draftingHex: '#242a4d', moteHex: '#353d70' },
};

/** Returns low-luminance abyss floor colors (void < 0.12, drafting < 0.35 relative luminance). */
export function getAbyssFloorPalette(biomeId: BiomeId): AbyssFloorPalette {
  return ABYSS_PALETTES[biomeId] ?? ABYSS_PALETTES.tech;
}

interface DraftingCacheEntry {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
}

const draftingRoomCache: DraftingCacheEntry[] = [];

/** Clears the cached per-room offscreen drafting schematic canvases. */
export function clearArchitectAbyssFloorCache(): void {
  draftingRoomCache.length = 0;
}

function drawRoomDraftingCanvas(
  room: RoomLayout,
  biomeId: BiomeId,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const key = `${room.roomNumber}:${biomeId}:${room.shape}:${w}x${h}`;

  for (let i = 0; i < draftingRoomCache.length; i += 1) {
    if (draftingRoomCache[i].key === key) return draftingRoomCache[i].canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;

  const pal = getPalette(biomeId);
  const abyss = getAbyssFloorPalette(biomeId);

  // 1. Sub-grid (32px, alpha 0.055)
  g.fillStyle = hexToRgba(pal.ui, 0.055);
  for (let gx = BLUEPRINT_GRID_MINOR_PX; gx < w; gx += BLUEPRINT_GRID_MINOR_PX) {
    if (gx % BLUEPRINT_GRID_MAJOR_PX === 0) continue;
    g.fillRect(gx, 0, 1, h);
  }
  for (let gy = BLUEPRINT_GRID_MINOR_PX; gy < h; gy += BLUEPRINT_GRID_MINOR_PX) {
    if (gy % BLUEPRINT_GRID_MAJOR_PX === 0) continue;
    g.fillRect(0, gy, w, 1);
  }

  // 2. Major blueprint grid (128px, alpha 0.11)
  g.fillStyle = hexToRgba(pal.ui, 0.11);
  for (let gx = 0; gx < w; gx += BLUEPRINT_GRID_MAJOR_PX) g.fillRect(gx, 0, 1, h);
  for (let gy = 0; gy < h; gy += BLUEPRINT_GRID_MAJOR_PX) g.fillRect(0, gy, w, 1);

  // Crisp `+` intersection ticks at major grid nodes
  g.fillStyle = hexToRgba(abyss.draftingHex, 0.85);
  for (let gx = 0; gx < w; gx += BLUEPRINT_GRID_MAJOR_PX) {
    for (let gy = 0; gy < h; gy += BLUEPRINT_GRID_MAJOR_PX) {
      g.fillRect(gx - 3, gy, 7, 1);
      g.fillRect(gx, gy - 3, 1, 7);
    }
  }

  // 3. Perimeter calibration border & coordinate ticks
  if (w > 64 && h > 64) {
    g.strokeStyle = hexToRgba(abyss.draftingHex, 0.72);
    g.lineWidth = 1;
    g.strokeRect(16.5, 16.5, w - 33, h - 33);
    g.strokeStyle = hexToRgba(abyss.draftingHex, 0.42);
    g.strokeRect(22.5, 22.5, w - 45, h - 45);

    // Corner bracket L-ticks
    const tick = 14;
    g.strokeStyle = abyss.draftingHex;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(10, 10 + tick); g.lineTo(10, 10); g.lineTo(10 + tick, 10);
    g.moveTo(w - 10 - tick, 10); g.lineTo(w - 10, 10); g.lineTo(w - 10, 10 + tick);
    g.moveTo(10, h - 10 - tick); g.lineTo(10, h - 10); g.lineTo(10 + tick, h - 10);
    g.moveTo(w - 10 - tick, h - 10); g.lineTo(w - 10, h - 10); g.lineTo(w - 10, h - 10 - tick);
    g.stroke();

    // Edge coordinate ticks every major grid step
    g.fillStyle = hexToRgba(abyss.draftingHex, 0.65);
    for (let tx = BLUEPRINT_GRID_MAJOR_PX; tx < w - 24; tx += BLUEPRINT_GRID_MAJOR_PX) {
      g.fillRect(tx, 12, 1, 5);
      g.fillRect(tx, h - 17, 1, 5);
    }
    for (let ty = BLUEPRINT_GRID_MAJOR_PX; ty < h - 24; ty += BLUEPRINT_GRID_MAJOR_PX) {
      g.fillRect(12, ty, 5, 1);
      g.fillRect(w - 17, ty, 5, 1);
    }
  }

  // 4. Room-scale concentric compass / drafting arcs near room center
  const cx = w * 0.5;
  const cy = h * 0.5;
  const outerR = Math.min(w, h) * 0.24;
  if (outerR >= 40) {
    g.strokeStyle = hexToRgba(abyss.draftingHex, 0.58);
    g.lineWidth = 1;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.arc(cx, cy, outerR, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    const innerR = outerR * 0.65;
    g.strokeStyle = hexToRgba(abyss.draftingHex, 0.66);
    g.beginPath();
    g.arc(cx, cy, innerR, 0.25, Math.PI * 0.85);
    g.moveTo(cx + Math.cos(Math.PI * 1.25) * innerR, cy + Math.sin(Math.PI * 1.25) * innerR);
    g.arc(cx, cy, innerR, Math.PI * 1.25, Math.PI * 1.85);
    g.stroke();

    // Hairline center crosshairs
    g.strokeStyle = hexToRgba(abyss.draftingHex, 0.44);
    g.beginPath();
    g.moveTo(cx - outerR - 18, cy);
    g.lineTo(cx - innerR * 0.4, cy);
    g.moveTo(cx + innerR * 0.4, cy);
    g.lineTo(cx + outerR + 18, cy);
    g.moveTo(cx, cy - outerR - 18);
    g.lineTo(cx, cy - innerR * 0.4);
    g.moveTo(cx, cy + innerR * 0.4);
    g.lineTo(cx, cy + outerR + 18);
    g.stroke();
  }

  draftingRoomCache.push({ key, canvas });
  if (draftingRoomCache.length > MAX_CACHED_DRAFTING_ROOMS) draftingRoomCache.shift();
  return canvas;
}

/** Paints the deep `#040710` void and cached 2-tier blueprint drafting schematics. */
export function drawArchitectAbyssFloor(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  biomeId: BiomeId,
  x: number,
  y: number,
  width: number,
  height: number,
  drawWallEdge = false,
): void {
  const abyss = getAbyssFloorPalette(biomeId);
  ctx.fillStyle = abyss.voidHex;
  ctx.fillRect(x, y, width, height);

  const cached = drawRoomDraftingCanvas(room, biomeId, width, height);
  if (cached) ctx.drawImage(cached, x, y);

  if (drawWallEdge) {
    ctx.save();
    ctx.strokeStyle = abyss.draftingHex;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5);
    ctx.restore();
  }
}

/** Renders 20 deterministic zero-allocation ambient blueprint motes drifting softly over the floor. */
export function drawArchitectAbyssAmbientMotes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  biomeId: BiomeId,
  pulseClock: number,
): void {
  if (width <= 8 || height <= 8) return;
  const abyss = getAbyssFloorPalette(biomeId);
  ctx.save();
  for (let i = 0; i < AMBIENT_MOTE_COUNT; i += 1) {
    const seedX = ((i * 73.13 + 17.5) % 100) * 0.01;
    const seedY = ((i * 41.77 + 29.3) % 100) * 0.01;
    const driftX = (pulseClock * (6 + (i % 5) * 2.1) * (i % 2 === 0 ? 1 : -1) + seedX * width);
    const driftY = (pulseClock * (4.5 + (i % 4) * 1.8) + seedY * height);
    const px = x + (((driftX % width) + width) % width);
    const py = y + (((driftY % height) + height) % height);
    const alpha = 0.18 + 0.16 * (0.5 + 0.5 * Math.sin(pulseClock * (1.2 + (i % 3) * 0.45) + i * 1.7));
    const sz = i % 3 === 0 ? 2.5 : 1.5;
    ctx.fillStyle = hexToRgba(abyss.moteHex, alpha);
    if (i % 5 === 0) {
      ctx.fillRect(px - 2, py, 5, 1);
      ctx.fillRect(px, py - 2, 1, 5);
    } else {
      ctx.fillRect(px, py, sz, sz);
    }
  }
  ctx.restore();
}

/** Renders a recessed abyss shaft grate/vent with metallic-blue drafting slats and optional danger slit glow. */
export function drawArchitectAbyssGrate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  biomeId: BiomeId,
  pulseClock: number,
  activeDanger = false,
): void {
  const abyss = getAbyssFloorPalette(biomeId);
  const pal = getPalette(biomeId);
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 3.8);

  ctx.save();
  // Deep recessed shaft void
  ctx.fillStyle = '#02040a';
  ctx.fillRect(x, y, w, h);

  // Inner depth bevel shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fillRect(x, y, w, 4);
  ctx.fillRect(x, y, 4, h);

  // Active danger vents emit a narrow high-luminance slit glow only when active
  if (activeDanger) {
    ctx.fillStyle = hexToRgba(pal.danger, 0.24 + pulse * 0.14);
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
    ctx.fillStyle = pal.danger;
    const slitH = Math.max(2, Math.round(h * 0.1));
    ctx.fillRect(x + 6, y + Math.round((h - slitH) * 0.5), w - 12, slitH);
  } else {
    ctx.fillStyle = hexToRgba(abyss.draftingHex, 0.16 + pulse * 0.06);
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
  }

  // Crisp drafting slats with subtle rim sheen
  const step = Math.max(9, Math.round(w / 7));
  for (let bx = x + 7; bx < x + w - 5; bx += step) {
    ctx.fillStyle = '#132033';
    ctx.fillRect(bx, y + 2, 3.5, h - 4);
    ctx.fillStyle = hexToRgba(abyss.draftingHex, 0.68);
    ctx.fillRect(bx, y + 2, 0.75, h - 4);
  }
  ctx.fillStyle = '#132033';
  ctx.fillRect(x + 2, y + h * 0.5 - 1.5, w - 4, 3);
  ctx.fillStyle = hexToRgba(abyss.draftingHex, 0.5);
  ctx.fillRect(x + 2, y + h * 0.5 - 1.5, w - 4, 0.75);

  // Subtle biome drafting rim (zero black INK outline)
  ctx.strokeStyle = activeDanger ? pal.danger : abyss.draftingHex;
  ctx.lineWidth = activeDanger ? 1.4 : 0.9;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.restore();
}
