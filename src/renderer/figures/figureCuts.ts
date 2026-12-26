/**
 * Damage of a recording, done on the pixels already painted: bands that jump, a slice that is missing, a body that
 * dissolves. The Noise stutters with it; a Name always carries its cut.
 */
let copy: CanvasRenderingContext2D | null = null;

interface Band {
  /** World px from the feet, up is negative. */
  readonly top: number;
  readonly bottom: number;
  readonly shift: number;
}

function takeCopy(ctx: CanvasRenderingContext2D): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  copy ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!copy) return null;
  copy.canvas.width = ctx.canvas.width;
  copy.canvas.height = ctx.canvas.height;
  copy.drawImage(ctx.canvas, 0, 0);
  return copy.canvas;
}

/** Runs `paint` in device px with the vertical scale and offset of the current transform. */
function onPixels(ctx: CanvasRenderingContext2D, paint: (source: HTMLCanvasElement, scale: number, footY: number) => void): void {
  const source = takeCopy(ctx);
  if (!source) return;
  const t = ctx.getTransform();
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paint(source, Math.hypot(t.c, t.d), t.f);
  ctx.restore();
}

/** Moves horizontal bands sideways, like a tape that slips. */
export function slipBands(ctx: CanvasRenderingContext2D, bands: readonly Band[]): void {
  onPixels(ctx, (source, scale, footY) => {
    for (const b of bands) {
      const y = Math.round(footY + b.top * scale);
      const h = Math.max(1, Math.round((b.bottom - b.top) * scale));
      ctx.clearRect(0, y, source.width, h);
      ctx.drawImage(source, 0, y, source.width, h, Math.round(b.shift * scale), y, source.width, h);
    }
  });
}

/** The cut of a Name: one band out of place between two empty lines that give off light. */
export function cutSlice(ctx: CanvasRenderingContext2D, top: number, bottom: number, shift: number, glow: string, gap = 1.1): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = glow;
  ctx.fillRect(-90, top - gap - 0.4, 180, gap + 0.8);
  ctx.fillRect(-90, bottom - 0.4, 180, gap + 0.8);
  ctx.restore();
  slipBands(ctx, [{ top, bottom, shift }]);
  ctx.clearRect(-90, top - gap, 180, gap);
  ctx.clearRect(-90, bottom, 180, gap);
}

/** Takes the body apart from the feet up in ever thinner bands. `t` 0 is whole, 1 is almost gone. */
export function dissolveUp(ctx: CanvasRenderingContext2D, t: number, height: number): void {
  const step = 4;
  for (let i = 0; i * step < height; i++) {
    const level = (i * step) / height;
    const gone = Math.max(0, Math.min(1, (t * 1.7 - level) / 0.7));
    if (gone > 0) ctx.clearRect(-90, -(i + 1) * step, 180, step * gone);
  }
}
