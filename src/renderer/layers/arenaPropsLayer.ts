import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';
import type { World } from '../../core/World';
import { INK } from './drawUtils';
import { getComicHatchPattern, getConcreteGrainPattern } from './surfaceCache';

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

function drawBrokenGothicPillar(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  palette: BiomePalette,
  concretePattern: CanvasPattern | null,
  hatchPattern: CanvasPattern | null,
  seedHash: number,
): void {
  const frontH = Math.min(20, Math.max(12, Math.round(rect.h * 0.28)));
  const capH = Math.max(10, rect.h - frontH);

  // Cast diagonal shadow + base ambient occlusion
  ctx.fillStyle = 'rgba(6, 6, 9, 0.72)';
  ctx.fillRect(rect.x + 8, rect.y + 10, rect.w + 2, rect.h + 2);
  ctx.fillStyle = 'rgba(6, 6, 9, 0.45)';
  ctx.fillRect(rect.x - 4, rect.y + rect.h - 3, rect.w + 8, 8);

  // Stepped stone plinth & shadowed front shaft face
  ctx.fillStyle = palette.pillarFill;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = 'rgba(6, 6, 9, 0.44)';
  ctx.fillRect(rect.x, rect.y + capH, rect.w, frontH);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x, rect.y + capH, rect.w, frontH);
    ctx.restore();
  }

  // Fluted vertical column ribs on front face
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  const flutes = Math.max(2, Math.floor(rect.w / 18));
  for (let f = 1; f < flutes; f++) {
    const fx = rect.x + (rect.w / flutes) * f;
    ctx.beginPath();
    ctx.moveTo(fx, rect.y + capH + 1);
    ctx.lineTo(fx, rect.y + rect.h - 2);
    ctx.stroke();
  }

  // Fractured top capital plane + concrete grain
  ctx.fillStyle = palette.wallTop;
  ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, capH - 2);
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, capH - 2);
  }
  // Broken corner chip + lit bevel highlight
  ctx.strokeStyle = 'rgba(229, 223, 210, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rect.x + 4, rect.y + 3);
  ctx.lineTo(rect.x + rect.w - 6, rect.y + 3);
  ctx.stroke();

  // Horizontal capital seam + heavy comic ink border
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + capH);
  ctx.lineTo(rect.x + rect.w, rect.y + capH);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

  // Deterministic scattered stone rubble chunks around the base
  ctx.fillStyle = palette.pillarFill;
  ctx.lineWidth = 1.8;
  for (let c = 0; c < 3; c++) {
    const rx = rect.x + ((seedHash + c * 29) % Math.max(12, Math.floor(rect.w))) - 4;
    const ry = rect.y + rect.h + 2 + ((seedHash + c * 11) % 6);
    const rw = 6 + ((seedHash + c * 7) % 6);
    ctx.fillRect(rx, ry, rw, 4.5);
    ctx.strokeRect(rx, ry, rw, 4.5);
  }
}

function drawReinforcedCrate(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  hatchPattern: CanvasPattern | null,
): void {
  const frontH = Math.min(18, Math.max(10, Math.round(rect.h * 0.26)));
  const capH = Math.max(10, rect.h - frontH);

  // Cast shadow
  ctx.fillStyle = 'rgba(6, 6, 9, 0.72)';
  ctx.fillRect(rect.x + 7, rect.y + 9, rect.w, rect.h);

  // Main industrial crate body
  ctx.fillStyle = '#252220';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = '#332e2a';
  ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, capH - 2);
  ctx.fillStyle = 'rgba(6, 6, 9, 0.45)';
  ctx.fillRect(rect.x, rect.y + capH, rect.w, frontH);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x, rect.y + capH, rect.w, frontH);
    ctx.restore();
  }

  // Heavy iron cinch straps & diagonal brace across top cap
  ctx.fillStyle = '#474d5c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  const strap1 = rect.x + rect.w * 0.2;
  const strap2 = rect.x + rect.w * 0.8 - 8;
  ctx.fillRect(strap1, rect.y, 8, rect.h);
  ctx.strokeRect(strap1, rect.y, 8, rect.h);
  ctx.fillRect(strap2, rect.y, 8, rect.h);
  ctx.strokeRect(strap2, rect.y, 8, rect.h);

  // Recessed stencil accent bar & corner rivets
  ctx.fillStyle = theme.secondaryAccent;
  ctx.fillRect(rect.x + rect.w * 0.38, rect.y + capH * 0.45, rect.w * 0.24, 4);
  ctx.fillStyle = palette.pillarHighlight;
  ctx.fillRect(rect.x + 4, rect.y + 4, 4, 4);
  ctx.fillRect(rect.x + rect.w - 8, rect.y + 4, 4, 4);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + capH);
  ctx.lineTo(rect.x + rect.w, rect.y + capH);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
}

