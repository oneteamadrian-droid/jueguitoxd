/** Outlines of the ground: broken by hand, smooth like water, or following the cells of the map. */
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { hashUnitFloat } from '../depth/depth25DMetrics';

/** Straight sides broken every few px, as if the ground had been laid by hand. */
export function traceRough(ctx: CanvasRenderingContext2D, outline: readonly number[], rough: number, seed: number): void {
  const n = outline.length / 2;
  ctx.beginPath();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const ax = outline[i * 2];
    const ay = outline[i * 2 + 1];
    const bx = outline[((i + 1) % n) * 2];
    const by = outline[((i + 1) % n) * 2 + 1];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 15));
    for (let s = 0; s < steps; s++) {
      const x = ax + ((bx - ax) * s) / steps + (hashUnitFloat(seed, k) - 0.5) * rough;
      const y = ay + ((by - ay) * s) / steps + (hashUnitFloat(seed + 1, k) - 0.5) * rough;
      if (k++ === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

/** Uneven shore around a group of cells: one round lump on each cell and one on each joint. */
export function traceCells(ctx: CanvasRenderingContext2D, sector: Pick<WorldSectorIR, 'cols' | 'tileSize'>, cells: ReadonlySet<number>, seed: number, spread = 0): void {
  const { cols, tileSize: ts } = sector;
  ctx.beginPath();
  for (const i of cells) {
    const x = ((i % cols) + 0.5) * ts;
    const y = (Math.floor(i / cols) + 0.5) * ts;
    const r = ts * (0.5 + hashUnitFloat(seed, i) * 0.16) + spread;
    ctx.moveTo(x + r * 1.1, y);
    ctx.ellipse(x, y, r * 1.1, r, 0, 0, Math.PI * 2);
    const right = cells.has(i + 1) && (i + 1) % cols !== 0;
    const below = cells.has(i + cols);
    if (right) ctx.rect(x, y - ts * 0.46 - spread, ts, ts * 0.92 + spread * 2);
    if (below) ctx.rect(x - ts * 0.46 - spread, y, ts * 0.92 + spread * 2, ts);
    if (right && below && cells.has(i + cols + 1)) ctx.rect(x, y, ts, ts);
  }
}

export function softSpot(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, rx: number, ry: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, color);
  g.addColorStop(1, `${color}00`);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}
