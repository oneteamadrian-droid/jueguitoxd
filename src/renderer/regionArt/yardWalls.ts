/** Walls of a painted yard, seen from above and in front. */
import { PROP_HEX } from '../../data/visualPalette';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { mixHex } from '../figures/figureColor';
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

/** A filled sack, laid on the edge of the roof. */
function bag(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number): void {
  const tone = 0.62 + hashUnitFloat(361, seed) * 0.4;
  const round = Math.min(w, h) * 0.42;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((hashUnitFloat(362, seed) - 0.5) * 0.22);
  const trace = (grow: number): void => {
    ctx.beginPath();
    ctx.roundRect(-w / 2 - grow, -h / 2 - grow, w + grow * 2, h + grow * 2, round);
  };
  ctx.fillStyle = INK;
  trace(1.6);
  ctx.fill();
  const g = ctx.createLinearGradient(-w * 0.2, -h * 0.5, w * 0.2, h * 0.5);
  g.addColorStop(0, mixHex(INK, PROP_HEX.paper, 0.5 * tone));
  g.addColorStop(0.45, mixHex(INK, PROP_HEX.sand, 0.72 * tone));
  g.addColorStop(1, mixHex(INK, PROP_HEX.sand, 0.3));
  ctx.fillStyle = g;
  trace(0);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (w >= h) {
    ctx.moveTo(-w * 0.34, 1);
    ctx.lineTo(w * 0.36, 0);
  } else {
    ctx.moveTo(1, -h * 0.34);
    ctx.lineTo(0, h * 0.36);
  }
  ctx.stroke();
  ctx.restore();
}

/** Roofs that sink into the night, faces of brick, their shade on the ground and the sandbags on the edges. */
export function paintWalls(p: Painter): void {
  const { ctx, sector, channel } = p;
  const { cols, rows, tileSize: ts } = sector;
  const depth = depthIntoWall(p);
  const each = (visit: (col: number, row: number, x: number, y: number) => void): void => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (p.isWall(c, r)) visit(c, r, c * ts, r * ts);
  };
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
    fillTile(p, 'roof', [x, y, ts, ts]);
    if (channel === 'normal') return;
    ctx.fillStyle = INK;
    ctx.globalAlpha = Math.min(0.94, 0.12 + depth[r * cols + c] * 0.3);
    ctx.fillRect(x, y, ts, ts);
    ctx.globalAlpha = 1;
  });
  each((c, r, x, y) => {
    if (r + 1 >= rows || p.isWall(c, r + 1)) return;
    fillTile(p, 'brick', [x, y, ts, ts]);
    if (channel === 'normal') {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = FACE_SOUTH;
      ctx.fillRect(x, y, ts, ts);
      ctx.globalAlpha = 1;
      ctx.fillStyle = FLAT;
      ctx.fillRect(x, y - 6, ts, 12);
      return;
    }
    fillTile(p, 'concrete', [x, y + ts - 15, ts, 15]);
    const g = ctx.createLinearGradient(0, y, 0, y + ts);
    g.addColorStop(0, `${INK}70`);
    g.addColorStop(0.25, `${INK}10`);
    g.addColorStop(0.7, `${INK}30`);
    g.addColorStop(1, `${INK}a8`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, ts, ts);
    // Coping stones along the top.
    fillTile(p, 'concrete', [x, y - 7, ts, 12]);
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
      fillTile(p, 'concrete', [ex, y - 7, 7, ts + 7]);
      ctx.fillStyle = INK;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(dc < 0 ? ex + 6 : ex, y, 1.5, ts);
      ctx.globalAlpha = 1;
    }
  });
  if (channel === 'normal') return;
  // Sandbags along the parapets that look at the yard from the sides and from below.
  each((c, r, x, y) => {
    const face = r + 1 < rows && !p.isWall(c, r + 1);
    if (r > 0 && !p.isWall(c, r - 1)) {
      for (let i = 0; i < 2; i++) bag(ctx, x + 32 + i * 32, y + 20, 30, 13, c * 37 + r * 11 + i);
      for (let i = 0; i < 2; i++) bag(ctx, x + 16 + i * 32, y + 8, 31, 14, c * 31 + r * 7 + i);
    }
    if (face) return;
    for (const [dc, ex, bx] of [[-1, x + 8, x + 20], [1, x + ts - 8, x + ts - 20]] as const) {
      if (c + dc < 0 || c + dc >= cols || p.isWall(c + dc, r)) continue;
      for (let i = 0; i < 2; i++) bag(ctx, bx, y + 30 + i * 32, 13, 30, c * 17 + r * 3 + i);
      for (let i = 0; i < 2; i++) bag(ctx, ex, y + 15 + i * 32, 14, 31, c * 13 + r * 5 + i);
    }
  });
}

/** Stencils on the faces. */
export function paintSigns(p: Painter): void {
  const { ctx, sector, yard } = p;
  const ts = sector.tileSize;
  ctx.textAlign = 'center';
  for (const d of yard.wallDecor) {
    if (d.kind !== 'sign' || !d.text) continue;
    const x = (d.col + 0.5) * ts;
    const y = (d.row + 1) * ts - ts * 0.4;
    ctx.font = `bold ${d.text.length > 6 ? 12 : 20}px monospace`;
    ctx.fillStyle = PROP_HEX.paper;
    ctx.globalAlpha = 0.72;
    ctx.fillText(d.text, x, y);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x - 28, y + 5, 56, 2);
  }
  ctx.globalAlpha = 1;
}
