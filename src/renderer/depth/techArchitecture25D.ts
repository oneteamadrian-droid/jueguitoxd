/**
 * Act I (`tech` — Bastión Quebrado) Solid 2.5D Architecture:
 * Physical 3-plane bevelled forged-steel walls, north bulkhead modules, pillars, wallBlocks,
 * and tactical prop material overlays — ZERO flat cartoon `INK` box outlines.
 * Emissive conduit slits (`#67e8f9` / `#fbbf24`) exceed bloom threshold `0.62` cleanly.
 */
import { ARENA_CONFIG, type BiomePalette } from '../../core/config';
import type { ObstacleRect, RoomLayout } from '../../core/types';
import type { ObstaclePropVariant } from '../layers/arenaPropsLayer';
import type { RoomArchitectureDescriptor } from './biomeArchitectureBake';
import { DEPTH_25D } from './depth25DMetrics';
import { getBrushedSteelPattern } from './techBiomeMaterialBake';

function drawCornerBolts(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, inset = 6): void {
  if (w < inset * 3 || h < inset * 3) return;
  const pts = [
    [x + inset, y + inset],
    [x + w - inset, y + inset],
    [x + inset, y + h - inset],
    [x + w - inset, y + h - inset],
  ];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = '#070a10';
    ctx.fillRect(pts[i][0] - 1.5, pts[i][1] - 1.5, 3, 3);
    ctx.fillStyle = 'rgba(182, 212, 240, 0.28)';
    ctx.fillRect(pts[i][0] - 1, pts[i][1] - 1, 1.4, 1.4);
  }
}

export function drawTechNorthWallModules25D(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  desc: RoomArchitectureDescriptor,
  parapetH: number,
  facadeH: number,
): void {
  const wt = ARENA_CONFIG.wallThickness;
  const gate = room.exitGate;
  const spacing = 148;
  const startX = wt + 74;
  const useAmber = desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate';
  const emissive = useAmber ? '#fb923c' : '#38bdf8';

  for (let mx = startX; mx < room.width - wt - 74; mx += spacing) {
    if (gate.direction === 'north' && mx > gate.x - 44 && mx < gate.x + gate.width + 44) continue;
    if (room.wallBlocks.some((wb) => wb.y <= wt + 12 && mx > wb.x - 32 && mx < wb.x + wb.w + 32)) continue;

    const bx = mx - 26;
    const by = parapetH + 2;
    const bw = 52;
    const bh = Math.max(10, facadeH - 2);

    // Recessed industrial bulkhead bay (no black cartoon stroke)
    ctx.fillStyle = '#0a0f18';
    ctx.fillRect(bx, by, bw, bh);
    // Flanking structural buttress ribs
    ctx.fillStyle = '#1f2836';
    ctx.fillRect(bx - 5, by, 5, bh);
    ctx.fillRect(bx + bw, by, 5, bh);
    ctx.fillStyle = 'rgba(180, 212, 242, 0.22)';
    ctx.fillRect(bx - 5, by, 5, 1);
    ctx.fillRect(bx + bw, by, 5, 1);

    // Cooling louver slats
    ctx.fillStyle = '#161e2b';
    for (let ly = by + 4; ly < by + bh - 6; ly += 4) {
      ctx.fillRect(bx + 5, ly, bw - 10, 2);
    }

    // Tight high-contrast emissive conduit slit (0.88 alpha to trigger Pixi bloom cleanly)
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = emissive;
    ctx.fillRect(bx + 10, by + Math.max(3, bh - 7), 20, 2.4);
    ctx.fillRect(bx + bw - 14, by + 4, 4.5, 2.4);
    ctx.restore();
  }
}

