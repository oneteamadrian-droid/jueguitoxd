import { DOOR_GEOMETRY, ROOM_SHAPE_DIMENSIONS, ROOM_SHAPE_SIZES } from '../../data/roomTemplates';
import type { ExitDirection, ObstacleRect, RoomShape } from '../types';
import type { SeededRng } from '../../engine/SeededRng';

function rectsOverlapWithMargin(a: ObstacleRect, b: ObstacleRect, margin: number): boolean {
  return (
    a.x - margin < b.x + b.w &&
    a.x + a.w + margin > b.x &&
    a.y - margin < b.y + b.h &&
    a.y + a.h + margin > b.y
  );
}

/**
 * Returns the canonical large-scale world dimensions (1360x880 to 1680x1040)
 * for each architectural room shape so combat requires smooth dynamic camera panning.
 */
export function getRoomDimensionsForShape(shape: RoomShape): { width: number; height: number } {
  const spec = ROOM_SHAPE_SIZES[shape];
  return { width: spec.width, height: spec.height };
}

function buildLWingBlocks(
  width: number,
  height: number,
  wall: number,
  entryDir: ExitDirection,
  exitDir: ExitDirection,
  rng?: SeededRng,
): ObstacleRect[] {
  const used = new Set<ExitDirection>([entryDir, exitDir]);
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;

  // Pick a corner whose adjacent edges maximize clear L-wing depth without obstructing doors
  const corners: Array<{
    id: 'tl' | 'tr' | 'bl' | 'br';
    horizEdge: 'north' | 'south';
    vertEdge: 'west' | 'east';
  }> = [
    { id: 'tl', horizEdge: 'north', vertEdge: 'west' },
    { id: 'tr', horizEdge: 'north', vertEdge: 'east' },
    { id: 'bl', horizEdge: 'south', vertEdge: 'west' },
    { id: 'br', horizEdge: 'south', vertEdge: 'east' },
  ];

  // Prefer a completely door-free corner first (adjacent doors case), otherwise pick deterministically
  const freeCorners = corners.filter((c) => !used.has(c.horizEdge) && !used.has(c.vertEdge));
  const pool = freeCorners.length > 0 ? freeCorners : corners;
  const chosen = rng ? rng.pick(pool) : pool[0];

  const halfDoorClearX = width * 0.5 - DOOR_GEOMETRY.exclusionVerticalHalfW - ROOM_SHAPE_DIMENSIONS.doorClearanceMargin - wall;
  const halfDoorClearY = height * 0.5 - DOOR_GEOMETRY.exclusionHorizontalHalfH - ROOM_SHAPE_DIMENSIONS.doorClearanceMargin - wall;

  const maxW = used.has(chosen.horizEdge) ? Math.max(240, Math.floor(halfDoorClearX)) : Math.round(innerW * 0.42);
  const maxH = used.has(chosen.vertEdge) ? Math.max(220, Math.floor(halfDoorClearY)) : Math.round(innerH * 0.44);

  const cutW = Math.min(maxW, Math.round(innerW * 0.39));
  const cutH = Math.min(maxH, Math.round(innerH * 0.42));

  const x = chosen.vertEdge === 'west' ? wall : width - wall - cutW;
  const y = chosen.horizEdge === 'north' ? wall : height - wall - cutH;

  // Stepped secondary corner shoulder gives the L-bend architectural depth
  const shoulderW = Math.round(cutW * 0.45);
  const shoulderH = 56;
  const shoulderY = chosen.horizEdge === 'north' ? y + cutH : y - shoulderH;
  const shoulderX = chosen.vertEdge === 'west' ? wall : width - wall - shoulderW;

  const blocks: ObstacleRect[] = [{ x, y, w: cutW, h: cutH }];
  if (!used.has(chosen.vertEdge)) {
    blocks.push({ x: shoulderX, y: shoulderY, w: shoulderW, h: shoulderH });
  }
  return blocks;
}

