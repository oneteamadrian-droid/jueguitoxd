/**
 * Monumental 2.5D Architecture, Sculpted Biome Pillars & Imposing Gate Archways (All 5 Biomes).
 * Replaces flat boxes and cartoon `INK` outlines with 3-plane sculpted silhouettes, chamfered
 * corner pilasters, stepped buttresses, layered cornices, crisp specular catch-lights, and
 * biome-matched emissive vents/slits — preserving exact collision/hitbox rects untouched.
 */
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { BiomeId, ExitGate, ObstacleRect, RoomLayout } from '../../core/types';
import type { PhysicalRouteDoor } from '../../core/world/runDoors';
import type { ObstaclePropVariant } from '../layers/arenaPropsLayer';
import { isOccultRoomStyle } from '../layers/roomAtmosphere';
import { drawRitualSigil } from '../layers/sigilArt';
import { getBiomeFloorTilePattern } from './allBiomesMaterialBake';
import type { RoomArchitectureDescriptor } from './biomeArchitectureBake';
import { DEPTH_25D } from './depth25DMetrics';
import { drawTechExtrudedPillar25D, drawTechExtrudedWallBlock25D, drawTechPerimeterWalls25D } from './techArchitecture25D';

export type BiomePillarStyle = 'reactor_column' | 'obsidian_brazier' | 'crystal_obelisk' | 'bio_pylon' | 'void_monolith';

export interface BiomeMonumentalProfile {
  readonly biomeId: BiomeId;
  readonly parapetTopHex: string;
  readonly parapetInnerHex: string;
  readonly facadeTopHex: string;
  readonly facadeMidHex: string;
  readonly facadeBaseHex: string;
  readonly ribHex: string;
  readonly specularRimRgba: string;
  readonly emissiveHex: string;
  readonly emissiveCoreHex: string;
  readonly pillarStyle: BiomePillarStyle;
  readonly gateLintelHex: string;
  readonly gateLockedHex: string;
  readonly gateUnlockedHex: string;
}

export const BIOME_MONUMENTAL_PROFILES: Readonly<Record<BiomeId, BiomeMonumentalProfile>> = {
  tech: {
    biomeId: 'tech', parapetTopHex: '#182030', parapetInnerHex: '#111724', facadeTopHex: '#0f1624',
    facadeMidHex: '#070a11', facadeBaseHex: '#03050a', ribHex: '#1e293b', specularRimRgba: 'rgba(125, 211, 252, 0.75)',
    emissiveHex: '#38bdf8', emissiveCoreHex: '#e0f2fe', pillarStyle: 'reactor_column',
    gateLintelHex: '#1a2334', gateLockedHex: '#ef4444', gateUnlockedHex: '#38bdf8',
  },
  lava: {
    biomeId: 'lava', parapetTopHex: '#1f1210', parapetInnerHex: '#140b0a', facadeTopHex: '#190c0a',
    facadeMidHex: '#0e0606', facadeBaseHex: '#070303', ribHex: '#2c1714', specularRimRgba: 'rgba(251, 146, 60, 0.62)',
    emissiveHex: '#ea580c', emissiveCoreHex: '#fde047', pillarStyle: 'obsidian_brazier',
    gateLintelHex: '#221310', gateLockedHex: '#f59e0b', gateUnlockedHex: '#fde047',
  },
  ice: {
    biomeId: 'ice', parapetTopHex: '#112238', parapetInnerHex: '#0b1626', facadeTopHex: '#0d1b2e',
    facadeMidHex: '#07101d', facadeBaseHex: '#030811', ribHex: '#1a3250', specularRimRgba: 'rgba(186, 230, 253, 0.78)',
    emissiveHex: '#38bdf8', emissiveCoreHex: '#e0f2fe', pillarStyle: 'crystal_obelisk',
    gateLintelHex: '#132742', gateLockedHex: '#f43f5e', gateUnlockedHex: '#7dd3fc',
  },
  toxic: {
    biomeId: 'toxic', parapetTopHex: '#152016', parapetInnerHex: '#0d150e', facadeTopHex: '#121b13',
    facadeMidHex: '#09100a', facadeBaseHex: '#040805', ribHex: '#213021', specularRimRgba: 'rgba(190, 242, 100, 0.56)',
    emissiveHex: '#65a30d', emissiveCoreHex: '#d9f99d', pillarStyle: 'bio_pylon',
    gateLintelHex: '#182419', gateLockedHex: '#f59e0b', gateUnlockedHex: '#a3e635',
  },
  void: {
    biomeId: 'void', parapetTopHex: '#160d26', parapetInnerHex: '#0d0719', facadeTopHex: '#120a21',
    facadeMidHex: '#090512', facadeBaseHex: '#04020a', ribHex: '#251540', specularRimRgba: 'rgba(216, 180, 254, 0.68)',
    emissiveHex: '#a855f7', emissiveCoreHex: '#fde68a', pillarStyle: 'void_monolith',
    gateLintelHex: '#1a102e', gateLockedHex: '#e11d48', gateUnlockedHex: '#fde68a',
  },
};

