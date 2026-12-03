import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import { INK } from './drawUtils';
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

/** Deterministic angular ink crack on monolithic concrete blocks (zero RNG state touched). */
function drawConcreteCracks(ctx: CanvasRenderingContext2D, rect: ObstacleRect): void {
  const hash = Math.abs(Math.floor(rect.x * 13 + rect.y * 29 + rect.w * 7)) % 4;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  if (hash === 0 || hash === 2) {
    const sx = rect.x + rect.w * 0.24;
    const sy = rect.y + 4;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 8, sy + Math.min(14, rect.h * 0.34));
    ctx.lineTo(sx + 3, sy + Math.min(24, rect.h * 0.58));
  }
  if (hash === 1 || hash === 2) {
    const ex = rect.x + rect.w - 6;
    const ey = rect.y + rect.h * 0.42;
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.min(16, rect.w * 0.28), ey + 6);
    ctx.lineTo(ex - Math.min(24, rect.w * 0.4), ey - 3);
  }
  if (hash === 3) {
    const bx = rect.x + rect.w * 0.56;
    const by = rect.y + rect.h - 4;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 7, by - Math.min(15, rect.h * 0.36));
    ctx.lineTo(bx + 4, by - Math.min(24, rect.h * 0.56));
  }
  ctx.stroke();
}

function drawBrutalistBlock(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  isPerimeterWall: boolean,
  concretePattern: CanvasPattern | null,
  hatchPattern: CanvasPattern | null,
): void {
  const cut = 8;
  const frontFaceH = Math.min(18, Math.max(10, Math.round(rect.h * 0.24)));
  const capH = Math.max(8, rect.h - frontFaceH);

  // 1. Solid comic ink cast shadow + diagonal hatching overhang
  ctx.fillStyle = 'rgba(6, 6, 9, 0.72)';
  traceChamfer(ctx, rect.x + 6, rect.y + 9, rect.w, rect.h, cut);
  ctx.fill();
  if (hatchPattern) {
    ctx.save();
    traceChamfer(ctx, rect.x + 8, rect.y + 11, rect.w, rect.h, cut);
    ctx.clip();
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x + 8, rect.y + 11, rect.w, rect.h);
    ctx.restore();
  }

  // 2. Monolithic block body (deep mineral base)
  ctx.fillStyle = isPerimeterWall ? palette.wallFill : palette.pillarFill;
  traceChamfer(ctx, rect.x, rect.y, rect.w, rect.h, cut);
  ctx.fill();

  // 3. Shaded front vertical concrete face with cached comic ink hatching
  ctx.save();
  traceChamfer(ctx, rect.x, rect.y, rect.w, rect.h, cut);
  ctx.clip();

  ctx.fillStyle = 'rgba(6, 6, 9, 0.42)';
  ctx.fillRect(rect.x, rect.y + capH, rect.w, frontFaceH + 2);
  if (hatchPattern) {
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(rect.x, rect.y + capH, rect.w, frontFaceH + 2);
    ctx.globalAlpha = 1;
  }

  // 4. Beveled top concrete cap + cached concrete grain
  ctx.fillStyle = isPerimeterWall ? palette.wallTop : palette.pillarFill;
  ctx.fillRect(rect.x, rect.y, rect.w, capH);
  if (!isPerimeterWall) {
    ctx.fillStyle = palette.pillarHighlight;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(rect.x + 3, rect.y + 3, rect.w - 6, capH - 4);
    ctx.globalAlpha = 1;
  }
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(rect.x, rect.y, rect.w, capH);
  }

  // Crisp top-edge mineral highlight + seam between top cap and shadowed front face
  ctx.strokeStyle = 'rgba(229, 223, 210, 0.16)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(rect.x + cut, rect.y + 2);
  ctx.lineTo(rect.x + rect.w - cut, rect.y + 2);
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + capH);
  ctx.lineTo(rect.x + rect.w, rect.y + capH);
  ctx.stroke();

  // Subtle biome/aesthetic oxidized metal trim
  ctx.strokeStyle = isPerimeterWall ? theme.trimStroke : palette.pillarHighlight;
  ctx.globalAlpha = isPerimeterWall ? 0.35 : 0.48;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rect.x + cut + 4, rect.y + capH - 3);
  ctx.lineTo(rect.x + rect.w - cut - 4, rect.y + capH - 3);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Angular comic ink cracks
  drawConcreteCracks(ctx, rect);
  ctx.restore();

  // 5. Heavy comic black ink outer contour
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  traceChamfer(ctx, rect.x, rect.y, rect.w, rect.h, cut);
  ctx.stroke();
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
  ctx.fillStyle = 'rgba(6, 6, 9, 0.54)';
  ctx.fillRect(w, w, width - w * 2, 16);
  ctx.fillRect(w, w, 14, height - w * 2);
  ctx.fillRect(width - w - 12, w, 12, height - w * 2);
  ctx.fillStyle = 'rgba(6, 6, 9, 0.34)';
  ctx.fillRect(w, height - w - 9, width - w * 2, 9);

  // 2. Outer perimeter monolithic concrete ramparts (dark vertical wall body)
  ctx.fillStyle = palette.wallFill;
  ctx.fillRect(0, 0, width, w);
  ctx.fillRect(0, height - w, width, w);
  ctx.fillRect(0, 0, w, height);
  ctx.fillRect(width - w, 0, w, height);

  // 3. Elevated 3/4 upper dark parapet roof cap around all 4 walls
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

  // 4. Differentiated vertical north wall face (masonry courses + comic hatching + bottom grime)
  ctx.fillStyle = 'rgba(6, 6, 9, 0.42)';
  ctx.fillRect(w, parapetH + 2, width - w * 2, frontWallH - 2);
  if (hatchPattern) {
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = hatchPattern;
    ctx.fillRect(w, parapetH + 2, width - w * 2, frontWallH - 2);
    ctx.restore();
  }

  // Masonry joint seams & steel rivets along parapet roof and vertical wall face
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

  // Crisp parapet top highlight lip & rivets
  ctx.fillStyle = 'rgba(229, 223, 210, 0.16)';
  ctx.fillRect(w, parapetH, width - w * 2, 1.5);
  ctx.fillStyle = 'rgba(229, 223, 210, 0.12)';
  for (let rx = w + 32; rx < width - w - 16; rx += 64) {
    ctx.fillRect(rx - 1.5, parapetH - 7, 3, 3);
  }

  // 5. Subtle oxidized steel hairline + heavy comic ink inner arena lip
  ctx.strokeStyle = theme.trimStroke;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w - 4, w - 4, width - w * 2 + 8, height - w * 2 + 8);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(w, w, width - w * 2, height - w * 2);

  // 6. Secret Room Cracked Perimeter Wall (subtle crack tell; glowing breached stone alcove once opened)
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
      drawRitualSigil(
        ctx,
        secretWall.x + secretWall.w * 0.5,
        secretWall.y + secretWall.h * 0.5,
        Math.min(secretWall.w, secretWall.h) * 0.42,
        0,
        '#fde047',
        1,
      );
    }
    ctx.restore();
  }

  for (let i = 0; i < wallBlocks.length; i++) {
    drawBrutalistBlock(ctx, wallBlocks[i], palette, theme, true, concretePattern, hatchPattern);
  }
}

