/**
 * O(1) Spatial Tile-Grid Collision & Destructible Low Cover for WorldRegionIR sectors.
 * Zero per-frame allocations: reads directly from the sector's precompiled flat `Uint8Array`.
 * - Cell 1 (WALL): blocks walking, dashing, enemies, and projectiles.
 * - Cell 2 (PIT): blocks walking/enemies; Dash and projectiles cross freely.
 * - Cell 3 (COVER): blocks movement & projectiles until broken (2 hits or 1 T2 blast -> cell cleared + debris VFX).
 * - Cell 4 (BRIDGE): elevated walkable floor; actors and projectiles cross freely.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { ProjectileEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { emitCoverShrapnel } from './systemicInterconnect';
import {
  REGION_CELL,
  WORLD_REGION_COVER_MAX_HP,
  type CollisionCellCode,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';

export interface ActiveSectorLookup {
  readonly sector: WorldSectorIR;
  readonly state: WorldRegionRuntimeState;
}

/** Resolves the active WorldRegion sector and runtime state in O(1) without allocating. */
export function getActiveSectorLookup(world: World): ActiveSectorLookup | null {
  const state = world.runtime.worldRegion;
  if (!state) return null;
  const region = getWorldRegionById(state.regionId);
  if (!region) return null;
  const sector = region.sectorById[state.activeSectorId];
  if (!sector) return null;
  return { sector, state };
}

function listContains(arr: readonly number[] | undefined, idx: number): boolean {
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === idx) return true;
  }
  return false;
}

/** O(1) effective collision cell lookup accounting for destroyed cover tiles. */
export function getEffectiveCollisionCell(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  col: number,
  row: number,
): CollisionCellCode {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) {
    return REGION_CELL.WALL;
  }
  const idx = row * sector.cols + col;
  const raw = sector.collisionGrid[idx] as CollisionCellCode;
  if (raw === REGION_CELL.COVER && state) {
    if (listContains(state.brokenCoverBySector[sector.id], idx)) {
      return REGION_CELL.EMPTY;
    }
  }
  return raw;
}

/** Returns remaining HP (2=intact, 1=cracked, 0=broken/non-cover) of a cover cell. */
export function getRegionCoverHp(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  col: number,
  row: number,
): number {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return 0;
  const idx = row * sector.cols + col;
  if (sector.collisionGrid[idx] !== REGION_CELL.COVER) return 0;
  if (!state) return WORLD_REGION_COVER_MAX_HP;
  if (listContains(state.brokenCoverBySector[sector.id], idx)) return 0;
  if (listContains(state.crackedCoverBySector[sector.id], idx)) return 1;
  return WORLD_REGION_COVER_MAX_HP;
}

/**
 * Applies hit damage to a low destructible cover cell (`3`):
 * - Normal shot: 1 hit (2 -> 1 cracked, 1 -> 0 shattered).
 * - T2 heavy blast (`isT2Blast = true`): shatters in 1 hit immediately.
 */
export function damageRegionCoverAtCell(
  world: World,
  col: number,
  row: number,
  isT2Blast = false,
): 'none' | 'cracked' | 'broken' {
  const active = getActiveSectorLookup(world);
  if (!active) return 'none';
  const { sector, state } = active;
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return 'none';
  const idx = row * sector.cols + col;
  if (sector.collisionGrid[idx] !== REGION_CELL.COVER) return 'none';

  const broken = (state.brokenCoverBySector[sector.id] ??= []);
  if (listContains(broken, idx)) return 'none';
  const cracked = (state.crackedCoverBySector[sector.id] ??= []);
  const wasCracked = listContains(cracked, idx);
  const cx = (col + 0.5) * sector.tileSize;
  const cy = (row + 0.5) * sector.tileSize;

  if (isT2Blast || wasCracked) {
    const cIdx = cracked.indexOf(idx);
    if (cIdx >= 0) cracked.splice(cIdx, 1);
    broken.push(idx);
    world.spawnParticles(cx, cy, '#d97706', 14, 210, [2.4, 5.0]);
    world.spawnParticles(cx, cy, '#78716c', 10, 175, [2.0, 4.4]);
    world.spawnShockwave(cx, cy, 46, '#f59e0b', 0.24);
    world.addFloorDecal(cx, cy, 'crack', '#44403c', 26, 0.52);
    emitCoverShrapnel(world, cx, cy);
    return 'broken';
  }

  cracked.push(idx);
  world.spawnParticles(cx, cy, '#fbbf24', 6, 150, [1.8, 3.4]);
  return 'cracked';
}

