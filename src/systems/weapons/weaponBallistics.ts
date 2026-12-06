import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, HazardEntity, ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import { getVfxRng } from '../../core/world/worldVfx';

function raycastRectList(
  ox: number,
  oy: number,
  invDx: number,
  invDy: number,
  rects: readonly ObstacleRect[],
  closest: number,
): number {
  let best = closest;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const t1 = (r.x - ox) * invDx;
    const t2 = (r.x + r.w - ox) * invDx;
    const t3 = (r.y - oy) * invDy;
    const t4 = (r.y + r.h - oy) * invDy;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < best) {
      best = tmin;
    }
  }
  return best;
}

/**
 * Casts a ray against outer arena walls, room wallBlocks, and interior obstacles
 * without allocating a merged solids array per tick.
 */
export function raycastRoomSolids(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxRange: number,
  wallBlocks: readonly ObstacleRect[],
  obstacles: readonly ObstacleRect[],
  roomWidth: number,
  roomHeight: number,
): number {
  let closest = maxRange;
  const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invDy = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const wall = ARENA_CONFIG.wallThickness;

  if (dx > 1e-6) closest = Math.min(closest, (roomWidth - wall - ox) / dx);
  else if (dx < -1e-6) closest = Math.min(closest, (wall - ox) / dx);
  if (dy > 1e-6) closest = Math.min(closest, (roomHeight - wall - oy) / dy);
  else if (dy < -1e-6) closest = Math.min(closest, (wall - oy) / dy);

  closest = raycastRectList(ox, oy, invDx, invDy, wallBlocks, closest);
  closest = raycastRectList(ox, oy, invDx, invDy, obstacles, closest);
  return Math.max(0, closest);
}

export function normalizeAngleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/**
 * Continuous Tracking Beam (Shift / K): drains mana while held, raycasts line of sight
 * against room solids, and locks onto the closest enemy or hazard along the beam.
 */
export function updateTrackingBeam(
  world: World,
  secondaryHeld: boolean,
  dt: number,
  onTrackTick?: (combo: number) => void,
): void {
  const player = world.player;
  const canTrack = secondaryHeld && player.mana > 2;
  player.trackingActive = canTrack;
  player.trackingLockedEnemyId = null;

  if (!player.trackingActive) return;

  player.mana = Math.max(0, player.mana - 14 * player.stats.manaCostMultiplier * dt);

  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const maxDist = raycastRoomSolids(
    player.x,
    player.y,
    dirX,
    dirY,
    player.stats.trackRange,
    world.room.wallBlocks,
    world.room.obstacles,
    world.room.width,
    world.room.height,
  );

  let bestEnemy: EnemyEntity | null = null;
  let bestHazard: HazardEntity | null = null;
  let bestT = maxDist;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const toEx = e.x - player.x;
    const toEy = e.y - player.y;
    const proj = toEx * dirX + toEy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toEx * toEx + toEy * toEy - proj * proj;
    const hitRadius = e.radius + 7;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = e;
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const toHx = h.x - player.x;
    const toHy = h.y - player.y;
    const proj = toHx * dirX + toHy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toHx * toHx + toHy * toHy - proj * proj;
    const hitRadius = h.radius + 6;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = null;
      bestHazard = h;
    }
  }

  player.trackingBeamEndX = player.x + dirX * bestT;
  player.trackingBeamEndY = player.y + dirY * bestT;

  if (bestEnemy) {
    player.trackingLockedEnemyId = bestEnemy.id;
    player.mana = Math.min(player.maxMana, player.mana + 16 * dt);
    const tickDmg = player.stats.trackDps * dt;
    world.damageEnemy(bestEnemy, tickDmg, dirX * 12, dirY * 12, bestEnemy.reflexWindowTimer > 0);
    if (onTrackTick) onTrackTick(world.combo);
    if (getVfxRng(world).chance(0.45)) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#10b981', 1, 110, [1.5, 3]);
    }
  } else if (bestHazard) {
    world.damageHazard(bestHazard, player.stats.trackDps * dt * 1.15);
    if (getVfxRng(world).chance(0.45)) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#fbbf24', 1, 110, [1.5, 3]);
    }
  }
}