export function getBiomeMonumentalProfile(biomeId: BiomeId): BiomeMonumentalProfile {
  return BIOME_MONUMENTAL_PROFILES[biomeId] ?? BIOME_MONUMENTAL_PROFILES.tech;
}

function drawChamferedPilaster(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, prof: BiomeMonumentalProfile): void {
  const c = Math.min(4, Math.floor(Math.min(w, h) * 0.25));
  ctx.fillStyle = prof.parapetTopHex;
  ctx.beginPath();
  ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.lineTo(x, y + c);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(x + c, y, w - c * 2, 1.4);
  ctx.fillStyle = 'rgba(2, 3, 7, 0.78)'; ctx.fillRect(x + c, y + h - 1.4, w - c * 2, 1.4);
}

function drawNorthMonumentalModule(ctx: CanvasRenderingContext2D, mx: number, parapetH: number, facadeH: number, prof: BiomeMonumentalProfile): void {
  const by = parapetH + 2;
  const bh = Math.max(10, facadeH - 2);
  ctx.fillStyle = prof.ribHex; ctx.fillRect(mx - 28, by, 6, bh); ctx.fillRect(mx + 22, by, 6, bh);
  ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(mx - 28, by, 6, 1.2); ctx.fillRect(mx + 22, by, 6, 1.2);
  ctx.fillStyle = prof.facadeBaseHex; ctx.fillRect(mx - 22, by + 1, 44, bh - 2);

  if (prof.biomeId === 'lava') {
    ctx.fillStyle = prof.emissiveHex; ctx.globalAlpha = 0.85; ctx.fillRect(mx - 15, by + bh - 8, 30, 5);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(mx - 9, by + bh - 6.5, 18, 2); ctx.globalAlpha = 1;
    ctx.fillStyle = '#261412'; for (let bx = mx - 12; bx <= mx + 12; bx += 6) ctx.fillRect(bx, by + 2, 2.2, bh - 3);
  } else if (prof.biomeId === 'ice') {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath(); ctx.moveTo(mx - 14, by + bh - 1); ctx.lineTo(mx, by + 2); ctx.lineTo(mx + 14, by + bh - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(mx - 1.5, by + 4, 3, bh - 6);
  } else if (prof.biomeId === 'toxic') {
    ctx.fillStyle = '#182419'; ctx.fillRect(mx - 14, by + 1, 28, bh - 2);
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(mx - 8, by + 3, 16, bh - 6);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(mx - 2, by + 4, 4, bh - 8);
  } else {
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(mx - 2, by + 3, 4, bh - 6);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(mx - 7, by + Math.round(bh * 0.48), 14, 1.8);
  }
}

/** Draws sculpted 3-plane stepped perimeter walls & corner pilasters for all 5 biomes. */
export function drawMonumentalPerimeterWalls25D(
  ctx: CanvasRenderingContext2D, room: RoomLayout, desc: RoomArchitectureDescriptor, parapetH: number, facadeH: number,
): void {
  const { width, height, biomeId } = room;
  const wt = ARENA_CONFIG.wallThickness;
  const prof = getBiomeMonumentalProfile(biomeId);

  if (biomeId === 'tech' && !room.isBonusRoom) {
    drawTechPerimeterWalls25D(ctx, room, desc, parapetH, facadeH);
    drawChamferedPilaster(ctx, wt - 10, parapetH - 8, 18, 18, prof);
    drawChamferedPilaster(ctx, width - wt - 8, parapetH - 8, 18, 18, prof);
    drawChamferedPilaster(ctx, wt - 10, height - wt - 4, 18, 18, prof);
    drawChamferedPilaster(ctx, width - wt - 8, height - wt - 4, 18, 18, prof);
    return;
  }

  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const pat = getBiomeFloorTilePattern(ctx, biomeId);

  ctx.fillStyle = prof.facadeMidHex;
  ctx.fillRect(0, 0, width, wt); ctx.fillRect(0, height - wt, width, wt); ctx.fillRect(0, 0, wt, height); ctx.fillRect(width - wt, 0, wt, height);
  ctx.fillStyle = prof.parapetTopHex;
  ctx.fillRect(0, 0, width, parapetH); ctx.fillRect(0, height - wt + 4, width, wt - 4); ctx.fillRect(0, 0, wt - 6, height); ctx.fillRect(width - wt + 6, 0, wt - 6, height);
  if (pat) {
    ctx.save(); ctx.globalAlpha = 0.42; ctx.fillStyle = pat;
    ctx.fillRect(0, 0, width, parapetH); ctx.fillRect(0, height - wt + 4, width, wt - 4); ctx.fillRect(0, 0, wt - 6, height); ctx.fillRect(width - wt + 6, 0, wt - 6, height);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(3, 4, 8, 0.82)';
  for (let mx = wt + 64; mx < width - wt - 16; mx += 64) { ctx.fillRect(mx, 0, 2, parapetH); ctx.fillRect(mx, height - wt + 4, 2, wt - 4); }
  for (let my = wt + 64; my < height - wt - 16; my += 64) { ctx.fillRect(0, my, wt - 6, 2); ctx.fillRect(width - wt + 6, my, wt - 6, 2); }

  const fg = ctx.createLinearGradient(0, parapetH, 0, wt);
  fg.addColorStop(0, prof.facadeTopHex); fg.addColorStop(0.5, prof.facadeMidHex); fg.addColorStop(1, prof.facadeBaseHex);
  ctx.fillStyle = fg; ctx.fillRect(wt - 6, parapetH, innerW + 12, facadeH);

  for (let rx = wt + 32; rx < width - wt - 24; rx += 64) {
    ctx.fillStyle = prof.ribHex; ctx.fillRect(rx, parapetH + 1, 5, facadeH - 2);
    ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(rx, parapetH + 1, 1.2, facadeH - 3);
  }
  ctx.fillStyle = prof.facadeMidHex; ctx.fillRect(wt - 6, wt, 6, innerH); ctx.fillRect(width - wt, wt, 6, innerH);

  const gate = room.exitGate;
  for (let mx = wt + 74; mx < width - wt - 74; mx += 148) {
    if (gate.direction === 'north' && mx > gate.x - 44 && mx < gate.x + gate.width + 44) continue;
    if (room.wallBlocks.some((wb) => wb.y <= wt + 12 && mx > wb.x - 32 && mx < wb.x + wb.w + 32)) continue;
    drawNorthMonumentalModule(ctx, mx, parapetH, facadeH, prof);
  }

  ctx.fillStyle = prof.specularRimRgba;
  ctx.fillRect(wt - 6, parapetH - 1.5, innerW + 12, 1.6); ctx.fillRect(wt - 6, wt, 1.5, innerH);
  ctx.fillRect(width - wt + 4.5, wt, 1.5, innerH); ctx.fillRect(wt - 6, height - wt + 4, innerW + 12, 1.5);
  drawChamferedPilaster(ctx, wt - 10, parapetH - 8, 18, 18, prof);
  drawChamferedPilaster(ctx, width - wt - 8, parapetH - 8, 18, 18, prof);
  drawChamferedPilaster(ctx, wt - 10, height - wt - 4, 18, 18, prof);
  drawChamferedPilaster(ctx, width - wt - 8, height - wt - 4, 18, 18, prof);
  ctx.fillStyle = 'rgba(2, 3, 7, 0.9)'; ctx.fillRect(wt, wt - 1, innerW, 2);
}

/** Draws sculpted 3-plane cutout wall blocks for all 5 biomes (zero flat INK boxes). */
export function drawMonumentalWallBlock25D(
  ctx: CanvasRenderingContext2D, b: ObstacleRect, roomW: number, roomH: number, wallThickness: number,
  biomeId: BiomeId, palette: BiomePalette, accentOverride?: string, transparentVoid = false,
): void {
  const prof = getBiomeMonumentalProfile(biomeId);
  if (biomeId === 'tech') {
    drawTechExtrudedWallBlock25D(ctx, b, roomW, roomH, wallThickness, palette, accentOverride ?? prof.emissiveHex, transparentVoid);
    return;
  }

  const tW = b.x <= wallThickness + 2; const tE = b.x + b.w >= roomW - wallThickness - 2;
  const tN = b.y <= wallThickness + 2; const tS = b.y + b.h >= roomH - wallThickness - 2;
  const ex = tW ? 0 : b.x; const ey = tN ? 0 : b.y;
  const ew = (tE ? roomW : b.x + b.w) - ex; const eh = (tS ? roomH : b.y + b.h) - ey;
  const pat = getBiomeFloorTilePattern(ctx, biomeId);
  const faceH = tS ? 0 : Math.min(26, Math.max(16, Math.round(wallThickness * 0.52)));
  const capH = Math.max(8, eh - faceH);

  ctx.fillStyle = prof.parapetTopHex; ctx.fillRect(ex, ey, ew, capH);
  if (pat) { ctx.save(); ctx.globalAlpha = 0.4; ctx.fillStyle = pat; ctx.fillRect(ex, ey, ew, capH); ctx.restore(); }
  if (ew > 24 && capH > 20) {
    ctx.fillStyle = prof.parapetInnerHex; ctx.fillRect(ex + 6, ey + 6, ew - 12, capH - 12);
    ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(ex + 6, ey + 6, ew - 12, 1.2);
  }

  if (faceH > 0) {
    const fy = ey + capH;
    const fg = ctx.createLinearGradient(0, fy, 0, fy + faceH);
    fg.addColorStop(0, prof.facadeTopHex); fg.addColorStop(0.55, prof.facadeMidHex); fg.addColorStop(1, prof.facadeBaseHex);
    ctx.fillStyle = fg; ctx.fillRect(b.x, fy, b.w, faceH);
    for (let rx = b.x + 18; rx < b.x + b.w - 14; rx += 42) {
      ctx.fillStyle = prof.ribHex; ctx.fillRect(rx, fy, 5, faceH - 1);
      ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(rx, fy, 1.2, faceH - 2);
    }
    if (b.w >= 48) {
      const slitW = Math.min(28, Math.round(b.w * 0.48));
      const sx = b.x + Math.round((b.w - slitW) * 0.5); const sy = fy + Math.round(faceH * 0.46);
      ctx.fillStyle = prof.emissiveHex; ctx.fillRect(sx, sy, slitW, 2.8);
      ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(sx + 4, sy + 0.6, Math.max(4, slitW - 8), 1.4);
    }
    ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(b.x, fy - 1.5, b.w, 1.5);
    ctx.fillStyle = 'rgba(2, 3, 7, 0.92)'; ctx.fillRect(b.x, b.y + b.h - 1.5, b.w, 2);
  }

  const rim = Math.max(24, wallThickness - 8);
  const vx = tW ? 0 : b.x + rim; const vy = tN ? 0 : b.y + rim;
  const vr = tE ? roomW : b.x + b.w - rim; const vb = tS ? roomH : b.y + b.h - rim;
  if (vr - vx >= 44 && vb - vy >= 44) {
    if (transparentVoid) ctx.clearRect(vx, vy, vr - vx, vb - vy);
    else { ctx.fillStyle = prof.facadeBaseHex; ctx.fillRect(vx, vy, vr - vx, vb - vy); }
    ctx.fillStyle = prof.specularRimRgba; ctx.globalAlpha = 0.25;
    ctx.fillRect(vx, vb - 1, vr - vx, 1); ctx.fillRect(vr - 1, vy, 1, vb - vy); ctx.globalAlpha = 1;
  }
  if (!tW && !tS) drawChamferedPilaster(ctx, b.x - 1, ey + capH - 7, 10, 10, prof);
  if (!tE && !tS) drawChamferedPilaster(ctx, b.x + b.w - 9, ey + capH - 7, 10, 10, prof);
}

/** Draws sculpted biome-specific 2.5D pillars (`obstacles`) keeping exact collision rects intact. */
export function drawMonumentalPillar25D(
  ctx: CanvasRenderingContext2D, rect: ObstacleRect, biomeId: BiomeId, variant: ObstaclePropVariant,
  palette: BiomePalette, occluded: boolean, clock: number,
): void {
  const prof = getBiomeMonumentalProfile(biomeId);
  if (biomeId === 'tech') {
    drawTechExtrudedPillar25D(ctx, rect, variant, palette, occluded, clock);
    ctx.save();
    if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
    ctx.fillStyle = '#0e1522'; ctx.fillRect(rect.x - 3, rect.y + rect.h - 5, rect.w + 6, 5);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.35)'; ctx.fillRect(rect.x - 3, rect.y + rect.h - 5, rect.w + 6, 1.2);
    ctx.restore();
    return;
  }

  const extrudeH = variant === 'monolith' ? DEPTH_25D.monolithExtrudeH : variant === 'pillar' ? DEPTH_25D.pillarExtrudeH : DEPTH_25D.crateExtrudeH;
  const floatOff = biomeId === 'void' ? Math.sin(clock * 2.4 + rect.x * 0.04) * 1.8 : 0;
  const capY = rect.y - extrudeH + floatOff;
  const facadeTop = rect.y + rect.h - extrudeH;
  const pulse = 0.72 + 0.28 * Math.sin(clock * 3.3 + rect.x * 0.03 + rect.y * 0.02);
  const cx = rect.x + rect.w * 0.5;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 3, 8, 0.62)'; ctx.fillRect(rect.x - 5, rect.y + rect.h - 6, rect.w + 18, 15);
  if (occluded) ctx.globalAlpha = DEPTH_25D.occlusionAlpha;
  ctx.fillStyle = prof.facadeBaseHex; ctx.fillRect(rect.x - 3, rect.y + rect.h - 7, rect.w + 6, 7);
  ctx.fillStyle = prof.ribHex; ctx.fillRect(rect.x - 2, rect.y + rect.h - 7, rect.w + 4, 2);

  const fg = ctx.createLinearGradient(0, facadeTop, 0, rect.y + rect.h);
  fg.addColorStop(0, prof.facadeTopHex); fg.addColorStop(0.55, prof.facadeMidHex); fg.addColorStop(1, prof.facadeBaseHex);
  ctx.fillStyle = fg; ctx.fillRect(rect.x, facadeTop, rect.w, extrudeH);
  ctx.fillStyle = prof.parapetTopHex; ctx.fillRect(rect.x, capY, rect.w, rect.h);
  if (rect.w > 20 && rect.h > 20) { ctx.fillStyle = prof.parapetInnerHex; ctx.fillRect(rect.x + 5, capY + 5, rect.w - 10, rect.h - 10); }

  if (biomeId === 'lava') {
    ctx.fillStyle = '#2d1c19'; ctx.fillRect(rect.x, facadeTop + 3, 5, extrudeH - 6); ctx.fillRect(rect.x + rect.w - 5, facadeTop + 3, 5, extrudeH - 6);
    ctx.fillStyle = prof.emissiveHex; ctx.globalAlpha = (occluded ? DEPTH_25D.occlusionAlpha : 1) * (0.76 + 0.2 * pulse);
    ctx.fillRect(rect.x + 8, facadeTop + Math.round(extrudeH * 0.42), rect.w - 16, 4);
    ctx.beginPath(); ctx.ellipse(cx, capY + rect.h * 0.5, Math.max(6, rect.w * 0.28), Math.max(4, rect.h * 0.22), 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = prof.emissiveCoreHex;
    ctx.beginPath(); ctx.ellipse(cx, capY + rect.h * 0.5, Math.max(3, rect.w * 0.14), Math.max(2, rect.h * 0.11), 0, 0, Math.PI * 2); ctx.fill();
  } else if (biomeId === 'ice') {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.beginPath(); ctx.moveTo(rect.x + 3, capY + 3); ctx.lineTo(rect.x + rect.w * 0.7, capY + 3); ctx.lineTo(rect.x + 3, capY + rect.h * 0.68); ctx.closePath(); ctx.fill();
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(cx - 2.5, facadeTop + 3, 5, extrudeH - 6);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(cx - 1, facadeTop + 4, 2, extrudeH - 8);
  } else if (biomeId === 'toxic') {
    ctx.fillStyle = prof.ribHex; ctx.fillRect(rect.x + 4, facadeTop, 4, extrudeH); ctx.fillRect(rect.x + rect.w - 8, facadeTop, 4, extrudeH);
    ctx.fillStyle = '#040805'; ctx.fillRect(cx - 5, facadeTop + 3, 10, extrudeH - 6);
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(cx - 3.5, facadeTop + 4, 7, extrudeH - 8);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(cx - 1.5, facadeTop + 5 + Math.sin(clock * 4 + rect.x) * 2, 3, Math.max(4, extrudeH * 0.35));
  } else {
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(rect.x + 4, facadeTop + 1, rect.w - 8, 3.2);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(cx - 2, facadeTop + 5, 4, extrudeH - 9);
    ctx.strokeStyle = prof.emissiveCoreHex; ctx.lineWidth = 1.4;
    const cy = capY + rect.h * 0.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 7, cy); ctx.closePath(); ctx.stroke();
  }

  ctx.globalAlpha = occluded ? DEPTH_25D.occlusionAlpha : 1;
  ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(rect.x, capY, rect.w, 1.5); ctx.fillRect(rect.x, facadeTop - 1.5, rect.w, 1.5);
  ctx.fillStyle = 'rgba(2, 3, 7, 0.88)'; ctx.fillRect(rect.x + rect.w - 1.5, capY, 1.5, rect.h + extrudeH); ctx.fillRect(rect.x, rect.y + rect.h - 1.5, rect.w, 2);
  ctx.restore();
}

