import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { drawArchitectAbyssGrate } from './architectAbyssFloor';
import { drawArchitectShrinePedestal } from './architectPropsPrimitives';
import { hashDeterministic } from './arenaPropsLayer';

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

    drawArchitectAbyssGrate(ctx, gx, gy, grateW, grateH, room.biomeId, pulseClock, false);
  }

  // Narrative Event Landmark (Altar de Sangre, Mercader Maldito, Prisionero Encadenado, Forja Olvidada)
  const lm = room.narrativeLandmark;
  if (lm) {
    drawNarrativeLandmark(ctx, lm.x, lm.y, room.biomeId, lm.used, pulseClock);
  }
  void palette;
}

function drawNarrativeLandmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  biomeId: World['room']['biomeId'],
  used: boolean,
  clock: number,
): void {
  drawArchitectShrinePedestal(ctx, x, y, biomeId, clock, {
    active: !used,
    width: 52,
    height: 32,
    heightPx: 14,
  });
}
