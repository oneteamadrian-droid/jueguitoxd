/**
 * Baked & Dynamic Tangent-Space Normal Map Channel (Zero per-frame allocs, 100% opaque alpha = 1.0).
 * - Room-space Normal Map is baked once per room geometry/biome (0 ms/frame after bake),
 *   encoding beveled floor reliefs for all 5 biomes plus 2.5D south-facing wall/pillar volumes.
 * - Reusable viewport-sized `normalCanvas` (`1.0x` on `'high'`, `0.5x` on `'low'`) stamps
 *   cached `32x32` radial hemisphere normal domes under hero, enemies, and large props.
 * STRICT: Pure deterministic visual hash (zero `Math.random()`). Every pixel keeps alpha = 255.
 */
import { ARENA_CONFIG } from '../../core/config';
import type { BiomeId, ObstacleRect, RoomLayout } from '../../core/types';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import type { World } from '../../core/World';
import type { BloomQuality } from '../../data/visualPalette';
import type { Camera } from '../../engine/Camera';
import type { CombatCameraView } from '../combatCameraChoreography';
import { getBiomeLandmarkRects } from '../depth/allBiomesMaterialBake';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';
import { DEPTH_25D, hashString32, hashUnitFloat } from '../depth/depth25DMetrics';
import {
  clearHubRegionDeferredCaches,
  renderHubNormalPass,
  renderWorldRegionNormalPass,
} from '../depth/hubAndRegionDeferredOverhaul';
import { lerp } from '../layers/drawUtils';

export const NORMAL_NEUTRAL_RGB = 'rgb(128, 128, 255)';
export const NORMAL_SOUTH_FACADE_RGB = 'rgb(128, 230, 165)';
export const NORMAL_NORTH_BEVEL_RGB = 'rgb(128, 40, 215)';
export const NORMAL_LEFT_CHAMFER_RGB = 'rgb(48, 128, 215)';
export const NORMAL_RIGHT_CHAMFER_RGB = 'rgb(208, 128, 215)';
const NORMAL_SOFT_NORTH_RGB = 'rgb(128, 86, 245)';
const NORMAL_SOFT_SOUTH_RGB = 'rgb(128, 174, 245)';
const NORMAL_SOFT_WEST_RGB = 'rgb(86, 128, 245)';
const NORMAL_SOFT_EAST_RGB = 'rgb(174, 128, 245)';

interface BakedNormalRoomEntry { readonly key: string; readonly canvas: HTMLCanvasElement; }
const roomNormalCache: BakedNormalRoomEntry[] = [];
const MAX_BAKED_NORMAL_ROOMS = 3;
let cachedDomeSprite: HTMLCanvasElement | null = null;
let cachedBoltDomeSprite: HTMLCanvasElement | null = null;

export function clearRoomNormalMapBakeCache(): void {
  roomNormalCache.length = 0;
  clearHubRegionDeferredCaches();
}

/** Encodes a 3D normal vector into opaque 8-bit tangent-space RGB `[0..255]`. */
export function encodeNormalVectorRgb(nx: number, ny: number, nz: number): readonly [number, number, number] {
  const len = Math.hypot(nx, ny, nz);
  const inv = len > 1e-5 ? 1 / len : 0;
  const x = inv > 0 ? nx * inv : 0;
  const y = inv > 0 ? ny * inv : 0;
  const z = inv > 0 ? Math.max(0.05, nz * inv) : 1;
  return [
    Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round((y * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round((z * 0.5 + 0.5) * 255))),
  ];
}

