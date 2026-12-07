/**
 * Pure Room-Geometry Tactical Helpers (Headless, Zero Allocations on Fast Paths).
 * - Exact slab segment-vs-AABB intersection & line-of-sight checks against room obstacles/wallBlocks
 * - Obstacle-aware tangent steering (routes smoothly around pillars/walls without clipping or A* overhead)
 * - Cover & peek corner evaluation behind solid obstacles with guaranteed LOS on peek edges
 */
import { ARENA_CONFIG } from '../../core/config';
import { pointInsideObstacles } from '../../core/room/roomGeometry';
import type { EnemyEntity, ObstacleRect, PlayerEntity, RoomLayout } from '../../core/types';

export interface CoverEvaluation {
  obstacleIndex: number;
  shelterX: number;
  shelterY: number;
  peekX: number;
  peekY: number;
}

/** Exact branch-light slab test for segment (x1,y1)->(x2,y2) vs expanded AABB. */
export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: ObstacleRect,
  pad = 0,
): boolean {
  const minX = rect.x - pad;
  const maxX = rect.x + rect.w + pad;
  const minY = rect.y - pad;
  const maxY = rect.y + rect.h + pad;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return false;
  } else {
    let tx0 = (minX - x1) / dx;
    let tx1 = (maxX - x1) / dx;
    if (tx0 > tx1) {
      const tmp = tx0;
      tx0 = tx1;
      tx1 = tmp;
    }
    if (tx0 > t0) t0 = tx0;
    if (tx1 < t1) t1 = tx1;
    if (t0 > t1) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (y1 < minY || y1 > maxY) return false;
  } else {
    let ty0 = (minY - y1) / dy;
    let ty1 = (maxY - y1) / dy;
    if (ty0 > ty1) {
      const tmp = ty0;
      ty0 = ty1;
      ty1 = tmp;
    }
    if (ty0 > t0) t0 = ty0;
    if (ty1 < t1) t1 = ty1;
    if (t0 > t1) return false;
  }
  return t1 >= 0 && t0 <= 1;
}

/** Returns true if straight line between (x1,y1) and (x2,y2) has no solid obstacle obstruction. */
export function hasClearLineOfSight(
  solids: readonly ObstacleRect[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pad = 4,
): boolean {
  for (let i = 0; i < solids.length; i++) {
    if (segmentIntersectsRect(x1, y1, x2, y2, solids[i], pad)) return false;
  }
  return true;
}

/**
 * Lightweight obstacle-aware steering: routes cleanly around the nearest blocking pillar/wall corner
 * without expensive per-frame pathfinding graphs or clipping through geometry.
 */
export function computeObstacleAwareSteerAngle(
  solids: readonly ObstacleRect[],
  x: number,
  y: number,
  targetX: number,
  targetY: number,
  radius: number,
  preferredSide: -1 | 0 | 1 = 0,
): number {
  const directAng = Math.atan2(targetY - y, targetX - x);
  if (solids.length === 0) return directAng;

  let blocking: ObstacleRect | null = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    if (!segmentIntersectsRect(x, y, targetX, targetY, r, radius + 3)) continue;
    const cx = r.x + r.w * 0.5;
    const cy = r.y + r.h * 0.5;
    const dSq = (cx - x) * (cx - x) + (cy - y) * (cy - y);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      blocking = r;
    }
  }
  if (!blocking) return directAng;

  const pad = radius + 14;
  const dirX = Math.cos(directAng);
  const dirY = Math.sin(directAng);
  const xs = [blocking.x - pad, blocking.x + blocking.w + pad];
  const ys = [blocking.y - pad, blocking.y + blocking.h + pad];

  let bestScore = Infinity;
  let bestX = xs[0];
  let bestY = ys[0];
  for (let ix = 0; ix < 2; ix++) {
    for (let iy = 0; iy < 2; iy++) {
      const cx = xs[ix];
      const cy = ys[iy];
      const toCx = cx - x;
      const toCy = cy - y;
      const d1 = Math.hypot(toCx, toCy);
      if (d1 < 6) continue;
      const d2 = Math.hypot(targetX - cx, targetY - cy);
      const cross = dirX * toCy - dirY * toCx;
      const sidePen =
        preferredSide !== 0 && ((preferredSide > 0 && cross < 0) || (preferredSide < 0 && cross > 0)) ? 135 : 0;
      const solidPen = pointInsideObstacles(cx, cy, radius * 0.7, solids) ? 240 : 0;
      const score = d1 + d2 + sidePen + solidPen;
      if (score < bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }
  }
  return Math.atan2(bestY - y, bestX - x);
}

