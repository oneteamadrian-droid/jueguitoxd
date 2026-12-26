import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { FLOOR_DECOR_ALPHA } from '../../data/combatReadability';
import { hashDeterministic } from './arenaPropsLayer';
import { drawRitualSigil } from './sigilArt';

const SHADE_EDGE = 'rgba(6, 8, 14, 0.55)';
const TOP_SPEC = 'rgba(226, 232, 240, 0.16)';

/**
 * Draws recessed floor ventilation grates with deep abyssal glow and narrative event landmarks.
 * Rendered underneath actors and solid props so entities walk cleanly across floor grates.
 */
export function drawArenaFloorProps(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  pulseClock: number,
): void {
  const room = world.room;
  const wall = ARENA_CONFIG.wallThickness;
  const grateW = 74;
  const grateH = 44;
  const pulse = 0.6 + 0.4 * Math.sin(pulseClock * 2.6);

  // 2-3 deterministic recessed floor ventilation grates with abyssal under-glow
  const candidates = [
    { x: room.width * 0.26, y: room.height * 0.5 },
    { x: room.width * 0.74, y: room.height * 0.5 },
    { x: room.width * 0.5, y: room.height * 0.25 },
  ];

  for (let i = 0; i < candidates.length; i++) {
    const h = hashDeterministic(room.roomNumber, room.biomeIndex, i * 31);
    if (i === 2 && h % 2 === 0) continue;
    const gx = Math.round(candidates[i].x - grateW * 0.5);
    const gy = Math.round(candidates[i].y - grateH * 0.5);

    // Avoid overlapping solid obstacles or non-square wallBlock cutouts
    let blocked = gx < wall + 20 || gy < wall + 20;
    for (let o = 0; o < room.obstacles.length && !blocked; o++) {
      const ob = room.obstacles[o];
      if (gx < ob.x + ob.w + 8 && gx + grateW > ob.x - 8 && gy < ob.y + ob.h + 8 && gy + grateH > ob.y - 8) {
        blocked = true;
      }
    }
    for (let wbIdx = 0; wbIdx < room.wallBlocks.length && !blocked; wbIdx++) {
      const wb = room.wallBlocks[wbIdx];
      if (gx < wb.x + wb.w + 12 && gx + grateW > wb.x - 12 && gy < wb.y + wb.h + 12 && gy + grateH > wb.y - 12) {
        blocked = true;
      }
    }
    if (blocked) continue;

    ctx.save();
    ctx.globalAlpha = FLOOR_DECOR_ALPHA;
    // Recessed abyss pit
    ctx.fillStyle = '#040407';
    ctx.fillRect(gx, gy, grateW, grateH);
    // Faint abyssal under-glow from deep shaft below
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = (0.12 + pulse * 0.08) * FLOOR_DECOR_ALPHA;
    ctx.fillRect(gx + 5, gy + 5, grateW - 10, grateH - 10);
    ctx.globalAlpha = FLOOR_DECOR_ALPHA;
    // Heavy cast-iron grate bars
    ctx.fillStyle = '#1f232c';
    for (let bx = gx + 9; bx < gx + grateW - 6; bx += 11) {
      ctx.fillRect(bx, gy + 3, 4.5, grateH - 6);
    }
    ctx.fillRect(gx + 3, gy + grateH * 0.5 - 2, grateW - 6, 4);
    // Beveled outer steel lip & rivets (zero flat cartoon INK outline)
    ctx.fillStyle = '#090d14';
    ctx.fillRect(gx - 2, gy - 2, grateW + 4, 2);
    ctx.fillRect(gx - 2, gy + grateH, grateW + 4, 2);
    ctx.strokeStyle = room.biomeId === 'tech' ? 'rgba(176, 206, 236, 0.18)' : 'rgba(229, 223, 210, 0.14)';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(gx - 1, gy - 1, grateW + 2, grateH + 2);
    ctx.strokeStyle = SHADE_EDGE;
    ctx.lineWidth = 1.0;
    ctx.strokeRect(gx, gy, grateW, grateH);
    ctx.restore();
  }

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