export function drawTechPerimeterWalls25D(
  ctx: CanvasRenderingContext2D,
  room: RoomLayout,
  desc: RoomArchitectureDescriptor,
  parapetH: number,
  facadeH: number,
): void {
  const { width, height } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const steel = getBrushedSteelPattern(ctx);

  // Outer perimeter base chassis
  ctx.fillStyle = '#0d121a';
  ctx.fillRect(0, 0, width, wt);
  ctx.fillRect(0, height - wt, width, wt);
  ctx.fillRect(0, 0, wt, height);
  ctx.fillRect(width - wt, 0, wt, height);

  // Plane 1: Elevated forged-steel parapet top caps (#182030)
  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, width, parapetH);
  ctx.fillRect(0, height - wt + 4, width, wt - 4);
  ctx.fillRect(0, 0, wt - 6, height);
  ctx.fillRect(width - wt + 6, 0, wt - 6, height);
  if (steel) {
    ctx.save();
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = steel;
    ctx.fillRect(0, 0, width, parapetH);
    ctx.fillRect(0, height - wt + 4, width, wt - 4);
    ctx.fillRect(0, 0, wt - 6, height);
    ctx.fillRect(width - wt + 6, 0, wt - 6, height);
    ctx.restore();
  }

  // Armor expansion joints across top parapet
  ctx.fillStyle = 'rgba(4, 7, 12, 0.8)';
  for (let mx = wt + 64; mx < width - wt - 16; mx += 64) {
    ctx.fillRect(mx, 0, 2, parapetH);
    ctx.fillRect(mx, height - wt + 4, 2, wt - 4);
  }
  for (let my = wt + 64; my < height - wt - 16; my += 64) {
    ctx.fillRect(0, my, wt - 6, 2);
    ctx.fillRect(width - wt + 6, my, wt - 6, 2);
  }

  // Plane 2: Deep shadowed extruded vertical north wall facade (#070a11) with structural ribs
  const fg = ctx.createLinearGradient(0, parapetH, 0, wt);
  fg.addColorStop(0, '#0f1624');
  fg.addColorStop(0.45, '#070a11');
  fg.addColorStop(1, '#03050a');
  ctx.fillStyle = fg;
  ctx.fillRect(wt - 6, parapetH, innerW + 12, facadeH);
  ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
  for (let rx = wt + 32; rx < width - wt - 24; rx += 64) {
    ctx.fillRect(rx, parapetH + 1, 4, facadeH - 2);
  }

  // Subtle vertical ribs along west/east interior cliff edges
  ctx.fillStyle = '#070a11';
  ctx.fillRect(wt - 6, wt, 6, innerH);
  ctx.fillRect(width - wt, wt, 6, innerH);

  drawTechNorthWallModules25D(ctx, room, desc, parapetH, facadeH);

  // Razor-crisp 1.5px specular top-lip catch-light (#7dd3fc / #94a3b8 @ 0.75 alpha)
  ctx.fillStyle = 'rgba(125, 211, 252, 0.75)';
  ctx.fillRect(wt - 6, parapetH - 1.5, innerW + 12, 1.5);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.fillRect(wt - 6, wt, 1.5, innerH);
  ctx.fillRect(width - wt + 4.5, wt, 1.5, innerH);
  ctx.fillRect(wt - 6, height - wt + 4, innerW + 12, 1.5);

  // Plane 3: Dark AO floor contact seam
  ctx.fillStyle = 'rgba(2, 4, 9, 0.88)';
  ctx.fillRect(wt, wt - 1, innerW, 2);
}

