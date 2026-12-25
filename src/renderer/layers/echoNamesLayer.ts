/**
 * Minimal Echo Names UI shared by both backends (`hybrid` and `?renderer=canvas`): the plate on the ground, the name
 * above a named Resonante, and the ring of a wavering echo (thin arc = time left, thick arc = recognition progress).
 * Pure presentation: reads replicated state only, so host and guests draw the same thing.
 */
import type { World } from '../../core/World';
import { ECHO_NAME_RULES, ECHO_NAMES } from '../../data/echoNames';
import { getPalette, type VisualRolePalette } from '../../data/visualPalette';
import { isEchoWavering } from '../../systems/echoWavering';
import { INK, lerp } from './drawUtils';

const ARC_START = -Math.PI * 0.5;

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string): void {
  ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawArc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ratio: number, width: number, color: string): void {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, ARC_START, ARC_START + Math.PI * 2 * Math.max(0, Math.min(1, ratio)));
  ctx.stroke();
}

function drawPlate(ctx: CanvasRenderingContext2D, world: World, palette: VisualRolePalette): void {
  const plate = world.runtime.echoNames?.plate;
  if (!plate) return;
  const { x, y } = plate;
  ctx.save();
  ctx.fillStyle = palette.pickup;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillRect(x - 11, y - 6, 22, 12);
  ctx.strokeRect(x - 11, y - 6, 22, 12);
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 2);
  ctx.lineTo(x + 7, y - 2);
  ctx.moveTo(x - 6, y + 2);
  ctx.lineTo(x + 3, y + 2);
  ctx.stroke();
  ctx.restore();
}

export function drawEchoNamesLayer(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  const palette = getPalette(world.room.biomeId);
  drawPlate(ctx, world, palette);
  for (const e of world.enemies) {
    const st = e.echoName;
    if (!st || e.dying) continue;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    ctx.save();
    // Fallen Echoes already show their nameplate; a luring Portavoz keeps its disguise.
    const luring = (e.verbState?.phasedTimer ?? 0) > 0;
    if (!e.fallenEchoAllyId && !luring) drawLabel(ctx, ECHO_NAMES[st.nameId].name, x, y - e.radius - 40, palette.ui);
    if (isEchoWavering(e)) {
      const r = e.radius + 16;
      drawArc(ctx, x, y, r, 1, 5, INK);
      drawArc(ctx, x, y, r, st.waverRemaining / ECHO_NAME_RULES.waverSec, 1.6, palette.ui);
      if (st.recognizeSec > 0) drawArc(ctx, x, y, r, st.recognizeSec / ECHO_NAME_RULES.recognizeSec, 4, palette.pickup);
    }
    ctx.restore();
  }
}