function drawBeveledVolumeNormals(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, facadeH: number, chamfer = 4,
): void {
  const capH = Math.max(4, h - facadeH);
  ctx.fillStyle = NORMAL_NEUTRAL_RGB;
  ctx.fillRect(x, y, w, capH);
  ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB;
  ctx.fillRect(x, y, w, Math.min(chamfer, capH));
  const ch = Math.min(chamfer, Math.floor(w * 0.25));
  if (ch >= 1) {
    ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB;
    ctx.fillRect(x, y, ch, h);
    ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB;
    ctx.fillRect(x + w - ch, y, ch, h);
  }
  if (facadeH > 0) {
    const fy = y + capH;
    const innerW = Math.max(1, w - ch * 2);
    ctx.fillStyle = NORMAL_SOUTH_FACADE_RGB;
    ctx.fillRect(x + ch, fy, innerW, facadeH);
    ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB;
    ctx.fillRect(x + ch, fy - 2, innerW, 2);
  }
}

function drawRecessedTrenchNormals(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, barStep: number): void {
  ctx.fillStyle = NORMAL_SOUTH_FACADE_RGB; ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB; ctx.fillRect(x, y + h - 5, w, 5);
  ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(x, y, 5, h);
  ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(x + w - 5, y, 5, h);
  for (let bx = x + 8; bx < x + w - 4; bx += barStep) {
    ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(bx, y + 2, 2, h - 4);
    ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(bx + 4, y + 2, 2, h - 4);
  }
}

