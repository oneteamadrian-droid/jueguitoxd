/** Ground of a room: its floors, the water, what still burns, and the wear of years. */
import { TERRAIN_SURFACE_CODE } from '../../core/worldRegion/worldRegionTypes';
import type { Breach, TileKind } from '../../data/regionThemes';
import { PROP_HEX, TILE_HEX, YARD_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
import { softSpot, traceCells, traceRough } from './groundShapes';
import { breachOutline } from './roomLook';
import { planBreachFloors, planFloors, type FloorZone } from './roomPlan';
import { FLAT, INK, fillTile, type GroundPainter, type Rect } from './yardPainter';

/** How broken the edge of each floor is. What nature laid has no line around it. */
const ROUGH: Partial<Record<TileKind, number>> = { mud: 26, ash: 30, frost: 24, furrow: 20, slag: 22, plank: 9, plate: 1, carpet: 0, parquet: 1, marble: 1, pane: 2, tile: 3, armor: 2, corrugated: 4, basalt: 1, seabed: 22 };
const WILD: ReadonlySet<TileKind> = new Set(['mud', 'ash', 'frost', 'furrow', 'slag', 'seabed']);

function fullRect(p: GroundPainter): Rect {
  return [0, 0, p.sector.widthPx, p.sector.heightPx];
}

function paintZone(p: GroundPainter, zone: FloorZone, seed: number): void {
  const { ctx } = p;
  const rough = ROUGH[zone.kind] ?? 7;
  const trace = (): void => traceRough(ctx, zone.outline, rough, seed);
  if (p.channel === 'color') {
    // Laid floors stand a step above the ground: shade below, light on the upper edge.
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    if (!WILD.has(zone.kind)) {
      ctx.translate(2, 6);
      trace();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 8;
    } else {
      trace();
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 11;
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  trace();
  ctx.clip();
  fillTile(p, zone.kind, fullRect(p));
  if (p.channel === 'color' && !WILD.has(zone.kind)) {
    trace();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = mixHex(TILE_HEX[zone.kind], PROP_HEX.paper, 0.3);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Broad stains and pale patches, so no material repeats across the room. */
function paintStains(p: GroundPainter): void {
  const { ctx, sector, seed, look } = p;
  const pale = mixHex(TILE_HEX[look.ground], PROP_HEX.paper, 0.35);
  const count = Math.round((sector.cols * sector.rows) / 15);
  for (let i = 0; i < count; i++) {
    const light = i % 3 === 0;
    const r = 60 + hashUnitFloat(seed + 23, i) * 170;
    softSpot(ctx, light ? pale : INK, hashUnitFloat(seed + 21, i) * sector.widthPx, hashUnitFloat(seed + 22, i) * sector.heightPx, r, r * (0.45 + hashUnitFloat(seed + 24, i) * 0.4), light ? 0.16 : 0.34);
  }
}

function surfaceCells(p: GroundPainter, code: number): ReadonlySet<number> {
  const cells = new Set<number>();
  p.sector.terrainSurfaceGrid.forEach((s, i) => {
    if (s === code && !p.isWall(i % p.sector.cols, Math.floor(i / p.sector.cols))) cells.add(i);
  });
  return cells;
}

/** Most of the crust is cold already: the fire shows in patches, never as an even net. */
function coolEmbers(p: GroundPainter, cells: ReadonlySet<number>): void {
  if (p.channel === 'normal') return;
  const { ctx, sector, seed } = p;
  const ts = sector.tileSize;
  ctx.save();
  if (p.channel === 'glow') ctx.globalCompositeOperation = 'destination-out';
  for (const i of cells) {
    if (hashUnitFloat(seed + 33, i) < 0.3) continue;
    const r = ts * (0.8 + hashUnitFloat(seed + 34, i) * 0.7);
    softSpot(ctx, TILE_HEX.slag, ((i % sector.cols) + hashUnitFloat(seed + 35, i)) * ts, (Math.floor(i / sector.cols) + hashUnitFloat(seed + 36, i)) * ts, r, r * 0.8, 0.9);
  }
  ctx.restore();
}

/** Ground that burns: a crust of slag where the map says it does harm. */
function paintEmbers(p: GroundPainter): void {
  const cells = surfaceCells(p, TERRAIN_SURFACE_CODE.embers);
  if (cells.size === 0) return;
  const { ctx } = p;
  if (p.channel === 'color') {
    traceCells(ctx, p.sector, cells, p.seed + 31, 10);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.42;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  traceCells(ctx, p.sector, cells, p.seed + 31);
  ctx.clip();
  fillTile(p, 'slag', fullRect(p));
  coolEmbers(p, cells);
  ctx.restore();
}

/** Shallow water lets the floor show through. */
function paintWater(p: GroundPainter): void {
  const cells = surfaceCells(p, TERRAIN_SURFACE_CODE.shallow_water);
  if (cells.size === 0 || p.channel === 'glow') return;
  const { ctx, sector, seed } = p;
  const ts = sector.tileSize;
  if (p.channel === 'color') {
    traceCells(ctx, sector, cells, seed + 41, 9);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.36;
    ctx.fill();
  }
  ctx.save();
  traceCells(ctx, sector, cells, seed + 41);
  ctx.clip();
  ctx.fillStyle = p.channel === 'normal' ? FLAT : YARD_HEX.water;
  ctx.globalAlpha = p.channel === 'normal' ? 0.8 : 0.66;
  ctx.fillRect(...fullRect(p));
  if (p.channel === 'color') {
    // Sky and lamps broken by the water.
    ctx.strokeStyle = PROP_HEX.rim;
    ctx.lineWidth = 1.5;
    let n = 0;
    for (const i of cells) {
      for (let k = 0; k < 2; k++) {
        const x = ((i % sector.cols) + hashUnitFloat(seed + 42, n)) * ts;
        const y = (Math.floor(i / sector.cols) + hashUnitFloat(seed + 43, n)) * ts;
        const len = 8 + hashUnitFloat(seed + 44, n++) * 18;
        ctx.globalAlpha = 0.07 + hashUnitFloat(seed + 45, n) * 0.2;
        ctx.beginPath();
        ctx.moveTo(x - len, y);
        ctx.quadraticCurveTo(x, y - 3, x + len, y);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** The other place, over a seam of broken ground: nobody finished the joint. */
function paintBreach(p: GroundPainter, breach: Breach): void {
  paintZone(p, { kind: 'ash', outline: breachOutline(p.sector, breach, 34) }, p.seed + 140);
  p.ctx.save();
  traceRough(p.ctx, breachOutline(p.sector, breach, 0), ROUGH[breach.theme.ground] ?? 7, p.seed + 141);
  p.ctx.clip();
  planBreachFloors(p.sector, breach).forEach((z, i) => paintZone(p, z, p.seed + 150 + i * 3));
  p.ctx.restore();
}

export function paintGround(p: GroundPainter): void {
  fillTile(p, p.look.ground, fullRect(p));
  const zones = p.yard?.zones ?? planFloors(p.sector, p.look);
  zones.forEach((z, i) => paintZone(p, z, p.seed + 70 + i * 3));
  if (p.look.breach) paintBreach(p, p.look.breach);
  paintEmbers(p);
  if (p.channel === 'color') paintStains(p);
  paintWater(p);
}
