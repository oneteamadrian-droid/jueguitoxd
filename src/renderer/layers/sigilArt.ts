/**
 * Allocation-free geometric sigilism and Y2K/Gothic architectural vector primitives
 * for Canvas 2D. Used strictly for functional signifiers (stations, portals, telegraphs,
 * shockwaves, and tactical reticle) — never decorative clutter.
 */

function strokeRegularPoly(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  angleOffset: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = angleOffset + (i * Math.PI * 2) / sides;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
}

/**
 * Draws a crisp functional geometric ritual sigil:
 * concentric hairline rings, inscribed rotating polygons, compass radial ticks,
 * and sharp directional vectors without per-frame heap allocations.
 */
export function drawRitualSigil(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  color: string,
  complexity = 2,
): void {
  if (radius <= 2) return;
  const level = Math.max(1, Math.min(3, Math.round(complexity)));

  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;

  // Outer perimeter ring + hairline inner track
  ctx.lineWidth = level >= 3 ? 1.8 : 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Compass radial ticks around perimeter
  const tickCount = level === 1 ? 8 : level === 2 ? 12 : 16;
  ctx.beginPath();
  for (let i = 0; i < tickCount; i++) {
    const a = rotation * 0.5 + (i * Math.PI * 2) / tickCount;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const major = i % 4 === 0;
    const r0 = radius * (major ? 0.76 : 0.85);
    const r1 = radius * (major ? 1.07 : 1.0);
    ctx.moveTo(c * r0, s * r0);
    ctx.lineTo(c * r1, s * r1);
  }
  ctx.stroke();

  // Inscribed geometric star / polygon layers
  ctx.lineWidth = 1.25;
  if (level === 1) {
    strokeRegularPoly(ctx, 4, radius * 0.84, rotation + Math.PI * 0.25);
  } else if (level === 2) {
    strokeRegularPoly(ctx, 3, radius * 0.84, rotation);
    strokeRegularPoly(ctx, 3, radius * 0.84, rotation + Math.PI);
  } else {
    strokeRegularPoly(ctx, 4, radius * 0.84, rotation);
    strokeRegularPoly(ctx, 4, radius * 0.84, rotation + Math.PI * 0.25);
    ctx.lineWidth = 1;
    strokeRegularPoly(ctx, 3, radius * 0.56, -rotation * 1.4);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine cardinal vector needles
  const innerGap = radius * (level >= 3 ? 0.22 : 0.34);
  const needleEnd = radius * 0.82;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = rotation + k * Math.PI * 0.5;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(c * innerGap, s * innerGap);
    ctx.lineTo(c * needleEnd, s * needleEnd);
  }
  ctx.stroke();

  ctx.restore();
}

/**
 * Etches a subtle pointed gothic lancet arch with vault ribs and diamond keystone
 * into the arena concrete floor.
 */
export function drawGothicArchFloorMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  const hw = w * 0.5;
  const topY = y - h * 0.5;
  const botY = y + h * 0.5;
  const shoulderY = topY + h * 0.36;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;

  // Outer pointed gothic arch profile
  ctx.beginPath();
  ctx.moveTo(x - hw, botY);
  ctx.lineTo(x - hw, shoulderY);
  ctx.quadraticCurveTo(x - hw * 0.9, topY + h * 0.12, x, topY);
  ctx.quadraticCurveTo(x + hw * 0.9, topY + h * 0.12, x + hw, shoulderY);
  ctx.lineTo(x + hw, botY);
  ctx.closePath();
  ctx.stroke();

  // Inner concentric pointed rib
  const inset = Math.min(w, h) * 0.11;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(x - hw + inset, botY - inset * 0.6);
  ctx.lineTo(x - hw + inset, shoulderY + inset * 0.3);
  ctx.quadraticCurveTo(x - (hw - inset) * 0.88, topY + inset + h * 0.1, x, topY + inset * 1.1);
  ctx.quadraticCurveTo(x + (hw - inset) * 0.88, topY + inset + h * 0.1, x + hw - inset, shoulderY + inset * 0.3);
  ctx.lineTo(x + hw - inset, botY - inset * 0.6);
  ctx.stroke();

  // Intersecting diagonal vault ribs + central vertical spine + keystone diamond
  ctx.beginPath();
  ctx.moveTo(x, topY + inset * 1.1);
  ctx.lineTo(x, botY);
  ctx.moveTo(x - hw, shoulderY);
  ctx.lineTo(x + hw, botY);
  ctx.moveTo(x + hw, shoulderY);
  ctx.lineTo(x - hw, botY);
  ctx.stroke();

  const ky = topY + h * 0.25;
  const kr = Math.max(4, Math.min(w, h) * 0.055);
  ctx.beginPath();
  ctx.moveTo(x, ky - kr);
  ctx.lineTo(x + kr * 0.75, ky);
  ctx.lineTo(x, ky + kr);
  ctx.lineTo(x - kr * 0.75, ky);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws razor-sharp Y2K angular corner brackets [ ] around a target or cursor.
 */
export function drawCrosshairBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  lineWidth = 1.8,
): void {
  const arm = Math.max(4, size * 0.36);

  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';

  ctx.beginPath();
  // Top-left
  ctx.moveTo(-size, -size + arm);
  ctx.lineTo(-size, -size);
  ctx.lineTo(-size + arm, -size);
  // Top-right
  ctx.moveTo(size - arm, -size);
  ctx.lineTo(size, -size);
  ctx.lineTo(size, -size + arm);
  // Bottom-right
  ctx.moveTo(size, size - arm);
  ctx.lineTo(size, size);
  ctx.lineTo(size - arm, size);
  // Bottom-left
  ctx.moveTo(-size + arm, size);
  ctx.lineTo(-size, size);
  ctx.lineTo(-size, size - arm);
  ctx.stroke();

  ctx.restore();
}
