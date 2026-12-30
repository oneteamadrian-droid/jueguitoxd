/**
 * Offscreen Static Tile + 2.5D Collision + Contact AO Cache for LDtk WorldRegion Sectors:
 * - Bakes the ~660 64x64 cells + grounded contact AO into a single offscreen canvas once per sector state.
 * - Allocates a fresh canvas on invalidation so `GpuTextures` uploads the updated sector texture cleanly.
 * - Pre-indexes open `embers` and `shallow_water` tiles so per-frame shimmer skips static stone cells.
 * - Pure deterministic key helper (`computeWorldRegionCacheKey`) testable headlessly in Node.
 */
import type { BiomePalette } from '../../core/config';
import {
  REGION_CELL,
  TERRAIN_SURFACE_BY_CODE,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../../core/worldRegion/worldRegionTypes';
import { REGION_YARDS } from '../../data/regionYards';
import { ACT1_LAMP_HOT_HEX, ELEMENTAL_LIGHT_HEX, getPalette } from '../../data/visualPalette';
import { getRegionCoverHp, getRegionSecretWallHits, getSectorSecretId } from '../../systems/worldRegionCollision';
import { drawWorldRegionContactAO, drawWorldRegionDarkTile } from '../depth/hubAndRegionDeferredOverhaul';
import { paintYard } from '../regionArt/yardBake';

const EMPTY_NUMBERS: readonly number[] = [];

export interface WorldRegionCacheKeyInput {
  readonly regionId: string;
  readonly sectorId: string;
  readonly cols: number;
  readonly rows: number;
  readonly tileSize: number;
  readonly paletteKey: string;
  readonly brokenCovers: readonly number[];
  readonly crackedCovers: readonly number[];
  readonly openedSecrets: readonly number[];
  readonly secretWallHits?: Readonly<Record<number, number>>;
  readonly secretDiscovered?: boolean;
}

export interface WorldRegionBakedSector {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly emberCells: Int32Array;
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
  const broken = serializeIndexList(input.brokenCovers);
  const cracked = serializeIndexList(input.crackedCovers);
  const opened = serializeIndexList(input.openedSecrets);
  const hits = serializeSecretHits(input.secretWallHits);
  const discovered = input.secretDiscovered ? '1' : '0';
  return `${input.regionId}|${input.sectorId}|${input.cols}x${input.rows}@${input.tileSize}|${input.paletteKey}|b:${broken}|c:${cracked}|o:${opened}|h:${hits}|d:${discovered}`;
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
    sectorId: sector.id,
    cols: sector.cols,
    rows: sector.rows,
    tileSize: sector.tileSize,
    paletteKey: resolveWorldRegionPaletteKey(palette),
    // The cover of a yard stands in the depth queue: breaking it does not touch the ground.
    brokenCovers: (!REGION_YARDS[sector.id] && state.brokenCoverBySector[sector.id]) || EMPTY_NUMBERS,
    crackedCovers: (!REGION_YARDS[sector.id] && state.crackedCoverBySector[sector.id]) || EMPTY_NUMBERS,
    openedSecrets: state.openedSecretCellsBySector?.[sector.id] ?? EMPTY_NUMBERS,
    secretWallHits: state.secretWallHitsBySector?.[sector.id],
    secretDiscovered: Boolean(state.discoveredSecrets?.includes(secretId)),
  });
}

/** Direct-draw fallback for headless/test environments without offscreen canvas support. */
export function drawWorldRegionStaticTilesDirect(
  ctx: CanvasRenderingContext2D,
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
  palette: BiomePalette,
  pulseClock = 0,
): void {
  const ts = sector.tileSize;
  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      const idx = row * sector.cols + col;
      const x = col * ts;
      const y = row * ts;
      const surf = TERRAIN_SURFACE_BY_CODE[sector.terrainSurfaceGrid[idx]] ?? 'stone';
      const rawCell = sector.collisionGrid[idx];
      const coverHp = rawCell === REGION_CELL.COVER ? getRegionCoverHp(sector, state, col, row) : 0;
      const secretHits = rawCell === REGION_CELL.SECRET_WALL ? getRegionSecretWallHits(sector, state, col, row) : 0;
      drawWorldRegionDarkTile(ctx, col, row, x, y, ts, surf, rawCell, coverHp, secretHits, palette, pulseClock);
    }
  }
  drawWorldRegionContactAO(ctx, sector, state);
}

