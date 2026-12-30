/**
 * O(1) Spatial Tile-Grid Collision & Destructible Low Cover (`3`) for WorldRegionIR sectors.
 * Delegates `IntGrid 5` Cracked Secret Wall breaching & Codex persistence to `worldRegionSecrets.ts`.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { ProjectileEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import {
  REGION_CELL,
  WORLD_REGION_COVER_MAX_HP,
  type CollisionCellCode,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { emitCoverShrapnel } from './systemicInterconnect';
import { onCruciblePrismaAstilladoBounce } from './crucibleRuntime';
import { isUnderFallenLoad } from './roomMachinePlan';
import { getWagonCell, hitsMovingWagonLoad, holdWagonRider } from './regionWagon';
import {
  canProjectileRicochetPhaseGate,
  isElectricConduitAttack,
  isPhaseGateClosed,
  triggerVoltaicConduitPulse,
} from './voltaicTerrainSystem';
import {
  damageRegionSecretWallAtCell,
  damageRegionSecretWallInBlast,
  getRegionSecretWallHits,
  getSectorSecretId,
  isSectorSecretOpened,
} from './worldRegionSecrets';

export {
  damageRegionSecretWallAtCell,
  damageRegionSecretWallInBlast,
  getRegionSecretWallHits,
  getSectorSecretId,
  isSectorSecretOpened,
};

export interface ActiveSectorLookup {
  readonly sector: WorldSectorIR;
  readonly state: WorldRegionRuntimeState;
}

export function getActiveSectorLookup(world: World): ActiveSectorLookup | null {
  const state = world.runtime.worldRegion;
  if (!state) return null;
  const region = getWorldRegionById(state.regionId);
  if (!region) return null;
  const sector = region.sectorById[state.activeSectorId];
  return sector ? { sector, state } : null;
}

function listContains(arr: readonly number[] | undefined, idx: number): boolean {
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) if (arr[i] === idx) return true;
  return false;
}

/** O(1) effective collision cell lookup accounting for destroyed cover & breached secret walls. */
export function getEffectiveCollisionCell(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  col: number,
  row: number,
): CollisionCellCode {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return REGION_CELL.WALL;
  const idx = row * sector.cols + col;
  const raw = sector.collisionGrid[idx] as CollisionCellCode;
  if (raw === REGION_CELL.COVER && state && listContains(state.brokenCoverBySector[sector.id], idx)) {
    return REGION_CELL.EMPTY;
  }
  if (raw === REGION_CELL.SECRET_WALL && state && isSectorSecretOpened(sector, state, idx)) {
    return REGION_CELL.EMPTY;
  }
  if (raw === REGION_CELL.PIT) return getWagonCell(sector, state, col, row) ?? raw;
  if (raw === REGION_CELL.EMPTY && state?.marks && isUnderFallenLoad(state.regionId, sector, state.marks, idx)) return REGION_CELL.WALL;
  return raw;
}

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
      const dx = x - Math.max(rx, Math.min(x, rx + ts));
      const dy = y - Math.max(ry, Math.min(y, ry + ts));
      if (dx * dx + dy * dy <= rSq) {
        if (damageRegionCoverAtCell(world, col, row, isT2Blast) === 'broken') brokenCount += 1;
        if (isT2Blast) damageRegionSecretWallAtCell(world, col, row, 'explosive');
      }
    }
  }
  return brokenCount;
}

function resolveCircleVsTileAabb(entity: { x: number; y: number; radius: number }, tx: number, ty: number, ts: number): boolean {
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
  const riding = holdWagonRider(sector, state, entity);
  const minCol = Math.max(0, Math.floor((entity.x - entity.radius) / ts));
  const maxCol = Math.min(sector.cols - 1, Math.floor((entity.x + entity.radius) / ts));
  const minRow = Math.max(0, Math.floor((entity.y - entity.radius) / ts));
  const maxRow = Math.min(sector.rows - 1, Math.floor((entity.y + entity.radius) / ts));

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const cell = getEffectiveCollisionCell(sector, state, col, row);
      if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE || cell === REGION_CELL.VOLTAIC_CONDUIT) continue;
      if (cell === REGION_CELL.PIT && (isDashing || riding)) continue;
      if (cell === REGION_CELL.PHASE_GATE && (isDashing || !isPhaseGateClosed(world, sector))) continue;
      if (resolveCircleVsTileAabb(entity, col * ts, row * ts, ts)) collided = true;
    }
  }
  return collided;
}

