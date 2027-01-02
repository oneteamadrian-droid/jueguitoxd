/**
 * Real-time 2D Raycast Shadow Occlusion (Zero per-frame allocations, deterministic).
 * Projects dynamic umbra + soft penumbra shadow wedges behind room pillars, wallBlocks,
 * and active REGION_CELL.COVER cells on the reusable 0.33x offscreen lightmap.
 */
import type { ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { getActiveSectorLookup, getRegionCoverHp } from '../../systems/worldRegionCollision';
import { isDinnerLaid } from '../../systems/endings/endingRunner';
import type { DynamicLight2D } from '../rendererContract';

export const MAX_SHADOW_OCCLUDERS = 40;
export const HERO_SHADOW_UMBRA_OPACITY = 0.85;
export const HERO_SHADOW_PENUMBRA_OPACITY = 0.45;
const PENUMBRA_SPREAD_RAD = 0.065;
const CONE_HALF_ANGLE_CULL_RAD = 0.72;
const TOP_DYNAMIC_LIGHT_COUNT = 2;

export interface ShadowOccluderPool {
  readonly rects: ObstacleRect[];
  readonly distSq: Float32Array;
  count: number;
}

export function createShadowOccluderPool(capacity = MAX_SHADOW_OCCLUDERS): ShadowOccluderPool {
  const cap = Math.max(1, capacity | 0);
  const rects: ObstacleRect[] = [];
  for (let i = 0; i < cap; i++) {
    rects.push({ x: 0, y: 0, w: 0, h: 0 });
  }
  return { rects, distSq: new Float32Array(cap), count: 0 };
}

function insertOccluderCandidate(
  pool: ShadowOccluderPool,
  x: number,
  y: number,
  w: number,
  h: number,
  refX: number,
  refY: number,
): void {
  if (w <= 1 || h <= 1 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const dx = cx - refX;
  const dy = cy - refY;
  const d2 = dx * dx + dy * dy;
  const cap = pool.rects.length;
  if (pool.count < cap) {
    const slot = pool.rects[pool.count];
    slot.x = x;
    slot.y = y;
    slot.w = w;
    slot.h = h;
    pool.distSq[pool.count] = d2;
    pool.count++;
    return;
  }
  // Replace farthest entry when pool is saturated (zero allocations).
  let maxIdx = 0;
  let maxD2 = pool.distSq[0];
  for (let i = 1; i < cap; i++) {
    if (pool.distSq[i] > maxD2) {
      maxD2 = pool.distSq[i];
      maxIdx = i;
    }
  }
  if (d2 < maxD2) {
    const slot = pool.rects[maxIdx];
    slot.x = x;
    slot.y = y;
    slot.w = w;
    slot.h = h;
    pool.distSq[maxIdx] = d2;
  }
}

/**
 * Collects active shadow-casting ObstacleRects from room obstacles, wallBlocks,
 * and active REGION_CELL.COVER tiles into a pre-allocated pool capped at MAX_SHADOW_OCCLUDERS.
 */
export function collectRoomShadowOccluders(
  world: World,
  outPool: ShadowOccluderPool,
  refX?: number,
  refY?: number,
): number {
  outPool.count = 0;
  const me = world.getLocalPlayer();
  const originX = refX !== undefined && Number.isFinite(refX) ? refX : me.x;
  const originY = refY !== undefined && Number.isFinite(refY) ? refY : me.y;

  const { obstacles, wallBlocks } = world.room;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    insertOccluderCandidate(outPool, o.x, o.y, o.w, o.h, originX, originY);
  }
  for (let i = 0; i < wallBlocks.length; i++) {
    const wb = wallBlocks[i];
    insertOccluderCandidate(outPool, wb.x, wb.y, wb.w, wb.h, originX, originY);
  }

  // When the dinner is laid again nobody at the table is left in the dark.
  const active = isDinnerLaid(world) ? null : getActiveSectorLookup(world);
  if (active) {
    const { sector, state } = active;
    const ts = sector.tileSize;
    for (let r = 0; r < sector.rows; r++) {
      for (let c = 0; c < sector.cols; c++) {
        if (sector.collisionGrid[r * sector.cols + c] !== REGION_CELL.COVER) continue;
        if (getRegionCoverHp(sector, state, c, r) <= 0) continue;
        insertOccluderCandidate(outPool, c * ts + 2, r * ts + 2, ts - 4, ts - 4, originX, originY);
      }
    }
  }
  return outPool.count;
}

/**
 * Projects the two outer silhouette corners of `rect` away from `(lightX, lightY)` out to `castDist`.
 * Writes 4 XY vertices `[ax, ay, bx, by, b2x, b2y, a2x, a2y]` into `outVerts`.
 * Returns `false` safely (zero NaN) when the light is inside/touching the rect or inputs are invalid.
 */
export function computeShadowQuadForRect(
  lightX: number,
  lightY: number,
  rect: ObstacleRect,
  castDist: number,
  outVerts: Float32Array,
): boolean {
  if (
    outVerts.length < 8 ||
    !Number.isFinite(lightX) ||
    !Number.isFinite(lightY) ||
    !Number.isFinite(castDist) ||
    castDist <= 0 ||
    rect.w <= 0 ||
    rect.h <= 0
  ) {
    return false;
  }

  const x0 = rect.x;
  const y0 = rect.y;
  const x1 = x0 + rect.w;
  const y1 = y0 + rect.h;

  // Light inside or on boundary: skip cleanly without NaN or inverted quads.
  if (lightX >= x0 && lightX <= x1 && lightY >= y0 && lightY <= y1) {
    return false;
  }

  let ax = 0;
  let ay = 0;
  let bx = 0;
  let by = 0;

  if (lightX < x0) {
    if (lightY < y0) {
      // NW quadrant
      ax = x0; ay = y1;
      bx = x1; by = y0;
    } else if (lightY > y1) {
      // SW quadrant
      ax = x1; ay = y1;
      bx = x0; by = y0;
    } else {
      // West
      ax = x0; ay = y1;
      bx = x0; by = y0;
    }
  } else if (lightX > x1) {
    if (lightY < y0) {
      // NE quadrant
      ax = x0; ay = y0;
      bx = x1; by = y1;
    } else if (lightY > y1) {
      // SE quadrant
      ax = x1; ay = y0;
      bx = x0; by = y1;
    } else {
      // East
      ax = x1; ay = y0;
      bx = x1; by = y1;
    }
  } else if (lightY < y0) {
    // North
    ax = x0; ay = y0;
    bx = x1; by = y0;
  } else {
    // South
    ax = x1; ay = y1;
    bx = x0; by = y1;
  }

  const adx = ax - lightX;
  const ady = ay - lightY;
  const bdx = bx - lightX;
  const bdy = by - lightY;
  const aLen = Math.hypot(adx, ady);
  const bLen = Math.hypot(bdx, bdy);
  if (aLen < 1e-4 || bLen < 1e-4) return false;

  const invA = castDist / aLen;
  const invB = castDist / bLen;

  outVerts[0] = ax;
  outVerts[1] = ay;
  outVerts[2] = bx;
  outVerts[3] = by;
  outVerts[4] = bx + bdx * invB;
  outVerts[5] = by + bdy * invB;
  outVerts[6] = ax + adx * invA;
  outVerts[7] = ay + ady * invA;
  return true;
}

const quadScratch = new Float32Array(8);
const penumbraScratch = new Float32Array(8);

function computeWidenedPenumbra(lightX: number, lightY: number, umbra: Float32Array, spreadRad: number, out: Float32Array): void {
  const cos = Math.cos(spreadRad);
  const sin = Math.sin(spreadRad);
  const ax = umbra[0];
  const ay = umbra[1];
  const bx = umbra[2];
  const by = umbra[3];
  const dxA = umbra[6] - lightX;
  const dyA = umbra[7] - lightY;
  const dxB = umbra[4] - lightX;
  const dyB = umbra[5] - lightY;

  out[0] = ax;
  out[1] = ay;
  out[2] = bx;
  out[3] = by;
  // Rotate outer rays slightly outward away from each other.
  out[4] = lightX + dxB * cos - dyB * sin;
  out[5] = lightY + dxB * sin + dyB * cos;
  out[6] = lightX + dxA * cos + dyA * sin;
  out[7] = lightY - dxA * sin + dyA * cos;
}

function drawQuadPath(ctx: CanvasRenderingContext2D, v: Float32Array): void {
  ctx.beginPath();
  ctx.moveTo(v[0], v[1]);
  ctx.lineTo(v[2], v[3]);
  ctx.lineTo(v[4], v[5]);
  ctx.lineTo(v[6], v[7]);
  ctx.closePath();
  ctx.fill();
}

function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Re-darkens 2-pass umbra + soft penumbra shadow wedges behind occluders inside the hero's aim cone.
 * Expects `lightCtx` to already be transformed into world space.
 */
export function applyHeroConeShadowOcclusion(
  lightCtx: CanvasRenderingContext2D,
  lightX: number,
  lightY: number,
  aimAngle: number,
  coneRange: number,
  occluders: ShadowOccluderPool,
  darknessColor: string,
  occlusionAlpha: number,
  _scale: number,
  _camX: number,
  _camY: number,
): void {
  if (occluders.count === 0 || occlusionAlpha <= 0.01 || coneRange <= 8) return;
  const prevComp = lightCtx.globalCompositeOperation;
  const prevAlpha = lightCtx.globalAlpha;
  const prevFill = lightCtx.fillStyle;
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.fillStyle = darknessColor;

  const penumbraAlpha = Math.min(0.85, Math.max(HERO_SHADOW_PENUMBRA_OPACITY, occlusionAlpha * 0.58));
  const umbraAlpha = Math.min(0.95, Math.max(HERO_SHADOW_UMBRA_OPACITY, occlusionAlpha * 1.12));

  for (let i = 0; i < occluders.count; i++) {
    const rect = occluders.rects[i];
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;
    const halfDiag = Math.hypot(rect.w, rect.h) * 0.5;
    const dist = Math.hypot(cx - lightX, cy - lightY);
    if (dist > coneRange + halfDiag) continue;

    // Loose angular cull with generous obstacle margin so edges never pop out.
    if (dist > halfDiag + 8) {
      const angToRect = Math.atan2(cy - lightY, cx - lightX);
      const halfSpan = Math.atan2(halfDiag, Math.max(8, dist)) + CONE_HALF_ANGLE_CULL_RAD;
      if (Math.abs(wrapAngleDiff(angToRect, aimAngle)) > halfSpan) continue;
    }

    const castDist = Math.max(120, coneRange * 1.15 - dist + halfDiag);
    if (!computeShadowQuadForRect(lightX, lightY, rect, castDist, quadScratch)) continue;

    computeWidenedPenumbra(lightX, lightY, quadScratch, PENUMBRA_SPREAD_RAD, penumbraScratch);
    lightCtx.globalAlpha = penumbraAlpha;
    drawQuadPath(lightCtx, penumbraScratch);

    lightCtx.globalAlpha = umbraAlpha;
    drawQuadPath(lightCtx, quadScratch);
  }

  lightCtx.globalCompositeOperation = prevComp;
  lightCtx.globalAlpha = prevAlpha;
  lightCtx.fillStyle = prevFill;
}

/**
 * Casts shorter directional occlusion wedges for the top 2 nearest strong dynamic room lights
 * (braziers, explosions, reactors) on high lighting quality. Zero per-frame allocations.
 */
export function applyDynamicLightShadowOcclusion(
  lightCtx: CanvasRenderingContext2D,
  lights: readonly DynamicLight2D[],
  occluders: ShadowOccluderPool,
  darknessColor: string,
  occlusionAlpha: number,
  heroX: number,
  heroY: number,
): void {
  if (occluders.count === 0 || lights.length === 0 || occlusionAlpha <= 0.01) return;

  let idx0 = -1;
  let score0 = 0;
  let idx1 = -1;
  let score1 = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.category === 'player' || l.category === 'scene' || l.radius < 110 || l.alpha < 0.08) continue;
    const dist = Math.hypot(l.x - heroX, l.y - heroY);
    if (dist > 680) continue;
    const score = (l.radius * (0.4 + l.alpha * 3.0)) / (1 + dist * 0.0022);
    if (score > score0) {
      idx1 = idx0;
      score1 = score0;
      idx0 = i;
      score0 = score;
    } else if (score > score1) {
      idx1 = i;
      score1 = score;
    }
  }
  if (idx0 < 0) return;

  const prevComp = lightCtx.globalCompositeOperation;
  const prevAlpha = lightCtx.globalAlpha;
  const prevFill = lightCtx.fillStyle;
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.fillStyle = darknessColor;
  lightCtx.globalAlpha = Math.min(0.75, occlusionAlpha * 0.56);

  for (let k = 0; k < TOP_DYNAMIC_LIGHT_COUNT; k++) {
    const li = k === 0 ? idx0 : idx1;
    if (li < 0) break;
    const l = lights[li];
    const maxR = Math.min(260, l.radius * 1.12);
    for (let i = 0; i < occluders.count; i++) {
      const rect = occluders.rects[i];
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      const dist = Math.hypot(cx - l.x, cy - l.y);
      if (dist > maxR + Math.max(rect.w, rect.h) * 0.5) continue;
      if (!computeShadowQuadForRect(l.x, l.y, rect, Math.max(85, maxR - dist * 0.4), quadScratch)) continue;
      drawQuadPath(lightCtx, quadScratch);
    }
  }

  lightCtx.globalCompositeOperation = prevComp;
  lightCtx.globalAlpha = prevAlpha;
  lightCtx.fillStyle = prevFill;
}