/** Finds the best solid obstacle offering shelter behind LOS plus a valid clear-LOS peek corner. */
export function evaluateCoverForArtillery(
  room: RoomLayout,
  solids: readonly ObstacleRect[],
  enemy: EnemyEntity,
  player: PlayerEntity,
): CoverEvaluation | null {
  let bestIdx = -1;
  let bestScore = Infinity;
  let bestShelterX = enemy.x;
  let bestShelterY = enemy.y;
  let bestPeekX = enemy.x;
  let bestPeekY = enemy.y;

  const wall = ARENA_CONFIG.wallThickness + enemy.radius + 10;
  const inBounds = (x: number, y: number): boolean =>
    x >= wall && x <= room.width - wall && y >= wall && y <= room.height - wall;

  for (let i = 0; i < solids.length; i++) {
    const ob = solids[i];
    const cx = ob.x + ob.w * 0.5;
    const cy = ob.y + ob.h * 0.5;
    const distToEnemy = Math.hypot(cx - enemy.x, cy - enemy.y);
    const distToPlayer = Math.hypot(cx - player.x, cy - player.y);
    if (distToEnemy > 430 || distToPlayer < 135 || distToPlayer > 620) continue;

    const awayAng = Math.atan2(cy - player.y, cx - player.x);
    const coverDist = Math.hypot(ob.w, ob.h) * 0.5 + enemy.radius + 18;
    const sx = cx + Math.cos(awayAng) * coverDist;
    const sy = cy + Math.sin(awayAng) * coverDist;
    if (!inBounds(sx, sy) || pointInsideObstacles(sx, sy, enemy.radius + 4, solids)) continue;
    if (hasClearLineOfSight(solids, sx, sy, player.x, player.y, 2)) continue;

    const perp = awayAng + Math.PI * 0.5;
    const lateral = Math.max(ob.w, ob.h) * 0.5 + enemy.radius + 22;
    let chosenPeekX = sx;
    let chosenPeekY = sy;
    let foundPeek = false;
    let peekBestDist = Infinity;

    for (const side of [-1, 1] as const) {
      const px = cx + Math.cos(perp) * lateral * side + Math.cos(awayAng) * (enemy.radius + 10);
      const py = cy + Math.sin(perp) * lateral * side + Math.sin(awayAng) * (enemy.radius + 10);
      if (!inBounds(px, py) || pointInsideObstacles(px, py, enemy.radius + 3, solids)) continue;
      if (hasClearLineOfSight(solids, px, py, player.x, player.y, 3)) {
        const dPeek = Math.hypot(px - enemy.x, py - enemy.y);
        if (dPeek < peekBestDist) {
          peekBestDist = dPeek;
          chosenPeekX = px;
          chosenPeekY = py;
          foundPeek = true;
        }
      }
    }
    if (!foundPeek) continue;

    const score = distToEnemy + Math.abs(distToPlayer - 340) * 0.45;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
      bestShelterX = sx;
      bestShelterY = sy;
      bestPeekX = chosenPeekX;
      bestPeekY = chosenPeekY;
    }
  }

  return bestIdx >= 0
    ? { obstacleIndex: bestIdx, shelterX: bestShelterX, shelterY: bestShelterY, peekX: bestPeekX, peekY: bestPeekY }
    : null;
}
