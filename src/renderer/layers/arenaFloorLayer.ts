import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';

export function drawStyledFloor(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  const { width, height, floorDetails, isBonusRoom } = world.room;
  const wall = ARENA_CONFIG.wallThickness;
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;

  // 1. Coherent base floor surface
  ctx.fillStyle = isBonusRoom ? '#14101d' : palette.floorBase;
  ctx.fillRect(wall, wall, innerW, innerH);

  // 2. Aesthetic tint glaze + figure-ground contrast recession so actors pop in < 100ms
  ctx.fillStyle = theme.floorOverlay;
  ctx.fillRect(wall, wall, innerW, innerH);
  ctx.fillStyle = isBonusRoom ? 'rgba(6, 5, 12, 0.18)' : 'rgba(5, 7, 13, 0.24)';
  ctx.fillRect(wall, wall, innerW, innerH);

  // 3. Dramatic central pool of light with deeper perimeter falloff for arcade readability
  const cx = width * 0.5;
  const cy = height * 0.5;
  const floorGrad = ctx.createRadialGradient(cx, cy, 64, cx, cy, Math.max(width, height) * 0.62);
  floorGrad.addColorStop(0, isBonusRoom ? 'rgba(251, 191, 36, 0.08)' : 'rgba(255, 255, 255, 0.045)');
  floorGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0.06)');
  floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0.46)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(wall, wall, innerW, innerH);

  // 4. Distinct architectural floor motifs per Aesthetic Style (subdued so bullets always win)
  ctx.save();
  ctx.beginPath();
  ctx.rect(wall, wall, innerW, innerH);
  ctx.clip();
  ctx.globalAlpha = 0.78;

  if (theme.pattern === 'brutalism') {
    // Raw monolithic concrete seam blocks + subtle industrial hazard bands near perimeter
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1.5;
    for (let x = wall + 128; x < width - wall; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, wall);
      ctx.lineTo(x, height - wall);
      ctx.stroke();
    }
    for (let y = wall + 128; y < height - wall; y += 128) {
      ctx.beginPath();
      ctx.moveTo(wall, y);
      ctx.lineTo(width - wall, y);
      ctx.stroke();
    }
    // Corner amber hazard stripes
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.lineWidth = 5;
    for (let k = 0; k < 6; k++) {
      const off = k * 20;
      ctx.beginPath();
      ctx.moveTo(wall + off, wall + 16);
      ctx.lineTo(wall + 16 + off, wall);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(width - wall - off, height - wall - 16);
      ctx.lineTo(width - wall - 16 - off, height - wall);
      ctx.stroke();
    }
  } else if (theme.pattern === 'gothic') {
    // Pointed cathedral floor tracery & crimson ritual lines
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, wall + 20);
    ctx.lineTo(cx, height - wall - 20);
    ctx.moveTo(wall + 20, cy);
    ctx.lineTo(width - wall - 20, cy);
    ctx.stroke();

    // Gothic diamond cathedral rosette
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 160);
    ctx.lineTo(cx + 160, cy);
    ctx.lineTo(cx, cy + 160);
    ctx.lineTo(cx - 160, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();
  } else if (theme.pattern === 'cyberpunk') {
    // Glowing perimeter neon data rails + diagonal tech inlays
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(wall + 16, wall + 16, innerW - 32, innerH - 32);
    ctx.strokeStyle = 'rgba(255, 42, 133, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wall + 16, cy);
    ctx.lineTo(cx - 120, cy);
    ctx.lineTo(cx - 80, cy - 40);
    ctx.lineTo(cx + 80, cy - 40);
    ctx.lineTo(cx + 120, cy);
    ctx.lineTo(width - wall - 16, cy);
    ctx.stroke();
  } else if (theme.pattern === 'y2k') {
    // Sharp Y2K liquid-chrome chevrons & star vector crosshairs
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 210, cy - 55);
      ctx.lineTo(cx + dir * 155, cy);
      ctx.lineTo(cx + dir * 210, cy + 55);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.17)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 175, 68, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 175, 68, 0.22, 0, Math.PI * 2);
    ctx.stroke();
  } else if (theme.pattern === 'steampunk') {
    // Engraved brass clockwork gear & riveted copper border
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(wall + 14, wall + 14, innerW - 28, innerH - 28);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pulseClock * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, 120, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 82, 0, Math.PI * 2);
    ctx.stroke();
    for (let g = 0; g < 12; g++) {
      const a = (g * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 116, Math.sin(a) * 116);
      ctx.lineTo(Math.cos(a) * 134, Math.sin(a) * 134);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme.pattern === 'nanopunk') {
    // Hexagonal bio-circuit nodes on floor
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.13)';
    ctx.lineWidth = 1.5;
    const hexR = 64;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 8; col++) {
        if ((row + col) % 2 !== 0) continue;
        const hx = wall + 95 + col * 145;
        const hy = wall + 95 + row * 135;
        ctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3;
          const px = hx + Math.cos(a) * hexR;
          const py = hy + Math.sin(a) * hexR;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (theme.pattern === 'futurism') {
    // Aerospace chamfered titanium deck plates & luminous lane guides
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wall + 40, wall + 20);
    ctx.lineTo(width - wall - 40, wall + 20);
    ctx.moveTo(wall + 40, height - wall - 20);
    ctx.lineTo(width - wall - 40, height - wall - 20);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.08)';
    ctx.strokeRect(cx - 210, cy - 130, 420, 260);
  }

  // 5. Angular stone/plate details (never soft blobs)
  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    if (d.variant === 'stone') {
      ctx.fillStyle = palette.floorSubtle;
      ctx.fillRect(-d.size * 0.55, -d.size * 0.34, d.size * 1.1, d.size * 0.68);
    } else if (d.variant === 'crack') {
      ctx.strokeStyle = 'rgba(6, 6, 10, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-d.size * 0.5, 0);
      ctx.lineTo(0, -d.size * 0.22);
      ctx.lineTo(d.size * 0.5, d.size * 0.14);
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.floorAccent;
      ctx.fillRect(-2.5, -2.5, 5, 5);
    }
    ctx.restore();
  }

  // 6. Sharp inner perimeter shadow
  const shadowSize = 18;
  ctx.fillStyle = 'rgba(5, 5, 10, 0.4)';
  ctx.fillRect(wall, wall, innerW, shadowSize);
  ctx.fillRect(wall, wall, shadowSize * 0.7, innerH);
  ctx.fillRect(width - wall - shadowSize * 0.7, wall, shadowSize * 0.7, innerH);

  // 7. Boss Arena sigil
  if (world.room.isBossRoom) {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 148, cy);
    ctx.lineTo(cx + 148, cy);
    ctx.moveTo(cx, cy - 148);
    ctx.lineTo(cx, cy + 148);
    ctx.stroke();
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
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, d.radius);
      g.addColorStop(0, d.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'slash') {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-d.radius, -3);
      ctx.lineTo(d.radius, 3);
      ctx.stroke();
    } else if (d.kind === 'crack') {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-d.radius * 0.8, -d.radius * 0.4);
      ctx.lineTo(0, 0);
      ctx.lineTo(d.radius * 0.8, d.radius * 0.3);
      ctx.moveTo(0, 0);
      ctx.lineTo(-d.radius * 0.3, d.radius * 0.7);
      ctx.stroke();
    } else {
      // Sharp angular battle splatter
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(d.radius * 0.7, 0);
      ctx.lineTo(0, d.radius * 0.45);
      ctx.lineTo(-d.radius * 0.65, d.radius * 0.2);
      ctx.lineTo(-d.radius * 0.4, -d.radius * 0.55);
      ctx.lineTo(d.radius * 0.35, -d.radius * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawBiomeTraps(ctx: CanvasRenderingContext2D, world: World): void {
  for (let i = 0; i < world.biomeTraps.length; i++) {
    const trap = world.biomeTraps[i];
    ctx.save();
    ctx.translate(trap.x, trap.y);

    if (trap.kind === 'spikes') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = trap.active ? '#f43f5e' : warning ? '#f59e0b' : '#3f3f46';
      ctx.lineWidth = 2;
      ctx.fillRect(-trap.radius * 0.78, -trap.radius * 0.78, trap.radius * 1.56, trap.radius * 1.56);
      ctx.strokeRect(-trap.radius * 0.78, -trap.radius * 0.78, trap.radius * 1.56, trap.radius * 1.56);

      for (let sx = -1; sx <= 1; sx++) {
        for (let sy = -1; sy <= 1; sy++) {
          const px = sx * (trap.radius * 0.46);
          const py = sy * (trap.radius * 0.46);
          if (trap.active) {
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(px, py - 10);
            ctx.lineTo(px + 6, py + 5);
            ctx.lineTo(px - 6, py + 5);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = warning ? '#f59e0b' : '#27272a';
            ctx.fillRect(px - 3, py - 3, 6, 6);
          }
        }
      }
    } else if (trap.kind === 'lava_vent') {
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(249, 115, 22, 0.55)'
        : warning
          ? 'rgba(249, 115, 22, 0.24)'
          : 'rgba(20, 8, 6, 0.55)';
      ctx.strokeStyle = trap.active ? '#fde047' : '#ea580c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (trap.kind === 'ice_patch') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 1.8;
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
      ctx.fillStyle = 'rgba(132, 204, 22, 0.22)';
      ctx.strokeStyle = 'rgba(163, 230, 53, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, trap.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Void Rift
      const cycle = trap.cycleTimer % 3.6;
      const warning = cycle >= 1.55 && cycle < 2.2;
      ctx.fillStyle = trap.active
        ? 'rgba(236, 72, 153, 0.45)'
        : warning
          ? 'rgba(168, 85, 247, 0.24)'
          : 'rgba(15, 6, 26, 0.6)';
      ctx.strokeStyle = trap.active ? '#f43f5e' : '#a855f7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -trap.radius);
      ctx.lineTo(trap.radius * 0.85, 0);
      ctx.lineTo(0, trap.radius);
      ctx.lineTo(-trap.radius * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
