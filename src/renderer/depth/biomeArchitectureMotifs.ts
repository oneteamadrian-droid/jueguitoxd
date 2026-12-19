/**
 * Biome-specific architectural inlays & 2.5D north-wall fixture modules used by biomeArchitectureBake.ts.
 * Pure visual-hash rendering (zero simulation RNG mutations, strictly deterministic).
 */
import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { RoomLayout } from '../../core/types';
import { getExtrudedArchitectureColors } from '../layers/architectExtrusionLayer';
import type { RoomArchitectureDescriptor } from './biomeArchitectureBake';
import { hashUnitFloat } from './depth25DMetrics';

export function drawBiomeFloorInlays(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  desc: RoomArchitectureDescriptor,
  palette: BiomePalette,
  seed: number,
): void {
  const w = ARENA_CONFIG.wallThickness;
  const innerW = room.width - w * 2;
  const innerH = room.height - w * 2;
  const cx = room.width * 0.5;
  const cy = room.height * 0.5;
  const t = desc.theme;

  ctx.save();
  if (t === 'tech_server_vault') {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 2.4;
    for (const fy of [w + innerH * 0.25, cy, room.height - w - innerH * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(w + 48, fy);
      ctx.lineTo(room.width - w - 48, fy);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(w + 26, w + 26, innerW - 52, innerH - 52);
  } else if (t === 'tech_maintenance_bay' || t === 'tech_reactor_gallery') {
    ctx.strokeStyle = 'rgba(194, 108, 56, 0.24)';
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 14]);
    ctx.strokeRect(w + 34, w + 34, innerW - 68, innerH - 68);
    ctx.setLineDash([]);
    if (t === 'tech_reactor_gallery') {
      ctx.strokeStyle = 'rgba(201, 151, 62, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.arc(cx, cy, 168, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (t === 'tech_outskirts_gate' || t === 'sanctuary_courtyard') {
    ctx.fillStyle = 'rgba(229, 223, 210, 0.04)';
    ctx.fillRect(w + 24, w + 24, innerW - 48, innerH - 48);
    ctx.strokeStyle = 'rgba(201, 151, 62, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 64, cy + Math.sin(a) * 64);
      ctx.lineTo(cx + Math.cos(a) * 114, cy + Math.sin(a) * 114);
      ctx.stroke();
    }
  } else if (desc.biomeId === 'lava') {
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.24)';
    ctx.lineWidth = 3.2;
    for (let f = 0; f < 5; f++) {
      const fx = w + 100 + hashUnitFloat(seed, 30 + f) * (innerW - 200);
      const fy = w + 90 + hashUnitFloat(seed, 50 + f) * (innerH - 180);
      ctx.beginPath();
      ctx.moveTo(fx - 46, fy - 12);
      ctx.lineTo(fx - 10, fy + 8);
      ctx.lineTo(fx + 22, fy - 6);
      ctx.lineTo(fx + 54, fy + 14);
      ctx.stroke();
    }
    if (t === 'lava_basalt_bridge' || t === 'lava_slag_foundry') {
      ctx.strokeStyle = 'rgba(201, 151, 62, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(w + 28, cy - 52, innerW - 56, 104);
    }
  } else if (desc.biomeId === 'ice') {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.19)';
    ctx.lineWidth = 1.8;
    for (let c = 0; c < 6; c++) {
      const sx = w + 80 + hashUnitFloat(seed, 80 + c) * (innerW - 160);
      const sy = w + 80 + hashUnitFloat(seed, 95 + c) * (innerH - 160);
      ctx.beginPath();
      ctx.moveTo(sx - 52, sy + 14);
      ctx.lineTo(sx, sy - 6);
      ctx.lineTo(sx + 48, sy + 18);
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx + 16, sy - 42);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(218, 240, 252, 0.2)';
    ctx.beginPath();
    for (let s = 0; s < 6; s++) {
      const a = (s * Math.PI) / 3;
      const hx = cx + Math.cos(a) * 86;
      const hy = cy + Math.sin(a) * 86;
      if (s === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (desc.biomeId === 'toxic') {
    ctx.strokeStyle = 'rgba(163, 210, 62, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w + 54, w + innerH * 0.27);
    ctx.lineTo(room.width - w - 54, w + innerH * 0.27);
    ctx.moveTo(w + 54, w + innerH * 0.73);
    ctx.lineTo(room.width - w - 54, w + innerH * 0.73);
    ctx.stroke();
    ctx.fillStyle = 'rgba(132, 204, 22, 0.085)';
    for (let m = 0; m < 6; m++) {
      const mx = w + 70 + hashUnitFloat(seed, 120 + m) * (innerW - 140);
      const my = w + 70 + hashUnitFloat(seed, 140 + m) * (innerH - 140);
      ctx.beginPath();
      ctx.ellipse(mx, my, 32, 18, hashUnitFloat(seed, 160 + m) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 134, 0, Math.PI * 2);
    ctx.arc(cx, cy, 88, 0.4, Math.PI * 1.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 219, 208, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cx - 180, cy);
    ctx.lineTo(cx + 180, cy);
    ctx.moveTo(cx, cy - 130);
    ctx.lineTo(cx, cy + 130);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawExtrudedNorthWallModules(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  desc: RoomArchitectureDescriptor,
  palette: BiomePalette,
  parapetH: number,
  facadeH: number,
): void {
  const w = ARENA_CONFIG.wallThickness;
  const gate = room.exitGate;
  const spacing = 148;
  const startX = w + 74;

  for (let mx = startX; mx < room.width - w - 74; mx += spacing) {
    if (gate.direction === 'north' && mx > gate.x - 42 && mx < gate.x + gate.width + 42) continue;
    if (room.wallBlocks.some((wb) => wb.y <= w + 12 && mx > wb.x - 32 && mx < wb.x + wb.w + 32)) continue;

    const topY = parapetH + 2;
    const archColors = getExtrudedArchitectureColors(room.biomeId);
    ctx.save();
    if (desc.northFixtureKind === 'server_rack') {
      ctx.fillStyle = '#070c17';
      ctx.fillRect(mx - 22, topY + 2, 44, facadeH - 4);
      ctx.strokeStyle = archColors.rimStrokeHex;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx - 22, topY + 2, 44, facadeH - 4);
      ctx.fillStyle = archColors.insetStrokeHex;
      ctx.fillRect(mx - 18, topY + 6, 36, 4);
      ctx.fillRect(mx - 18, topY + 13, 36, 4);
      ctx.fillStyle = desc.trimAccent;
      ctx.fillRect(mx - 15, topY + 7, 6, 2);
      ctx.fillRect(mx + 6, topY + 14, 8, 2);
    } else if (desc.northFixtureKind === 'furnace_grate') {
      ctx.fillStyle = '#120808';
      ctx.beginPath();
      ctx.arc(mx, topY + facadeH - 2, 18, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
      ctx.beginPath();
      ctx.arc(mx, topY + facadeH - 2, 13, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3f2e2b';
      ctx.lineWidth = 2.4;
      for (let b = -10; b <= 10; b += 6.5) {
        ctx.beginPath();
        ctx.moveTo(mx + b, topY + 5);
        ctx.lineTo(mx + b, topY + facadeH - 2);
        ctx.stroke();
      }
    } else if (desc.northFixtureKind === 'frost_arch') {
      ctx.fillStyle = '#0e1924';
      ctx.beginPath();
      ctx.moveTo(mx - 20, topY + facadeH - 1);
      ctx.lineTo(mx - 14, topY + 4);
      ctx.lineTo(mx, topY);
      ctx.lineTo(mx + 14, topY + 4);
      ctx.lineTo(mx + 20, topY + facadeH - 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.44)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (desc.northFixtureKind === 'bio_pipe') {
      ctx.fillStyle = '#0f160d';
      ctx.fillRect(mx - 12, topY, 24, facadeH - 2);
      ctx.strokeStyle = archColors.rimStrokeHex;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx - 12, topY, 24, facadeH - 2);
      ctx.fillStyle = 'rgba(163, 210, 62, 0.42)';
      ctx.fillRect(mx - 7, topY + facadeH - 7, 14, 5);
    } else if (desc.northFixtureKind === 'astral_niche') {
      ctx.fillStyle = '#0b0711';
      ctx.fillRect(mx - 16, topY + 2, 32, facadeH - 4);
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, topY + 5);
      ctx.lineTo(mx + 8, topY + facadeH * 0.5);
      ctx.lineTo(mx, topY + facadeH - 5);
      ctx.lineTo(mx - 8, topY + facadeH * 0.5);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.fillStyle = archColors.topFillHex;
      ctx.fillRect(mx - 14, topY, 28, facadeH - 1);
      ctx.strokeStyle = archColors.rimStrokeHex;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx - 14, topY, 28, facadeH - 1);
      ctx.fillStyle = desc.trimAccent;
      ctx.fillRect(mx - 5, topY + 5, 10, 6);
    }
    ctx.restore();
  }
}