function drawGateArchwayStructure(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  direction: ExitGate['direction'], prof: BiomeMonumentalProfile, unlocked: boolean, statusColor: string, pulse: number,
): void {
  const isHoriz = direction === 'north' || direction === 'south';
  ctx.fillStyle = '#07090f'; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.fillStyle = prof.gateLintelHex; ctx.fillRect(x - 8, y - 8, w + 16, h + 16);

  if (isHoriz) {
    drawChamferedPilaster(ctx, x - 12, y - 10, 14, h + 20, prof);
    drawChamferedPilaster(ctx, x + w - 2, y - 10, 14, h + 20, prof);
    ctx.fillStyle = prof.parapetTopHex; ctx.fillRect(x - 6, y - 10, w + 12, 8);
    ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(x - 6, y - 10, w + 12, 1.6);
  } else {
    drawChamferedPilaster(ctx, x - 10, y - 12, w + 20, 14, prof);
    drawChamferedPilaster(ctx, x - 10, y + h - 2, w + 20, 14, prof);
    ctx.fillStyle = prof.parapetTopHex; ctx.fillRect(x - 10, y - 6, 8, h + 12);
    ctx.fillStyle = prof.specularRimRgba; ctx.fillRect(x - 10, y - 6, 1.6, h + 12);
  }

  ctx.fillStyle = unlocked ? statusColor : '#07080d';
  ctx.globalAlpha = unlocked ? 0.24 + pulse * 0.24 : 0.96;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.globalAlpha = 1;

  if (!unlocked) {
    ctx.fillStyle = '#2b3242';
    for (let b = 1; b <= 5; b++) {
      if (isHoriz) ctx.fillRect(x + (w / 6) * b - 2, y + 3, 4, h - 6);
      else ctx.fillRect(x + 3, y + (h / 6) * b - 2, w - 6, 4);
    }
  }

  ctx.fillStyle = statusColor;
  if (isHoriz) {
    ctx.fillRect(x + 8, y - 6, w - 16, 3.2);
    ctx.fillRect(x - 8, y + h * 0.5 - 5, 4, 10); ctx.fillRect(x + w + 4, y + h * 0.5 - 5, 4, 10);
  } else {
    ctx.fillRect(x - 6, y + 8, 3.2, h - 16);
    ctx.fillRect(x + w * 0.5 - 5, y - 8, 10, 4); ctx.fillRect(x + w * 0.5 - 5, y + h + 4, 10, 4);
  }
}

