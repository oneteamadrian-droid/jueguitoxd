/**
 * Architect Blueprint 2.5D Faux-Extrusion Layer (Canvas2D, zero `pixi.js`, zero `INK`).
 * Renders walls, pillars, consoles, and exit gates with elevated drafting faces, extruded dark
 * obsidian fronts, vertical conduit accents, and strict `< 0.44` luminance guards so architecture
 * never washes out in selective bloom.
 */
import type { BiomeId } from '../../core/types';
import { getPalette } from '../../data/visualPalette';
import { hexToRgba } from './blueprintStylePrimitives';

export const EXTRUSION_HEIGHTS = {
  wall: 20,
  pillar: 16,
  console: 16,
  plinth: 14,
  chest: 12,
  barrier: 12,
} as const;

export interface ExtrudedRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ExtrudedBoxGeometry {
  readonly topRect: ExtrudedRect;
  readonly frontFaceRect: ExtrudedRect;
  readonly shadowRect: ExtrudedRect;
}

export interface ExtrudedArchitectureColors {
  readonly topFillHex: string;
  readonly frontFillHex: string;
  readonly rimStrokeHex: string;
  readonly insetStrokeHex: string;
  readonly conduitStrokeHex: string;
}

export interface ExtrudedBlockStyle {
  readonly occluded?: boolean;
  readonly hitFlash?: boolean;
  readonly heavyHatch?: boolean;
  readonly rimOverrideHex?: string;
}

const ARCH_COLORS_BY_BIOME: Record<BiomeId, ExtrudedArchitectureColors> = {
  tech: { topFillHex: '#0b1322', frontFillHex: '#060b16', rimStrokeHex: '#335980', insetStrokeHex: '#1f364f', conduitStrokeHex: '#1c324a' },
  lava: { topFillHex: '#170f0e', frontFillHex: '#0b0708', rimStrokeHex: '#703d2a', insetStrokeHex: '#422419', conduitStrokeHex: '#3d2117' },
  ice: { topFillHex: '#0a161c', frontFillHex: '#060c12', rimStrokeHex: '#2b6375', insetStrokeHex: '#1b3e4a', conduitStrokeHex: '#183742' },
  toxic: { topFillHex: '#0f160c', frontFillHex: '#070b08', rimStrokeHex: '#4c6629', insetStrokeHex: '#2f401a', conduitStrokeHex: '#2a3918' },
  void: { topFillHex: '#0c0e1e', frontFillHex: '#060814', rimStrokeHex: '#434a85', insetStrokeHex: '#282d54', conduitStrokeHex: '#24284c' },
};

/** Returns low-luminance extruded architecture colors strictly below bloom threshold (`< 0.44`). */
export function getExtrudedArchitectureColors(biomeId: BiomeId): ExtrudedArchitectureColors {
  return ARCH_COLORS_BY_BIOME[biomeId] ?? ARCH_COLORS_BY_BIOME.tech;
}

/** Pure deterministic 2.5D box projection returning top drafting face, extruded front face, and shadow rect. */
export function computeExtrudedBoxGeometry(
  x: number,
  y: number,
  w: number,
  h: number,
  heightPx: number,
): ExtrudedBoxGeometry {
  const safeH = Number.isFinite(heightPx) && heightPx > 0 ? heightPx : 0;
  return {
    topRect: { x, y: y - safeH, w, h },
    frontFaceRect: { x, y: y + h - safeH, w, h: safeH },
    shadowRect: { x: x + 3, y: y + 4, w: w + 4, h: h + 2 },
  };
}