function buildTHallBlocks(
  width: number,
  height: number,
  wall: number,
  entryDir: ExitDirection,
  exitDir: ExitDirection,
  rng?: SeededRng,
): ObstacleRect[] {
  const used = new Set<ExitDirection>([entryDir, exitDir]);
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;
  const clearMargin = ROOM_SHAPE_DIMENSIONS.doorClearanceMargin;
  const maxCornerW = Math.floor(width * 0.5 - DOOR_GEOMETRY.exclusionVerticalHalfW - clearMargin - wall);
  const maxCornerH = Math.floor(height * 0.5 - DOOR_GEOMETRY.exclusionHorizontalHalfH - clearMargin - wall);

  const hasLateralDoor = used.has('west') || used.has('east');
  const hasVerticalDoor = used.has('north') || used.has('south');

  // If east & west are both doorless, carve deep symmetrical stem cutouts on north OR south
  if (!hasLateralDoor) {
    const stemOnSouth = rng ? rng.chance(0.55) : true;
    const cutW = Math.min(maxCornerW, Math.round(innerW * 0.31));
    const cutH = Math.round(innerH * 0.40);
    const y = stemOnSouth ? height - wall - cutH : wall;
    return [
      { x: wall, y, w: cutW, h: cutH },
      { x: width - wall - cutW, y, w: cutW, h: cutH },
    ];
  }

  // If north & south are both doorless, carve sideways T stem cutouts on west OR east
  if (!hasVerticalDoor) {
    const stemOnWest = rng ? rng.chance(0.5) : true;
    const cutW = Math.round(innerW * 0.34);
    const cutH = Math.min(maxCornerH, Math.round(innerH * 0.29));
    const x = stemOnWest ? wall : width - wall - cutW;
    return [
      { x, y: wall, w: cutW, h: cutH },
      { x, y: height - wall - cutH, w: cutW, h: cutH },
    ];
  }

  // Adjacent doors (one vertical + one lateral): carve both corners on the doorless vertical side
  // keeping height strictly clear of the lateral door exclusion zone
  const carveNorth = !used.has('north');
  const cutW = Math.min(maxCornerW, Math.round(innerW * 0.31));
  const cutH = Math.min(maxCornerH, Math.round(innerH * 0.30));
  const y = carveNorth ? wall : height - wall - cutH;
  return [
    { x: wall, y, w: cutW, h: cutH },
    { x: width - wall - cutW, y, w: cutW, h: cutH },
  ];
}

/**
 * Generates deterministic non-square architectural wall cutout blocks for each room shape,
 * filtered against entry/exit door clearance zones so portals are never obstructed.
 */
export function buildShapeWallCutouts(
  shape: RoomShape,
  width: number,
  height: number,
  wall: number,
  doorZones: readonly ObstacleRect[],
  entryDir: ExitDirection = 'south',
  exitDir: ExitDirection = 'north',
  rng?: SeededRng,
): ObstacleRect[] {
  const d = ROOM_SHAPE_DIMENSIONS;
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;
  let candidates: ObstacleRect[] = [];

  if (shape === 'l_wing') {
    candidates = buildLWingBlocks(width, height, wall, entryDir, exitDir, rng);
  } else if (shape === 't_hall') {
    candidates = buildTHallBlocks(width, height, wall, entryDir, exitDir, rng);
  } else if (shape === 'cross') {
    const cw = Math.round(innerW * d.crossWidthRatio);
    const ch = Math.round(innerH * d.crossHeightRatio);
    candidates = [
      { x: wall, y: wall, w: cw, h: ch },
      { x: width - wall - cw, y: wall, w: cw, h: ch },
      { x: wall, y: height - wall - ch, w: cw, h: ch },
      { x: width - wall - cw, y: height - wall - ch, w: cw, h: ch },
    ];
  } else if (shape === 'gallery') {
    const gw = d.galleryCornerW;
    const gh = d.galleryCornerH;
    candidates = [
      { x: wall, y: wall, w: gw, h: gh },
      { x: width - wall - gw, y: wall, w: gw, h: gh },
      { x: wall, y: height - wall - gh, w: gw, h: gh },
      { x: width - wall - gw, y: height - wall - gh, w: gw, h: gh },
    ];
  } else if (shape === 'cathedral') {
    // Grand stepped octagonal boss arena cutout (2-tier bevel on all 4 corners)
    const cw1 = d.bossOctagonOuterW;
    const ch1 = d.bossOctagonOuterH;
    const cw2 = d.bossOctagonInnerW;
    const ch2 = d.bossOctagonInnerH;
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
  } else {
    // Spacious octagonal chamber (sanctuary & fallback)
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
  }

  return candidates.filter((wb) => !doorZones.some((z) => rectsOverlapWithMargin(wb, z, d.doorClearanceMargin)));
}

/**
 * Builds deterministic colonnade interior pillars for elongated Gallery halls,
 * strictly avoiding doors and perimeter wall blocks.
 */
export function buildGalleryColonnadeObstacles(
  width: number,
  height: number,
  wall: number,
  doorZones: readonly ObstacleRect[],
  wallBlocks: readonly ObstacleRect[],
): ObstacleRect[] {
  const pillarW = 72;
  const pillarH = 66;
  const cols = [0.24, 0.42, 0.58, 0.76];
  const rows = [0.31, 0.69];
  const out: ObstacleRect[] = [];

  for (const fx of cols) {
    for (const fy of rows) {
      const rect: ObstacleRect = {
        x: Math.round(width * fx - pillarW * 0.5),
        y: Math.round(height * fy - pillarH * 0.5),
        w: pillarW,
        h: pillarH,
      };
      if (rect.x < wall + 70 || rect.x + rect.w > width - wall - 70) continue;
      if (rect.y < wall + 70 || rect.y + rect.h > height - wall - 70) continue;
      if (doorZones.some((z) => rectsOverlapWithMargin(rect, z, 32))) continue;
      if (wallBlocks.some((wb) => rectsOverlapWithMargin(rect, wb, 56))) continue;
      out.push(rect);
    }
  }
  return out;
}