export function drawObstacles(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
): void {
  const concretePattern = getConcreteGrainPattern(ctx, `${palette.id}:wall`);
  const hatchPattern = getComicHatchPattern(ctx, '#060609', 7, 1.6);

  for (let i = 0; i < world.room.obstacles.length; i++) {
    drawBrutalistBlock(ctx, world.room.obstacles[i], palette, theme, false, concretePattern, hatchPattern);
  }
}

/**
 * Gothic-Industrial exit portal bulkhead: heavy steel portcullis while locked;
 * ignites a crisp rotating functional geometric sigil + sharp chevron when opened.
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

  // Heavy gothic-industrial bulkhead frame + side steel buttresses
  ctx.fillStyle = '#181a20';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  traceChamfer(ctx, gate.x - 7, gate.y - 7, gate.width + 14, gate.height + 14, 7);
  ctx.fill();
  ctx.stroke();

  // Pointed gothic keystone accent on bulkhead exterior
  ctx.fillStyle = '#2c303a';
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

  // Threshold pit interior
  ctx.fillStyle = gate.unlocked ? unlockedColor : '#0b0c10';
  ctx.globalAlpha = gate.unlocked ? 0.18 + pulse * 0.24 : 0.96;
  ctx.fillRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);
  ctx.globalAlpha = 1;

  if (!gate.unlocked) {
    if (hatchPattern) {
      ctx.fillStyle = hatchPattern;
      ctx.fillRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
    }
    // Iron portcullis bars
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

    // Functional rotating geometric portal sigil ignited on arena threshold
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
    ctx.globalAlpha = 0.62 + pulse * 0.32;
    drawRitualSigil(ctx, sigilX, sigilY, 34, pulseClock * 0.9, unlockedColor, 2);
    ctx.restore();

    // Sharp ink-outlined directional chevron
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

  // Corner steel rivets
  ctx.fillStyle = theme.secondaryAccent;
  ctx.fillRect(gate.x - 2, gate.y - 2, 5, 5);
  ctx.fillRect(gate.x + gate.width - 3, gate.y - 2, 5, 5);
  ctx.fillRect(gate.x - 2, gate.y + gate.height - 3, 5, 5);
  ctx.fillRect(gate.x + gate.width - 3, gate.y + gate.height - 3, 5, 5);
  ctx.restore();
}
