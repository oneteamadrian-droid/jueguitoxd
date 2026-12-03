import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { hashDeterministic } from './arenaPropsLayer';
import { INK } from './drawUtils';
import { drawGothicArchFloorMark, drawRitualSigil } from './sigilArt';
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
  const cx = width * 0.5;
  const cy = height * 0.5;

  // 1. Dark mineral brutalist floor base (deep negative space so actors & bullets pop in <100ms)
  ctx.fillStyle = isBonusRoom ? '#120f17' : palette.floorBase;
  ctx.fillRect(wall, wall, innerW, innerH);

  // 2. Cached offscreen brutalist concrete grain (zero per-frame generation cost)
  const concretePattern = getConcreteGrainPattern(ctx, isBonusRoom ? 'sanctuary' : palette.id);
  if (concretePattern) {
    ctx.fillStyle = concretePattern;
    ctx.fillRect(wall, wall, innerW, innerH);
  }

  // 3. Subtle aesthetic mineral glaze
  ctx.fillStyle = theme.floorOverlay;
  ctx.fillRect(wall, wall, innerW, innerH);

  // 4. Clipped monolithic slabs with tonal variation, worn joints, conduits & environmental narrative
  ctx.save();
  ctx.beginPath();
  ctx.rect(wall, wall, innerW, innerH);
  ctx.clip();

  const slabSize = 128;
  // Deterministic subtle tonal variation between cast-concrete slabs (kills "flat paper" sheet look)
  for (let sx = wall; sx < width - wall; sx += slabSize) {
    for (let sy = wall; sy < height - wall; sy += slabSize) {
      const h = hashDeterministic(sx, sy, roomNumber * 13) % 7;
      if (h === 0 || h === 1) {
        ctx.fillStyle = 'rgba(6, 6, 9, 0.14)';
        ctx.fillRect(sx, sy, slabSize, slabSize);
      } else if (h === 2) {
        ctx.fillStyle = 'rgba(229, 223, 210, 0.026)';
        ctx.fillRect(sx, sy, slabSize, slabSize);
      }
      // Occasional oil/ash smudge in slab corner
      if (h === 5) {
        ctx.fillStyle = 'rgba(6, 6, 9, 0.2)';
        ctx.beginPath();
        ctx.ellipse(sx + slabSize * 0.62, sy + slabSize * 0.58, 28, 16, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Monolithic cast-concrete expansion joints (dark ink mortar + worn hairline bevel)
  ctx.strokeStyle = 'rgba(6, 6, 9, 0.56)';
  ctx.lineWidth = 2.2;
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

  ctx.strokeStyle = 'rgba(229, 223, 210, 0.045)';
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

  // Recessed floor conduits / industrial pipes running along upper & lower service trenches
  const pipeY1 = wall + 64;
  const pipeY2 = height - wall - 64;
  ctx.strokeStyle = 'rgba(6, 6, 9, 0.62)';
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

  // Worn scuff marks & grime leading into the exit doorway threshold
  const gateCx = exitGate.x + exitGate.width * 0.5;
  const gateCy = exitGate.y + exitGate.height * 0.5;
  ctx.fillStyle = 'rgba(6, 6, 9, 0.24)';
  ctx.beginPath();
  ctx.ellipse(gateCx, gateCy, 66, 46, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle gothic pointed-arch architectural floor etchings in the 4 nave quadrants
  const archW = Math.min(200, innerW * 0.2);
  const archH = Math.min(180, innerH * 0.28);
  const qx = innerW * 0.26;
  const qy = innerH * 0.25;
  ctx.save();
  ctx.globalAlpha = 0.095;
  drawGothicArchFloorMark(ctx, cx - qx, cy - qy, archW, archH, '#e5dfd2');
  drawGothicArchFloorMark(ctx, cx + qx, cy - qy, archW, archH, '#e5dfd2');
  drawGothicArchFloorMark(ctx, cx - qx, cy + qy, archW, archH, '#e5dfd2');
  drawGothicArchFloorMark(ctx, cx + qx, cy + qy, archW, archH, '#e5dfd2');
  ctx.restore();

  // Subdued biome-specific architectural inlay (never competes with bullets)
  ctx.save();
  ctx.globalAlpha = 0.52;
  if (theme.pattern === 'brutalism') {
    ctx.strokeStyle = 'rgba(194, 108, 56, 0.28)';
    ctx.lineWidth = 5;
    for (let k = 0; k < 5; k++) {
      const off = k * 22;
      ctx.beginPath();
      ctx.moveTo(wall + off, wall + 18);
      ctx.lineTo(wall + 18 + off, wall);
      ctx.moveTo(width - wall - off, height - wall - 18);
      ctx.lineTo(width - wall - 18 - off, height - wall);
      ctx.stroke();
    }
  } else if (theme.pattern === 'gothic') {
    ctx.strokeStyle = 'rgba(190, 24, 59, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, wall + 22);
    ctx.lineTo(cx, height - wall - 22);
    ctx.moveTo(wall + 22, cy);
    ctx.lineTo(width - wall - 22, cy);
    ctx.stroke();
  } else if (theme.pattern === 'cyberpunk') {
    ctx.strokeStyle = 'rgba(190, 24, 71, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(wall + 18, wall + 18, innerW - 36, innerH - 36);
    ctx.strokeStyle = 'rgba(224, 219, 208, 0.12)';
    ctx.beginPath();
    ctx.moveTo(wall + 18, cy);
    ctx.lineTo(cx - 115, cy);
    ctx.lineTo(cx - 78, cy - 36);
    ctx.lineTo(cx + 78, cy - 36);
    ctx.lineTo(cx + 115, cy);
    ctx.lineTo(width - wall - 18, cy);
    ctx.stroke();
  } else if (theme.pattern === 'y2k') {
    ctx.strokeStyle = 'rgba(218, 213, 199, 0.18)';
    ctx.lineWidth = 1.6;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 210, cy - 52);
      ctx.lineTo(cx + dir * 158, cy);
      ctx.lineTo(cx + dir * 210, cy + 52);
      ctx.stroke();
    }
  } else if (theme.pattern === 'steampunk') {
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(wall + 16, wall + 16, innerW - 32, innerH - 32);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pulseClock * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, 114, 0, Math.PI * 2);
    ctx.stroke();
    for (let g = 0; g < 12; g++) {
      const a = (g * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.lineTo(Math.cos(a) * 124, Math.sin(a) * 124);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme.pattern === 'nanopunk') {
    ctx.strokeStyle = 'rgba(184, 204, 46, 0.16)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(wall + 20, wall + 20, innerW - 40, innerH - 40);
    ctx.beginPath();
    ctx.moveTo(cx - 170, cy);
    ctx.lineTo(cx + 170, cy);
    ctx.moveTo(cx, cy - 110);
    ctx.lineTo(cx, cy + 110);
    ctx.stroke();
  } else if (theme.pattern === 'futurism') {
    ctx.strokeStyle = 'rgba(218, 213, 199, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(cx - 210, cy - 126, 420, 252);
  }
  ctx.restore();

  // 5. Angular concrete debris, recessed cracks with highlight bevel, and floor rivets
  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    if (d.variant === 'stone') {
      ctx.fillStyle = palette.floorSubtle;
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.45)';
      ctx.lineWidth = 1;
      ctx.fillRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
      ctx.strokeRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
    } else if (d.variant === 'crack') {
      ctx.strokeStyle = 'rgba(6, 6, 9, 0.72)';
      ctx.lineWidth = 2.1;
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

  // 6. Hard perimeter wall drop shadow with cached diagonal comic ink hatching
  const shadowSize = 22;
  ctx.fillStyle = 'rgba(6, 6, 9, 0.48)';
  ctx.fillRect(wall, wall, innerW, shadowSize);
  ctx.fillRect(wall, wall, shadowSize * 0.72, innerH);
  ctx.fillRect(width - wall - shadowSize * 0.72, wall, shadowSize * 0.72, innerH);

  const wallHatch = getComicHatchPattern(ctx, '#060609', 9, 1.5);
  if (wallHatch) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = wallHatch;
    ctx.fillRect(wall, wall, innerW, shadowSize + 4);
    ctx.fillRect(wall, wall, shadowSize * 0.85, innerH);
    ctx.fillRect(width - wall - shadowSize * 0.85, wall, shadowSize * 0.85, innerH);
    ctx.restore();
  }

  // 7. Boss Arena functional center sigil
  if (world.room.isBossRoom) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    drawRitualSigil(ctx, cx, cy, 138, 0, palette.accent, 3);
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

export function drawBiomeTraps(ctx: CanvasRenderingContext2D, world: World): void {
  const hatch = getComicHatchPattern(ctx, '#060609', 7, 1.4);

  for (let i = 0; i < world.biomeTraps.length; i++) {
    const trap = world.biomeTraps[i];
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.kind === 'spikes') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      const sz = trap.radius * 0.78;
      ctx.fillStyle = '#121318';
      ctx.strokeStyle = trap.active ? '#d92638' : warning ? '#c9973e' : '#3a3d46';
      ctx.lineWidth = 2.4;
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      if (hatch) {
        ctx.fillStyle = hatch;
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      }
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);

      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * (trap.radius * 0.46);
          const py = sy * (trap.radius * 0.46);
          if (trap.active) {
            ctx.fillStyle = '#e5dfd2';
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px, py - 10);
            ctx.lineTo(px + 6, py + 5);
            ctx.lineTo(px - 6, py + 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = warning ? '#c9973e' : '#252830';
            ctx.fillRect(px - 3, py - 3, 6, 6);
          }
        }
      }
    } else if (trap.kind === 'lava_vent') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(220, 38, 38, 0.56)'
        : warning
          ? 'rgba(201, 151, 62, 0.28)'
          : 'rgba(14, 10, 10, 0.78)';
      ctx.strokeStyle = trap.active ? '#e5dfd2' : warning ? '#c9973e' : '#7f1d1d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (warning || trap.active) {
        drawRitualSigil(ctx, 0, 0, trap.radius * 0.78, 0, trap.active ? '#fde047' : '#c9973e', 1);
      }
    } else if (trap.kind === 'ice_patch') {
      ctx.fillStyle = 'rgba(46, 168, 147, 0.16)';
      ctx.strokeStyle = 'rgba(218, 213, 199, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3 + 0.25;
        const x = Math.cos(a) * trap.radius;
        const y = Math.sin(a) * trap.radius;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (trap.kind === 'acid_pool') {
      ctx.fillStyle = 'rgba(148, 174, 34, 0.22)';
      ctx.strokeStyle = '#b8cc2e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
      ctx.fill();
      if (hatch) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = hatch;
        ctx.fillRect(-trap.radius, -trap.radius, trap.radius * 2, trap.radius * 2);
        ctx.restore();
      }
      ctx.stroke();
    } else {
      // Abyssal Void Rift
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(190, 24, 71, 0.48)'
        : warning
          ? 'rgba(190, 24, 71, 0.2)'
          : 'rgba(10, 6, 14, 0.78)';
      ctx.strokeStyle = trap.active ? '#e5dfd2' : '#be1847';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -trap.radius);
      ctx.lineTo(trap.radius * 0.85, 0);
      ctx.lineTo(0, trap.radius);
      ctx.lineTo(-trap.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (warning || trap.active) {
        drawRitualSigil(ctx, 0, 0, trap.radius * 0.62, Math.PI * 0.25, '#e5dfd2', 1);
      }
    }
    ctx.restore();
  }
}