/** Destroys any low cover cells overlapping a T2 blast / explosion radius in one hit. */
export function damageRegionCoverInBlast(
  world: World,
  x: number,
  y: number,
  radius: number,
  isT2Blast = true,
): number {
  const active = getActiveSectorLookup(world);
  if (!active) return 0;
  const { sector } = active;
  const ts = sector.tileSize;
  const minCol = Math.max(0, Math.floor((x - radius) / ts));
  const maxCol = Math.min(sector.cols - 1, Math.floor((x + radius) / ts));
  const minRow = Math.max(0, Math.floor((y - radius) / ts));
  const maxRow = Math.min(sector.rows - 1, Math.floor((y + radius) / ts));
  const rSq = radius * radius;
  let brokenCount = 0;

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const rx = col * ts;
      const ry = row * ts;
      const nearX = Math.max(rx, Math.min(x, rx + ts));
      const nearY = Math.max(ry, Math.min(y, ry + ts));
      const dx = x - nearX;
      const dy = y - nearY;
      if (dx * dx + dy * dy <= rSq) {
        if (damageRegionCoverAtCell(world, col, row, isT2Blast) === 'broken') {
          brokenCount += 1;
        }
      }
    }
  }
  return brokenCount;
}

function resolveCircleVsTileAabb(
  entity: { x: number; y: number; radius: number },
  tx: number,
  ty: number,
  ts: number,
): boolean {
  const nearX = Math.max(tx, Math.min(entity.x, tx + ts));
  const nearY = Math.max(ty, Math.min(entity.y, ty + ts));
  const dx = entity.x - nearX;
  const dy = entity.y - nearY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= entity.radius * entity.radius) return false;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = entity.radius - dist;
    entity.x += (dx / dist) * push;
    entity.y += (dy / dist) * push;
    return true;
  }
  // Center is inside the tile: push out along the shortest axis
  const left = entity.x - tx;
  const right = tx + ts - entity.x;
  const top = entity.y - ty;
  const bottom = ty + ts - entity.y;
  const m = Math.min(left, right, top, bottom);
  if (m === left) entity.x = tx - entity.radius;
  else if (m === right) entity.x = tx + ts + entity.radius;
  else if (m === top) entity.y = ty - entity.radius;
  else entity.y = ty + ts + entity.radius;
  return true;
}

/**
 * Resolves actor circle collision against the active sector's flat Uint8Array in O(1)
 * with zero allocations. Pits (`2`) block walking (`!isDashing`) while Dash crosses them.
 */
export function resolveWorldRegionActorCollision(
  world: World,
  entity: { x: number; y: number; radius: number },
  isDashing = false,
): boolean {
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;
  let collided = false;

  const minCol = Math.max(0, Math.floor((entity.x - entity.radius) / ts));
  const maxCol = Math.min(sector.cols - 1, Math.floor((entity.x + entity.radius) / ts));
  const minRow = Math.max(0, Math.floor((entity.y - entity.radius) / ts));
  const maxRow = Math.min(sector.rows - 1, Math.floor((entity.y + entity.radius) / ts));

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const cell = getEffectiveCollisionCell(sector, state, col, row);
      if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE) continue;
      if (cell === REGION_CELL.PIT && isDashing) continue;
      if (resolveCircleVsTileAabb(entity, col * ts, row * ts, ts)) {
        collided = true;
      }
    }
  }
  return collided;
}