/** Imposing sculpted 2.5D Exit Gate archway (replaces flat INK gate box). */
export function drawMonumentalExitGate25D(
  ctx: CanvasRenderingContext2D, room: RoomLayout, palette: BiomePalette, theme: AestheticThemeConfig, pulseClock: number,
): void {
  const gate = room.exitGate;
  const prof = getBiomeMonumentalProfile(room.biomeId);
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5.2);
  const occult = isOccultRoomStyle(room, theme) || room.isBonusRoom;
  const unlockedColor = room.isBonusRoom ? '#fde047' : room.isBossRoom ? '#e5dfd2' : prof.gateUnlockedHex || palette.accent;
  const statusColor = gate.unlocked ? unlockedColor : prof.gateLockedHex;
  const cx = gate.x + gate.width * 0.5; const cy = gate.y + gate.height * 0.5;

  ctx.save();
  drawGateArchwayStructure(ctx, gate.x, gate.y, gate.width, gate.height, gate.direction, prof, gate.unlocked, statusColor, pulse);

  if (gate.unlocked) {
    let sx = cx; let sy = cy; let rot = 0;
    const bob = Math.sin(pulseClock * 6.5) * 4;
    if (gate.direction === 'north') { sy = gate.y + gate.height + 26; rot = -Math.PI * 0.5; }
    else if (gate.direction === 'south') { sy = gate.y - 26; rot = Math.PI * 0.5; }
    else if (gate.direction === 'east') { sx = gate.x - 26; rot = 0; }
    else { sx = gate.x + gate.width + 26; rot = Math.PI; }

    ctx.save(); ctx.globalAlpha = 0.58 + pulse * 0.32;
    if (occult) drawRitualSigil(ctx, sx, sy, 32, pulseClock * 0.9, unlockedColor, 2);
    else {
      ctx.strokeStyle = unlockedColor; ctx.lineWidth = 2; ctx.strokeRect(sx - 22, sy - 14, 44, 28);
      ctx.globalAlpha = 0.22 + pulse * 0.16; ctx.fillStyle = unlockedColor; ctx.fillRect(sx - 18, sy - 10, 36, 20);
    }
    ctx.restore();
    ctx.save(); ctx.translate(sx + Math.cos(rot) * bob, sy + Math.sin(rot) * bob); ctx.rotate(rot);
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -8); ctx.lineTo(-3, 0); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Sculpted 2.5D Route Door archway frame (replaces flat INK frame in doorsAndSecretsLayer.ts). */
export function drawMonumentalRouteDoorFrame25D(
  ctx: CanvasRenderingContext2D, door: PhysicalRouteDoor, biomeId: BiomeId, unlocked: boolean, isNear: boolean, pulseClock: number,
): void {
  const prof = getBiomeMonumentalProfile(biomeId);
  const pulse = 0.65 + 0.35 * Math.sin(pulseClock * 5.0);
  const statusColor = unlocked ? (isNear ? '#fef08a' : door.accentColor) : prof.gateLockedHex;
  drawGateArchwayStructure(ctx, door.x, door.y, door.width, door.height, door.direction, prof, unlocked, statusColor, pulse);
}

