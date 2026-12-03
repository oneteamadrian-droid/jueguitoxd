import {
  BIOME_HAZARD_POOLS,
  BIOME_TRAP_BY_BIOME,
  DOOR_GEOMETRY,
  FLOOR_DETAIL_CONFIG,
  FLOOR_DETAIL_VARIANTS,
} from '../../data/roomTemplates';
import type {
  BiomeId,
  BiomeTrapKind,
  ExitDirection,
  ExitGate,
  FloorDetail,
  HazardKind,
  ObstacleRect,
  RoomShape,
  Vec2,
} from '../types';
import { SeededRng } from '../../engine/SeededRng';
import { buildShapeWallCutouts } from './roomShapes';

export function oppositeDirection(dir: ExitDirection): ExitDirection {
  if (dir === 'north') return 'south';
  if (dir === 'south') return 'north';
  if (dir === 'east') return 'west';
  return 'east';
}

export function buildExitGate(direction: ExitDirection, width: number, height: number, wall: number): ExitGate {
  const { doorSpan, gateOverhang } = DOOR_GEOMETRY;
  if (direction === 'north') {
    return {
      x: width * 0.5 - doorSpan * 0.5,
      y: 0,
      width: doorSpan,
      height: wall + gateOverhang,
      direction,
      unlocked: false,
    };
  }
  if (direction === 'south') {
    return {
      x: width * 0.5 - doorSpan * 0.5,
      y: height - wall - gateOverhang,
      width: doorSpan,
      height: wall + gateOverhang,
      direction,
      unlocked: false,
    };
  }
  if (direction === 'east') {
    return {
      x: width - wall - gateOverhang,
      y: height * 0.5 - doorSpan * 0.5,
      width: wall + gateOverhang,
      height: doorSpan,
      direction,
      unlocked: false,
    };
  }
  return {
    x: 0,
    y: height * 0.5 - doorSpan * 0.5,
    width: wall + gateOverhang,
    height: doorSpan,
    direction,
    unlocked: false,
  };
}

export function buildSpawnForEntry(entry: ExitDirection, width: number, height: number, wall: number): Vec2 {
  const { spawnOffsetVertical, spawnOffsetHorizontal } = DOOR_GEOMETRY;
  if (entry === 'north') return { x: width * 0.5, y: wall + spawnOffsetVertical };
  if (entry === 'south') return { x: width * 0.5, y: height - wall - spawnOffsetVertical };
  if (entry === 'east') return { x: width - wall - spawnOffsetHorizontal, y: height * 0.5 };
  return { x: wall + spawnOffsetHorizontal, y: height * 0.5 };
}

export function buildDoorExclusionZone(dir: ExitDirection, width: number, height: number, wall: number): ObstacleRect {
  const g = DOOR_GEOMETRY;
  if (dir === 'north') {
    return { x: width * 0.5 - g.exclusionVerticalHalfW, y: wall, w: g.exclusionVerticalW, h: g.exclusionVerticalH };
  }
  if (dir === 'south') {
    return {
      x: width * 0.5 - g.exclusionVerticalHalfW,
      y: height - wall - g.exclusionVerticalH,
      w: g.exclusionVerticalW,
      h: g.exclusionVerticalH,
    };
  }
  if (dir === 'east') {
    return {
      x: width - wall - g.exclusionHorizontalW,
      y: height * 0.5 - g.exclusionHorizontalHalfH,
      w: g.exclusionHorizontalW,
      h: g.exclusionHorizontalH,
    };
  }
  return {
    x: wall,
    y: height * 0.5 - g.exclusionHorizontalHalfH,
    w: g.exclusionHorizontalW,
    h: g.exclusionHorizontalH,
  };
}

export function rectsOverlap(a: ObstacleRect, b: ObstacleRect, margin = 0): boolean {
  return (
    a.x - margin < b.x + b.w &&
    a.x + a.w + margin > b.x &&
    a.y - margin < b.y + b.h &&
    a.y + a.h + margin > b.y
  );
}

export function pointInsideObstacles(x: number, y: number, radius: number, obstacles: readonly ObstacleRect[]): boolean {
  for (const obs of obstacles) {
    const closestX = Math.max(obs.x, Math.min(x, obs.x + obs.w));
    const closestY = Math.max(obs.y, Math.min(y, obs.y + obs.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

export function buildRoomShapeWallBlocks(
  shape: RoomShape,
  width: number,
  height: number,
  wall: number,
  blockedZones: readonly ObstacleRect[],
  entryDir: ExitDirection = 'south',
  exitDir: ExitDirection = 'north',
  rng?: SeededRng,
): ObstacleRect[] {
  return buildShapeWallCutouts(shape, width, height, wall, blockedZones, entryDir, exitDir, rng);
}

export function generateFloorDetails(
  rng: SeededRng,
  width: number,
  height: number,
  wall: number,
  wallBlocks: readonly ObstacleRect[] = [],
): FloorDetail[] {
  const details: FloorDetail[] = [];
  const { count, margin, minSize, maxSize } = FLOOR_DETAIL_CONFIG;
  let attempts = 0;
  while (details.length < count && attempts < count * 4) {
    attempts += 1;
    const x = Math.round(rng.range(wall + margin, width - wall - margin));
    const y = Math.round(rng.range(wall + margin, height - wall - margin));
    if (wallBlocks.length > 0 && pointInsideObstacles(x, y, 24, wallBlocks)) continue;
    details.push({
      x,
      y,
      size: rng.range(minSize, maxSize),
      variant: rng.pick(FLOOR_DETAIL_VARIANTS),
      rotation: rng.range(0, Math.PI * 2),
    });
  }
  return details;
}

export function biomeTrapKindFor(biomeId: BiomeId): BiomeTrapKind {
  return BIOME_TRAP_BY_BIOME[biomeId];
}

export function pickBiomeHazardKind(biomeId: BiomeId, rng: SeededRng): HazardKind {
  return rng.pick(BIOME_HAZARD_POOLS[biomeId]);
}

export function findClearPoint(
  rng: SeededRng,
  width: number,
  height: number,
  wall: number,
  playerSpawn: Vec2,
  allSolids: readonly ObstacleRect[],
  avoidPoints: readonly Vec2[],
  minDistFromSpawn = 160,
  minDistFromOthers = 96,
): Vec2 | null {
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.round(rng.range(wall + 115, width - wall - 115));
    const y = Math.round(rng.range(wall + 115, height - wall - 115));
    if (Math.hypot(x - playerSpawn.x, y - playerSpawn.y) < minDistFromSpawn) continue;
    if (pointInsideObstacles(x, y, 48, allSolids)) continue;
    if (avoidPoints.some((pt) => Math.hypot(pt.x - x, pt.y - y) < minDistFromOthers)) continue;
    return { x, y };
  }
  return null;
}
