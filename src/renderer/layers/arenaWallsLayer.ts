import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import { INK } from './drawUtils';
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
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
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

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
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
  const { width, height, wallBlocks, secretWall } = world.room;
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
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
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

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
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

  // 7. Secret Room Cracked Perimeter Wall
  if (secretWall) {
    ctx.save();
    if (!secretWall.opened) {
      ctx.fillStyle = 'rgba(6, 6, 9, 0.32)';
      ctx.fillRect(secretWall.x, secretWall.y, secretWall.w, secretWall.h);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      const sx = secretWall.x + secretWall.w * 0.5;
      const sy = secretWall.y + secretWall.h * 0.5;
      ctx.moveTo(sx - 12, sy - 10);
      ctx.lineTo(sx - 2, sy - 1);
      ctx.lineTo(sx + 10, sy - 7);
      ctx.moveTo(sx - 2, sy - 1);
      ctx.lineTo(sx + 6, sy + 11);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(201, 151, 62, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#07060a';
      ctx.fillRect(secretWall.x + 2, secretWall.y + 2, secretWall.w - 4, secretWall.h - 4);
      ctx.strokeStyle = '#c9973e';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(secretWall.x + 2, secretWall.y + 2, secretWall.w - 4, secretWall.h - 4);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(secretWall.x + 7, secretWall.y + 7, secretWall.w - 14, secretWall.h - 14);
    }
    ctx.restore();
  }
}

/**
 * Industrial / Cathedral exit bulkhead: heavy steel portcullis while locked;
 * clean tactical beacon pad in industrial/glacial/bio sectors or geometric portal sigil in Void/Boss rooms.
 */
export function drawExitGate(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const gate = world.room.exitGate;
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5.2);
  const occult = isOccultRoomStyle(world.room, theme) || world.room.isBonusRoom;
  const unlockedColor = world.room.isBonusRoom
    ? '#c9973e'
    : world.room.isBossRoom
      ? '#e5dfd2'
      : palette.accent;
  const isHorizontal = gate.direction === 'north' || gate.direction === 'south';
  const cx = gate.x + gate.width * 0.5;
  const cy = gate.y + gate.height * 0.5;
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 6, 1.5);

  ctx.save();

  ctx.fillStyle = '#181a20';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  traceChamfer(ctx, gate.x - 7, gate.y - 7, gate.width + 14, gate.height + 14, 7);
  ctx.fill();
  ctx.stroke();

  // Keystone accent (pointed gothic in occult rooms, flat industrial lock plate in sober sectors)
  ctx.fillStyle = '#2c303a';
  if (occult) {
    ctx.beginPath();
    if (isHorizontal) {
      ctx.moveTo(cx - 16, gate.y - 7);
      ctx.lineTo(cx, gate.y - 16);
      ctx.lineTo(cx + 16, gate.y - 7);
    } else {
      ctx.moveTo(gate.x - 7, cy - 16);
      ctx.lineTo(gate.x - 16, cy);
      ctx.lineTo(gate.x - 7, cy + 16);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isHorizontal) {
    ctx.fillRect(cx - 18, gate.y - 11, 36, 6);
    ctx.strokeRect(cx - 18, gate.y - 11, 36, 6);
  } else {
    ctx.fillRect(gate.x - 11, cy - 18, 6, 36);
    ctx.strokeRect(gate.x - 11, cy - 18, 6, 36);
  }

  ctx.fillStyle = gate.unlocked ? unlockedColor : '#0b0c10';
  ctx.globalAlpha = gate.unlocked ? 0.2 + pulse * 0.24 : 0.96;
  ctx.fillRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);
  ctx.globalAlpha = 1;

  if (!gate.unlocked) {
    if (hatchPattern) {
      ctx.fillStyle = hatchPattern;
      ctx.fillRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
    }
    ctx.strokeStyle = '#5f6573';
    ctx.lineWidth = 4;
    const bars = 5;
    for (let b = 1; b <= bars; b++) {
      ctx.beginPath();
      if (isHorizontal) {
        const bx = gate.x + (gate.width / (bars + 1)) * b;
        ctx.moveTo(bx, gate.y + 5);
        ctx.lineTo(bx, gate.y + gate.height - 5);
      } else {
        const by = gate.y + (gate.height / (bars + 1)) * b;
        ctx.moveTo(gate.x + 5, by);
        ctx.lineTo(gate.x + gate.width - 5, by);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#9e1b29';
    ctx.lineWidth = 2;
    ctx.strokeRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
  } else {
    ctx.strokeStyle = unlockedColor;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);

    let sigilX = cx;
    let sigilY = cy;
    let ax = cx;
    let ay = cy;
    let rot = 0;
    const bob = Math.sin(pulseClock * 6.5) * 4.5;

    if (gate.direction === 'north') {
      sigilY = gate.y + gate.height + 26;
      ay = sigilY + 4 - bob;
      rot = -Math.PI * 0.5;
    } else if (gate.direction === 'south') {
      sigilY = gate.y - 26;
      ay = sigilY - 4 + bob;
      rot = Math.PI * 0.5;
    } else if (gate.direction === 'east') {
      sigilX = gate.x - 26;
      ax = sigilX - 4 + bob;
      rot = 0;
    } else {
      sigilX = gate.x + gate.width + 26;
      ax = sigilX + 4 - bob;
      rot = Math.PI;
    }

    ctx.save();
    ctx.globalAlpha = 0.58 + pulse * 0.34;
    if (occult) {
      drawRitualSigil(ctx, sigilX, sigilY, 34, pulseClock * 0.9, unlockedColor, 2);
    } else {
      // Clean industrial exit threshold chevron pad (no occult pentagram)
      ctx.strokeStyle = unlockedColor;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(sigilX - 24, sigilY - 16, 48, 32);
      ctx.globalAlpha = 0.22 + pulse * 0.16;
      ctx.fillStyle = unlockedColor;
      ctx.fillRect(sigilX - 20, sigilY - 12, 40, 24);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.fillStyle = '#e5dfd2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = theme.secondaryAccent;
  ctx.fillRect(gate.x - 2, gate.y - 2, 5, 5);
  ctx.fillRect(gate.x + gate.width - 3, gate.y - 2, 5, 5);
  ctx.fillRect(gate.x - 2, gate.y + gate.height - 3, 5, 5);
  ctx.fillRect(gate.x + gate.width - 3, gate.y + gate.height - 3, 5, 5);
  ctx.restore();
}
