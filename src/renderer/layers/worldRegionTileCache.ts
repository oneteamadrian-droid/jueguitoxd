/**
 * Baked ground and walls of the active room of the connected maps (`regionArt/yardBake.ts`), one canvas per room. A new
 * canvas is made whenever a hidden wall changes, so `GpuTextures` uploads it. Also the water that moves each frame.
 */
import type { BiomePalette } from '../../core/config';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../../core/worldRegion/worldRegionTypes';
import { PROP_HEX } from '../../data/visualPalette';
import { getRegionSecretWallHits, getSectorSecretId } from '../../systems/worldRegionCollision';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { clearRoomChannels, paintRoom } from '../regionArt/yardBake';

const EMPTY_NUMBERS: readonly number[] = [];

export interface WorldRegionCacheKeyInput {
  readonly regionId: string;
  readonly sectorId: string;
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly paletteKey: string;
  readonly openedSecrets: readonly number[];
  readonly secretWallHits?: Readonly<Record<number, number>>;
  readonly secretDiscovered?: boolean;
}

export interface WorldRegionBakedSector {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly waterCells: Int32Array;
}

export interface WorldRegionTileCacheSnapshot {
  readonly key: string;
  readonly hasCanvas: boolean;
  readonly bakeCount: number;
}

let cachedEntry: WorldRegionBakedSector | null = null;
let totalBakeCount = 0;

function serializeIndexList(values: readonly number[]): string {
  const len = values.length;
  if (len === 0) return '';
  if (len === 1) return String(values[0]);
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.join(',');
}

function serializeSecretHits(hits: Readonly<Record<number, number>> | undefined): string {
  if (!hits) return '';
  const keys = Object.keys(hits);
  if (keys.length === 0) return '';
  const active: number[] = [];
  for (let i = 0; i < keys.length; i++) {
    const idx = Number(keys[i]);
    if (Number.isFinite(idx) && (hits[idx] ?? 0) > 0) active.push(idx);
  }
  if (active.length === 0) return '';
  active.sort((a, b) => a - b);
  let out = '';
  for (let i = 0; i < active.length; i++) {
    const idx = active[i];
    if (i > 0) out += ',';
    out += `${idx}:${hits[idx]}`;
  }
  return out;
}

/** Derives a deterministic palette signature so biome/palette changes invalidate the cached sector. */
export function resolveWorldRegionPaletteKey(palette: BiomePalette): string {
  return `${palette.id}:${palette.floorBase}:${palette.wallFill}:${palette.accent}`;
}

/** Pure deterministic cache key for a WorldRegion sector's static terrain, cover, and secret wall state. */
export function computeWorldRegionCacheKey(input: WorldRegionCacheKeyInput): string {
  const opened = serializeIndexList(input.openedSecrets);
  const hits = serializeSecretHits(input.secretWallHits);
  const discovered = input.secretDiscovered ? '1' : '0';
  return `${input.regionId}|${input.sectorId}|${input.cols}x${input.rows}@${input.tileSize}|${input.paletteKey}|o:${opened}|h:${hits}|d:${discovered}`;
}

/** Builds the deterministic cache key directly from live runtime state and active sector. */
export function buildWorldRegionCacheKeyForSector(
  regionId: string,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  palette: BiomePalette,
): string {
  const secretId = getSectorSecretId(regionId, sector.id);
  return computeWorldRegionCacheKey({
    regionId,
    sectorId: sector.layoutKey ? `${sector.id}~${sector.layoutKey}` : sector.id,
    cols: sector.cols,
    rows: sector.rows,
    tileSize: sector.tileSize,
    paletteKey: resolveWorldRegionPaletteKey(palette),
    openedSecrets: state.openedSecretCellsBySector?.[sector.id] ?? EMPTY_NUMBERS,
    secretWallHits: state.secretWallHitsBySector?.[sector.id],
    secretDiscovered: Boolean(state.discoveredSecrets?.includes(secretId)),
  });
}

function collectOpenWater(sector: WorldSectorIR, state: WorldRegionRuntimeState): Int32Array {
  const water: number[] = [];
  sector.terrainSurfaceGrid.forEach((code, i) => {
    if (TERRAIN_SURFACE_BY_CODE[code] !== 'shallow_water') return;
    const cell = sector.collisionGrid[i];
    const opened = cell === REGION_CELL.SECRET_WALL && getRegionSecretWallHits(sector, state, i % sector.cols, Math.floor(i / sector.cols)) >= 3;
    if (cell === REGION_CELL.EMPTY || cell === REGION_CELL.COVER || opened) water.push(i);
  });
  return Int32Array.from(water);
}

/**
 * Returns the cached offscreen static sector canvas, rebaking into a fresh canvas only when the cache key changes.
 * Returns `null` when offscreen canvas creation is unavailable (caller should fall back to direct draw).
 */
export function getOrBakeWorldRegionSector(
  regionId: string,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  palette: BiomePalette,
  canvasFactory?: () => HTMLCanvasElement,
): WorldRegionBakedSector | null {
  const key = buildWorldRegionCacheKeyForSector(regionId, sector, state, palette);
  if (cachedEntry && cachedEntry.key === key) return cachedEntry;

  const makeCanvas = canvasFactory ?? (typeof document !== 'undefined' ? () => document.createElement('canvas') : null);
  if (!makeCanvas) return null;

  const width = Math.max(1, sector.cols * sector.tileSize);
  const height = Math.max(1, sector.rows * sector.tileSize);
  const canvas = makeCanvas();
  canvas.width = width;
  canvas.height = height;
  const bakeCtx = canvas.getContext('2d');
  if (!bakeCtx) return null;

  paintRoom(bakeCtx, sector, 'color', state);
  cachedEntry = { key, canvas, width, height, waterCells: collectOpenWater(sector, state) };
  totalBakeCount += 1;
  return cachedEntry;
}

/** Ripples that open and fade on the shallow water, without baking again or reading the whole map. */
export function drawWorldRegionSurfaceShimmer(
  ctx: CanvasRenderingContext2D,
  baked: WorldRegionBakedSector,
  sector: WorldSectorIR,
  pulseClock: number,
): void {
  const { waterCells } = baked;
  if (waterCells.length === 0) return;
  const { tileSize: ts, cols } = sector;
  ctx.save();
  ctx.strokeStyle = PROP_HEX.rim;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < waterCells.length; i++) {
    const idx = waterCells[i];
    if (hashUnitFloat(911, idx) < 0.62) continue;
    const t = (pulseClock * 0.32 + hashUnitFloat(912, idx)) % 1;
    const r = 4 + t * 20;
    ctx.globalAlpha = (1 - t) * 0.3;
    ctx.beginPath();
    ctx.ellipse(((idx % cols) + hashUnitFloat(913, idx)) * ts, (Math.floor(idx / cols) + hashUnitFloat(914, idx)) * ts, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Releases the cached offscreen sector canvas cleanly on room/run reset or renderer disposal. */
export function clearWorldRegionTileCache(): void {
  cachedEntry = null;
  totalBakeCount = 0;
  clearRoomChannels();
}

/** Read-only diagnostic snapshot for tests and profiling. */
export function getWorldRegionTileCacheSnapshot(): WorldRegionTileCacheSnapshot {
  return {
    key: cachedEntry?.key ?? '',
    hasCanvas: cachedEntry !== null,
    bakeCount: totalBakeCount,
  };
}
