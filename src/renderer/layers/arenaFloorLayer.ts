import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { hashDeterministic } from './arenaPropsLayer';
import { INK } from './drawUtils';
import { drawOrganicBiomeTraps } from './biomeTrapsLayer';
import {
  drawArchitecturalFloorMotifs,
  drawRoomAtmosphereWash,
  resolveRoomLightingMood,
} from './roomAtmosphere';
import { getComicHatchPattern, getConcreteGrainPattern } from './surfaceCache';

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

  // 1. Mineral brutalist floor base (clean readability so actors & bullets pop in <100ms)
  ctx.fillStyle = isBonusRoom ? '#18141f' : palette.floorBase;
  ctx.fillRect(wall, wall, innerW, innerH);

  // 2. Cached offscreen concrete grain (zero per-frame generation cost)
  const concretePattern = getConcreteGrainPattern(ctx, isBonusRoom ? 'sanctuary' : palette.id);
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(wall, wall, innerW, innerH);
  }

  // 3. Subtle aesthetic glaze + macro-cohesive skylight/work-lamp atmospheric mood wash
  ctx.fillStyle = theme.floorOverlay;
  ctx.fillRect(wall, wall, innerW, innerH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(wall, wall, innerW, innerH);
  ctx.clip();

  drawRoomAtmosphereWash(ctx, world.room, mood);

  const slabSize = 128;
  // Deterministic subtle tonal variation between cast-concrete slabs
  for (let sx = wall; sx < width - wall; sx += slabSize) {
    for (let sy = wall; sy < height - wall; sy += slabSize) {
      const h = hashDeterministic(sx, sy, roomNumber * 13) % 7;
      if (h === 0 || h === 1) {
        ctx.fillStyle = mood === 'bright_atrium' ? 'rgba(6, 6, 9, 0.08)' : 'rgba(6, 6, 9, 0.14)';
        ctx.fillRect(sx, sy, slabSize, slabSize);
      } else if (h === 2) {
        ctx.fillStyle = mood === 'bright_atrium' ? 'rgba(235, 240, 248, 0.045)' : 'rgba(229, 223, 210, 0.026)';
        ctx.fillRect(sx, sy, slabSize, slabSize);
      }
      if (h === 5 && mood !== 'bright_atrium') {
        ctx.fillStyle = 'rgba(6, 6, 9, 0.18)';
        ctx.beginPath();
        ctx.ellipse(sx + slabSize * 0.62, sy + slabSize * 0.58, 28, 16, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Cast-concrete expansion joints
  ctx.strokeStyle = mood === 'bright_atrium' ? 'rgba(6, 6, 9, 0.36)' : 'rgba(6, 6, 9, 0.54)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = wall + slabSize; x < width - wall; x += slabSize) {
    ctx.moveTo(x, wall);
    ctx.lineTo(x, height - wall);
  }
  for (let y = wall + slabSize; y < height - wall; y += slabSize) {
    ctx.moveTo(wall, y);
    ctx.lineTo(width - wall, y);
  }
  ctx.stroke();

  ctx.strokeStyle = mood === 'bright_atrium' ? 'rgba(235, 240, 248, 0.075)' : 'rgba(229, 223, 210, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = wall + slabSize; x < width - wall; x += slabSize) {
    ctx.moveTo(x + 1.5, wall);
    ctx.lineTo(x + 1.5, height - wall);
  }
  for (let y = wall + slabSize; y < height - wall; y += slabSize) {
    ctx.moveTo(wall, y + 1.5);
    ctx.lineTo(width - wall, y + 1.5);
  }
  ctx.stroke();

  // Recessed floor service conduits along upper & lower service trenches
  const pipeY1 = wall + 64;
  const pipeY2 = height - wall - 64;
  ctx.strokeStyle = 'rgba(6, 6, 9, 0.52)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(wall + 120, pipeY1);
  ctx.lineTo(width - wall - 120, pipeY1);
  ctx.moveTo(wall + 120, pipeY2);
  ctx.lineTo(width - wall - 120, pipeY2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(wall + 120, pipeY1 - 1);
  ctx.lineTo(width - wall - 120, pipeY1 - 1);
  ctx.moveTo(wall + 120, pipeY2 - 1);
  ctx.lineTo(width - wall - 120, pipeY2 - 1);
  ctx.stroke();

  // Threshold wear mark near exit doorway
  const gateCx = exitGate.x + exitGate.width * 0.5;
  const gateCy = exitGate.y + exitGate.height * 0.5;
  ctx.fillStyle = 'rgba(6, 6, 9, 0.22)';
  ctx.beginPath();
  ctx.ellipse(gateCx, gateCy, 66, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Biome-authentic architectural floor inlays (sober industrial/glacial/bio/foundry; occult reserved for void/boss)
  drawArchitecturalFloorMotifs(ctx, world.room, palette, theme, pulseClock);

  // Angular concrete debris, recessed cracks with highlight bevel, and floor rivets
  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    if (d.variant === 'stone') {
      ctx.fillStyle = palette.floorSubtle;
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.42)';
      ctx.lineWidth = 1;
      ctx.fillRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
      ctx.strokeRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
    } else if (d.variant === 'crack') {
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-d.size * 0.55, 0);
      ctx.lineTo(-d.size * 0.1, -d.size * 0.22);
      ctx.lineTo(d.size * 0.2, d.size * 0.08);
      ctx.lineTo(d.size * 0.55, d.size * 0.16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(229, 223, 210, 0.08)';
      ctx.lineWidth = 1;
      ctx.translate(0, 1.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.floorAccent;
      ctx.fillRect(-2.5, -2.5, 5, 5);
    }
    ctx.restore();
  }

  // Perimeter wall drop shadow (lighter in bright_atrium rooms)
  const shadowSize = mood === 'bright_atrium' ? 16 : 22;
  ctx.fillStyle = mood === 'bright_atrium' ? 'rgba(6, 6, 9, 0.26)' : 'rgba(6, 6, 9, 0.48)';
  ctx.fillRect(wall, wall, innerW, shadowSize);
  ctx.fillRect(wall, wall, shadowSize * 0.72, innerH);
  ctx.fillRect(width - wall - shadowSize * 0.72, wall, shadowSize * 0.72, innerH);

  const wallHatch = getComicHatchPattern(ctx, '#060609', 9, 1.5);
  if (wallHatch) {
    ctx.save();
    ctx.globalAlpha = mood === 'bright_atrium' ? 0.28 : 0.55;
    ctx.fillStyle = wallHatch;
    ctx.fillRect(wall, wall, innerW, shadowSize + 4);
    ctx.fillRect(wall, wall, shadowSize * 0.85, innerH);
    ctx.fillRect(width - wall - shadowSize * 0.85, wall, shadowSize * 0.85, innerH);
    ctx.restore();
  }

  ctx.restore();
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
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-d.radius, -3);
      ctx.lineTo(d.radius, 3);
      ctx.stroke();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else if (d.kind === 'crack') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-d.radius * 0.8, -d.radius * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(d.radius * 0.8, d.radius * 0.3);
      ctx.moveTo(0, 0);
      ctx.lineTo(-d.radius * 0.3, d.radius * 0.7);
      ctx.stroke();
    } else {
      // Sharp angular comic ink battle splatter
      ctx.fillStyle = d.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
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