function buildRadialNormalDome(size: number, strength: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;
  const invR = 1 / Math.max(1, half - 1);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px + 0.5 - half) * invR;
      const dy = (py + 0.5 - half) * invR;
      const r2 = dx * dx + dy * dy;
      const idx = (py * size + px) * 4;
      if (r2 >= 1) { data[idx] = 128; data[idx + 1] = 128; data[idx + 2] = 255; data[idx + 3] = 0; continue; }
      const r = Math.sqrt(r2);
      const fade = r > 0.72 ? (1 - r) / 0.28 : 1;
      const nz = Math.sqrt(Math.max(0.08, 1 - r2 * strength * strength));
      const [nr, ng, nb] = encodeNormalVectorRgb(dx * strength, dy * strength, nz);
      data[idx] = nr; data[idx + 1] = ng; data[idx + 2] = nb; data[idx + 3] = Math.round(Math.max(0, Math.min(1, fade)) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function getEntityDomeSprite(): HTMLCanvasElement | null {
  if (!cachedDomeSprite) cachedDomeSprite = buildRadialNormalDome(32, 0.88);
  return cachedDomeSprite;
}

function getBoltDomeSprite(): HTMLCanvasElement | null {
  if (!cachedBoltDomeSprite) cachedBoltDomeSprite = buildRadialNormalDome(8, 0.78);
  return cachedBoltDomeSprite;
}

function isAreaClear(room: RoomLayout, x: number, y: number, w: number, h: number, pad: number): boolean {
  const wt = ARENA_CONFIG.wallThickness;
  if (x < wt + 18 || y < wt + 18 || x + w > room.width - wt - 18 || y + h > room.height - wt - 18) return false;
  const hit = (b: ObstacleRect) => x < b.x + b.w + pad && x + w > b.x - pad && y < b.y + b.h + pad && y + h > b.y - pad;
  for (let i = 0; i < room.wallBlocks.length; i++) if (hit(room.wallBlocks[i])) return false;
  for (let i = 0; i < room.obstacles.length; i++) if (hit(room.obstacles[i])) return false;
  return true;
}

function bakeFloorReliefByBiome(ctx: CanvasRenderingContext2D, room: RoomLayout, biomeId: BiomeId, slab: number, seed: number): void {
  const { width, height } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(wt, wt, innerW, innerH); ctx.clip();

  if (biomeId === 'tech') {
    const tile = 64;
    for (let x = wt; x < width - wt; x += tile) {
      ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(x, wt, 2, innerH);
      ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(x + 2, wt, 2, innerH);
    }
    for (let y = wt; y < height - wt; y += tile) {
      ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB; ctx.fillRect(wt, y, innerW, 2);
      ctx.fillStyle = NORMAL_SOFT_SOUTH_RGB; ctx.fillRect(wt, y + 2, innerW, 2);
    }
    const bolt = getBoltDomeSprite();
    if (bolt) {
      for (let ty = wt; ty < height - wt - 12; ty += tile) {
        for (let tx = wt; tx < width - wt - 12; tx += tile) {
          ctx.drawImage(bolt, tx + 5, ty + 5, 6, 6);
          ctx.drawImage(bolt, tx + tile - 11, ty + 5, 6, 6);
          ctx.drawImage(bolt, tx + 5, ty + tile - 11, 6, 6);
          ctx.drawImage(bolt, tx + tile - 11, ty + tile - 11, 6, 6);
        }
      }
    }
    const grates = [
      { x: Math.round(width * 0.5 - 128), y: Math.round(height * 0.5 - 46), w: 256, h: 92 },
      { x: wt + 108, y: wt + 102, w: 148, h: 64 },
      { x: width - wt - 256, y: wt + 102, w: 148, h: 64 },
      { x: wt + 108, y: height - wt - 166, w: 148, h: 64 },
      { x: width - wt - 256, y: height - wt - 166, w: 148, h: 64 },
    ];
    for (let i = 0; i < grates.length; i++) {
      const g = grates[i];
      if (isAreaClear(room, g.x, g.y, g.w, g.h, 8)) drawRecessedTrenchNormals(ctx, g.x, g.y, g.w, g.h, 14);
    }
  } else if (biomeId === 'lava') {
    for (let x = wt + slab; x < width - wt; x += slab) {
      ctx.fillStyle = NORMAL_SOFT_WEST_RGB; ctx.fillRect(x - 2, wt, 2, innerH);
      ctx.fillStyle = NORMAL_SOFT_EAST_RGB; ctx.fillRect(x, wt, 2, innerH);
    }
    for (let y = wt + slab; y < height - wt; y += slab) {
      ctx.fillStyle = NORMAL_SOFT_NORTH_RGB; ctx.fillRect(wt, y - 2, innerW, 2);
      ctx.fillStyle = NORMAL_SOFT_SOUTH_RGB; ctx.fillRect(wt, y, innerW, 2);
    }
    const lavaGrates = getBiomeLandmarkRects(room);
    for (let i = 0; i < lavaGrates.length; i++) {
      const g = lavaGrates[i];
      drawRecessedTrenchNormals(ctx, g.x, g.y, g.w, g.h, 14);
    }
    ctx.lineWidth = 3;
    for (let f = 0; f < 8; f++) {
      const fx = wt + 80 + hashUnitFloat(seed, 30 + f) * Math.max(40, innerW - 160);
      const fy = wt + 70 + hashUnitFloat(seed, 50 + f) * Math.max(40, innerH - 140);
      for (const [col, dy] of [[NORMAL_NORTH_BEVEL_RGB, 0], [NORMAL_SOUTH_FACADE_RGB, 3]] as const) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.moveTo(fx - 48, fy - 12 + dy); ctx.lineTo(fx - 10, fy + 8 + dy);
        ctx.lineTo(fx + 22, fy - 6 + dy); ctx.lineTo(fx + 54, fy + 14 + dy);
        ctx.stroke();
      }
    }
  } else if (biomeId === 'ice') {
    for (let c = 0; c < 9; c++) {
      const sx = wt + 70 + hashUnitFloat(seed, 80 + c) * Math.max(40, innerW - 140);
      const sy = wt + 70 + hashUnitFloat(seed, 95 + c) * Math.max(40, innerH - 140);
      ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB;
      ctx.beginPath(); ctx.moveTo(sx, sy - 26); ctx.lineTo(sx - 24, sy + 14); ctx.lineTo(sx, sy + 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB;
      ctx.beginPath(); ctx.moveTo(sx, sy - 26); ctx.lineTo(sx + 24, sy + 14); ctx.lineTo(sx, sy + 6); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = NORMAL_NORTH_BEVEL_RGB; ctx.lineWidth = 4; ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      const hx = width * 0.5 + Math.cos(a) * 86; const hy = height * 0.5 + Math.sin(a) * 86;
      if (s === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
    }
    ctx.closePath(); ctx.stroke();
  } else if (biomeId === 'toxic') {
    for (let x = wt + slab; x < width - wt; x += slab) {
      ctx.fillStyle = NORMAL_SOFT_WEST_RGB; ctx.fillRect(x - 2, wt, 2, innerH);
      ctx.fillStyle = NORMAL_SOFT_EAST_RGB; ctx.fillRect(x, wt, 2, innerH);
    }
    drawRecessedTrenchNormals(ctx, wt + 54, Math.round(wt + innerH * 0.27) - 10, Math.max(40, innerW - 108), 20, 18);
    drawRecessedTrenchNormals(ctx, wt + 54, Math.round(wt + innerH * 0.73) - 10, Math.max(40, innerW - 108), 20, 18);
  } else {
    for (let x = wt + slab; x < width - wt; x += slab) {
      ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(x - 1, wt, 2, innerH);
      ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(x + 1, wt, 2, innerH);
    }
    for (let y = wt + slab; y < height - wt; y += slab) {
      ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB; ctx.fillRect(wt, y - 1, innerW, 2);
      ctx.fillStyle = NORMAL_SOFT_SOUTH_RGB; ctx.fillRect(wt, y + 1, innerW, 2);
    }
    ctx.strokeStyle = NORMAL_NORTH_BEVEL_RGB; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(width * 0.5, height * 0.5, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = NORMAL_SOUTH_FACADE_RGB; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(width * 0.5, height * 0.5, 122, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** Bakes a 100% opaque tangent-space normal map for `room` into `ctx`. */
export function bakeRoomNormalMapToContext(ctx: CanvasRenderingContext2D, room: RoomLayout): void {
  const { width, height, wallBlocks, obstacles } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const desc = getRoomArchitectureDescriptor(room);
  const seed = hashString32(`norm:${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}`);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = NORMAL_NEUTRAL_RGB;
  ctx.fillRect(0, 0, width, height);
  bakeFloorReliefByBiome(ctx, room, room.biomeId, desc.slabSize, seed);

  const parapetH = Math.max(16, wt - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = wt - parapetH;
  ctx.fillStyle = NORMAL_NEUTRAL_RGB; ctx.fillRect(0, 0, width, parapetH);
  ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB; ctx.fillRect(wt - 6, parapetH - 3, innerW + 12, 3);
  ctx.fillStyle = NORMAL_SOUTH_FACADE_RGB; ctx.fillRect(wt - 6, parapetH, innerW + 12, facadeH);
  for (let rx = wt + 32; rx < width - wt - 24; rx += 64) {
    ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(rx, parapetH + 1, 2, facadeH - 2);
    ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(rx + 2, parapetH + 1, 2, facadeH - 2);
  }
  ctx.fillStyle = NORMAL_RIGHT_CHAMFER_RGB; ctx.fillRect(wt - 6, wt, 6, innerH);
  ctx.fillStyle = NORMAL_LEFT_CHAMFER_RGB; ctx.fillRect(width - wt, wt, 6, innerH);
  ctx.fillStyle = NORMAL_NORTH_BEVEL_RGB; ctx.fillRect(wt - 6, height - wt, innerW + 12, 4);

  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    const bFaceH = b.y + b.h >= height - wt - 2 ? 0 : Math.min(26, Math.max(14, Math.round(wt * 0.52)));
    drawBeveledVolumeNormals(ctx, b.x, b.y, b.w, b.h, bFaceH, 4);
  }
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const extH = DEPTH_25D.pillarExtrudeH;
    drawBeveledVolumeNormals(ctx, o.x, o.y - extH, o.w, o.h + extH, extH, 4);
  }
  // Monumental Exit Gate & Route Door stanchion/lintel bevels (100% opaque RGB)
  const gate = room.exitGate;
  if (gate.direction === 'north' || gate.direction === 'south') {
    drawBeveledVolumeNormals(ctx, gate.x - 12, gate.y - 10, 14, gate.height + 20, 10, 3);
    drawBeveledVolumeNormals(ctx, gate.x + gate.width - 2, gate.y - 10, 14, gate.height + 20, 10, 3);
  } else {
    drawBeveledVolumeNormals(ctx, gate.x - 10, gate.y - 12, gate.width + 20, 14, 6, 3);
    drawBeveledVolumeNormals(ctx, gate.x - 10, gate.y + gate.height - 2, gate.width + 20, 14, 6, 3);
  }
}

export function getOrBakeRoomNormalMap(room: RoomLayout): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const desc = getRoomArchitectureDescriptor(room);
  const key = `${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}:${room.width}x${room.height}:${room.wallBlocks.length}:${room.obstacles.length}`;
  for (let i = 0; i < roomNormalCache.length; i++) if (roomNormalCache[i].key === key) return roomNormalCache[i].canvas;
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(room.width));
  off.height = Math.max(1, Math.round(room.height));
  const octx = off.getContext('2d');
  if (!octx) return null;
  bakeRoomNormalMapToContext(octx, room);
  if (roomNormalCache.length >= MAX_BAKED_NORMAL_ROOMS) roomNormalCache.shift();
  roomNormalCache.push({ key, canvas: off });
  return off;
}

/** Headless-safe RGBA normal rasterizer across all 5 biomes (guarantees alpha === 255 everywhere). */
export function rasterizeBiomeNormalSampleRGBA(biomeId: BiomeId, size = 32): Uint8ClampedArray {
  const s = Math.max(8, size | 0);
  const out = new Uint8ClampedArray(s * s * 4);
  const seed = hashString32(`normal-sample:${biomeId}`);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      let nx = 0; let ny = 0; let nz = 1;
      if (y >= s - 6) { ny = 0.8; nz = 0.6; }
      else if (y < 3) { ny = -0.68; nz = 0.73; }
      else if (x < 3) { nx = -0.62; nz = 0.78; }
      else if (x >= s - 3) { nx = 0.62; nz = 0.78; }
      else if (biomeId === 'tech') { nx = x % 8 === 0 ? -0.5 : x % 8 === 1 ? 0.5 : 0; ny = y % 8 === 0 ? -0.5 : 0; }
      else if (biomeId === 'lava') { nx = Math.sin(x * 0.55 + y * 0.35 + (seed & 15)) * 0.48; ny = Math.cos(y * 0.5 - x * 0.25) * 0.42; }
      else if (biomeId === 'ice') { nx = (x + y) % 6 < 3 ? -0.58 : 0.58; ny = (x - y + 64) % 6 < 3 ? -0.32 : 0.32; }
      else if (biomeId === 'toxic') { nx = x % 4 === 0 ? -0.44 : x % 4 === 2 ? 0.44 : 0; ny = y % 6 === 0 ? 0.36 : 0; }
      else {
        const dx = (x - s * 0.5) / (s * 0.5); const dy = (y - s * 0.5) / (s * 0.5);
        if (Math.abs(Math.hypot(dx, dy) - 0.55) < 0.14) { nx = dx * 0.7; ny = dy * 0.7; }
      }
      const [r, g, b] = encodeNormalVectorRgb(nx, ny, nz);
      const idx = (y * s + x) * 4;
      out[idx] = r; out[idx + 1] = g; out[idx + 2] = b; out[idx + 3] = 255;
    }
  }
  return out;
}

export interface NormalBufferState { canvas: HTMLCanvasElement | null; ctx: CanvasRenderingContext2D | null; width: number; height: number; scale: number; }
export function createNormalBufferState(): NormalBufferState { return { canvas: null, ctx: null, width: 0, height: 0, scale: 1 }; }
export function resolveNormalBufferScale(quality: BloomQuality): number { return quality === 'low' ? 0.5 : 1.0; }
export function disposeNormalBufferState(state: NormalBufferState): void { state.canvas = null; state.ctx = null; state.width = 0; state.height = 0; }

export function ensureNormalBufferSurface(
  state: NormalBufferState, viewportW: number, viewportH: number, quality: BloomQuality, canvasFactory?: () => HTMLCanvasElement,
): boolean {
  if (typeof document === 'undefined' && !canvasFactory) return false;
  const scale = resolveNormalBufferScale(quality);
  const targetW = Math.max(1, Math.round(viewportW * scale));
  const targetH = Math.max(1, Math.round(viewportH * scale));
  if (!state.canvas) {
    const c = canvasFactory ? canvasFactory() : document.createElement('canvas');
    c.width = targetW; c.height = targetH;
    state.canvas = c; state.ctx = c.getContext('2d'); state.width = targetW; state.height = targetH; state.scale = scale;
    return true;
  }
  if (state.width !== targetW || state.height !== targetH || state.scale !== scale) {
    state.canvas.width = targetW; state.canvas.height = targetH; state.width = targetW; state.height = targetH; state.scale = scale;
    return true;
  }
  return false;
}

/** Renders the synchronized opaque Normal Map frame (zero per-frame allocs). */
export function renderNormalBufferFrame(
  state: NormalBufferState, world: World, camera: Camera, viewportW: number, viewportH: number, quality: BloomQuality, alpha: number, isHub: boolean,
  cameraView?: CombatCameraView | null,
): void {
  const ctx = state.ctx;
  if (!ctx || !state.canvas) return;
  const scale = resolveNormalBufferScale(quality);
  const zoom = Math.max(0.5, cameraView ? cameraView.zoom : camera.zoom);
  const camX = cameraView ? cameraView.aimX : camera.x;
  const camY = cameraView ? cameraView.aimY : camera.y;
  const shakeX = cameraView ? cameraView.shakeX : camera.shakeX;
  const shakeY = cameraView ? cameraView.shakeY : camera.shakeY;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = NORMAL_NEUTRAL_RGB;
  ctx.fillRect(0, 0, state.width, state.height);

  ctx.scale(scale, scale);
  ctx.translate(viewportW * 0.5 + shakeX * zoom, viewportH * 0.5 + shakeY * zoom);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  if (isHub) {
    renderHubNormalPass(ctx, world);
  } else if (world.runtime.worldRegion) {
    renderWorldRegionNormalPass(ctx, world);
  } else {
    const baked = getOrBakeRoomNormalMap(world.room);
    if (baked) ctx.drawImage(baked, 0, 0);
  }

  const dome = getEntityDomeSprite();
  if (dome) {
    const tProps = getWorldTacticalProps(world);
    for (let i = 0; i < tProps.length; i++) {
      const tp = tProps[i];
      if (tp.state === 'collapsed') continue;
      const r = Math.max(18, tp.radius * 1.45);
      ctx.drawImage(dome, tp.x - r, tp.y - r * 1.15, r * 2, r * 2);
    }
    for (let i = 0; i < world.hazards.length; i++) {
      const h = world.hazards[i];
      if (!h.detonated) { const r = h.radius * 1.35; ctx.drawImage(dome, h.x - r, h.y - r, r * 2, r * 2); }
    }
    const altar = world.room.bonusAltar;
    if (altar) ctx.drawImage(dome, altar.x - 32, altar.y - 38, 64, 64);
    const ob = world.room.challengeObelisk;
    if (ob) ctx.drawImage(dome, ob.x - 28, ob.y - 44, 56, 68);
    const gash = world.room.gashapon;
    if (gash && !gash.exploded) ctx.drawImage(dome, gash.x - 28, gash.y - 42, 56, 64);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      const r = e.radius * (e.isBoss ? 1.65 : 1.5);
      ctx.drawImage(dome, lerp(e.prevX, e.x, alpha) - r, lerp(e.prevY, e.y, alpha) - r * 1.1, r * 2, r * 2);
    }
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p.hp <= 0 && !p.downed) continue;
      const r = p.radius * 1.65;
      ctx.drawImage(dome, lerp(p.prevX, p.x, alpha) - r, lerp(p.prevY, p.y, alpha) - r * 1.1, r * 2, r * 2);
    }
  }
  ctx.restore();
}
