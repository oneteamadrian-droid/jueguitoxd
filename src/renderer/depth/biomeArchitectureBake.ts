/**
 * Deterministic Offscreen Room Architecture Baker (Canvas 2D, 60 FPS Desktop & Mobile).
 * Pre-renders static floor slabs, cracks, biome inlays, extruded 2.5D north wall architecture,
 * non-square cutout ramparts, and base contact ambient occlusion into a cached offscreen canvas.
 * STRICT RULE: Uses pure visual hash ONLY — zero simulation RNG mutations, strictly deterministic.
 */
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { BiomeId, RoomLayout, RoomVisualTheme } from '../../core/types';
import { resolveRoomVisualTheme } from '../../core/world/tacticalRoomProps';
import { bakeAllBiomesRoomFloorAndAO, clearAllBiomesMaterialCache } from './allBiomesMaterialBake';
import { drawMonumentalPerimeterWalls25D, drawMonumentalWallBlock25D } from './allBiomesMonumental25D';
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
  clearAllBiomesMaterialCache();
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

export function bakeRoomArchitectureToContext(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  palette: BiomePalette,
  _aesthetic: AestheticThemeConfig,
  transparentVoid = false,
): void {
  const { width, height } = room;
  const w = ARENA_CONFIG.wallThickness;
  const desc = getRoomArchitectureDescriptor(room);
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}`);

  // Unified dark commercial floor materiality + biome landmarks + 28-30px multi-band AO (all 5 biomes)
  bakeAllBiomesRoomFloorAndAO(ctx, room, desc, palette, seed);

  // Monumental 3-plane 2.5D perimeter walls, corner pilasters, and cutout wallBlocks (all 5 biomes)
  const parapetH = Math.max(16, w - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = w - parapetH;
  drawMonumentalPerimeterWalls25D(ctx, room, desc, parapetH, facadeH);
  const techAccent =
    room.biomeId === 'tech' && (desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate')
      ? '#fbbf24'
      : '#67e8f9';
  for (let i = 0; i < room.wallBlocks.length; i++) {
    drawMonumentalWallBlock25D(ctx, room.wallBlocks[i], width, height, w, room.biomeId, palette, techAccent, transparentVoid);
  }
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
