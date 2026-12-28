/**
 * Wall lamp breaker panel for Act 1 `cambia` rooms. Draws the switch box, lever state,
 * dark-room amber pilot dot, and pull/relight progress ring with zero text or HUD markers.
 */
import type { World } from '../../core/World';
import { LAMP_RULES } from '../../data/roomLight';
import { ACT1_LAMP_AMBER_HEX, getPalette } from '../../data/visualPalette';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { INK } from './drawUtils';

export function drawLampPanel(ctx: CanvasRenderingContext2D, world: World, clock: number): void {
  const panel = world.room.lampPanel;
  if (!panel) return;

  const pal = getPalette(world.room.biomeId);
  const stroke = panel.pull > 0 ? pal.danger : pal.ui;
  const leverDown = panel.state === 'failing' || panel.state === 'off';

  ctx.save();
  drawAnchoredShadow(ctx, panel.x, panel.y + 15, 16, 6, 0, 0.65);

  ctx.fillStyle = INK;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.fillRect(panel.x - 14, panel.y - 16, 28, 32);
  ctx.strokeRect(panel.x - 14, panel.y - 16, 28, 32);

  ctx.beginPath();
  ctx.moveTo(panel.x, panel.y);
  ctx.lineTo(panel.x + 9, panel.y + (leverDown ? 12 : -10));
  ctx.stroke();

  if (panel.state === 'off') {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(clock * 3);
    ctx.fillStyle = ACT1_LAMP_AMBER_HEX;
    ctx.beginPath();
    ctx.arc(panel.x - 8, panel.y - 10, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const pullProgress = panel.pull > 0 ? Math.min(1, panel.pull / LAMP_RULES.pullSec) : 0;
  const holdProgress = panel.hold > 0 ? Math.min(1, panel.hold / LAMP_RULES.relightSec) : 0;
  const progress = pullProgress > 0 ? pullProgress : holdProgress;
  if (progress > 0) {
    ctx.strokeStyle = pullProgress > 0 ? pal.danger : pal.ui;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(panel.x, panel.y, 38, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
