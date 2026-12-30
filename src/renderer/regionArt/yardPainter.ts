/** What the ground, the pits and the walls of a room share while they are baked. */
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { RoomLook, TileKind } from '../../data/regionThemes';
import { REGION_YARDS, type YardDef } from '../../data/regionYards';
import { FIGURE_HEX, TILE_HEX } from '../../data/visualPalette';
import { getRegionSecretWallHits } from '../../systems/worldRegionCollision';
import { getGroundTile } from './groundTiles';

/** `glow` holds only what gives light by itself: molten slag, embers and live rails. */
export type Channel = 'color' | 'normal' | 'glow';
export type Rect = readonly [number, number, number, number];

export const INK = FIGURE_HEX.ink;
export const FACE_SOUTH = 'rgb(128, 222, 172)';
export const FLAT = 'rgb(128, 128, 255)';
export const LIP_NORTH = 'rgb(128, 60, 226)';

/** Size and doors of a room, whatever system it belongs to. */
export interface RoomGround extends Pick<WorldSectorIR, 'id' | 'cols' | 'rows' | 'tileSize' | 'widthPx' | 'heightPx' | 'terrainSurfaceGrid'> {
  readonly gates: readonly { readonly x: number; readonly y: number; readonly width: number; readonly height: number }[];
}

/** Enough to paint floors and materials. */
export interface GroundPainter {
  readonly ctx: CanvasRenderingContext2D;
  readonly channel: Channel;
  readonly sector: RoomGround;
  readonly look: RoomLook;
  readonly yard?: YardDef;
  readonly seed: number;
  isWall(col: number, row: number): boolean;
}

export interface Painter extends GroundPainter {
  readonly sector: WorldSectorIR;
  /** Collision code, `WALL` outside the room. */
  cell(col: number, row: number): number;
}

export function seedOf(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 99991;
  return h;
}

export function createPainter(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, look: RoomLook, channel: Channel, state: WorldRegionRuntimeState | null): Painter {
  const yard = REGION_YARDS[sector.id];
  const legs = new Set(yard?.crane.legCells.map(([c, r]) => r * sector.cols + c));
  const cell = (c: number, r: number): number => {
    if (c < 0 || r < 0 || c >= sector.cols || r >= sector.rows) return REGION_CELL.WALL;
    return sector.collisionGrid[r * sector.cols + c];
  };
  return {
    ctx, channel, sector, look, yard, seed: seedOf(sector.id), cell,
    isWall: (c, r) => {
      const v = cell(c, r);
      if (v === REGION_CELL.SECRET_WALL) return !state || getRegionSecretWallHits(sector, state, c, r) < 3;
      return v === REGION_CELL.WALL && !legs.has(r * sector.cols + c);
    },
  };
}

export function fillTile(p: Pick<GroundPainter, 'ctx' | 'channel'>, kind: TileKind, [x, y, w, h]: Rect, alpha = 1): void {
  const tile = getGroundTile(kind);
  const source = tile?.[p.channel];
  if (p.channel === 'glow' && !source) return;
  const pattern = source && p.ctx.createPattern(source, 'repeat');
  p.ctx.globalAlpha = alpha;
  p.ctx.fillStyle = pattern ?? (p.channel === 'normal' ? FLAT : TILE_HEX[kind]);
  p.ctx.fillRect(x, y, w, h);
  p.ctx.globalAlpha = 1;
}
