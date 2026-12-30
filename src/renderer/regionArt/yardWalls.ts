/** Walls of a room, seen from above and in front, in the materials of its place. */
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { PROP_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { signCol } from './roomPlan';
import { paintWallEdge, type WallSide } from './wallEdges';
import { FACE_SOUTH, FLAT, INK, fillTile, type Painter, type Rect } from './yardPainter';

/** Steps from each wall cell to the nearest open cell, to sink the far roofs into the night. */
function depthIntoWall(p: Painter): Uint8Array {
  const { cols, rows } = p.sector;
  const depth = new Uint8Array(cols * rows).fill(255);
  let edge: number[] = [];
  for (let i = 0; i < depth.length; i++) {
    if (p.isWall(i % cols, Math.floor(i / cols))) continue;
    depth[i] = 0;
    edge.push(i);
  }
  for (let d = 1; edge.length > 0; d++) {
    const next: number[] = [];
    for (const i of edge) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || depth[nr * cols + nc] !== 255) continue;
          depth[nr * cols + nc] = d;
          next.push(nr * cols + nc);
        }
      }
    }
    edge = next;
  }
  return depth;
}

/** Roofs that sink into the night, faces, their shade on the ground and what runs along the edges. */
export function paintWalls(p: Painter): void {
  const { ctx, sector, channel, look } = p;
  const { cols, rows, tileSize: ts } = sector;
  const depth = depthIntoWall(p);
  const each = (visit: (col: number, row: number, x: number, y: number) => void): void => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (p.isWall(c, r)) visit(c, r, c * ts, r * ts);
  };
  if (channel === 'glow') {
    each((_c, _r, x, y) => ctx.clearRect(x, y, ts, ts));
    return;
  }
  // Shade on the ground first, so the walls cover its start.
  if (channel === 'color') {
    each((c, r, x, y) => {
      const cast = (rect: Rect, x0: number, y0: number, x1: number, y1: number, alpha: string): void => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `${INK}${alpha}`);
        g.addColorStop(1, `${INK}00`);
        ctx.fillStyle = g;
        ctx.fillRect(...rect);
      };
      if (r + 1 < rows && !p.isWall(c, r + 1)) cast([x, y + ts, ts, 46], 0, y + ts, 0, y + ts + 46, 'd8');
      if (c + 1 < cols && !p.isWall(c + 1, r)) cast([x + ts, y, 34, ts], x + ts, 0, x + ts + 34, 0, 'a0');
      if (c > 0 && !p.isWall(c - 1, r)) cast([x - 18, y, 18, ts], x, 0, x - 18, 0, '80');
      if (r > 0 && !p.isWall(c, r - 1)) cast([x, y - 14, ts, 14], 0, y, 0, y - 14, '80');
    });
  }
  each((c, r, x, y) => {
    fillTile(p, look.top, [x, y, ts, ts]);
    if (channel === 'normal') return;
    ctx.fillStyle = INK;
    ctx.globalAlpha = Math.min(0.94, 0.12 + depth[r * cols + c] * 0.3);
    ctx.fillRect(x, y, ts, ts);
    ctx.globalAlpha = 1;
  });
  each((c, r, x, y) => {
    if (r + 1 >= rows || p.isWall(c, r + 1)) return;
    fillTile(p, look.face, [x, y, ts, ts]);
    if (channel === 'normal') {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = FACE_SOUTH;
      ctx.fillRect(x, y, ts, ts);
      ctx.globalAlpha = 1;
      ctx.fillStyle = FLAT;
      ctx.fillRect(x, y - 6, ts, 12);
      return;
    }
    fillTile(p, look.trim, [x, y + ts - 15, ts, 15]);
    const g = ctx.createLinearGradient(0, y, 0, y + ts);
    g.addColorStop(0, `${INK}70`);
    g.addColorStop(0.25, `${INK}10`);
    g.addColorStop(0.7, `${INK}30`);
    g.addColorStop(1, `${INK}a8`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, ts, ts);
    // Coping stones along the top.
    fillTile(p, look.trim, [x, y - 7, ts, 12]);
    ctx.fillStyle = PROP_HEX.rim;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y - 7, ts, 2);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = INK;
    ctx.fillRect(x, y + 5, ts, 3);
    ctx.fillRect(x, y + ts - 16, ts, 1.5);
    // Damp that runs down.
    for (let i = 0; i < 3; i++) {
      const dx = hashUnitFloat(371 + c, r * 7 + i) * ts;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x + dx, y + 8, 2 + hashUnitFloat(372 + c, i) * 4, 14 + hashUnitFloat(373 + c, i + r) * 34);
    }
    ctx.globalAlpha = 1;
    // Where a face ends against the open air, its corner is seen.
    for (const [dc, ex] of [[-1, x], [1, x + ts - 7]] as const) {
      if (p.isWall(c + dc, r)) continue;
      fillTile(p, look.trim, [ex, y - 7, 7, ts + 7]);
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(dc < 0 ? ex + 6 : ex, y, 1.5, ts);
      ctx.globalAlpha = 1;
    }
  });
  if (channel === 'normal') return;
  each((c, r, x, y) => {
    if (p.cell(c, r) === REGION_CELL.SECRET_WALL) paintCrack(ctx, x, y);
    const sides: readonly (readonly [WallSide, number, number])[] = [['n', 0, -1], ['w', -1, 0], ['e', 1, 0], ['s', 0, 1]];
    const face = r + 1 < rows && !p.isWall(c, r + 1);
    for (const [side, dc, dr] of sides) {
      const [nc, nr] = [c + dc, r + dr];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || p.isWall(nc, nr)) continue;
      // A face already tells its own corners.
      if (face && (side === 'w' || side === 'e')) continue;
      paintWallEdge(p, side, x, y, c * 37 + r * 11 + dc * 5 + dr * 3);
    }
  });
}

/** The only hint of a wall that can be broken. */
function paintCrack(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [color, off, width, alpha] of [[INK, 0, 3.4, 0.9], [PROP_HEX.paper, 1.4, 1, 0.5]] as const) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x + 12 + off, y + 6);
    ctx.lineTo(x + 30 + off, y + 26);
    ctx.lineTo(x + 22 + off, y + 42);
    ctx.lineTo(x + 36 + off, y + 60);
    ctx.moveTo(x + 30 + off, y + 26);
    ctx.lineTo(x + 52 + off, y + 34);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Stencils on the faces. */
export function paintSigns(p: Painter): void {
  const { ctx, sector, yard, look } = p;
  const ts = sector.tileSize;
  ctx.textAlign = 'center';
  const signs = yard ? yard.wallDecor.filter((d) => d.kind === 'sign') : look.sign ? [{ col: signCol(sector), row: 0, text: look.sign }] : [];
  for (const d of signs) {
    if (!d.text) continue;
    const x = (d.col + 0.5) * ts;
    const y = (d.row + 1) * ts - ts * 0.4;
    ctx.font = `bold ${yard && d.text.length > 6 ? 12 : 20}px monospace`;
    ctx.fillStyle = PROP_HEX.paper;
    ctx.globalAlpha = 0.72;
    ctx.fillText(d.text, x, y);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x - 28, y + 5, 56, 2);
  }
  ctx.globalAlpha = 1;
}
