/** Side of a wall that looks at the room: its material, a plinth, coping stones and the damp that runs down. */
import type { RegionTheme } from '../../data/regionThemes';
import { PROP_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { FACE_SOUTH, FLAT, INK, fillTile, type GroundPainter } from './yardPainter';

export function paintFace(p: Pick<GroundPainter, 'ctx' | 'channel'> & { readonly look: Pick<RegionTheme, 'face' | 'trim'> }, x: number, y: number, w: number, h: number, seed: number): void {
  const { ctx, look } = p;
  fillTile(p, look.face, [x, y, w, h]);
  if (p.channel === 'normal') {
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = FACE_SOUTH;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = FLAT;
    ctx.fillRect(x, y - 6, w, 12);
    return;
  }
  const plinth = Math.min(15, h * 0.24);
  fillTile(p, look.trim, [x, y + h - plinth, w, plinth]);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `${INK}70`);
  g.addColorStop(0.25, `${INK}10`);
  g.addColorStop(0.7, `${INK}30`);
  g.addColorStop(1, `${INK}a8`);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // Coping stones along the top.
  fillTile(p, look.trim, [x, y - 7, w, 12]);
  ctx.fillStyle = PROP_HEX.rim;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(x, y - 7, w, 2);
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = INK;
  ctx.fillRect(x, y + 5, w, 3);
  ctx.fillRect(x, y + h - plinth - 1, w, 1.5);
  // Damp that runs down.
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < w / 21; i++) {
    const dx = hashUnitFloat(371 + seed, i) * (w - 5);
    ctx.fillRect(x + dx, y + 8, 2 + hashUnitFloat(372 + seed, i) * 4, h * (0.2 + hashUnitFloat(373 + seed, i) * 0.5));
  }
  ctx.globalAlpha = 1;
}