function drawChainedRuneMonolith(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  palette: BiomePalette,
  hatchPattern: CanvasPattern | null,
  pulseClock: number,
): void {
  const frontH = Math.min(22, Math.max(12, Math.round(rect.h * 0.3)));
  const capH = Math.max(10, rect.h - frontH);
  const glow = 0.55 + 0.45 * Math.sin(pulseClock * 3.1 + rect.x * 0.02);

  // Cast shadow
  ctx.fillStyle = 'rgba(6, 6, 9, 0.78)';
  ctx.fillRect(rect.x + 8, rect.y + 10, rect.w, rect.h);

  // Dark obsidian monolith body
  ctx.fillStyle = '#151720';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = '#202432';
  ctx.fillRect(rect.x + 3, rect.y + 3, rect.w - 6, capH - 3);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x, rect.y + capH, rect.w, frontH);
    ctx.restore();
  }

  // Iron chain bands cinched diagonally across the monolith
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + capH * 0.45);
  ctx.lineTo(rect.x + rect.w, rect.y + capH * 0.75);
  ctx.stroke();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Glowing carved rune glyph on cap & front face
  ctx.save();
  ctx.globalAlpha = 0.48 + glow * 0.44;
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + capH * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx - 6, cy);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + capH);
  ctx.lineTo(rect.x + rect.w, rect.y + capH);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
}

function drawCornerBrazierOrBeacon(
  ctx: CanvasRenderingContext2D,
  anchor: CornerLightAnchor,
  palette: BiomePalette,
  pulseClock: number,
): void {
  const flicker = Math.sin(pulseClock * 11 + anchor.x * 0.05) * 2.2;
  ctx.save();
  ctx.translate(anchor.x, anchor.y);

  // Ground shadow
  ctx.fillStyle = 'rgba(6, 6, 9, 0.65)';
  ctx.beginPath();
  ctx.ellipse(3, 7, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Heavy wrought-iron tripod bowl
  ctx.fillStyle = '#1f232c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (anchor.kind === 'brazier') {
    // Flickering comic flame core
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(-6, 1);
    ctx.lineTo(0, -11 + flicker * 0.5);
    ctx.lineTo(6, 1);
    ctx.lineTo(0, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-2.4, -3.5, 4.8, 5);
  } else {
    // Gothic cold beacon crystal spire
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.moveTo(0, -10 - flicker * 0.35);
    ctx.lineTo(5.5, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f1e6';
    ctx.fillRect(-1.8, -4, 3.6, 4.5);
  }
  ctx.restore();
}

/**
 * Replaces flat generic obstacles with deterministic grimdark architectural props
 * (broken gothic pillars, iron-strapped crates, chained rune monoliths) plus corner braziers/beacons.
 */
export function drawArenaProps(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const concretePattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.6);

  for (let i = 0; i < world.room.obstacles.length; i++) {
    const rect = world.room.obstacles[i];
    const seedHash = hashDeterministic(rect.x, rect.y, world.room.roomNumber * 19 + i);
    const variant = getObstaclePropVariant(rect, world.room.roomNumber);
    if (variant === 'pillar') {
      drawBrokenGothicPillar(ctx, rect, palette, concretePattern, hatchPattern, seedHash);
    } else if (variant === 'crate') {
      drawReinforcedCrate(ctx, rect, palette, theme, hatchPattern);
    } else {
      drawChainedRuneMonolith(ctx, rect, palette, hatchPattern, pulseClock);
    }
  }

  const anchors = getRoomCornerLightAnchors(world.room);
  for (let i = 0; i < anchors.length; i++) {
    drawCornerBrazierOrBeacon(ctx, anchors[i], palette, pulseClock);
  }
}
