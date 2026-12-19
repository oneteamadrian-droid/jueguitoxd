/**
 * Architect Blueprint Role-Coded Luminous Props (Canvas2D, zero `pixi.js`, zero `INK`).
 * Renders translucent pickups with blooming cores, 2.5D extruded shrine/altar plinths with
 * floating glowing orbs, and 2.5D extruded terminal/chest chassis with luminous status strips.
 */
import type { BiomeId } from '../../core/types';
import { getPalette } from '../../data/visualPalette';
import {
  computeExtrudedBoxGeometry,
  drawExtrudedBlueprintBlock,
  EXTRUSION_HEIGHTS,
} from './architectExtrusionLayer';
import { hexToRgba } from './blueprintStylePrimitives';

export interface ArchitectPropCoreColors {
  readonly pickupCore: string;
  readonly pickupSpark: string;
  readonly shrineCore: string;
  readonly terminalStrip: string;
  readonly terminalUiStrip: string;
}

/** Returns role-coded luminous core colors exceeding `POST_FX_DEFAULTS.bloomThreshold` (`0.50`). */
export function getArchitectPropCoreColors(biomeId: BiomeId): ArchitectPropCoreColors {
  const pal = getPalette(biomeId);
  return {
    pickupCore: pal.pickup,
    pickupSpark: '#fff7d6',
    shrineCore: '#fff2b2',
    terminalStrip: pal.pickup,
    terminalUiStrip: pal.ui,
  };
}

export interface ShrinePedestalOptions {
  readonly active: boolean;
  readonly near?: boolean;
  readonly width?: number;
  readonly height?: number;
  readonly heightPx?: number;
  readonly coreColor?: string;
  readonly glyph?: string;
}

export interface TerminalChassisOptions {
  readonly active?: boolean;
  readonly near?: boolean;
  readonly width?: number;
  readonly height?: number;
  readonly heightPx?: number;
  readonly stripColor?: string;
  readonly hitFlash?: boolean;
}

/** Renders a translucent pickup crystal with blooming core and rotating drafting corner brackets. */
export function drawArchitectPickup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'vitality' | 'mana' | 'gold' | string,
  bobZ: number,
  biomeId: BiomeId,
  pulseClock: number,
): void {
  const cores = getArchitectPropCoreColors(biomeId);
  const coreColor =
    kind === 'vitality'
      ? '#ffb3c1'
      : kind === 'mana'
        ? '#bae6fd'
        : cores.pickupCore;

  ctx.save();
  ctx.translate(x, y);

  // Ground contact shadow
  const shadowScale = Math.max(0.55, 1 - bobZ * 0.025);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 9 * shadowScale, 3.8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -bobZ + 4);

  // Rotating corner drafting brackets driven by pulseClock
  ctx.save();
  ctx.rotate(pulseClock * 1.45);
  const br = 11;
  const bl = 3.5;
  ctx.strokeStyle = hexToRgba(coreColor, 0.8);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-br, -br + bl); ctx.lineTo(-br, -br); ctx.lineTo(-br + bl, -br);
  ctx.moveTo(br - bl, -br); ctx.lineTo(br, -br); ctx.lineTo(br, -br + bl);
  ctx.moveTo(br, br - bl); ctx.lineTo(br, br); ctx.lineTo(br - bl, br);
  ctx.moveTo(-br + bl, br); ctx.lineTo(-br, br); ctx.lineTo(-br, br - bl);
  ctx.stroke();
  ctx.restore();

  // Translucent dark obsidian outer facet (alpha 0.24, zero black INK border)
  ctx.fillStyle = 'rgba(8, 14, 26, 0.24)';
  ctx.strokeStyle = hexToRgba(coreColor, 0.65);
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (kind === 'vitality') {
    ctx.moveTo(0, 8.5);
    ctx.lineTo(-9, -2);
    ctx.lineTo(-4.5, -8.5);
    ctx.lineTo(0, -4.5);
    ctx.lineTo(4.5, -8.5);
    ctx.lineTo(9, -2);
  } else {
    ctx.moveTo(0, -9);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-8, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Luminous blooming diamond core
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.moveTo(0, -5.5);
  ctx.lineTo(4.8, 0);
  ctx.lineTo(0, 5.5);
  ctx.lineTo(-4.8, 0);
  ctx.closePath();
  ctx.fill();

  // High-luminance inner spark (relLum > 0.55)
  ctx.fillStyle = cores.pickupSpark;
  ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
  ctx.restore();
}

