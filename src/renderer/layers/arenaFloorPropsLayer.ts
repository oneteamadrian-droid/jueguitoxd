import type { World } from '../../core/World';
import { drawRitualSigil } from './sigilArt';

const SHADE_EDGE = 'rgba(6, 8, 14, 0.55)';
const TOP_SPEC = 'rgba(226, 232, 240, 0.16)';

/**
 * Draws the narrative event landmarks under actors and solid props.
 */
export function drawArenaFloorProps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): void {
  const { room } = world;
  // Narrative Event Landmark (Altar de Sangre, Mercader Maldito, Prisionero Encadenado, Forja Olvidada)
  const lm = room.narrativeLandmark;
  if (lm) {
    drawNarrativeLandmark(ctx, lm.x, lm.y, lm.eventId, lm.used, pulseClock);
  }
}

function drawNarrativeLandmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  eventId: string,
  used: boolean,
  clock: number,
): void {
  const accent =
    eventId === 'blood_altar'
      ? '#d92638'
      : eventId === 'cursed_merchant'
        ? '#c9973e'
        : eventId === 'chained_prisoner'
          ? '#a855f7'
          : '#ea580c';
  const pulse = 0.65 + 0.35 * Math.sin(clock * 4.2);

  ctx.save();
  ctx.translate(x, y);

  if (!used) {
    ctx.save();
    ctx.globalAlpha = 0.34 + pulse * 0.22;
    drawRitualSigil(ctx, 0, 2, 40, clock * 0.7, accent, 1);
    ctx.restore();
  }

  // Stepped gothic stone dais with soft base contact shadow & tonal bevels
  ctx.fillStyle = 'rgba(5, 6, 10, 0.56)';
  ctx.fillRect(-26 + 4, -18 + 6, 54, 38);
  ctx.fillStyle = '#20232d';
  ctx.fillRect(-26, -18, 52, 36);
  ctx.fillStyle = '#2d3140';
  ctx.fillRect(-22, -14, 44, 20);
  ctx.fillStyle = TOP_SPEC;
  ctx.fillRect(-25, -17, 50, 1.5);
  ctx.strokeStyle = SHADE_EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(-26, -18, 52, 36);

  // Event-specific centerpiece sculpture
  if (eventId === 'blood_altar') {
    ctx.fillStyle = used ? '#3f282a' : '#d92638';
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.lineTo(12, -10);
    ctx.lineTo(7, 4);
    ctx.lineTo(-7, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (eventId === 'cursed_merchant') {
    ctx.fillStyle = '#18141c';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(14, 2);
    ctx.lineTo(-14, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = used ? '#52525b' : '#c9973e';
    ctx.fillRect(-4, -14, 8, 4);
  } else if (eventId === 'chained_prisoner') {
    ctx.fillStyle = '#1d212b';
    ctx.fillRect(-6, -24, 12, 30);
    ctx.strokeRect(-6, -24, 12, 30);
    ctx.strokeStyle = used ? '#52525b' : '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.lineTo(16, 4);
    ctx.moveTo(16, -12);
    ctx.lineTo(-16, 4);
    ctx.stroke();
  } else {
    // Forgotten forge anvil
    ctx.fillStyle = '#474c59';
    ctx.beginPath();
    ctx.moveTo(-16, -10);
    ctx.lineTo(18, -10);
    ctx.lineTo(10, 4);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!used) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(-8, -8, 16, 4);
    }
  }
  ctx.restore();
}
