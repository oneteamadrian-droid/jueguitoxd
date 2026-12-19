/**
 * Deterministic Offscreen Room Architecture Baker (Canvas 2D, 60 FPS Desktop & Mobile).
 * Pre-renders static floor slabs, cracks, biome inlays, extruded 2.5D north wall architecture,
 * non-square cutout ramparts, and base contact ambient occlusion into a cached offscreen canvas.
 * STRICT RULE: Uses pure visual hash ONLY — zero simulation RNG mutations, strictly deterministic.
 */
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { BiomeId, RoomLayout, RoomVisualTheme } from '../../core/types';
import { resolveRoomVisualTheme } from '../../core/world/tacticalRoomProps';
import {
  BLUEPRINT_WORLD_VOID,
  drawBlueprintFloorSurface,
  getBlueprintWallTones,
} from '../layers/blueprintStylePrimitives';
import { getComicHatchPattern, getConcreteGrainPattern } from '../layers/surfaceCache';
import { drawBiomeFloorInlays, drawExtrudedNorthWallModules } from './biomeArchitectureMotifs';
import { DEPTH_25D, hashString32 } from './depth25DMetrics';

export interface RoomArchitectureDescriptor {
  biomeId: BiomeId;
  theme: RoomVisualTheme;
  slabSize: number;
  floorTone: string;
  mortarTone: string;
  trimAccent: string;
  northFixtureKind: 'server_rack' | 'furnace_grate' | 'frost_arch' | 'bio_pipe' | 'astral_niche' | 'citadel_sconce';
  skylightAngle: number;
  isExteriorOutskirts: boolean;
}

interface BakedRoomEntry {
  key: string;
  canvas: HTMLCanvasElement;
}

const roomBakeCache: BakedRoomEntry[] = [];
const MAX_BAKED_ROOMS = 3;

export function clearRoomArchitectureBakeCache(): void {
  roomBakeCache.length = 0;
}

/** Pure headless-safe architectural descriptor per room + biome + visual sub-theme. */
export function getRoomArchitectureDescriptor(room: RoomLayout): RoomArchitectureDescriptor {
  const theme = resolveRoomVisualTheme(room);
  const b = room.biomeId;

  if (theme === 'sanctuary_courtyard') {
    return { biomeId: b, theme, slabSize: 112, floorTone: '#1b1822', mortarTone: 'rgba(6, 6, 9, 0.56)', trimAccent: '#c9973e', northFixtureKind: 'citadel_sconce', skylightAngle: 0.34, isExteriorOutskirts: true };
  }
  if (b === 'tech') {
    return {
      biomeId: b,
      theme,
      slabSize: theme === 'tech_reactor_gallery' ? 96 : 128,
      floorTone: theme === 'tech_outskirts_gate' ? '#1b1c1f' : theme === 'tech_server_vault' ? '#141922' : '#181a1f',
      mortarTone: 'rgba(6, 7, 10, 0.58)',
      trimAccent: theme === 'tech_server_vault' ? '#38bdf8' : theme === 'tech_outskirts_gate' ? '#c9973e' : '#c26c38',
      northFixtureKind: theme === 'tech_outskirts_gate' ? 'citadel_sconce' : 'server_rack',
      skylightAngle: theme === 'tech_outskirts_gate' ? 0.42 : 0.25,
      isExteriorOutskirts: theme === 'tech_outskirts_gate',
    };
  }
  if (b === 'lava') {
    return {
      biomeId: b,
      theme,
      slabSize: theme === 'lava_basalt_bridge' ? 104 : 120,
      floorTone: theme === 'lava_magma_chamber' ? '#1c1212' : '#191414',
      mortarTone: 'rgba(8, 4, 4, 0.64)',
      trimAccent: theme === 'lava_sunken_forge' ? '#f97316' : '#c9973e',
      northFixtureKind: 'furnace_grate',
      skylightAngle: 0.28,
      isExteriorOutskirts: false,
    };
  }
  if (b === 'ice') {
    return {
      biomeId: b,
      theme,
      slabSize: theme === 'ice_prismatic_gallery' ? 112 : 128,
      floorTone: theme === 'ice_frozen_vault' ? '#121a24' : '#151c24',
      mortarTone: 'rgba(5, 10, 16, 0.56)',
      trimAccent: theme === 'ice_prismatic_gallery' ? '#7dd3fc' : '#2ea893',
      northFixtureKind: 'frost_arch',
      skylightAngle: 0.36,
      isExteriorOutskirts: theme === 'ice_fractured_glacier',
    };
  }
  if (b === 'toxic') {
    return {
      biomeId: b,
      theme,
      slabSize: 116,
      floorTone: theme === 'toxic_fallen_greenhouse' ? '#151b14' : '#171a13',
      mortarTone: 'rgba(6, 9, 5, 0.6)',
      trimAccent: theme === 'toxic_corrosive_drain' ? '#a3e635' : '#b8cc2e',
      northFixtureKind: 'bio_pipe',
      skylightAngle: 0.32,
      isExteriorOutskirts: theme === 'toxic_fallen_greenhouse',
    };
  }
  return {
    biomeId: 'void',
    theme,
    slabSize: theme === 'void_suspended_rift' ? 108 : 128,
    floorTone: theme === 'void_astral_observatory' ? '#120f1a' : '#110d15',
    mortarTone: 'rgba(5, 3, 8, 0.66)',
    trimAccent: theme === 'void_astral_observatory' ? '#e0dbd0' : '#be1847',
    northFixtureKind: 'astral_niche',
    skylightAngle: 0.22,
    isExteriorOutskirts: false,
  };
}