/** Baked room emissive vents, wallBlock slits & sculpted pillar cores for all 5 biomes. */
export function drawMonumentalArchitectureEmissive(ctx: CanvasRenderingContext2D, room: RoomLayout): void {
  const wt = ARENA_CONFIG.wallThickness;
  const { width, height, wallBlocks, obstacles, exitGate, biomeId } = room;
  const prof = getBiomeMonumentalProfile(biomeId);
  const parapetH = Math.max(16, wt - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = wt - parapetH;

  for (let mx = wt + 74; mx < width - wt - 74; mx += 148) {
    if (exitGate.direction === 'north' && mx > exitGate.x - 44 && mx < exitGate.x + exitGate.width + 44) continue;
    if (wallBlocks.some((wb) => wb.y <= wt + 12 && mx > wb.x - 32 && mx < wb.x + wb.w + 32)) continue;
    ctx.fillStyle = prof.emissiveHex; ctx.fillRect(mx - 14, parapetH + Math.max(4, facadeH - 9), 28, 3.6);
    ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(mx - 8, parapetH + Math.max(4.8, facadeH - 8.2), 16, 1.8);
  }
  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    if (b.w < 48 || b.y + b.h >= height - wt - 2) continue;
    const faceH = Math.min(26, Math.max(16, Math.round(wt * 0.52)));
    const slitW = Math.min(28, Math.round(b.w * 0.48));
    ctx.fillStyle = prof.emissiveHex;
    ctx.fillRect(b.x + Math.round((b.w - slitW) * 0.5), b.y + b.h - faceH + Math.round(faceH * 0.46), slitW, 3);
  }
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i]; const extH = DEPTH_25D.pillarExtrudeH; const fy = o.y + o.h - extH; const cx = o.x + o.w * 0.5;
    ctx.fillStyle = prof.emissiveHex;
    if (biomeId === 'lava') {
      ctx.fillRect(o.x + 8, fy + Math.round(extH * 0.42), Math.max(8, o.w - 16), 4);
      ctx.fillStyle = prof.emissiveCoreHex;
      ctx.beginPath(); ctx.ellipse(cx, o.y - extH + o.h * 0.5, Math.max(4, o.w * 0.18), Math.max(3, o.h * 0.14), 0, 0, Math.PI * 2); ctx.fill();
    } else if (biomeId === 'ice' || biomeId === 'toxic') {
      ctx.fillRect(cx - 3.5, fy + 4, 7, extH - 8);
      ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(cx - 1.2, fy + 5, 2.4, extH - 10);
    } else if (biomeId === 'void') {
      ctx.fillRect(o.x + 4, fy + 1, Math.max(8, o.w - 8), 3.4);
      ctx.fillStyle = prof.emissiveCoreHex; ctx.fillRect(cx - 2, fy + 5, 4, extH - 9);
    } else {
      const slitW = Math.min(o.w - 14, Math.max(12, Math.round(o.w * 0.46)));
      ctx.fillRect(o.x + Math.round((o.w - slitW) * 0.5), fy + Math.round(extH * 0.46), slitW, 2.8);
    }
  }
}

