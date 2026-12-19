import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import {
  drawArchitectExitGate,
  getExtrudedArchitectureColors,
} from './architectExtrusionLayer';
import { isOccultRoomStyle } from './roomAtmosphere';
import { drawRitualSigil } from './sigilArt';
import { getComicHatchPattern, getConcreteGrainPattern } from './surfaceCache';

function traceChamfer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number,
): void {
  const cut = Math.min(c, w * 0.3, h * 0.3);
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

/**
 * Renders non-square room cutout wings (L-wing, T-hall, Cross, Gallery corners, Octagonal Boss)
 * as true exterior rampart extensions: floor shadows cast first, then seamless concrete parapets,
 * deep exterior void roofs on large cutouts, and vertical masonry lips facing the playable floor.
 */
function drawArchitecturalCutouts(
  ctx: CanvasRenderingContext2D,
  wallBlocks: readonly ObstacleRect[],
  roomW: number,
  roomH: number,
  w: number,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  concretePattern: CanvasPattern | null,
  hatchPattern: CanvasPattern | null,
): void {
  if (wallBlocks.length === 0) return;

  // Pass 1: Cast floor drop shadows onto playable floor BEFORE drawing solid walls (no overlap artifacts)
  ctx.save();
  ctx.beginPath();
  ctx.rect(w, w, roomW - w * 2, roomH - w * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(6, 6, 9, 0.5)';
  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    ctx.fillRect(b.x - 10, b.y - 6, b.w + 22, b.h + 24);
  }
  ctx.restore();

  // Pass 2: Seamless monolithic wall bodies flush into touching outer ramparts
  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    const touchesWest = b.x <= w + 2;
    const touchesEast = b.x + b.w >= roomW - w - 2;
    const touchesNorth = b.y <= w + 2;
    const touchesSouth = b.y + b.h >= roomH - w - 2;

    const ex = touchesWest ? 0 : b.x;
    const ey = touchesNorth ? 0 : b.y;
    const ew = (touchesEast ? roomW : b.x + b.w) - ex;
    const eh = (touchesSouth ? roomH : b.y + b.h) - ey;

    // Solid rampart base + parapet roof cap
    ctx.fillStyle = palette.wallFill;
    ctx.fillRect(ex, ey, ew, eh);
    ctx.fillStyle = palette.wallTop;
    ctx.fillRect(ex + 2, ey + 2, ew - 4, eh - 4);
    if (concretePattern) {
      ctx.fillStyle = concretePattern;
      ctx.fillRect(ex + 2, ey + 2, ew - 4, eh - 4);
    }

    // Vertical masonry cliff face on south-facing interior edge (matches north perimeter 3/4 depth)
    if (!touchesSouth) {
      const faceH = Math.min(18, Math.max(12, Math.round(w * 0.42)));
      const fy = b.y + b.h - faceH;
      ctx.fillStyle = 'rgba(6, 6, 9, 0.44)';
      ctx.fillRect(b.x, fy, b.w, faceH);
      if (hatchPattern) {
        ctx.save();
        ctx.globalAlpha = 0.62;
        ctx.fillStyle = hatchPattern;
        ctx.fillRect(b.x, fy, b.w, faceH);
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(229, 223, 210, 0.16)';
      ctx.fillRect(b.x, fy - 1.5, b.w, 1.5);
    }

    // Deep exterior void roof well inside large L/T/Cross cutouts so the silhouette reads instantly
    const rim = Math.max(24, w - 8);
    const vx = touchesWest ? 0 : b.x + rim;
    const vy = touchesNorth ? 0 : b.y + rim;
    const vr = touchesEast ? roomW : b.x + b.w - rim;
    const vb = touchesSouth ? roomH : b.y + b.h - rim;
    if (vr - vx >= 44 && vb - vy >= 44) {
      ctx.fillStyle = palette.voidFill;
      ctx.fillRect(vx, vy, vr - vx, vb - vy);
      if (hatchPattern) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = hatchPattern;
        ctx.fillRect(vx, vy, vr - vx, vb - vy);
        ctx.restore();
      }
      ctx.strokeStyle = getExtrudedArchitectureColors(palette.id).rimStrokeHex;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vx, vy, vr - vx, vb - vy);
    }
  }

  // Pass 3: Crisp architectural trim + heavy ink inner lip along playable cutout borders
  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    const touchesWest = b.x <= w + 2;
    const touchesEast = b.x + b.w >= roomW - w - 2;
    const touchesNorth = b.y <= w + 2;
    const touchesSouth = b.y + b.h >= roomH - w - 2;

    ctx.strokeStyle = theme.trimStroke;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (!touchesWest) {
      ctx.moveTo(b.x + 4, b.y);
      ctx.lineTo(b.x + 4, b.y + b.h);
    }
    if (!touchesEast) {
      ctx.moveTo(b.x + b.w - 4, b.y);
      ctx.lineTo(b.x + b.w - 4, b.y + b.h);
    }
    if (!touchesNorth) {
      ctx.moveTo(b.x, b.y + 4);
      ctx.lineTo(b.x + b.w, b.y + 4);
    }
    if (!touchesSouth) {
      ctx.moveTo(b.x, b.y + b.h - 4);
      ctx.lineTo(b.x + b.w, b.y + b.h - 4);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = getExtrudedArchitectureColors(palette.id).rimStrokeHex;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (!touchesWest) {
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + b.h);
    }
    if (!touchesEast) {
      ctx.moveTo(b.x + b.w, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h);
    }
    if (!touchesNorth) {
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y);
    }
    if (!touchesSouth) {
      ctx.moveTo(b.x, b.y + b.h);
      ctx.lineTo(b.x + b.w, b.y + b.h);
    }
    ctx.stroke();
  }
}

