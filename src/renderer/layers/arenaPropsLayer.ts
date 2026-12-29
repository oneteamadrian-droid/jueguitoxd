import { ARENA_CONFIG } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';

export type ObstaclePropVariant = 'pillar' | 'crate' | 'monolith';

export interface CornerLightAnchor {
  x: number;
  y: number;
  kind: 'brazier' | 'beacon';
}

/** Pure deterministic integer hash (never mutates SeededRng or calls Math.random). */
export function hashDeterministic(a: number, b: number, c: number): number {
  let h = (Math.imul(Math.floor(a) | 0, 374761393) + Math.imul(Math.floor(b) | 0, 668265263) + Math.imul(Math.floor(c) | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0);
}

/** Deterministically maps each obstacle rect to a rich architectural prop variant. */
export function getObstaclePropVariant(rect: ObstacleRect, roomNumber: number): ObstaclePropVariant {
  const aspect = rect.w / Math.max(1, rect.h);
  const h = hashDeterministic(rect.x, rect.y, roomNumber * 17 + rect.w) % 10;
  if (aspect > 1.35 || aspect < 0.72) {
    return h < 6 ? 'crate' : 'monolith';
  }
  if (h < 4) return 'pillar';
  if (h < 7) return 'crate';
  return 'monolith';
}

function pointBlockedByRects(x: number, y: number, rects: readonly ObstacleRect[], pad: number): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic corner brazier / beacon light positions inside each room,
 * automatically shifted clear of non-square wallBlock cutouts & obstacles (zero RNG calls).
 */
export function getRoomCornerLightAnchors(room: RoomLayout): CornerLightAnchor[] {
  const wall = ARENA_CONFIG.wallThickness;
  const inset = wall + 46;
  const kind: 'brazier' | 'beacon' =
    room.biomeId === 'ice' || room.biomeId === 'void' || room.biomeId === 'tech' ? 'beacon' : 'brazier';
  const raw = [
    { x: inset, y: inset },
    { x: room.width - inset, y: inset },
    { x: inset, y: room.height - inset },
    { x: room.width - inset, y: room.height - inset },
  ];

  const cx = room.width * 0.5;
  const cy = room.height * 0.5;
  const out: CornerLightAnchor[] = [];
  for (let i = 0; i < raw.length; i++) {
    let x = raw[i].x;
    let y = raw[i].y;
    const dirX = x < cx ? 1 : -1;
    const dirY = y < cy ? 1 : -1;

    // Iteratively step inward toward room interior if a stepped L/T/cross/octagon cutout blocks the corner
    for (let step = 0; step < 6; step++) {
      let moved = false;
      for (let w = 0; w < room.wallBlocks.length; w++) {
        const wb = room.wallBlocks[w];
        if (x >= wb.x - 20 && x <= wb.x + wb.w + 20 && y >= wb.y - 20 && y <= wb.y + wb.h + 20) {
          const shiftX = dirX > 0 ? wb.x + wb.w + 28 : wb.x - 28;
          const shiftY = dirY > 0 ? wb.y + wb.h + 28 : wb.y - 28;
          if (Math.abs(shiftX - x) <= Math.abs(shiftY - y)) {
            x = shiftX;
          } else {
            y = shiftY;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }

    // If still overlapping an interior obstacle (e.g. Gallery colonnade), nudge gently toward room center
    if (pointBlockedByRects(x, y, room.obstacles, 18)) {
      x += dirX * 52;
      y += dirY * 36;
    }

    x = Math.max(wall + 24, Math.min(room.width - wall - 24, x));
    y = Math.max(wall + 24, Math.min(room.height - wall - 24, y));
    out.push({ x, y, kind });
  }
  return out;
}
