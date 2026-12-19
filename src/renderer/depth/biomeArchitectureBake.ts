/**
 * Deterministic Offscreen Room Architecture Baker (Canvas 2D, 60 FPS Desktop & Mobile).
 * Pre-renders static floor slabs, cracks, biome inlays, extruded 2.5D north wall architecture,
 * non-square cutout ramparts, and base contact ambient occlusion into a cached offscreen canvas.
 * STRICT RULE: Uses pure visual hash ONLY — zero simulation RNG mutations, strictly deterministic.
 */
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { BiomeId, RoomLayout, RoomVisualTheme } from '../../core/types';
import { resolveRoomVisualTheme } from '../../core/world/tacticalRoomProps';
import { INK } from '../layers/drawUtils';
import { getComicHatchPattern, getConcreteGrainPattern } from '../layers/surfaceCache';
import { drawBiomeFloorInlays, drawExtrudedNorthWallModules } from './biomeArchitectureMotifs';
import { DEPTH_25D, hashString32, hashVisual32 } from './depth25DMetrics';
import { drawTechExtrudedWallBlock25D, drawTechPerimeterWalls25D } from './techArchitecture25D';
import { bakeTechRoomFloorAndAO } from './techBiomeMaterialBake';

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

function buildBakeKey(
  room: RoomLayout,
  aesthetic: AestheticThemeConfig,
  rubbleVersion: number,
  transparentVoid: boolean,
): string {
  const theme = resolveRoomVisualTheme(room);
  return `${room.roomNumber}:${room.biomeId}:${theme}:${room.shape}:${room.width}x${room.height}:${aesthetic.id}:${rubbleVersion}:${room.wallBlocks.length}:${room.obstacles.length}:${transparentVoid ? 1 : 0}`;
}

function drawCutoutsBaked(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  concretePattern: CanvasPattern | null,
  hatchPattern: CanvasPattern | null,
  transparentVoid = false,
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

    ctx.fillStyle = palette.wallFill;
    ctx.fillRect(ex, ey, ew, eh);
    ctx.fillStyle = palette.wallTop;
    ctx.fillRect(ex + 2, ey + 2, ew - 4, eh - 4);
    if (concretePattern) {
      ctx.fillStyle = concretePattern;
      ctx.fillRect(ex + 2, ey + 2, ew - 4, eh - 4);
    }
    if (!tS) {
      const faceH = Math.min(24, Math.max(14, Math.round(w * 0.48)));
      const fy = b.y + b.h - faceH;
      ctx.fillStyle = 'rgba(5, 6, 10, 0.52)';
      ctx.fillRect(b.x, fy, b.w, faceH);
      if (hatchPattern) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = hatchPattern;
        ctx.fillRect(b.x, fy, b.w, faceH);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(229, 223, 210, 0.2)';
      ctx.fillRect(b.x, fy - 1.5, b.w, 1.5);
    }
    const rim = Math.max(24, w - 8);
    const vx = tW ? 0 : b.x + rim;
    const vy = tN ? 0 : b.y + rim;
    const vr = tE ? width : b.x + b.w - rim;
    const vb = tS ? height : b.y + b.h - rim;
    if (vr - vx >= 44 && vb - vy >= 44) {
      if (transparentVoid) {
        ctx.clearRect(vx, vy, vr - vx, vb - vy);
      } else {
        ctx.fillStyle = palette.voidFill;
        ctx.fillRect(vx, vy, vr - vx, vb - vy);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(vx, vy, vr - vx, vb - vy);
    }
    ctx.strokeStyle = aesthetic.trimStroke;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
  }
}