export function resolveWorldRegionProjectileCollision(world: World, proj: ProjectileEntity): boolean {
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;

  for (let step = 0; step < 2; step++) {
    const sx = step === 0 ? (proj.prevX + proj.x) * 0.5 : proj.x;
    const sy = step === 0 ? (proj.prevY + proj.y) * 0.5 : proj.y;
    const col = Math.floor(sx / ts);
    const row = Math.floor(sy / ts);
    const cell = hitsMovingWagonLoad(sector, state, sx, sy, proj) ? REGION_CELL.WALL : getEffectiveCollisionCell(sector, state, col, row);
    if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.PIT || cell === REGION_CELL.BRIDGE) continue;

    if (cell === REGION_CELL.VOLTAIC_CONDUIT) {
      if (proj.owner === 'player') {
        const owner = world.getPlayerBySlot(proj.ownerSlot) ?? world.getLocalPlayer();
        if (isElectricConduitAttack(world, proj, owner)) {
          triggerVoltaicConduitPulse(world, sx, sy, 'electric_attack', proj.ownerSlot, 64);
        }
      }
      continue;
    }

    if (cell === REGION_CELL.PHASE_GATE) {
      if (!isPhaseGateClosed(world, sector)) continue;
      if (proj.pierceLeft > 0 || proj.kind === 'slash_wave') continue;
      if (canProjectileRicochetPhaseGate(world, proj)) {
        if (proj.bouncesLeft > 0) proj.bouncesLeft -= 1;
        const tx = col * ts;
        if (proj.prevX >= tx && proj.prevX <= tx + ts) { proj.vy = -proj.vy; proj.y = proj.prevY; }
        else { proj.vx = -proj.vx; proj.x = proj.prevX; }
        if (proj.owner === 'player') {
          const owner = world.getPlayerBySlot(proj.ownerSlot) ?? world.getLocalPlayer();
          onCruciblePrismaAstilladoBounce(world, owner, proj);
        }
        world.spawnParticles(proj.x, proj.y, '#c084fc', 5, 175, [1.8, 3.4]);
        return false;
      }
      world.spawnParticles(proj.x, proj.y, '#a855f7', 5, 130, [1.6, 3.0]);
      world.projectiles.release(proj);
      return true;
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
        if (proj.prevX >= tx && proj.prevX <= tx + ts) { proj.vy = -proj.vy; proj.y = proj.prevY; }
        else { proj.vx = -proj.vx; proj.x = proj.prevX; }
        return false;
      }
      world.projectiles.release(proj);
      return true;
    }

    if (cell === REGION_CELL.SECRET_WALL) {
      const isExplosive =
        proj.kind === 'rocket' ||
        proj.kind === 'singularity_orb' ||
        (proj.kind === 'acid_flask' && proj.color === '#c9973e') ||
        Boolean(proj.isHeavyTelegraph);
      const isHeavyCharged = proj.kind === 'slash_wave' || proj.damage >= 38;
      if (isExplosive) {
        damageRegionSecretWallAtCell(world, col, row, 'explosive');
        if (proj.kind === 'rocket') {
          world.detonateExplosion(proj.x, proj.y, proj.splashRadius, proj.damage, proj.selfDamage, 'rocket', true);
        }
      } else if (isHeavyCharged) {
        damageRegionSecretWallAtCell(world, col, row, 'heavy');
      } else {
        world.spawnParticles(proj.x, proj.y, '#94a3b8', 4, 110, [1.4, 2.8]);
      }
      world.projectiles.release(proj);
      return true;
    }

    if (proj.kind !== 'rocket' && proj.bouncesLeft > 0) {
      proj.bouncesLeft -= 1;
      const tx = col * ts;
      if (proj.prevX >= tx && proj.prevX <= tx + ts) { proj.vy = -proj.vy; proj.y = proj.prevY; }
      else { proj.vx = -proj.vx; proj.x = proj.prevX; }
      if (proj.owner === 'player') {
        const owner = world.getPlayerBySlot(proj.ownerSlot) ?? world.getLocalPlayer();
        onCruciblePrismaAstilladoBounce(world, owner, proj);
      }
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
  if (c0 === REGION_CELL.EMPTY || c0 === REGION_CELL.BRIDGE || c0 === REGION_CELL.VOLTAIC_CONDUIT) {
    return {
      x: Math.max(ts + 16, Math.min(sector.widthPx - ts - 16, x)),
      y: Math.max(ts + 16, Math.min(sector.heightPx - ts - 16, y)),
    };
  }
  for (let rad = 1; rad <= 5; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        const c = startCol + dc;
        const r = startRow + dr;
        const cell = getEffectiveCollisionCell(sector, state, c, r);
        if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.BRIDGE || cell === REGION_CELL.VOLTAIC_CONDUIT) {
          return { x: (c + 0.5) * ts, y: (r + 0.5) * ts };
        }
      }
    }
  }
  return { x: sector.widthPx * 0.5, y: sector.heightPx * 0.5 };
}