/**
 * Resolves projectile collision against the active sector's tile grid in O(1).
 * - Pits (`2`) and bridges (`4`) never block projectiles.
 * - Solid walls (`1`) stop or bounce projectiles.
 * - Intact low cover (`3`) absorbs the shot, cracking on hit 1 and shattering on hit 2 (or 1 T2 blast).
 * Returns `true` if the projectile was consumed/released.
 */
export function resolveWorldRegionProjectileCollision(world: World, proj: ProjectileEntity): boolean {
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;

  // Check midpoint and current endpoint to prevent tunneling through 64px tiles
  for (let step = 0; step < 2; step++) {
    const sx = step === 0 ? (proj.prevX + proj.x) * 0.5 : proj.x;
    const sy = step === 0 ? (proj.prevY + proj.y) * 0.5 : proj.y;
    const col = Math.floor(sx / ts);
    const row = Math.floor(sy / ts);
    const cell = getEffectiveCollisionCell(sector, state, col, row);
    if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.PIT || cell === REGION_CELL.BRIDGE) {
      continue;
    }

    if (cell === REGION_CELL.COVER) {
      const isT2Blast = proj.kind === 'rocket' || Boolean(proj.isHeavyTelegraph);
      damageRegionCoverAtCell(world, col, row, isT2Blast);
      if (proj.kind === 'rocket') {
        world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
      }
      if (proj.kind !== 'rocket' && proj.bouncesLeft > 0) {
        proj.bouncesLeft -= 1;
        const tx = col * ts;
        const prevInsideX = proj.prevX >= tx && proj.prevX <= tx + ts;
        if (prevInsideX) { proj.vy = -proj.vy; proj.y = proj.prevY; }
        else { proj.vx = -proj.vx; proj.x = proj.prevX; }
        return false;
      }
      world.projectiles.release(proj);
      return true;
    }

    // Solid wall (REGION_CELL.WALL)
    if (proj.kind !== 'rocket' && proj.bouncesLeft > 0) {
      proj.bouncesLeft -= 1;
      const tx = col * ts;
      const prevInsideX = proj.prevX >= tx && proj.prevX <= tx + ts;
      if (prevInsideX) { proj.vy = -proj.vy; proj.y = proj.prevY; }
      else { proj.vx = -proj.vx; proj.x = proj.prevX; }
      world.spawnParticles(proj.x, proj.y, '#fbbf24', 5, 165, [1.8, 3.4]);
      return false;
    }
    if (proj.kind === 'rocket') {
      world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
    } else {
      world.spawnParticles(proj.x, proj.y, proj.color, 4, 120, [1.5, 3]);
    }
    world.projectiles.release(proj);
    return true;
  }
  return false;
}

/** Finds a walkable (EMPTY or BRIDGE) position near `(x, y)` inside the active sector. */
export function findWalkableSectorPosition(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  x: number,
  y: number,
): Vec2 {
  const ts = sector.tileSize;
  const startCol = Math.max(1, Math.min(sector.cols - 2, Math.floor(x / ts)));
  const startRow = Math.max(1, Math.min(sector.rows - 2, Math.floor(y / ts)));
  const c0 = getEffectiveCollisionCell(sector, state, startCol, startRow);
  if (c0 === REGION_CELL.EMPTY || c0 === REGION_CELL.BRIDGE) {
    return { x: Math.max(ts + 16, Math.min(sector.widthPx - ts - 16, x)), y: Math.max(ts + 16, Math.min(sector.heightPx - ts - 16, y)) };
  }
  for (let rad = 1; rad <= 5; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const c = startCol + dc;
        const r = startRow + dr;
        const cell = getEffectiveCollisionCell(sector, state, c, r);
        if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE) {
          return { x: (c + 0.5) * ts, y: (r + 0.5) * ts };
        }
      }
    }
  }
  return { x: sector.widthPx * 0.5, y: sector.heightPx * 0.5 };
}
