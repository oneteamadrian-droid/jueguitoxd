/**
 * IntGrid 5 Cracked Secret Wall Mechanics for Semi-Open WorldRegionIR Sectors:
 * - Blocks movement and normal shots until breached.
 * - Shatters on 1 T2/explosive hit (`volatile_husk`, `furnace_hammer`, `clockwork_bomb`, Thermal Vent, rocket)
 *   OR 3 heavy/charged hits -> opens wall cluster permanently, spawns secret stash + Codex entry,
 *   and persists in `WorldSaveV2.discoveredSecrets[]` (counting toward Living Codex 6/14/24/36 milestones).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { recordCodexSecretRoom } from '../core/codex';
import { recordWorldSecretDiscovered } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import {
  REGION_CELL,
  WORLD_REGION_SECRET_WALL_HEAVY_HITS,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { RELIC_CATALOG } from '../data/relics';
import { createPickup } from '../entities/Pickup';
import { grantRelic } from './RelicSystem';
import { grantSmuggledRelic } from './systemicInterconnect';
import { completeOnboardingCue } from './diegeticOnboarding';

export function getSectorSecretId(regionId: string, sectorId: string): string {
  return `${regionId}:${sectorId}:secret_wall`;
}

function listContains(arr: readonly number[] | undefined, idx: number): boolean {
  if (!arr) return false;
  for (let i = 0; i < arr.length; i++) if (arr[i] === idx) return true;
  return false;
}

export function isSectorSecretOpened(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  idx: number,
): boolean {
  if (!state) return false;
  if (listContains(state.openedSecretCellsBySector?.[sector.id], idx)) return true;
  return Boolean(state.discoveredSecrets?.includes(getSectorSecretId(state.regionId, sector.id)));
}

/** Returns accumulated heavy hits (0..3) on a secret wall cell (`3` = opened). */
export function getRegionSecretWallHits(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState | null,
  col: number,
  row: number,
): number {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return 0;
  const idx = row * sector.cols + col;
  if (sector.collisionGrid[idx] !== REGION_CELL.SECRET_WALL) return 0;
  if (!state) return 0;
  if (isSectorSecretOpened(sector, state, idx)) return WORLD_REGION_SECRET_WALL_HEAVY_HITS;
  return state.secretWallHitsBySector?.[sector.id]?.[idx] ?? 0;
}

function openConnectedSecretWallCluster(sector: WorldSectorIR, opened: number[], startCol: number, startRow: number): void {
  const stack: Array<[number, number]> = [[startCol, startRow]];
  while (stack.length > 0) {
    const [c, r] = stack.pop()!;
    if (c < 0 || c >= sector.cols || r < 0 || r >= sector.rows) continue;
    const idx = r * sector.cols + c;
    if (sector.collisionGrid[idx] !== REGION_CELL.SECRET_WALL || listContains(opened, idx)) continue;
    opened.push(idx);
    stack.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
}

export function damageRegionSecretWallAtCell(
  world: World,
  col: number,
  row: number,
  mode: 'explosive' | 'heavy',
): 'none' | 'cracked' | 'opened' {
  const state = world.runtime.worldRegion;
  const sector = state ? getWorldRegionById(state.regionId)?.sectorById[state.activeSectorId] : undefined;
  if (!state || !sector) return 'none';
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return 'none';
  const idx = row * sector.cols + col;
  if (sector.collisionGrid[idx] !== REGION_CELL.SECRET_WALL || isSectorSecretOpened(sector, state, idx)) return 'none';

  const hitsMap = ((state.secretWallHitsBySector ??= {})[sector.id] ??= {});
  const nextHits = (hitsMap[idx] ?? 0) + (mode === 'explosive' ? WORLD_REGION_SECRET_WALL_HEAVY_HITS : 1);
  hitsMap[idx] = nextHits;
  const cx = (col + 0.5) * sector.tileSize;
  const cy = (row + 0.5) * sector.tileSize;

  if (nextHits < WORLD_REGION_SECRET_WALL_HEAVY_HITS) {
    world.spawnParticles(cx, cy, '#fde047', 8, 170, [2.0, 3.8]);
    world.spawnFloatingText(cx, cy - 22, `GRIETA ${nextHits}/${WORLD_REGION_SECRET_WALL_HEAVY_HITS}`, '#fbbf24', 'damage', 0.92);
    return 'cracked';
  }

  const opened = ((state.openedSecretCellsBySector ??= {})[sector.id] ??= []);
  openConnectedSecretWallCluster(sector, opened, col, row);

  const secretId = getSectorSecretId(state.regionId, sector.id);
  const discovered = (state.discoveredSecrets ??= []);
  if (!discovered.includes(secretId)) discovered.push(secretId);
  recordWorldSecretDiscovered(secretId);
  recordCodexSecretRoom();
  completeOnboardingCue(world, 'first_terrain_play');

  world.spawnShockwave(cx, cy, 118, '#fde047', 0.42);
  world.spawnParticles(cx, cy, '#fde047', 22, 240, [2.4, 5.2]);
  world.addFloorDecal(cx, cy, 'crack', '#78716c', 30, 0.55);
  world.pickups.push(createPickup(world.allocId(), 'shard', cx, cy, 0, -35, 65));

  const actor = world.getLocalPlayer();
  if (sector.id === 'obsidian_bridge' || sector.id === 'resonator_causeway') {
    grantSmuggledRelic(world, actor);
    world.spawnFloatingText(cx, cy - 36, '✦ MURO SECRETO · RELIQUIA DE CONTRABANDO', '#c084fc', 'callout', 1.24);
  } else {
    const rarePool = RELIC_CATALOG.filter((r) => r.rarity === 'rare' || r.rarity === 'epic');
    if (rarePool.length > 0) grantRelic(world, actor, world.rngs.loot.pick(rarePool).id);
    world.spawnFloatingText(cx, cy - 36, '✦ MURO SECRETO · ALIJO DESCUBIERTO', '#fde047', 'callout', 1.22);
  }
  return 'opened';
}

export function damageRegionSecretWallInBlast(
  world: World,
  x: number,
  y: number,
  radius: number,
  mode: 'explosive' | 'heavy' = 'explosive',
): boolean {
  const state = world.runtime.worldRegion;
  const sector = state ? getWorldRegionById(state.regionId)?.sectorById[state.activeSectorId] : undefined;
  if (!state || !sector) return false;
  const ts = sector.tileSize;
  const minCol = Math.max(0, Math.floor((x - radius) / ts));
  const maxCol = Math.min(sector.cols - 1, Math.floor((x + radius) / ts));
  const minRow = Math.max(0, Math.floor((y - radius) / ts));
  const maxRow = Math.min(sector.rows - 1, Math.floor((y + radius) / ts));
  const rSq = radius * radius;
  let openedAny = false;

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const rx = col * ts;
      const ry = row * ts;
      const dx = x - Math.max(rx, Math.min(x, rx + ts));
      const dy = y - Math.max(ry, Math.min(y, ry + ts));
      if (dx * dx + dy * dy <= rSq && damageRegionSecretWallAtCell(world, col, row, mode) === 'opened') {
        openedAny = true;
      }
    }
  }
  return openedAny;
}
