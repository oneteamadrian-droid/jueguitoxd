/**
 * What stands in the rooms of a run: the bodies that stop shots, made of the cover or the masonry of the place, and what
 * hangs on the walls or lies about. Ground and walls are baked apart (`regionArt/arenaBake.ts`).
 */
import type { ObstacleRect, RoomLayout } from '../../core/types';
import { DEPTH_25D, SORT_SUBLAYER, drawAnchoredShadow, type YSortableItem } from '../depth/depth25DMetrics';
import { COVERS } from '../figures/props/coverProps';
import { LITTER } from '../figures/props/litterProps';
import { WALL_DECOR } from '../figures/props/wallProps';
import { getArenaLook, isMasonry, paintArenaBlock, planArenaDressing, type ArenaDressing } from '../regionArt/arenaBake';
import { drawRegionProp } from './regionPropDraw';

export const OBSTACLE_HEIGHT = DEPTH_25D.monolithExtrudeH;
/** Edges of the roof stand out of the block this much. */
const MARGIN = 30;
/** One piece of cover, as drawn. */
const PIECE = { w: 58, step: 48, depth: 44 };

let dressing: { readonly key: string; readonly plan: ArenaDressing } | null = null;
const blocks = new Map<string, HTMLCanvasElement>();

function getDressing(room: RoomLayout): ArenaDressing {
  const key = `${room.roomNumber}:${room.biomeId}:${room.roomVisualTheme}:${room.width}x${room.height}:${room.wallBlocks.length}`;
  if (dressing?.key !== key) {
    dressing = { key, plan: planArenaDressing(room) };
    blocks.clear();
  }
  return dressing.plan;
}

function getBlock(room: RoomLayout, w: number, h: number, seed: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${room.biomeId}:${room.roomVisualTheme}:${w}x${h}:${seed}`;
  const known = blocks.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w) + MARGIN * 2;
  canvas.height = Math.ceil(h) + OBSTACLE_HEIGHT + MARGIN * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.translate(MARGIN, MARGIN);
  paintArenaBlock(ctx, getArenaLook(room), 'color', w, h, OBSTACLE_HEIGHT, seed);
  blocks.set(key, canvas);
  return canvas;
}

/** A pile of the cover of the place that fills the body from the back to the front. */
function drawPile(ctx: CanvasRenderingContext2D, room: RoomLayout, o: ObstacleRect, seed: number): void {
  const set = getArenaLook(room).cover;
  const cols = Math.max(1, Math.ceil((o.w - PIECE.w) / PIECE.step) + 1);
  const rows = Math.max(1, Math.round(o.h / PIECE.depth));
  const spread = Math.max(0, o.w - PIECE.w);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const variant = set === 'table' ? 0 : (seed + c * 2 + r) % 3;
      drawRegionProp(ctx, COVERS[set], { variant, cracked: false }, `${variant}0`, o.x + (o.w - spread) / 2 + (cols > 1 ? (c * spread) / (cols - 1) : 0), o.y + ((r + 1) * o.h) / rows - 3, 0, 0, (seed + c + r) % 2 === 1);
    }
  }
}

export function drawArenaObstacle(ctx: CanvasRenderingContext2D, room: RoomLayout, o: ObstacleRect, index: number, occluded: boolean): void {
  ctx.save();
  drawAnchoredShadow(ctx, o.x + o.w / 2 + 5, o.y + o.h - 3, o.w * 0.54, 11, 0, 0.6);
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  const seed = room.roomNumber * 7 + index;
  const block = isMasonry(room, index) ? getBlock(room, o.w, o.h, seed) : null;
  if (block) ctx.drawImage(block, o.x - MARGIN, o.y - OBSTACLE_HEIGHT - MARGIN);
  else drawPile(ctx, room, o, seed);
  ctx.restore();
}

export function appendArenaDressing(queue: YSortableItem[], room: RoomLayout): void {
  const { decor, litter } = getDressing(room);
  decor.forEach((d, i) => {
    queue.push({ footY: d.footY - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 530 + i, draw: (ctx) => drawRegionProp(ctx, WALL_DECOR[d.kind], null, '', d.x, d.footY) });
  });
  litter.forEach((l, i) => {
    queue.push({ footY: l.y - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 600 + i, draw: (ctx) => drawRegionProp(ctx, LITTER[l.kind], null, '', l.x, l.y, 0, 0, i % 2 === 1) });
  });
}
