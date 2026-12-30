/**
 * ORDEN 9 on the floor of the Antesala: a worn plate, its engraved label and a faint lamp glow.
 * Painted from the LDtk node, so the three renderers and co-op guests see it at the same point.
 * `GpuPen` runs the same calls: keep to fills, strokes, gradients and text.
 */
import type { InteractableNodeEntityIR } from '../../core/worldRegion/worldRegionTypes';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, FIGURE_HEX } from '../../data/visualPalette';

export const ORDER_9_PLATE_LABEL = 'ORDEN 9';
const PLATE_W = 112;
const PLATE_H = 46;

type PlaquePoint = Pick<InteractableNodeEntityIR, 'x' | 'y'>;

export function drawOrder9Plaque(ctx: CanvasRenderingContext2D, node: PlaquePoint, near: boolean, pulseClock: number): void {
  const { x, y } = node;
  const left = x - PLATE_W * 0.5;
  const top = y - PLATE_H * 0.5;
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 8, x, y, 96);
  glow.addColorStop(0, ACT1_LAMP_AMBER_HEX);
  glow.addColorStop(1, `${ACT1_LAMP_AMBER_HEX}00`);
  ctx.globalAlpha = (near ? 0.3 : 0.2) + 0.03 * Math.sin(pulseClock * 1.8);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 96, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.fillStyle = FIGURE_HEX.noiseSteelDark;
  ctx.fillRect(left, top, PLATE_W, PLATE_H);
  ctx.strokeStyle = FIGURE_HEX.noiseSteelPale;
  ctx.lineWidth = 2;
  ctx.strokeRect(left + 3, top + 3, PLATE_W - 6, PLATE_H - 6);

  // Engraving: the shadow of the cut first, then its lit edge.
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = FIGURE_HEX.ink;
  ctx.fillText(ORDER_9_PLATE_LABEL, x, y + 5);
  ctx.fillStyle = ACT1_LAMP_HOT_HEX;
  ctx.fillText(ORDER_9_PLATE_LABEL, x, y + 6.5);
  if (near) {
    ctx.font = 'bold 11px monospace';
    ctx.fillText('[E] Leer', x, top - 10);
  }
  ctx.restore();
}

/** Hybrid emissive buffer: only the engraving gives light. */
export function drawOrder9PlaqueEmissive(ctx: CanvasRenderingContext2D, node: PlaquePoint): void {
  ctx.fillStyle = ACT1_LAMP_AMBER_HEX;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(node.x - 40, node.y - 8, 80, 15);
}
