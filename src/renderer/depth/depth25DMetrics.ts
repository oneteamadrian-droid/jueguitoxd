/**
 * 2.5D Spatial Projection Metrics, Visual Z Elevation Curves, Anchored Contact Shadows,
 * Stable Foot-Y Sorting, and Localized Occlusion Rules.
 * Pure headless-safe math (zero DOM, zero simulation RNG mutations, strictly deterministic).
 */
import type { EnemyEntity, ObstacleRect, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';

export const DEPTH_25D = {
  /** Pixels of upward screen displacement per unit of visual Z elevation. */
  zToScreenY: 1.0,
  /** Consistent architectural extrusion heights across comparable structures. */
  northWallExtrudeH: 36,
  pillarExtrudeH: 34,
  monolithExtrudeH: 40,
  crateExtrudeH: 20,
  barricadeExtrudeH: 18,
  relayExtrudeH: 26,
  switchExtrudeH: 20,
  altarExtrudeH: 28,
  stationExtrudeH: 32,
  hubColumnExtrudeH: 44,
  /** Subtle transparency applied to a tall structure when a hero walks behind it. */
  occlusionAlpha: 0.44,
  /** Sun / directional light horizontal shadow skew factor per unit of Z height. */
  shadowSkewX: 0.16,
} as const;

export const SORT_SUBLAYER = {
  rubble: 0,
  pickup: 1,
  prop: 2,
  solid: 3,
  actor: 4,
  overhead: 5,
} as const;

export interface YSortableItem {
  footY: number;
  subLayer: number;
  stableId: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface ShadowMetrics {
  rx: number;
  ry: number;
  alpha: number;
  offsetX: number;
  offsetY: number;
}

/** Pure deterministic 32-bit visual hash (never touches simulation RNG). */
export function hashVisual32(a: number, b: number, c: number, d = 0): number {
  let h =
    (Math.imul(Math.floor(a) | 0, 374761393) +
      Math.imul(Math.floor(b) | 0, 668265263) +
      Math.imul(Math.floor(c) | 0, 1442695041) +
      Math.imul(Math.floor(d) | 0, 2246822519)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Pure deterministic 32-bit FNV-1a string hash for visual theme keys. */
export function hashString32(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Pure deterministic float in [0, 1) from integer seed + salt. */
export function hashUnitFloat(seed: number, salt: number): number {
  return (hashVisual32(seed, salt, 9187) & 0x00ffffff) / 0x01000000;
}

/** Stable comparator for 2.5D Y-sorting: footY -> subLayer -> stableId (zero z-fight flicker). */
export function compareYSortItems(a: YSortableItem, b: YSortableItem): number {
  if (a.footY !== b.footY) return a.footY - b.footY;
  if (a.subLayer !== b.subLayer) return a.subLayer - b.subLayer;
  return a.stableId - b.stableId;
}

/** Deterministically sorts a 2.5D render queue in-place by footY. */
export function sortYQueue(items: YSortableItem[]): YSortableItem[] {
  items.sort(compareYSortItems);
  return items;
}

export function computeActorFootY(y: number, radius: number): number {
  return y + radius * 0.88;
}

export function computeRectFootY(rect: ObstacleRect): number {
  return rect.y + rect.h;
}

export function computePropFootY(y: number, radius: number): number {
  return y + radius * 0.82;
}

/**
 * Computes visual Z height for a player:
 * - Parabolic aerodynamic hop during dash (peaking at +14px)
 * - Subtle stride bounce during walk
 * - Grounded 0 when downed
 */
export function computePlayerVisualZ(p: PlayerEntity): number {
  if (p.hp <= 0) return 0;
  let z = Math.abs(Math.sin(p.walkDistance * 0.085)) * 2.8;
  if (p.dashTimer > 0) {
    const dashNorm = Math.max(0, Math.min(1, p.dashTimer / 0.14));
    z += Math.sin(dashNorm * Math.PI) * 14.5;
  }
  return z;
}

/**
 * Computes visual Z elevation for enemies without altering logical hitboxes:
 * - Harrier: sustained hovering flight
 * - Swarmer / Zigzag / Lancer: dynamic leap arcs during movement & active lunges
 * - Blinker / Rift Weaver: subtle arcane levitation
 * - Boss: elevated poise & phase-transition hover
 */
export function computeEnemyVisualZ(e: EnemyEntity, clock: number): number {
  if (e.dying) return 0;
  const speed = Math.hypot(e.vx, e.vy);
  if (e.isBoss) {
    const phaseLift = e.phaseTransitionTimer > 0 ? Math.sin(Math.min(1, e.phaseTransitionTimer) * Math.PI) * 18 : 0;
    return 2.5 + Math.abs(Math.sin(clock * 4.5 + e.id)) * 3.0 + phaseLift;
  }
  if (e.archetype === 'harrier') {
    return 13 + Math.sin(clock * 5.2 + e.id * 1.7) * 4.5;
  }
  if (e.archetype === 'blinker' || e.archetype === 'rift_weaver') {
    return 6.5 + Math.sin(clock * 4.2 + e.id * 1.3) * 2.8;
  }
  if (e.archetype === 'swarmer' || e.archetype === 'zigzag' || e.archetype === 'lancer') {
    const lungeBoost = e.attackState === 'active' ? 11.5 : 0;
    const strideFreq = e.archetype === 'swarmer' ? 14 : 10.5;
    const moveRatio = Math.min(1, speed / 220);
    const hop = Math.abs(Math.sin(clock * strideFreq + e.id * 2.1)) * (4.5 + moveRatio * 6.5);
    return hop * Math.min(1, speed / 40) + lungeBoost;
  }
  // A step, not a breath: the Noise stands still.
  return Math.abs(Math.sin(clock * 7 + e.id)) * 1.8 * Math.min(1, speed / 40);
}

/** Computes levitation Z for floating pickups and relics. */
export function computePickupVisualZ(bobPhase: number): number {
  return 6.5 + Math.sin(bobPhase) * 3.8;
}

/** Computes falling/bouncing rubble elevation Z during collapse animation. */
export function computeRubbleFallZ(collapseAnimTimer: number, maxDuration = 0.45): number {
  if (collapseAnimTimer <= 0) return 0;
  const t = 1 - Math.max(0, Math.min(1, collapseAnimTimer / Math.max(0.05, maxDuration)));
  // Primary fall then crisp secondary bounce
  if (t < 0.72) {
    const u = t / 0.72;
    return (1 - u * u) * 28;
  }
  const b = (t - 0.72) / 0.28;
  return Math.sin(b * Math.PI) * 7.5;
}

/**
 * Computes grounded contact shadow ellipse dimensions & opacity as a function of Z elevation.
 * As Z rises, shadow shrinks smoothly and fades gently while shifting along light skew.
 */
export function computeShadowMetrics(
  baseRx: number,
  baseRy: number,
  z: number,
  baseAlpha = 0.74,
): ShadowMetrics {
  const safeZ = Math.max(0, z);
  const scale = Math.max(0.42, 1 - safeZ * 0.02);
  const alpha = Math.max(0.2, baseAlpha * Math.max(0.32, 1 - safeZ * 0.024));
  return {
    rx: Math.max(3, baseRx * scale),
    ry: Math.max(1.8, baseRy * scale),
    alpha,
    offsetX: safeZ * DEPTH_25D.shadowSkewX,
    offsetY: 0,
  };
}

/** Renders a grounded elliptical contact shadow anchored firmly to the floor plane. */
export function drawAnchoredShadow(
  ctx: CanvasRenderingContext2D,
  groundX: number,
  groundY: number,
  baseRx: number,
  baseRy: number,
  z: number,
  baseAlpha = 0.74,
): void {
  const m = computeShadowMetrics(baseRx, baseRy, z, baseAlpha);
  ctx.save();
  ctx.globalAlpha *= m.alpha;
  ctx.fillStyle = '#05060a';
  ctx.beginPath();
  ctx.ellipse(groundX + m.offsetX, groundY + m.offsetY, m.rx, m.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Reusable occlusion check: returns true if an actor stands behind an extruded 2.5D structure
 * AND visually overlaps its elevated roof/facade silhouette.
 */
export function isPointOccludedByExtrudedBox(
  actorX: number,
  actorY: number,
  actorFootY: number,
  box: ObstacleRect,
  extrudeH: number,
): boolean {
  const boxFootY = box.y + box.h;
  if (actorFootY >= boxFootY) return false;
  const padX = 12;
  const topVisualY = box.y - extrudeH - 12;
  return (
    actorX >= box.x - padX &&
    actorX <= box.x + box.w + padX &&
    actorY >= topVisualY &&
    actorY <= boxFootY
  );
}

/** Checks whether any living player is occluded behind a tall extruded obstacle/prop. */
export function isAnyPlayerBehindBox(world: World, box: ObstacleRect, extrudeH: number): boolean {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp <= 0) continue;
    if (isPointOccludedByExtrudedBox(p.x, p.y, computeActorFootY(p.y, p.radius), box, extrudeH)) {
      return true;
    }
  }
  return false;
}