/** Renders a 2.5D extruded dark shrine/altar plinth with floor light ring, scanlines, and floating core. */
export function drawArchitectShrinePedestal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  biomeId: BiomeId,
  pulseClock: number,
  opts: ShrinePedestalOptions,
): void {
  const cores = getArchitectPropCoreColors(biomeId);
  const coreColor = opts.coreColor ?? cores.shrineCore;
  const w = opts.width ?? 44;
  const h = opts.height ?? 26;
  const heightPx = opts.heightPx ?? EXTRUSION_HEIGHTS.plinth;
  const pulse = 0.68 + 0.32 * Math.sin(pulseClock * 3.6);
  const bob = Math.sin(pulseClock * 3.2) * 3;

  ctx.save();
  // Soft floor light ring
  const ringR = Math.max(w, h) * 0.68;
  ctx.strokeStyle = hexToRgba(coreColor, opts.active ? (opts.near ? 0.62 : 0.34) : 0.12);
  ctx.lineWidth = opts.near && opts.active ? 1.8 : 1.2;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (opts.active) {
    ctx.strokeStyle = hexToRgba(coreColor, 0.2);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, ringR + 6, (ringR + 6) * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Un-bloomed 2.5D extruded plinth
  const geom = computeExtrudedBoxGeometry(x - w * 0.5, y - h * 0.5, w, h, heightPx);
  drawExtrudedBlueprintBlock(ctx, geom, biomeId, {
    heavyHatch: false,
    rimOverrideHex: opts.near && opts.active ? coreColor : undefined,
  });

  // Subtle rising vertical scanlines
  if (opts.active) {
    ctx.fillStyle = hexToRgba(coreColor, 0.24);
    for (let i = 0; i < 3; i += 1) {
      const phase = (pulseClock * 0.85 + i * 0.33) % 1;
      const sx = x + (i - 1) * (w * 0.26);
      const sy = y - heightPx - phase * 26;
      ctx.fillRect(sx - 0.5, sy, 1, 7);
    }

    // Floating luminous orb / faceted core above plinth (relLum > 0.60)
    const cy = y - heightPx - 14 + bob;
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.moveTo(x, cy - 8.5 * (0.94 + pulse * 0.08));
    ctx.lineTo(x + 7, cy);
    ctx.lineTo(x, cy + 8.5 * (0.94 + pulse * 0.08));
    ctx.lineTo(x - 7, cy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1.8, cy - 1.8, 3.6, 3.6);
  }

  if (opts.glyph) {
    ctx.font = 'bold 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.active ? coreColor : hexToRgba(cores.terminalUiStrip, 0.55);
    ctx.fillText(opts.glyph, x, y - heightPx + h * 0.05);
  }
  ctx.restore();
}

/** Renders a 2.5D extruded terminal/chest chassis with luminous status strip and corner ticks. */
export function drawArchitectTerminalChassis(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  biomeId: BiomeId,
  pulseClock: number,
  opts: TerminalChassisOptions = {},
): void {
  const cores = getArchitectPropCoreColors(biomeId);
  const active = opts.active ?? true;
  const w = opts.width ?? 36;
  const h = opts.height ?? 24;
  const heightPx = opts.heightPx ?? EXTRUSION_HEIGHTS.chest;
  const stripColor = opts.stripColor ?? (opts.near ? cores.terminalStrip : cores.terminalUiStrip);
  const pulse = 0.72 + 0.28 * Math.sin(pulseClock * 4.2);

  const geom = computeExtrudedBoxGeometry(x - w * 0.5, y - h * 0.5, w, h, heightPx);
  ctx.save();
  drawExtrudedBlueprintBlock(ctx, geom, biomeId, {
    hitFlash: opts.hitFlash,
    rimOverrideHex: opts.near && active ? stripColor : undefined,
  });

  // Luminous status strip on top edge
  const stripW = Math.max(10, w - 12);
  ctx.globalAlpha = active ? 0.78 + pulse * 0.22 : 0.28;
  ctx.fillStyle = active ? stripColor : '#334155';
  ctx.fillRect(geom.topRect.x + (w - stripW) * 0.5, geom.topRect.y + geom.topRect.h * 0.42, stripW, 3);
  if (active) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(geom.topRect.x + (w - stripW) * 0.5 + 2, geom.topRect.y + geom.topRect.h * 0.42 + 0.75, Math.max(4, stripW - 4), 1.2);
  }
  ctx.globalAlpha = 1;

  // Front bevel indicator ticks
  const fy = geom.frontFaceRect.y + geom.frontFaceRect.h * 0.5;
  ctx.fillStyle = active ? hexToRgba(stripColor, 0.85) : '#334155';
  ctx.fillRect(geom.frontFaceRect.x + 6, fy - 1, 5, 2);
  ctx.fillRect(geom.frontFaceRect.x + w - 11, fy - 1, 5, 2);

  // Corner technical ticks slightly outside chassis
  const pad = 4;
  ctx.strokeStyle = hexToRgba(stripColor, active ? 0.42 : 0.16);
  ctx.lineWidth = 0.9;
  const tx0 = geom.topRect.x - pad;
  const ty0 = geom.topRect.y - pad;
  const tx1 = geom.topRect.x + w + pad;
  const ty1 = geom.frontFaceRect.y + geom.frontFaceRect.h + pad;
  ctx.beginPath();
  ctx.moveTo(tx0, ty0 + 4); ctx.lineTo(tx0, ty0); ctx.lineTo(tx0 + 4, ty0);
  ctx.moveTo(tx1 - 4, ty0); ctx.lineTo(tx1, ty0); ctx.lineTo(tx1, ty0 + 4);
  ctx.moveTo(tx0, ty1 - 4); ctx.lineTo(tx0, ty1); ctx.lineTo(tx0 + 4, ty1);
  ctx.moveTo(tx1 - 4, ty1); ctx.lineTo(tx1, ty1); ctx.lineTo(tx1, ty1 - 4);
  ctx.stroke();
  ctx.restore();
}