function buildBakeKey(room: RoomLayout, aesthetic: AestheticThemeConfig, rubbleVersion: number): string {
  const theme = resolveRoomVisualTheme(room);
  return `${room.roomNumber}:${room.biomeId}:${theme}:${room.shape}:${room.width}x${room.height}:${aesthetic.id}:${rubbleVersion}:${room.wallBlocks.length}:${room.obstacles.length}`;
}

function drawCutoutsBaked(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  concretePattern: CanvasPattern | null,
  hatchPattern: CanvasPattern | null,
): void {
  const { width, height, wallBlocks } = room;
  const w = ARENA_CONFIG.wallThickness;
  if (wallBlocks.length === 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(w, w, width - w * 2, height - w * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(5, 6, 10, 0.54)';
  for (const b of wallBlocks) ctx.fillRect(b.x - 10, b.y - 6, b.w + 24, b.h + 28);
  ctx.restore();

  for (const b of wallBlocks) {
    const tW = b.x <= w + 2;
    const tE = b.x + b.w >= width - w - 2;
    const tN = b.y <= w + 2;
    const tS = b.y + b.h >= height - w - 2;
    const ex = tW ? 0 : b.x;
    const ey = tN ? 0 : b.y;
    const ew = (tE ? width : b.x + b.w) - ex;
    const eh = (tS ? height : b.y + b.h) - ey;

    const wt = getBlueprintWallTones(room.biomeId);
    ctx.fillStyle = wt.fill;
    ctx.fillRect(ex, ey, ew, eh);
    ctx.fillStyle = wt.cap;
    ctx.fillRect(ex + 2, ey + 2, ew - 4, eh - 4);
    if (!tS) {
      const faceH = Math.min(24, Math.max(14, Math.round(w * 0.48)));
      const fy = b.y + b.h - faceH;
      ctx.fillStyle = 'rgba(5, 6, 10, 0.52)';
      ctx.fillRect(b.x, fy, b.w, faceH);
      if (hatchPattern) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = hatchPattern;
        ctx.fillRect(b.x, fy, b.w, faceH);
        ctx.restore();
      }
      ctx.fillStyle = wt.edge;
      ctx.fillRect(b.x, fy - 1.5, b.w, 1.5);
    }
    const rim = Math.max(24, w - 8);
    const vx = tW ? 0 : b.x + rim;
    const vy = tN ? 0 : b.y + rim;
    const vr = tE ? width : b.x + b.w - rim;
    const vb = tS ? height : b.y + b.h - rim;
    if (vr - vx >= 44 && vb - vy >= 44) {
      ctx.fillStyle = BLUEPRINT_WORLD_VOID;
      ctx.fillRect(vx, vy, vr - vx, vb - vy);
      ctx.strokeStyle = wt.edge;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(vx, vy, vr - vx, vb - vy);
    }
    ctx.strokeStyle = wt.edge;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, b.h - 1.5);
  }
  void concretePattern;
  void aesthetic;
  void palette;
}

