/**
 * Floor prop for the Anudado's discarded door-shield in Act 1 duel rooms.
 * Draws the flat door without shadow, light or text.
 */
import type { DroppedShield } from '../../data/duelRoom';
import { FIGURE_HEX } from '../../data/visualPalette';
import { INK } from './drawUtils';

export function drawDroppedShield(ctx: CanvasRenderingContext2D, shield: DroppedShield): void {
  ctx.save();
  ctx.translate(shield.x, shield.y);
  ctx.scale(1, 0.55);
  ctx.rotate(shield.angle);

  ctx.fillStyle = FIGURE_HEX.noiseRustDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillRect(-22, -18, 44, 36);
  ctx.strokeRect(-22, -18, 44, 36);

  ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
  ctx.fillRect(-18, -14, 36, 28);

  ctx.fillStyle = FIGURE_HEX.noiseRust;
  ctx.fillRect(-22, -11, 44, 4);
  ctx.fillRect(-22, 7, 44, 4);

  ctx.fillStyle = FIGURE_HEX.noiseSteelDark;
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = FIGURE_HEX.noiseBone;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-5, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();

  ctx.restore();
}