export function drawTechExtrudedWallBlock25D(
  ctx: CanvasRenderingContext2D,
  b: ObstacleRect,
  roomW: number,
  roomH: number,
  wallThickness: number,
  _palette: BiomePalette,
  accentHex = '#67e8f9',
  transparentVoid = false,
): void {
  const tW = b.x <= wallThickness + 2;
  const tE = b.x + b.w >= roomW - wallThickness - 2;
  const tN = b.y <= wallThickness + 2;
  const tS = b.y + b.h >= roomH - wallThickness - 2;
  const ex = tW ? 0 : b.x;
  const ey = tN ? 0 : b.y;
  const ew = (tE ? roomW : b.x + b.w) - ex;
  const eh = (tS ? roomH : b.y + b.h) - ey;
  const steel = getBrushedSteelPattern(ctx);

  const faceH = tS ? 0 : Math.min(26, Math.max(16, Math.round(wallThickness * 0.52)));
  const capH = Math.max(8, eh - faceH);

  // Plane 1: Bevelled forged-steel top cap (#182030)
  ctx.fillStyle = '#182030';
  ctx.fillRect(ex, ey, ew, capH);
  if (steel) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = steel;
    ctx.fillRect(ex, ey, ew, capH);
    ctx.restore();
  }
  if (ew > 24 && capH > 20) {
    ctx.fillStyle = '#121926';
    ctx.fillRect(ex + 6, ey + 6, ew - 12, capH - 12);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.fillRect(ex + 6, ey + 6, ew - 12, 1.2);
    drawCornerBolts(ctx, ex, ey, ew, capH, 6);
  }

  // Plane 2: Deep shadowed extruded vertical front facade (#070a11) with ribs & emissive slit
  if (faceH > 0) {
    const fy = ey + capH;
    const fg = ctx.createLinearGradient(0, fy, 0, fy + faceH);
    fg.addColorStop(0, '#0e1522');
    fg.addColorStop(0.5, '#070a11');
    fg.addColorStop(1, '#03050a');
    ctx.fillStyle = fg;
    ctx.fillRect(b.x, fy, b.w, faceH);

    // Structural vertical buttress ribs (#1e293b @ 0.65)
    for (let rx = b.x + 18; rx < b.x + b.w - 14; rx += 42) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
      ctx.fillRect(rx, fy, 5, faceH - 1);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.fillRect(rx, fy, 1.2, faceH - 2);
    }

    // Tight high-contrast emissive conduit slit (0.88 alpha for bloom)
    if (b.w >= 48) {
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = accentHex;
      ctx.fillRect(b.x + Math.round(b.w * 0.25), fy + Math.round(faceH * 0.48), Math.min(28, Math.round(b.w * 0.5)), 2.4);
      ctx.restore();
    }

    // Razor-crisp 1.5px top facade cold specular bevel
    ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.fillRect(b.x, fy - 1.5, b.w, 1.5);

    // Plane 3: Dark AO contact line at floor base
    ctx.fillStyle = 'rgba(2, 4, 8, 0.92)';
    ctx.fillRect(b.x, b.y + b.h - 1.5, b.w, 2);
  }

  // Recessed interior abyss shaft on large L/T/Cross cutout blocks
  const rim = Math.max(24, wallThickness - 8);
  const vx = tW ? 0 : b.x + rim;
  const vy = tN ? 0 : b.y + rim;
  const vr = tE ? roomW : b.x + b.w - rim;
  const vb = tS ? roomH : b.y + b.h - rim;
  if (vr - vx >= 44 && vb - vy >= 44) {
    if (transparentVoid) {
      ctx.clearRect(vx, vy, vr - vx, vb - vy);
    } else {
      ctx.fillStyle = '#04070d';
      ctx.fillRect(vx, vy, vr - vx, vb - vy);
    }
    ctx.fillStyle = 'rgba(150, 182, 216, 0.12)';
    ctx.fillRect(vx, vb - 1, vr - vx, 1);
    ctx.fillRect(vr - 1, vy, 1, vb - vy);
  }

  // Subtle metallic outer bevel along exposed edges (zero cartoon INK outline)
  ctx.fillStyle = 'rgba(182, 212, 240, 0.24)';
  if (!tN) ctx.fillRect(b.x, b.y, b.w, 1.4);
  if (!tW) ctx.fillRect(b.x, b.y, 1.2, capH);
  ctx.fillStyle = 'rgba(3, 6, 12, 0.75)';
  if (!tE) ctx.fillRect(b.x + b.w - 1.4, b.y, 1.4, eh);
}