export function bakeRoomArchitectureToContext(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
): void {
  const { width, height, floorDetails, obstacles } = room;
  const w = ARENA_CONFIG.wallThickness;
  const innerW = width - w * 2;
  const innerH = height - w * 2;
  const desc = getRoomArchitectureDescriptor(room);
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}`);
  const wallPattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.5);
  const wt = getBlueprintWallTones(room.biomeId);

  // Architect Blueprint deep void + crisp drafting grid strictly below bloom threshold
  drawBlueprintFloorSurface(ctx, room.biomeId, w, w, innerW, innerH, false);

  ctx.save();
  ctx.beginPath();
  ctx.rect(w, w, innerW, innerH);
  ctx.clip();

  ctx.save();
  ctx.globalAlpha = 0.28;
  drawBiomeFloorInlays(ctx, room, desc, palette, seed);
  ctx.restore();

  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    if (d.variant !== 'crack') continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    ctx.strokeStyle = 'rgba(5, 6, 10, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-d.size * 0.55, 0);
    ctx.lineTo(-d.size * 0.1, -d.size * 0.22);
    ctx.lineTo(d.size * 0.2, d.size * 0.08);
    ctx.lineTo(d.size * 0.55, d.size * 0.16);
    ctx.stroke();
    ctx.restore();
  }

  const northAO = ctx.createLinearGradient(0, w, 0, w + 38);
  northAO.addColorStop(0, 'rgba(4, 5, 8, 0.56)');
  northAO.addColorStop(1, 'rgba(4, 5, 8, 0)');
  ctx.fillStyle = northAO;
  ctx.fillRect(w, w, innerW, 38);

  const westAO = ctx.createLinearGradient(w, 0, w + 24, 0);
  westAO.addColorStop(0, 'rgba(4, 5, 8, 0.42)');
  westAO.addColorStop(1, 'rgba(4, 5, 8, 0)');
  ctx.fillStyle = westAO;
  ctx.fillRect(w, w, 24, innerH);

  ctx.fillStyle = 'rgba(4, 5, 9, 0.4)';
  for (const ob of obstacles) ctx.fillRect(ob.x - 4, ob.y + ob.h - 4, ob.w + 16, 14);
  ctx.restore();

  const parapetH = Math.max(16, w - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = w - parapetH;
  ctx.fillStyle = wt.fill;
  ctx.fillRect(0, 0, width, w);
  ctx.fillRect(0, height - w, width, w);
  ctx.fillRect(0, 0, w, height);
  ctx.fillRect(width - w, 0, w, height);

  ctx.fillStyle = wt.cap;
  ctx.fillRect(3, 3, width - 6, parapetH);
  ctx.fillRect(3, height - w + 5, width - 6, w - 8);
  ctx.fillRect(3, 3, w - 12, height - 6);
  ctx.fillRect(width - w + 9, 3, w - 12, height - 6);

  ctx.fillStyle = 'rgba(5, 6, 10, 0.48)';
  ctx.fillRect(w, parapetH + 2, innerW, facadeH - 2);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(w, parapetH + 2, innerW, facadeH - 2);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 0.45;
  drawExtrudedNorthWallModules(ctx, room, desc, palette, parapetH, facadeH);
  ctx.restore();

  // Crisp non-blooming blueprint perimeter edge (strictly below bloom threshold)
  ctx.fillStyle = wt.edge;
  ctx.fillRect(w, parapetH, innerW, 1.5);
  ctx.strokeStyle = wt.edge;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w + 0.75, w + 0.75, innerW - 1.5, innerH - 1.5);

  drawCutoutsBaked(ctx, room, palette, aesthetic, wallPattern, hatchPattern);
}

export function getOrBakeRoomArchitecture(
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  rubbleVersion: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = buildBakeKey(room, aesthetic, rubbleVersion);
  for (let i = 0; i < roomBakeCache.length; i++) {
    if (roomBakeCache[i].key === key) return roomBakeCache[i].canvas;
  }
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(room.width));
  off.height = Math.max(1, Math.round(room.height));
  const octx = off.getContext('2d');
  if (!octx) return null;
  bakeRoomArchitectureToContext(octx, room, palette, aesthetic);
  if (roomBakeCache.length >= MAX_BAKED_ROOMS) roomBakeCache.shift();
  roomBakeCache.push({ key, canvas: off });
  return off;
}

export function drawBakedRoomArchitecture(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  rubbleVersion: number,
): void {
  const baked = getOrBakeRoomArchitecture(room, palette, aesthetic, rubbleVersion);
  if (baked) ctx.drawImage(baked, 0, 0);
  else bakeRoomArchitectureToContext(ctx, room, palette, aesthetic);
}