function collectAnimatedSurfaceCells(
  sector: WorldSectorIR,
  state: WorldRegionRuntimeState,
): { emberCells: Int32Array; waterCells: Int32Array } {
  const embers: number[] = [];
  const water: number[] = [];
  for (let row = 0; row < sector.rows; row++) {
    for (let col = 0; col < sector.cols; col++) {
      const idx = row * sector.cols + col;
      const surf = TERRAIN_SURFACE_BY_CODE[sector.terrainSurfaceGrid[idx]] ?? 'stone';
      if (surf === 'stone') continue;
      const rawCell = sector.collisionGrid[idx];
      const uncovered =
        rawCell === REGION_CELL.EMPTY ||
        (rawCell === REGION_CELL.COVER && getRegionCoverHp(sector, state, col, row) === 0) ||
        (rawCell === REGION_CELL.SECRET_WALL && getRegionSecretWallHits(sector, state, col, row) >= 3);
      if (!uncovered) continue;
      if (surf === 'embers') embers.push(idx);
      else if (surf === 'shallow_water') water.push(idx);
    }
  }
  return { emberCells: Int32Array.from(embers), waterCells: Int32Array.from(water) };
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

  const yard = REGION_YARDS[sector.id];
  if (yard) paintYard(bakeCtx, sector, yard, 'color');
  else drawWorldRegionStaticTilesDirect(bakeCtx, sector, state, palette, 0);
  const { emberCells, waterCells } = collectAnimatedSurfaceCells(sector, state);
  cachedEntry = { key, canvas, width, height, emberCells, waterCells };
  totalBakeCount += 1;
  return cachedEntry;
}

/** Lightweight per-frame shimmer for open ember & shallow-water cells without rebaking or scanning the whole grid. */
export function drawWorldRegionSurfaceShimmer(
  ctx: CanvasRenderingContext2D,
  baked: WorldRegionBakedSector,
  sector: WorldSectorIR,
  pulseClock: number,
): void {
  const { emberCells, waterCells } = baked;
  if (emberCells.length === 0 && waterCells.length === 0) return;

  const ts = sector.tileSize;
  const cols = sector.cols;
  const emberColor = ELEMENTAL_LIGHT_HEX.burn;
  const emberCore = ACT1_LAMP_HOT_HEX;
  const waterColor = getPalette('ice').construct;

  ctx.save();
  for (let i = 0; i < emberCells.length; i++) {
    const idx = emberCells[i];
    const col = idx % cols;
    const row = (idx - col) / cols;
    const x = col * ts;
    const y = row * ts;
    const wave = 0.5 + 0.5 * Math.sin(pulseClock * 3.5 + col + row);
    ctx.globalAlpha = 0.22 + 0.34 * wave;
    ctx.fillStyle = emberColor;
    ctx.fillRect(x + 10, y + 28, ts - 20, 4);
    ctx.globalAlpha = 0.35 + 0.45 * wave;
    ctx.fillStyle = emberCore;
    ctx.fillRect(x + 16, y + 29.2, ts - 32, 1.6);
  }
  for (let i = 0; i < waterCells.length; i++) {
    const idx = waterCells[i];
    const col = idx % cols;
    const row = (idx - col) / cols;
    const x = col * ts;
    const y = row * ts;
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = waterColor;
    ctx.fillRect(x + 10 + Math.sin(pulseClock * 2.6 + col * 0.9) * 3, y + 22, ts - 22, 2);
  }
  ctx.restore();
}

/** Releases the cached offscreen sector canvas cleanly on room/run reset or renderer disposal. */
export function clearWorldRegionTileCache(): void {
  cachedEntry = null;
  totalBakeCount = 0;
}

/** Read-only diagnostic snapshot for tests and profiling. */
export function getWorldRegionTileCacheSnapshot(): WorldRegionTileCacheSnapshot {
  return {
    key: cachedEntry?.key ?? '',
    hasCanvas: cachedEntry !== null,
    bakeCount: totalBakeCount,
  };
}
