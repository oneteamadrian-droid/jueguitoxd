/** The notebook of Sergeant Reyes on its nail, under the flame of the north-west column of the Hub. World px. */
import type { HubStationDef } from '../../core/hub/cityHubState';
import { TITLE_TABLE_HEX } from '../../data/titleTable';
import { FIGURE_HEX } from '../../data/visualPalette';

const COVER = { x: 475, y: 284, w: 14, h: 14 } as const;
const NAIL = { x: 481, y: 282, size: 2 } as const;
const PAPER_EDGE_W = 1.5;
/** The loose page nobody has read yet, sticking out from below. */
const LOOSE_CORNER = { x: 478, y: 298, w: 8, h: 4 } as const;
const PENCIL = { x: 472, fromY: 285, toY: 295, w: 1.6 } as const;

export function drawReyesNotebook25D(
  ctx: CanvasRenderingContext2D,
  notebook: HubStationDef,
  hasUnread: boolean,
  isNear: boolean,
): void {
  ctx.save();
  if (hasUnread) {
    ctx.fillStyle = TITLE_TABLE_HEX.paper;
    ctx.fillRect(LOOSE_CORNER.x, LOOSE_CORNER.y, LOOSE_CORNER.w, LOOSE_CORNER.h);
  }

  ctx.strokeStyle = FIGURE_HEX.leather;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(COVER.x, COVER.y);
  ctx.lineTo(NAIL.x + NAIL.size / 2, NAIL.y + NAIL.size / 2);
  ctx.lineTo(COVER.x + COVER.w, COVER.y);
  ctx.stroke();
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(NAIL.x, NAIL.y, NAIL.size, NAIL.size);

  ctx.fillStyle = FIGURE_HEX.leather;
  ctx.fillRect(COVER.x, COVER.y, COVER.w, COVER.h);
  ctx.fillStyle = TITLE_TABLE_HEX.paper;
  ctx.fillRect(COVER.x + COVER.w - PAPER_EDGE_W, COVER.y, PAPER_EDGE_W, COVER.h);
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.strokeRect(COVER.x, COVER.y, COVER.w, COVER.h);

  ctx.strokeStyle = FIGURE_HEX.reyesPencil;
  ctx.lineWidth = PENCIL.w;
  ctx.beginPath();
  ctx.moveTo(PENCIL.x, PENCIL.fromY);
  ctx.lineTo(PENCIL.x, PENCIL.toY);
  ctx.stroke();

  if (isNear) {
    ctx.strokeStyle = notebook.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(COVER.x - 1, COVER.y - 1, COVER.w + 2, COVER.h + 2);
  }
  ctx.restore();
}