/** Live emissive beacons for Exit Gate & Route Door archways (locked crimson/amber vs open cyan/gold). */
export function drawMonumentalGatesEmissive(ctx: CanvasRenderingContext2D, room: RoomLayout): void {
  const prof = getBiomeMonumentalProfile(room.biomeId);
  const drawBeacon = (x: number, y: number, w: number, h: number, dir: ExitGate['direction'], unlocked: boolean, openCol: string): void => {
    const col = unlocked ? openCol : prof.gateLockedHex;
    const isHoriz = dir === 'north' || dir === 'south';
    ctx.fillStyle = col; ctx.globalAlpha = unlocked ? 0.92 : 0.72;
    if (isHoriz) {
      ctx.fillRect(x + 6, y - 6, Math.max(6, w - 12), 4);
      ctx.fillRect(x - 8, y + h * 0.5 - 5, 4.5, 10); ctx.fillRect(x + w + 3.5, y + h * 0.5 - 5, 4.5, 10);
    } else {
      ctx.fillRect(x - 6, y + 6, 4, Math.max(6, h - 12));
      ctx.fillRect(x + w * 0.5 - 5, y - 8, 10, 4.5); ctx.fillRect(x + w * 0.5 - 5, y + h + 3.5, 10, 4.5);
    }
    if (unlocked) { ctx.globalAlpha = 0.65; ctx.fillRect(x + 4, y + 4, Math.max(4, w - 8), Math.max(4, h - 8)); }
  };
  const doors = room.routeDoors;
  if (doors && doors.length > 0 && !room.isBonusRoom) {
    const unlocked = room.exitGate.unlocked;
    for (let i = 0; i < doors.length; i++) drawBeacon(doors[i].x, doors[i].y, doors[i].width, doors[i].height, doors[i].direction, unlocked, doors[i].accentColor);
  } else {
    const g = room.exitGate;
    drawBeacon(g.x, g.y, g.width, g.height, g.direction, g.unlocked, room.isBonusRoom ? '#fde047' : prof.gateUnlockedHex);
  }
}