export function drawWallsAndBlocks(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
): void {
  const { width, height, wallBlocks } = world.room;
  const w = ARENA_CONFIG.wallThickness;
  const concretePattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.6);
  const parapetH = Math.max(18, w - 18);
  const frontWallH = w - parapetH;

  // 1. Base ambient occlusion & projected diagonal wall shadows onto the arena floor
  ctx.fillStyle = 'rgba(6, 6, 9, 0.44)';
  ctx.fillRect(w, w, width - w * 2, 16);
  ctx.fillRect(w, w, 14, height - w * 2);
  ctx.fillRect(width - w - 12, w, 12, height - w * 2);
  ctx.fillStyle = 'rgba(6, 6, 9, 0.28)';
  ctx.fillRect(w, height - w - 9, width - w * 2, 9);

  // 2. Outer perimeter monolithic concrete ramparts
  ctx.fillStyle = palette.wallFill;
  ctx.fillRect(0, 0, width, w);
  ctx.fillRect(0, height - w, width, w);
  ctx.fillRect(0, 0, w, height);
  ctx.fillRect(width - w, 0, w, height);

  // 3. Elevated 3/4 upper parapet roof cap around all 4 walls
  ctx.fillStyle = palette.wallTop;
  ctx.fillRect(3, 3, width - 6, parapetH);
  ctx.fillRect(3, height - w + 5, width - 6, w - 8);
  ctx.fillRect(3, 3, w - 12, height - 6);
  ctx.fillRect(width - w + 9, 3, w - 12, height - 6);

  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(3, 3, width - 6, parapetH);
    ctx.fillRect(3, height - w + 5, width - 6, w - 8);
    ctx.fillRect(3, 3, w - 12, height - 6);
    ctx.fillRect(width - w + 9, 3, w - 12, height - 6);
  }

  // 4. Differentiated vertical north wall face
  ctx.fillStyle = 'rgba(6, 6, 9, 0.42)';
  ctx.fillRect(w, parapetH + 2, width - w * 2, frontWallH - 2);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(w, parapetH + 2, width - w * 2, frontWallH - 2);
    ctx.restore();
  }

  // Masonry joint seams & steel rivets
  ctx.strokeStyle = getExtrudedArchitectureColors(palette.id).insetStrokeHex;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w, parapetH + 2);
  ctx.lineTo(width - w, parapetH + 2);
  for (let mx = w + 64; mx < width - w - 20; mx += 64) {
    ctx.moveTo(mx, 4);
    ctx.lineTo(mx, w);
    ctx.moveTo(mx, height - w);
    ctx.lineTo(mx, height - 4);
  }
  for (let my = w + 64; my < height - w - 20; my += 64) {
    ctx.moveTo(4, my);
    ctx.lineTo(w, my);
    ctx.moveTo(width - w, my);
    ctx.lineTo(width - 4, my);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(229, 223, 210, 0.16)';
  ctx.fillRect(w, parapetH, width - w * 2, 1.5);
  ctx.fillStyle = 'rgba(229, 223, 210, 0.12)';
  for (let rx = w + 32; rx < width - w - 16; rx += 64) {
    ctx.fillRect(rx - 1.5, parapetH - 7, 3, 3);
  }

  // 5. Inner arena perimeter trim + heavy comic ink border
  ctx.strokeStyle = theme.trimStroke;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w - 4, w - 4, width - w * 2 + 8, height - w * 2 + 8);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = getExtrudedArchitectureColors(palette.id).rimStrokeHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w, w, width - w * 2, height - w * 2);

  // 6. Seamless non-square room cutout wings (L, T, Cross, Gallery, Boss Octagon)
  drawArchitecturalCutouts(
    ctx,
    wallBlocks,
    width,
    height,
    w,
    palette,
    theme,
    concretePattern,
    hatchPattern,
  );
}

/**
 * Architect Blueprint exit gate: extruded architectural jambs with luminous energy bars
 * (`palette.pickup` when open, `palette.danger` when locked) and zero thick black INK outlines.
 */
export function drawExitGate(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const gate = world.room.exitGate;
  drawArchitectExitGate(
    ctx,
    { x: gate.x, y: gate.y, w: gate.width, h: gate.height },
    gate.direction,
    gate.unlocked,
    world.room.biomeId,
    pulseClock,
    false,
  );
  void palette;
  void theme;
  void isOccultRoomStyle;
  void drawRitualSigil;
  void traceChamfer;
}
