export const INK = '#05070c';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Draws a grounded two-tier dark elliptical contact shadow without expensive canvas blur,
 * anchoring actors, pickups, hazards, and stations firmly to the arena floor at 60 FPS.
 */
export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.56,
): void {
  if (rx <= 0.5 || ry <= 0.5) return;
  ctx.save();
  ctx.fillStyle = `rgba(3, 5, 10, ${(alpha * 0.55).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 1.12, ry * 1.16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(2, 4, 8, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.86, ry * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