export function drawTechExtrudedPillar25D(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  variant: ObstaclePropVariant,
  _palette: BiomePalette,
  occluded: boolean,
  clock: number,
): void {
  const extrudeH = variant === 'monolith' ? DEPTH_25D.monolithExtrudeH : variant === 'pillar' ? DEPTH_25D.pillarExtrudeH : DEPTH_25D.crateExtrudeH;
  const topY = rect.y - extrudeH;
  const facadeTop = rect.y + rect.h - extrudeH;
  const steel = getBrushedSteelPattern(ctx);
  const emissive = variant === 'monolith' ? '#67e8f9' : variant === 'crate' ? '#fbbf24' : '#38bdf8';
  const pulse = 0.72 + 0.28 * Math.sin(clock * 3.1 + rect.x * 0.04 + rect.y * 0.03);

  ctx.save();
  // Grounded soft contact shadow + directional cast base
  ctx.fillStyle = 'rgba(2, 4, 9, 0.56)';
  ctx.fillRect(rect.x - 4, rect.y + rect.h - 6, rect.w + 16, 14);
  ctx.fillStyle = 'rgba(2, 4, 9, 0.34)';
  ctx.fillRect(rect.x + 6, rect.y + 4, rect.w + 8, rect.h + 10);

  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;

  // Plane 2: Deep shadowed vertical steel facade (#070a11)
  const fg = ctx.createLinearGradient(0, facadeTop, 0, rect.y + rect.h);
  fg.addColorStop(0, variant === 'monolith' ? '#121b2b' : variant === 'crate' ? '#1a202c' : '#101724');
  fg.addColorStop(0.55, '#070a11');
  fg.addColorStop(1, '#03050a');
  ctx.fillStyle = fg;
  ctx.fillRect(rect.x, facadeTop, rect.w, extrudeH);

  // Structural ribs/buttresses (#1e293b @ 0.65)
  const ribSpacing = rect.w >= 72 ? 24 : Math.max(16, Math.floor(rect.w * 0.45));
  for (let rx = rect.x + 8; rx < rect.x + rect.w - 8; rx += ribSpacing) {
    ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
    ctx.fillRect(rx, facadeTop + 2, 4, extrudeH - 4);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.fillRect(rx, facadeTop + 2, 1.2, extrudeH - 4);
  }

  // Tight emissive conduit strip (0.88 peak alpha to trigger Pixi bloom cleanly)
  const slitW = Math.min(rect.w - 14, Math.max(12, Math.round(rect.w * 0.46)));
  const slitX = rect.x + Math.round((rect.w - slitW) * 0.5);
  const slitY = facadeTop + Math.round(extrudeH * 0.46);
  ctx.fillStyle = '#03050a';
  ctx.fillRect(slitX - 2, slitY - 1.5, slitW + 4, 5.5);
  ctx.save();
  ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * Math.min(0.92, 0.88 * pulse);
  ctx.fillStyle = variant === 'crate' ? '#fb923c' : emissive;
  ctx.fillRect(slitX, slitY, slitW, 2.6);
  ctx.restore();

  // Plane 1: Elevated matte forged-steel top cap (#182030) with recessed inner hatch
  ctx.fillStyle = variant === 'monolith' ? '#182234' : variant === 'crate' ? '#202633' : '#182030';
  ctx.fillRect(rect.x, topY, rect.w, rect.h);
  if (steel) {
    ctx.save();
    ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * 0.45;
    ctx.fillStyle = steel;
    ctx.fillRect(rect.x, topY, rect.w, rect.h);
    ctx.restore();
  }
  if (rect.w > 22 && rect.h > 22) {
    ctx.fillStyle = '#111724';
    ctx.fillRect(rect.x + 5, topY + 5, rect.w - 10, rect.h - 10);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.fillRect(rect.x + 5, topY + 5, rect.w - 10, 1.2);
    // Compact vent louvers on larger monoliths/pillars
    if (rect.h >= 40) {
      ctx.fillStyle = '#070b12';
      const ly = topY + Math.round(rect.h * 0.34);
      ctx.fillRect(rect.x + 10, ly, rect.w - 20, 2.5);
      ctx.fillRect(rect.x + 10, ly + 6, rect.w - 20, 2.5);
    }
    drawCornerBolts(ctx, rect.x, topY, rect.w, rect.h, 5);
  }

  // Razor-crisp 1.5px specular catch-light along north/top edge + bevel lip between cap & facade
  ctx.fillStyle = 'rgba(125, 211, 252, 0.74)';
  ctx.fillRect(rect.x, topY, rect.w, 1.5);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.fillRect(rect.x, topY, 1.4, rect.h + extrudeH - 1);
  ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
  ctx.fillRect(rect.x, facadeTop - 1.5, rect.w, 1.5);

  // Plane 3: Dark AO base contact rim + shadowed east rim
  ctx.fillStyle = 'rgba(3, 5, 10, 0.85)';
  ctx.fillRect(rect.x + rect.w - 1.5, topY, 1.5, rect.h + extrudeH);
  ctx.fillRect(rect.x, rect.y + rect.h - 1.5, rect.w, 2);
  ctx.restore();
}

/** Metallic top bevel, corner bolts, base AO, and emissive core slit overlay for `tech` tactical props. */
export function drawTechPropMaterialOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accentColor: string,
  pulse01 = 0.85,
): void {
  // Crisp north catch-light + side bevel
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillRect(x, y, w, 1.5);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.fillRect(x, y, 1.2, h);
  // Dark AO base contact rim
  ctx.fillStyle = 'rgba(2, 4, 9, 0.88)';
  ctx.fillRect(x, y + h - 1.5, w, 2);
  drawCornerBolts(ctx, x, y, w, h, 4);
  if (w >= 18 && h >= 18) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, Math.min(1, pulse01));
    ctx.fillStyle = accentColor;
    ctx.fillRect(x + Math.round(w * 0.25), y + Math.round(h * 0.56), Math.max(8, Math.round(w * 0.5)), 2.2);
    ctx.restore();
  }
}
