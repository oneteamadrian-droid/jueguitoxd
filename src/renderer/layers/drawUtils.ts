export const INK = '#060609';

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Draws a hard-edged two-tier comic ink contact shadow without canvas blur,
 * anchoring actors, pickups, hazards, and stations cleanly to brutalist concrete at 60 FPS.
 */
export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.68,
): void {
  if (rx <= 0.5 || ry <= 0.5) return;
  ctx.save();
  ctx.fillStyle = `rgba(6, 6, 9, ${(alpha * 0.55).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 1.5, rx * 1.12, ry * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(6, 6, 9, ${Math.min(0.92, alpha).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx * 0.88, ry * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
