import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { ObstacleRect } from '../../core/types';
import type { World } from '../../core/World';
import { INK } from './drawUtils';

function traceChamfer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function drawSharpBlock(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  isPerimeterWall: boolean,
): void {
  const cut = 7; // aggressive 45° chamfered corners (NO soft rounded pills!)

  // Hard drop shadow
  ctx.fillStyle = 'rgba(4, 4, 8, 0.5)';
  traceChamfer(ctx, rect.x + 5, rect.y + 8, rect.w, rect.h, cut);
  ctx.fill();

  // Base armor/concrete body
  ctx.fillStyle = isPerimeterWall ? palette.wallFill : palette.pillarFill;
  traceChamfer(ctx, rect.x, rect.y, rect.w, rect.h, cut);
  ctx.fill();

  // Raised bevel cap
  const capH = Math.max(12, rect.h - 12);
  ctx.fillStyle = isPerimeterWall ? palette.wallTop : palette.pillarHighlight;
  ctx.globalAlpha = isPerimeterWall ? 0.85 : 0.24;
  traceChamfer(ctx, rect.x + 3, rect.y + 3, rect.w - 6, capH, Math.max(3, cut - 2));
  ctx.fill();
  ctx.globalAlpha = 1;

  // Aesthetic corner accent trim
  ctx.strokeStyle = theme.accentOverride;
  ctx.globalAlpha = isPerimeterWall ? 0.32 : 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(rect.x + cut + 4, rect.y + 4);
  ctx.lineTo(rect.x + rect.w - cut - 4, rect.y + 4);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Crisp heavy ink outline
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  traceChamfer(ctx, rect.x, rect.y, rect.w, rect.h, cut);
  ctx.stroke();
}

export function drawWallsAndBlocks(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
): void {
  const { width, height, wallBlocks } = world.room;
  const w = ARENA_CONFIG.wallThickness;

  ctx.fillStyle = palette.wallFill;
  ctx.fillRect(0, 0, width, w);
  ctx.fillRect(0, height - w, width, w);
  ctx.fillRect(0, 0, w, height);
  ctx.fillRect(width - w, 0, w, height);

  ctx.fillStyle = palette.wallTop;
  ctx.fillRect(5, 5, width - 10, w - 14);
  ctx.fillRect(5, height - w + 4, width - 10, w - 10);
  ctx.fillRect(5, 5, w - 12, height - 10);
  ctx.fillRect(width - w + 7, 5, w - 12, height - 10);

  // Sharp aesthetic accent trim line framing the arena
  ctx.strokeStyle = theme.trimStroke;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.strokeRect(w - 3, w - 3, width - w * 2 + 6, height - w * 2 + 6);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(w, w, width - w * 2, height - w * 2);

  for (let i = 0; i < wallBlocks.length; i++) {
    drawSharpBlock(ctx, wallBlocks[i], palette, theme, true);
  }
}

export function drawObstacles(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
): void {
  for (let i = 0; i < world.room.obstacles.length; i++) {
    const obs = world.room.obstacles[i];
    drawSharpBlock(ctx, obs, palette, theme, false);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(obs.x + 8, obs.y + obs.h * 0.5);
    ctx.lineTo(obs.x + obs.w - 8, obs.y + obs.h * 0.5);
    ctx.stroke();
  }
}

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
    ? theme.accentOverride
    : world.room.isBossRoom
      ? '#fde047'
      : '#10b981';
  const isHorizontal = gate.direction === 'north' || gate.direction === 'south';

  ctx.save();
  ctx.fillStyle = '#18181f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillRect(gate.x - 4, gate.y - 4, gate.width + 8, gate.height + 8);
  ctx.strokeRect(gate.x - 4, gate.y - 4, gate.width + 8, gate.height + 8);

  ctx.fillStyle = gate.unlocked ? unlockedColor : '#111118';
  ctx.globalAlpha = gate.unlocked ? 0.25 + pulse * 0.35 : 0.94;
  ctx.fillRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
  ctx.globalAlpha = 1;

  if (!gate.unlocked) {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    if (isHorizontal) {
      const bars = 5;
      for (let b = 1; b <= bars; b++) {
        const bx = gate.x + (gate.width / (bars + 1)) * b;
        ctx.beginPath();
        ctx.moveTo(bx, gate.y + 6);
        ctx.lineTo(bx, gate.y + gate.height - 6);
        ctx.stroke();
      }
    } else {
      const bars = 5;
      for (let b = 1; b <= bars; b++) {
        const by = gate.y + (gate.height / (bars + 1)) * b;
        ctx.beginPath();
        ctx.moveTo(gate.x + 6, by);
        ctx.lineTo(gate.x + gate.width - 6, by);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(gate.x + 4, gate.y + 4, gate.width - 8, gate.height - 8);
  } else {
    ctx.strokeStyle = unlockedColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(gate.x + 3, gate.y + 3, gate.width - 6, gate.height - 6);

    const bob = Math.sin(pulseClock * 7) * 5;
    const cx = gate.x + gate.width * 0.5;
    const cy = gate.y + gate.height * 0.5;
    let ax = cx;
    let ay = cy;
    let rot = 0;
    if (gate.direction === 'north') {
      ay = gate.y + gate.height + 24 - bob;
      rot = -Math.PI * 0.5;
    } else if (gate.direction === 'south') {
      ay = gate.y - 24 + bob;
      rot = Math.PI * 0.5;
    } else if (gate.direction === 'east') {
      ax = gate.x - 24 + bob;
      rot = 0;
    } else {
      ax = gate.x + gate.width + 24 - bob;
      rot = Math.PI;
    }

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.fillStyle = unlockedColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-9, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = palette.accent;
  ctx.fillRect(gate.x + 1, gate.y + 1, 6, 6);
  ctx.fillRect(gate.x + gate.width - 7, gate.y + gate.height - 7, 6, 6);
  ctx.restore();
}