/** Renders a 2.5D extruded blueprint structure strictly below the bloom threshold. */
export function drawExtrudedBlueprintBlock(
  ctx: CanvasRenderingContext2D,
  geom: ExtrudedBoxGeometry,
  biomeId: BiomeId,
  style: ExtrudedBlockStyle = {},
): void {
  const colors = getExtrudedArchitectureColors(biomeId);
  const rim = style.rimOverrideHex ?? colors.rimStrokeHex;
  const { topRect, frontFaceRect, shadowRect } = geom;

  ctx.save();
  // 1. Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(shadowRect.x, shadowRect.y, shadowRect.w, shadowRect.h);

  if (style.occluded) ctx.globalAlpha = 0.44;

  // 2. Extruded front vertical face (deep translucent obsidian + vertical conduit lines)
  if (frontFaceRect.h > 0 && frontFaceRect.w > 0) {
    ctx.fillStyle = style.hitFlash ? 'rgba(255, 255, 255, 0.45)' : 'rgba(6, 11, 22, 0.88)';
    ctx.fillRect(frontFaceRect.x, frontFaceRect.y, frontFaceRect.w, frontFaceRect.h);

    const conduits = frontFaceRect.w >= 72 ? 3 : 2;
    ctx.strokeStyle = colors.conduitStrokeHex;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i <= conduits; i += 1) {
      const cx = frontFaceRect.x + (frontFaceRect.w * i) / (conduits + 1);
      ctx.moveTo(cx, frontFaceRect.y + 1);
      ctx.lineTo(cx, frontFaceRect.y + frontFaceRect.h - 1);
    }
    ctx.stroke();

    // Crisp bottom seam & faint vertical side edges
    ctx.strokeStyle = colors.insetStrokeHex;
    ctx.beginPath();
    ctx.moveTo(frontFaceRect.x, frontFaceRect.y + frontFaceRect.h - 0.5);
    ctx.lineTo(frontFaceRect.x + frontFaceRect.w, frontFaceRect.y + frontFaceRect.h - 0.5);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(rim, 0.55);
    ctx.beginPath();
    ctx.moveTo(frontFaceRect.x + 0.5, frontFaceRect.y);
    ctx.lineTo(frontFaceRect.x + 0.5, frontFaceRect.y + frontFaceRect.h);
    ctx.moveTo(frontFaceRect.x + frontFaceRect.w - 0.5, frontFaceRect.y);
    ctx.lineTo(frontFaceRect.x + frontFaceRect.w - 0.5, frontFaceRect.y + frontFaceRect.h);
    ctx.stroke();
  }

  // 3. Elevated top drafting face
  if (topRect.w > 0 && topRect.h > 0) {
    ctx.fillStyle = style.hitFlash ? 'rgba(255, 255, 255, 0.65)' : hexToRgba(colors.topFillHex, 0.72);
    ctx.fillRect(topRect.x, topRect.y, topRect.w, topRect.h);

    if (style.heavyHatch && !style.hitFlash) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(topRect.x + 1, topRect.y + 1, Math.max(0, topRect.w - 2), Math.max(0, topRect.h - 2));
      ctx.clip();
      ctx.strokeStyle = hexToRgba(colors.insetStrokeHex, 0.28);
      ctx.lineWidth = 1;
      ctx.beginPath();
      const span = topRect.w + topRect.h;
      for (let d = -topRect.h; d < span; d += 12) {
        ctx.moveTo(topRect.x + d, topRect.y);
        ctx.lineTo(topRect.x + d + topRect.h, topRect.y + topRect.h);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Crisp double-line biome architectural rim (1.5px outer + 0.75px inset at 35% alpha)
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(topRect.x + 0.75, topRect.y + 0.75, Math.max(0, topRect.w - 1.5), Math.max(0, topRect.h - 1.5));

    if (topRect.w > 12 && topRect.h > 12) {
      ctx.strokeStyle = hexToRgba(rim, 0.35);
      ctx.lineWidth = 0.75;
      ctx.strokeRect(topRect.x + 3.5, topRect.y + 3.5, topRect.w - 7, topRect.h - 7);
    }

    // Corner chamfer ticks
    const tick = Math.min(4, topRect.w * 0.22, topRect.h * 0.22);
    if (tick >= 2) {
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(topRect.x + tick, topRect.y); ctx.lineTo(topRect.x, topRect.y + tick);
      ctx.moveTo(topRect.x + topRect.w - tick, topRect.y); ctx.lineTo(topRect.x + topRect.w, topRect.y + tick);
      ctx.moveTo(topRect.x, topRect.y + topRect.h - tick); ctx.lineTo(topRect.x + tick, topRect.y + topRect.h);
      ctx.moveTo(topRect.x + topRect.w - tick, topRect.y + topRect.h); ctx.lineTo(topRect.x + topRect.w, topRect.y + topRect.h - tick);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Renders extruded blueprint exit jambs with luminous energy barrier/portal beams:
 * `palette.pickup` when open, `palette.danger` when locked (zero thick black INK outlines).
 */
export function drawArchitectExitGate(
  ctx: CanvasRenderingContext2D,
  rect: ExtrudedRect,
  direction: 'north' | 'south' | 'east' | 'west',
  unlocked: boolean,
  biomeId: BiomeId,
  pulseClock: number,
  isNear = false,
): void {
  const pal = getPalette(biomeId);
  const isHoriz = direction === 'north' || direction === 'south';
  const beamColor = unlocked ? pal.pickup : pal.danger;
  const pulse = 0.68 + 0.32 * Math.sin(pulseClock * (unlocked ? 4.8 : 2.6));
  const jambH = EXTRUSION_HEIGHTS.wall;

  ctx.save();
  // Recessed dark threshold frame
  ctx.fillStyle = '#03060e';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Translucent energy field wash
  ctx.fillStyle = hexToRgba(beamColor, unlocked ? (isNear ? 0.32 : 0.16 + pulse * 0.12) : 0.14);
  ctx.fillRect(rect.x + 2, rect.y + 2, Math.max(0, rect.w - 4), Math.max(0, rect.h - 4));

  // Luminous horizontal (north/south) or vertical (east/west) energy bars
  const barCount = unlocked ? 3 : 4;
  ctx.fillStyle = beamColor;
  for (let i = 1; i <= barCount; i += 1) {
    if (isHoriz) {
      const by = rect.y + (rect.h * i) / (barCount + 1);
      ctx.globalAlpha = unlocked ? 0.72 + pulse * 0.28 : 0.78 + pulse * 0.22;
      ctx.fillRect(rect.x + 4, by - 1.5, Math.max(0, rect.w - 8), 3);
      if (unlocked) {
        ctx.fillStyle = '#fff7d6';
        ctx.fillRect(rect.x + 6, by - 0.5, Math.max(0, rect.w - 12), 1);
        ctx.fillStyle = beamColor;
      }
    } else {
      const bx = rect.x + (rect.w * i) / (barCount + 1);
      ctx.globalAlpha = unlocked ? 0.72 + pulse * 0.28 : 0.78 + pulse * 0.22;
      ctx.fillRect(bx - 1.5, rect.y + 4, 3, Math.max(0, rect.h - 8));
      if (unlocked) {
        ctx.fillStyle = '#fff7d6';
        ctx.fillRect(bx - 0.5, rect.y + 6, 1, Math.max(0, rect.h - 12));
        ctx.fillStyle = beamColor;
      }
    }
  }
  ctx.globalAlpha = 1;

  // Rim frame around energy aperture
  ctx.strokeStyle = isNear && unlocked ? '#fff7d6' : beamColor;
  ctx.lineWidth = isNear && unlocked ? 2 : 1.3;
  ctx.strokeRect(rect.x + 1, rect.y + 1, Math.max(0, rect.w - 2), Math.max(0, rect.h - 2));

  // Extruded architectural jambs flanking the aperture
  if (isHoriz) {
    drawExtrudedBlueprintBlock(ctx, computeExtrudedBoxGeometry(rect.x - 14, rect.y, 14, rect.h, jambH), biomeId);
    drawExtrudedBlueprintBlock(ctx, computeExtrudedBoxGeometry(rect.x + rect.w, rect.y, 14, rect.h, jambH), biomeId);
  } else {
    drawExtrudedBlueprintBlock(ctx, computeExtrudedBoxGeometry(rect.x, rect.y - 14, rect.w, 14, jambH), biomeId);
    drawExtrudedBlueprintBlock(ctx, computeExtrudedBoxGeometry(rect.x, rect.y + rect.h, rect.w, 14, jambH), biomeId);
  }

  // Animated directional holographic chevron pad when unlocked
  if (unlocked) {
    const cx = rect.x + rect.w * 0.5;
    const cy = rect.y + rect.h * 0.5;
    const bob = Math.sin(pulseClock * 5.8) * 3.5;
    let ax = cx;
    let ay = cy;
    let rot = 0;
    if (direction === 'north') { ay = rect.y + rect.h + 20 - bob; rot = -Math.PI * 0.5; }
    else if (direction === 'south') { ay = rect.y - 20 + bob; rot = Math.PI * 0.5; }
    else if (direction === 'east') { ax = rect.x - 20 + bob; rot = 0; }
    else { ax = rect.x + rect.w + 20 - bob; rot = Math.PI; }

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);
    ctx.strokeStyle = beamColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -8); ctx.lineTo(6, 0); ctx.lineTo(-6, 8);
    ctx.moveTo(-1, -5); ctx.lineTo(10, 0); ctx.lineTo(-1, 5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
