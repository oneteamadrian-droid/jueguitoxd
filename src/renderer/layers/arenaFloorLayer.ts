import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { hashDeterministic } from './arenaPropsLayer';
import {
  drawArchitectAbyssAmbientMotes,
  drawArchitectAbyssFloor,
} from './architectAbyssFloor';
import { drawOrganicBiomeTraps } from './biomeTrapsLayer';
import {
  drawArchitecturalFloorMotifs,
  drawRoomAtmosphereWash,
  resolveRoomLightingMood,
} from './roomAtmosphere';

export function drawStyledFloor(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const { width, height, floorDetails, isBonusRoom, roomNumber, exitGate } = world.room;
  const wall = ARENA_CONFIG.wallThickness;
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;
  const mood = resolveRoomLightingMood(world.room);

  // 1. Architect Blueprint deep #040710 void + cached drafting schematics + ambient motes
  drawArchitectAbyssFloor(ctx, world.room, world.room.biomeId, wall, wall, innerW, innerH, true);
  drawArchitectAbyssAmbientMotes(ctx, wall, wall, innerW, innerH, world.room.biomeId, pulseClock);

  ctx.save();
  ctx.beginPath();
  ctx.rect(wall, wall, innerW, innerH);
  ctx.clip();

  drawRoomAtmosphereWash(ctx, world.room, mood);

  // Subtle architectural floor motifs at low alpha so floor never blooms
  ctx.save();
  ctx.globalAlpha = 0.32;
  drawArchitecturalFloorMotifs(ctx, world.room, palette, theme, pulseClock);
  ctx.restore();

  // Threshold wear mark near exit doorway
  const gateCx = exitGate.x + exitGate.width * 0.5;
  const gateCy = exitGate.y + exitGate.height * 0.5;
  ctx.fillStyle = 'rgba(6, 6, 9, 0.22)';
  ctx.beginPath();
  ctx.ellipse(gateCx, gateCy, 66, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Minimal dark floor debris markers (strictly below bloom threshold)
  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    if (d.variant === 'crack') {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-d.size * 0.55, 0);
      ctx.lineTo(-d.size * 0.1, -d.size * 0.22);
      ctx.lineTo(d.size * 0.2, d.size * 0.08);
      ctx.lineTo(d.size * 0.55, d.size * 0.16);
      ctx.stroke();
      ctx.restore();
    } else if (d.variant === 'stone' && hashDeterministic(d.x, d.y, roomNumber * 13) % 3 === 0) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rotation);
      ctx.fillStyle = 'rgba(10, 14, 22, 0.45)';
      ctx.fillRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
      ctx.restore();
    }
  }

  // Perimeter wall drop shadow (dark only, zero bright bevels)
  const shadowSize = mood === 'bright_atrium' ? 14 : 20;
  ctx.fillStyle = 'rgba(4, 6, 12, 0.45)';
  ctx.fillRect(wall, wall, innerW, shadowSize);
  ctx.fillRect(wall, wall, shadowSize * 0.72, innerH);
  ctx.fillRect(width - wall - shadowSize * 0.72, wall, shadowSize * 0.72, innerH);

  ctx.restore();
  void isBonusRoom;
}

export function drawFloorDecals(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.floorDecals.length; i++) {
    const d = world.floorDecals[i];
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    ctx.globalAlpha = d.alpha;

    if (d.kind === 'scorch') {
      // Hard-edged comic blast scorch + dark ink core
      ctx.fillStyle = 'rgba(6, 6, 9, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.kind === 'slash') {
      ctx.strokeStyle = 'rgba(4, 7, 16, 0.65)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-d.radius, -3);
      ctx.lineTo(d.radius, 3);
      ctx.stroke();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (d.kind === 'crack') {
      ctx.strokeStyle = 'rgba(4, 7, 16, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-d.radius * 0.8, -d.radius * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(d.radius * 0.8, d.radius * 0.3);
      ctx.moveTo(0, 0);
      ctx.lineTo(-d.radius * 0.3, d.radius * 0.7);
      ctx.stroke();
    } else {
      ctx.fillStyle = d.color;
      ctx.strokeStyle = 'rgba(4, 7, 16, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(d.radius * 0.72, 0);
      ctx.lineTo(0, d.radius * 0.46);
      ctx.lineTo(-d.radius * 0.65, d.radius * 0.2);
      ctx.lineTo(-d.radius * 0.4, -d.radius * 0.55);
      ctx.lineTo(d.radius * 0.35, -d.radius * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawBiomeTraps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock = 0,
): void {
  drawOrganicBiomeTraps(ctx, world, pulseClock);
}
