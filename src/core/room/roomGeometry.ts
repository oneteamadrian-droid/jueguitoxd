import {
  BIOME_HAZARD_POOLS,
  BIOME_TRAP_BY_BIOME,
  DOOR_GEOMETRY,
  FLOOR_DETAIL_CONFIG,
  FLOOR_DETAIL_VARIANTS,
  ROOM_SHAPE_DIMENSIONS,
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
): ObstacleRect[] {
  const d = ROOM_SHAPE_DIMENSIONS;
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;
  let candidates: ObstacleRect[] = [];

  if (shape === 'cross') {
    const cw = Math.round(innerW * d.crossWidthRatio);
    const ch = Math.round(innerH * d.crossHeightRatio);
    candidates = [
      { x: wall, y: wall, w: cw, h: ch },
      { x: width - wall - cw, y: wall, w: cw, h: ch },
      { x: wall, y: height - wall - ch, w: cw, h: ch },
      { x: width - wall - cw, y: height - wall - ch, w: cw, h: ch },
    ];
  } else if (shape === 'octagonal') {
    const cw1 = d.octagonalOuterW;
    const ch1 = d.octagonalOuterH;
    const cw2 = d.octagonalInnerW;
    const ch2 = d.octagonalInnerH;
    candidates = [
      { x: wall, y: wall, w: cw1, h: ch1 },
      { x: wall, y: wall, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: wall, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: wall, w: cw2, h: ch2 },
      { x: wall, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: wall, y: height - wall - ch2, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: height - wall - ch2, w: cw2, h: ch2 },
    ];
  } else if (shape === 'hourglass') {
    const pinchW = d.hourglassPinchW;
    const pinchH = d.hourglassPinchH;
    const midY = Math.round(height * 0.5 - pinchH * 0.5);
    candidates = [
      { x: wall, y: midY, w: pinchW, h: pinchH },
      { x: width - wall - pinchW, y: midY, w: pinchW, h: pinchH },
    ];
  } else if (shape === 'l_wing') {
    candidates = [
      { x: wall, y: wall, w: d.lWingTopLeftW, h: d.lWingTopLeftH },
      {
        x: width - wall - d.lWingBottomRightW,
        y: height - wall - d.lWingBottomRightH,
        w: d.lWingBottomRightW,
        h: d.lWingBottomRightH,
      },
    ];
  } else {
    const bw = d.cathedralCornerW;
    const bh = d.cathedralCornerH;
    candidates = [
      { x: wall, y: wall, w: bw, h: bh },
      { x: width - wall - bw, y: wall, w: bw, h: bh },
      { x: wall, y: height - wall - bh, w: bw, h: bh },
      { x: width - wall - bw, y: height - wall - bh, w: bw, h: bh },
    ];
  }

  return candidates.filter((wb) => !blockedZones.some((z) => rectsOverlap(wb, z, d.doorClearanceMargin)));
}

export function generateFloorDetails(rng: SeededRng, width: number, height: number, wall: number): FloorDetail[] {
  const details: FloorDetail[] = [];
  const { count, margin, minSize, maxSize } = FLOOR_DETAIL_CONFIG;
  for (let i = 0; i < count; i++) {
    details.push({
      x: Math.round(rng.range(wall + margin, width - wall - margin)),
      y: Math.round(rng.range(wall + margin, height - wall - margin)),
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