export function bakeRoomArchitectureToContext(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  transparentVoid = false,
): void {
  const { width, height, floorDetails, obstacles } = room;
  const w = ARENA_CONFIG.wallThickness;
  const innerW = width - w * 2;
  const innerH = height - w * 2;
  const desc = getRoomArchitectureDescriptor(room);
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}`);
  const isTech = room.biomeId === 'tech' && !room.isBonusRoom;
  if (isTech) {
    bakeTechRoomFloorAndAO(ctx, room, desc, palette, seed);
    const parapetH = Math.max(16, w - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
    const facadeH = w - parapetH;
    drawTechPerimeterWalls25D(ctx, room, desc, parapetH, facadeH);
    const accentHex = desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate' ? '#fbbf24' : '#67e8f9';
    for (const b of room.wallBlocks) {
      drawTechExtrudedWallBlock25D(ctx, b, width, height, w, palette, accentHex, transparentVoid);
    }
    return;
  }
  const concretePattern = getConcreteGrainPattern(ctx, room.isBonusRoom ? 'sanctuary' : palette.id);
  const wallPattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.5);

  ctx.fillStyle = desc.floorTone;
  ctx.fillRect(w, w, innerW, innerH);
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(w, w, innerW, innerH);
  }
  ctx.fillStyle = aesthetic.floorOverlay;
  ctx.fillRect(w, w, innerW, innerH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(w, w, innerW, innerH);
  ctx.clip();

  const slab = desc.slabSize;
  for (let sx = w; sx < width - w; sx += slab) {
    for (let sy = w; sy < height - w; sy += slab) {
      const h = hashVisual32(sx, sy, seed) % 9;
      if (h === 0 || h === 1) {
        ctx.fillStyle = 'rgba(5, 6, 10, 0.16)';
        ctx.fillRect(sx, sy, slab, slab);
      } else if (h === 2) {
        ctx.fillStyle = 'rgba(229, 223, 210, 0.032)';
        ctx.fillRect(sx, sy, slab, slab);
      } else if (h === 3) {
        ctx.fillStyle = 'rgba(5, 6, 10, 0.14)';
        ctx.beginPath();
        ctx.ellipse(sx + slab * 0.55, sy + slab * 0.52, slab * 0.28, slab * 0.17, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.strokeStyle = desc.mortarTone;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = w + slab; x < width - w; x += slab) {
    ctx.moveTo(x, w);
    ctx.lineTo(x, height - w);
  }
  for (let y = w + slab; y < height - w; y += slab) {
    ctx.moveTo(w, y);
    ctx.lineTo(width - w, y);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(229, 223, 210, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = w + slab; x < width - w; x += slab) {
    ctx.moveTo(x + 1.5, w);
    ctx.lineTo(x + 1.5, height - w);
  }
  for (let y = w + slab; y < height - w; y += slab) {
    ctx.moveTo(w, y + 1.5);
    ctx.lineTo(width - w, y + 1.5);
  }
  ctx.stroke();

  drawBiomeFloorInlays(ctx, room, desc, palette, seed);

  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    if (d.variant === 'stone') {
      ctx.fillStyle = palette.floorSubtle;
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.46)';
      ctx.lineWidth = 1;
      ctx.fillRect(-d.size * 0.52, -d.size * 0.34, d.size * 1.04, d.size * 0.68);
      ctx.strokeRect(-d.size * 0.52, -d.size * 0.34, d.size * 1.04, d.size * 0.68);
    } else if (d.variant === 'crack') {
      ctx.strokeStyle = 'rgba(5, 6, 10, 0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-d.size * 0.55, 0);
      ctx.lineTo(-d.size * 0.1, -d.size * 0.22);
      ctx.lineTo(d.size * 0.2, d.size * 0.08);
      ctx.lineTo(d.size * 0.55, d.size * 0.16);
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.floorAccent;
      ctx.fillRect(-2.5, -2.5, 5, 5);
    }
    ctx.restore();
  }

  const northAO = ctx.createLinearGradient(0, w, 0, w + 38);
  northAO.addColorStop(0, 'rgba(4, 5, 8, 0.62)');
  northAO.addColorStop(1, 'rgba(4, 5, 8, 0)');
  ctx.fillStyle = northAO;
  ctx.fillRect(w, w, innerW, 38);

  const westAO = ctx.createLinearGradient(w, 0, w + 24, 0);
  westAO.addColorStop(0, 'rgba(4, 5, 8, 0.46)');
  westAO.addColorStop(1, 'rgba(4, 5, 8, 0)');
  ctx.fillStyle = westAO;
  ctx.fillRect(w, w, 24, innerH);

  ctx.fillStyle = 'rgba(4, 5, 9, 0.44)';
  for (const ob of obstacles) ctx.fillRect(ob.x - 4, ob.y + ob.h - 4, ob.w + 16, 14);
  ctx.restore();

  const parapetH = Math.max(16, w - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = w - parapetH;
  ctx.fillStyle = palette.wallFill;
  ctx.fillRect(0, 0, width, w);
  ctx.fillRect(0, height - w, width, w);
  ctx.fillRect(0, 0, w, height);
  ctx.fillRect(width - w, 0, w, height);

  ctx.fillStyle = palette.wallTop;
  ctx.fillRect(3, 3, width - 6, parapetH);
  ctx.fillRect(3, height - w + 5, width - 6, w - 8);
  ctx.fillRect(3, 3, w - 12, height - 6);
  ctx.fillRect(width - w + 9, 3, w - 12, height - 6);
  if (wallPattern) {
    ctx.fillStyle = wallPattern;
    ctx.fillRect(3, 3, width - 6, parapetH);
    ctx.fillRect(3, height - w + 5, width - 6, w - 8);
    ctx.fillRect(3, 3, w - 12, height - 6);
    ctx.fillRect(width - w + 9, 3, w - 12, height - 6);
  }

  ctx.fillStyle = 'rgba(5, 6, 10, 0.5)';
  ctx.fillRect(w, parapetH + 2, innerW, facadeH - 2);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(w, parapetH + 2, innerW, facadeH - 2);
    ctx.restore();
  }
  drawExtrudedNorthWallModules(ctx, room, desc, palette, parapetH, facadeH);

  ctx.fillStyle = 'rgba(229, 223, 210, 0.2)';
  ctx.fillRect(w, parapetH, innerW, 1.8);
  ctx.strokeStyle = desc.trimAccent;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w - 4, w - 4, innerW + 8, innerH + 8);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(w, w, innerW, innerH);

  drawCutoutsBaked(ctx, room, palette, aesthetic, wallPattern, hatchPattern, transparentVoid);
}

export function getOrBakeRoomArchitecture(
  room: RoomLayout,
  palette: BiomePalette,
  aesthetic: AestheticThemeConfig,
  rubbleVersion: number,
  transparentVoid = false,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = buildBakeKey(room, aesthetic, rubbleVersion, transparentVoid);
  for (let i = 0; i < roomBakeCache.length; i++) {
    if (roomBakeCache[i].key === key) return roomBakeCache[i].canvas;
  }
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(room.width));
  off.height = Math.max(1, Math.round(room.height));
  const octx = off.getContext('2d');
  if (!octx) return null;
  bakeRoomArchitectureToContext(octx, room, palette, aesthetic, transparentVoid);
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
  transparentVoid = false,
): void {
  const baked = getOrBakeRoomArchitecture(room, palette, aesthetic, rubbleVersion, transparentVoid);
  if (baked) ctx.drawImage(baked, 0, 0);
  else bakeRoomArchitectureToContext(ctx, room, palette, aesthetic, transparentVoid);
}
