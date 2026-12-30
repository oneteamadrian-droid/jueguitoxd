/** What the ground and the walls of a painted yard share while they are baked. */
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { YardDef } from '../../data/regionYards';
import { FIGURE_HEX, YARD_HEX } from '../../data/visualPalette';
import { getGroundTile, type TileKind } from './groundTiles';

export type Channel = 'color' | 'normal';
export type Rect = readonly [number, number, number, number];

export const INK = FIGURE_HEX.ink;
export const FACE_SOUTH = 'rgb(128, 222, 172)';
export const FLAT = 'rgb(128, 128, 255)';
export const LIP_NORTH = 'rgb(128, 60, 226)';

export interface Painter {
  readonly ctx: CanvasRenderingContext2D;
  readonly channel: Channel;
  readonly sector: WorldSectorIR;
  readonly yard: YardDef;
  isWall(col: number, row: number): boolean;
}

export function fillTile(p: Painter, kind: TileKind, [x, y, w, h]: Rect, alpha = 1): void {
  const tile = getGroundTile(kind);
  const pattern = tile && p.ctx.createPattern(tile[p.channel], 'repeat');
  p.ctx.globalAlpha = alpha;
  p.ctx.fillStyle = pattern ?? YARD_HEX[kind];
  p.ctx.fillRect(x, y, w, h);
  p.ctx.globalAlpha = 1;
}
