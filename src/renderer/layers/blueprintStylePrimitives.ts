/**
 * Architect Blueprint Live Visual Primitives (Canvas2D, zero `pixi.js` import, zero `ctx.shadowBlur`).
 * Sources all role colors from `getPalette(biomeId)` and caches hex->rgba conversions & grid tiles.
 */
import type { BiomeId, EnemyEntity, PetKind } from '../../core/types';
import { getPalette } from '../../data/visualPalette';
import type { UnifiedTelegraphVisual } from '../../systems/telegraphSystem';
import { drawCrosshairBrackets } from './sigilArt';

export const BLUEPRINT_WORLD_VOID = '#070a12';
export const BLUEPRINT_GRID_MAJOR_PX = 128;
export const BLUEPRINT_GRID_MINOR_PX = 32;

const rgbaCache = new Map<string, string>();
const gridPatternCache = new Map<string, CanvasPattern>();

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Cached `#rgb`/`#rrggbb` to `rgba(r, g, b, a)` converter (zero regex / per-frame churn). */
export function hexToRgba(hex: string, alpha: number): string {
  const aBucket = Math.round(clamp01(alpha) * 100);
  const key = `${hex}:${aBucket}`;
  const cached = rgbaCache.get(key);
  if (cached !== undefined) return cached;
  const start = hex.charCodeAt(0) === 35 ? 1 : 0;
  const len = hex.length - start;
  let r = 0, g = 0, b = 0;
  if (len === 3) {
    const rN = parseInt(hex.charAt(start), 16);
    const gN = parseInt(hex.charAt(start + 1), 16);
    const bN = parseInt(hex.charAt(start + 2), 16);
    r = Number.isFinite(rN) ? rN * 17 : 0;
    g = Number.isFinite(gN) ? gN * 17 : 0;
    b = Number.isFinite(bN) ? bN * 17 : 0;
  } else if (len >= 6) {
    const parsed = parseInt(hex.slice(start, start + 6), 16);
    if (Number.isFinite(parsed)) { r = (parsed >> 16) & 255; g = (parsed >> 8) & 255; b = parsed & 255; }
  }
  const out = `rgba(${r}, ${g}, ${b}, ${(aBucket / 100).toFixed(2)})`;
  rgbaCache.set(key, out);
  return out;
}

export interface BlueprintWallTones { readonly fill: string; readonly cap: string; readonly edge: string; }
export interface BlueprintConstructStyle { readonly fill: string; readonly stroke: string; readonly drafting: string; readonly accent: string; }
export interface BlueprintHeroRenderParams {
  readonly biomeId: BiomeId;
  readonly aimAngle: number;
  readonly radius: number;
  readonly clock: number;
  readonly hitFlash: boolean;
  readonly dashing: boolean;
  readonly hyperReflex: boolean;
  readonly squad: boolean;
  readonly squadHueColor: string;
  readonly recoilKick: number;
}

const WALL_TONES_BY_BIOME: Record<BiomeId, BlueprintWallTones> = {
  tech: { fill: '#0d141d', cap: '#16202d', edge: '#2b4057' },
  lava: { fill: '#18100c', cap: '#251813', edge: '#4f3326' },
  ice: { fill: '#0c1618', cap: '#142429', edge: '#284a52' },
  toxic: { fill: '#12170d', cap: '#1d2414', edge: '#3b4a26' },
  void: { fill: '#0d101b', cap: '#161b2d', edge: '#2d375a' },
};

/** Low-luminance biome-tinted wall colors guaranteed strictly below bloom threshold. */
export function getBlueprintWallTones(biomeId: BiomeId): BlueprintWallTones {
  return WALL_TONES_BY_BIOME[biomeId] ?? WALL_TONES_BY_BIOME.tech;
}

/** Cached 128x128 drafting grid pattern mirroring `blueprintGrid.ts` without importing `pixi.js`. */
export function getBlueprintFloorGridPattern(ctx: CanvasRenderingContext2D, biomeId: BiomeId): CanvasPattern | null {
  const cached = gridPatternCache.get(biomeId);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = BLUEPRINT_GRID_MAJOR_PX;
  tile.height = BLUEPRINT_GRID_MAJOR_PX;
  const gctx = tile.getContext('2d');
  if (!gctx) return null;
  const pal = getPalette(biomeId);
  gctx.clearRect(0, 0, BLUEPRINT_GRID_MAJOR_PX, BLUEPRINT_GRID_MAJOR_PX);
  gctx.fillStyle = hexToRgba(pal.ui, 0.06);
  for (let i = BLUEPRINT_GRID_MINOR_PX; i < BLUEPRINT_GRID_MAJOR_PX; i += BLUEPRINT_GRID_MINOR_PX) {
    gctx.fillRect(i, 0, 1, BLUEPRINT_GRID_MAJOR_PX);
    gctx.fillRect(0, i, BLUEPRINT_GRID_MAJOR_PX, 1);
  }
  gctx.fillStyle = hexToRgba(pal.ui, 0.12);
  gctx.fillRect(0, 0, 1, BLUEPRINT_GRID_MAJOR_PX);
  gctx.fillRect(0, 0, BLUEPRINT_GRID_MAJOR_PX, 1);
  gctx.fillStyle = hexToRgba(pal.construct, 0.14);
  gctx.fillRect(0, 0, 6, 1);
  gctx.fillRect(0, 0, 1, 6);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) gridPatternCache.set(biomeId, pattern);
  return pattern;
}

/** Paints the deep blue-black blueprint void, subtle drafting grid, and optional crisp wall edge. */
export function drawBlueprintFloorSurface(
  ctx: CanvasRenderingContext2D, biomeId: BiomeId, x: number, y: number, width: number, height: number, drawWallEdge = false,
): void {
  const pal = getPalette(biomeId);
  ctx.fillStyle = pal.world;
  ctx.fillRect(x, y, width, height);
  const grid = getBlueprintFloorGridPattern(ctx, biomeId);
  if (grid) { ctx.fillStyle = grid; ctx.fillRect(x, y, width, height); }
  if (drawWallEdge) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(pal.ui, 0.18);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5);
    ctx.restore();
  }
}

export function resolveConstructStyle(biomeId: BiomeId, accentOverride?: string | null, isHitFlash = false): BlueprintConstructStyle {
  if (isHitFlash) return { fill: '#ffffff', stroke: '#ffffff', drafting: '#ffffff', accent: '#ffffff' };
  const pal = getPalette(biomeId);
  const stroke = accentOverride || pal.construct;
  return { fill: hexToRgba(stroke, 0.2), stroke, drafting: hexToRgba(stroke, 0.45), accent: pal.pickup };
}

function tracePoly(ctx: CanvasRenderingContext2D, sides: number, radius: number, rotation: number, altRatio = 1): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const rad = i % 2 === 0 ? radius : radius * altRatio;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function tracePts(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function drawDraftingAxes(ctx: CanvasRenderingContext2D, r: number, color: string): void {
  ctx.strokeStyle = color; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
}

function drawCirclePath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, start = 0, end = Math.PI * 2): void {
  ctx.beginPath(); ctx.arc(x, y, r, start, end);
}

/** Renders an archetype-distinct Architect Blueprint construct (translucent core + luminous stroke). */
export function drawBlueprintConstructBody(
  ctx: CanvasRenderingContext2D, e: EnemyEntity, biomeId: BiomeId, accentOverride: string | null, lookAng: number, clock: number, isHitFlash: boolean,
): void {
  const r = e.radius;
  const st = resolveConstructStyle(biomeId, accentOverride, isHitFlash);
  ctx.save();
  ctx.fillStyle = st.fill;
  ctx.strokeStyle = st.stroke;
  ctx.lineWidth = e.isBoss ? 2.25 : e.isElite ? 2.1 : 1.85;

  if (e.isBoss || e.archetype === 'boss') {
    const phases = Math.max(1, e.bossPhase);
    ctx.save(); ctx.rotate(clock * 0.6); tracePoly(ctx, 8, r * 1.05, Math.PI / 8, 0.92); ctx.fill(); ctx.stroke(); ctx.restore();
    for (let i = 0; i < phases; i += 1) {
      ctx.save(); ctx.rotate(clock * (i % 2 === 0 ? -0.95 : 1.2) + i * 0.4);
      ctx.strokeStyle = i === phases - 1 && !isHitFlash ? st.accent : st.drafting;
      ctx.lineWidth = i === 0 ? 1.3 : 0.9;
      tracePoly(ctx, 4 + i * 2, r * (0.72 + i * 0.16), 0); ctx.stroke();
      ctx.restore();
    }
    drawDraftingAxes(ctx, r * 0.65, st.drafting);
    ctx.fillStyle = isHitFlash ? '#ffffff' : getPalette(biomeId).danger;
    drawCirclePath(ctx, Math.cos(lookAng) * 4, Math.sin(lookAng) * 4, Math.max(4, r * 0.16)); ctx.fill();
    ctx.restore();
    return;
  }

  switch (e.archetype) {
    case 'feinter': {
      ctx.rotate(lookAng);
      tracePts(ctx, [r * 1.15, 0, -r * 0.2, -r * 0.88, -r * 0.95, 0, -r * 0.2, r * 0.88]);
      ctx.fill(); ctx.stroke();
      const flare = e.attackState === 'windup' ? -4 : 3;
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.55); ctx.lineTo(r * 0.9 + flare, -r * 0.82);
      ctx.moveTo(-r * 0.5, r * 0.55); ctx.lineTo(r * 0.9 + flare, r * 0.82);
      ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.95, 0);
      ctx.stroke();
      break;
    }
    case 'zigzag': case 'harrier': case 'phase_stalker': {
      ctx.rotate(e.angle);
      tracePts(ctx, [r * 1.24, 0, -r * 0.82, -r * 0.92, -r * 0.36, 0, -r * 0.82, r * 0.92]);
      ctx.fill(); ctx.stroke();
      const step = Math.sin(clock * 20 + e.id) * 2.5;
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, 0); ctx.lineTo(r, 0);
      ctx.moveTo(0, -r * 0.48); ctx.lineTo(-r * 0.5 + step, -r * 1.08);
      ctx.moveTo(0, r * 0.48); ctx.lineTo(-r * 0.5 - step, r * 1.08);
      ctx.stroke();
      break;
    }
    case 'swarmer': case 'volatile_husk': {
      tracePoly(ctx, 6, r * 0.94, clock * 0.7 + e.id); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + Math.PI / 4 + Math.sin(clock * 18 + i) * 0.14;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
        ctx.lineTo(Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32); ctx.stroke();
      }
      ctx.fillStyle = st.stroke;
      drawCirclePath(ctx, Math.cos(lookAng) * 2, Math.sin(lookAng) * 2, Math.max(2.2, r * 0.2)); ctx.fill();
      break;
    }
    case 'bulwark': case 'chrono_bulwark': {
      tracePoly(ctx, 8, r * 1.02, Math.PI / 8); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      tracePoly(ctx, 4, r * 0.62, Math.PI / 4); ctx.stroke();
      drawDraftingAxes(ctx, r * 0.85, st.drafting);
      ctx.rotate(lookAng); ctx.strokeStyle = st.stroke; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(r * 0.86, -r * 0.78); ctx.lineTo(r * 1.06, 0); ctx.lineTo(r * 0.86, r * 0.78); ctx.stroke();
      break;
    }
    case 'blinker': case 'rift_weaver': case 'rift_siphon': case 'arc_weaver': {
      const split = Math.sin(clock * 6 + e.id) * 1.6;
      tracePoly(ctx, 4, r * 0.98, 0); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.65 - split, -r * 0.55); ctx.lineTo(-r * 0.15, 0); ctx.lineTo(-r * 0.65 - split, r * 0.55);
      ctx.moveTo(r * 0.65 + split, -r * 0.55); ctx.lineTo(r * 0.15, 0); ctx.lineTo(r * 0.65 + split, r * 0.55);
      ctx.stroke();
      break;
    }
    case 'mortar': case 'cinder_mortar': {
      const s = r * 0.86;
      ctx.fillRect(-s, -s, s * 2, s * 2); ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      drawCirclePath(ctx, 0, 0, r * 0.56); ctx.stroke();
      drawDraftingAxes(ctx, r * 0.98, st.drafting);
      break;
    }
    case 'sniper': case 'lancer': case 'aegis_lancer': {
      ctx.rotate(lookAng);
      tracePts(ctx, [r * 1.38, 0, -r * 0.72, -r * 0.62, -r * 0.34, 0, -r * 0.72, r * 0.62]);
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(r * 1.32, 0); ctx.moveTo(0, -r * 0.44); ctx.lineTo(0, r * 0.44); ctx.stroke();
      break;
    }
    case 'censor': case 'null_sentinel': {
      drawCirclePath(ctx, 0, 0, r * 0.96); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      drawCirclePath(ctx, 0, 0, r * 0.58); ctx.stroke();
      drawDraftingAxes(ctx, r * 1.05, st.drafting);
      break;
    }
    default: {
      tracePoly(ctx, 5, r, lookAng); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.drafting; ctx.lineWidth = 0.9;
      tracePoly(ctx, 5, r * 0.54, lookAng + Math.PI / 5); ctx.stroke();
      break;
    }
  }

  if (e.isElite || e.eliteAffix) {
    ctx.save(); ctx.rotate(-clock * 0.9);
    ctx.strokeStyle = isHitFlash ? '#ffffff' : st.accent; ctx.lineWidth = 1.3;
    tracePoly(ctx, 8, r + 6.5, 0); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** Renders the hero with a translucent dark core and constant luminous `#f4a8f4` contour. */
export function drawBlueprintHero(ctx: CanvasRenderingContext2D, p: BlueprintHeroRenderParams): void {
  const pal = getPalette(p.biomeId);
  const stroke = p.hitFlash ? '#ffffff' : pal.hero;
  const r = p.radius;
  ctx.save();
  ctx.fillStyle = p.hitFlash ? '#ffffff' : hexToRgba(pal.hero, p.dashing ? 0.3 : 0.2);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = p.hyperReflex ? 2.6 : 2.2;
  tracePoly(ctx, 8, r * 0.96, p.aimAngle + Math.PI / 8); ctx.fill(); ctx.stroke();
  if (p.squad && !p.hitFlash) {
    ctx.strokeStyle = hexToRgba(p.squadHueColor, 0.85); ctx.lineWidth = 1.25;
    drawCirclePath(ctx, 0, 0, r * 0.66); ctx.stroke();
  }
  drawDraftingAxes(ctx, r * 0.68, p.hitFlash ? '#ffffff' : hexToRgba(pal.hero, 0.52));
  ctx.rotate(p.aimAngle);
  const kick = Math.min(5, Math.max(0, p.recoilKick * 0.35));
  ctx.fillStyle = stroke;
  tracePts(ctx, [r * 0.36 - kick, 0, -kick, -r * 0.24, -r * 0.28 - kick, 0, -kick, r * 0.24]); ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.moveTo(r * 0.72 - kick, -6); ctx.lineTo(r * 1.28 - kick, 0); ctx.lineTo(r * 0.72 - kick, 6); ctx.stroke();
  ctx.restore();
}

/** Renders the companion pet in the constant luminous `hero` blueprint palette. */
export function drawBlueprintPet(ctx: CanvasRenderingContext2D, kind: PetKind, biomeId: BiomeId, clock: number): void {
  const pal = getPalette(biomeId);
  ctx.save();
  ctx.fillStyle = hexToRgba(pal.hero, 0.2);
  ctx.strokeStyle = pal.hero;
  ctx.lineWidth = 1.9;
  if (kind === 'hound') tracePts(ctx, [-10, -10, -3, -6, 3, -6, 10, -10, 11, 5, 0, 11, -11, 5]);
  else if (kind === 'owl') { const wy = Math.sin(clock * 2) * 1.5; tracePts(ctx, [0, -11, 13, wy, 0, 9, -13, wy]); }
  else tracePoly(ctx, 5, 11.5, -Math.PI / 2);
  ctx.fill(); ctx.stroke();
  drawDraftingAxes(ctx, 6, hexToRgba(pal.hero, 0.5));
  ctx.restore();
}

/** Renders T1/T2/T3 unified ground telegraphs in blazing `#fff6b8` (`palette.danger`). */
export function drawBlueprintTelegraphShape(ctx: CanvasRenderingContext2D, t: UnifiedTelegraphVisual, biomeId: BiomeId, pulseClock: number): void {
  const pal = getPalette(biomeId);
  const danger = t.lockInActive ? '#ffffff' : pal.danger;
  const progress = clamp01(t.progress);
  const fillAlpha = 0.14 + progress * 0.1;
  ctx.save();

  if (t.tier === 'T3') {
    ctx.fillStyle = hexToRgba(pal.danger, fillAlpha * 0.85);
    drawCirclePath(ctx, t.x, t.y, t.radius * 0.62); ctx.fill();
    ctx.strokeStyle = danger; ctx.lineWidth = 2.6; ctx.setLineDash([8, 5]);
    drawCirclePath(ctx, t.x, t.y, t.radius * (1.24 - progress * 0.54)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = pal.danger; ctx.lineWidth = 2.0;
    drawCirclePath(ctx, t.x, t.y, Math.max(10, t.radius * 0.62), -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress); ctx.stroke();
    const p = 5 + Math.sin(pulseClock * 18) * 1.6;
    const cy = t.y - t.radius - 13;
    ctx.fillStyle = pal.danger; tracePts(ctx, [t.x, cy - p, t.x + p, cy, t.x, cy + p, t.x - p, cy]); ctx.fill();
    ctx.restore();
    return;
  }

  const isRadial = t.shape === 'circle' || t.shape === 'arc';
  const start = t.shape === 'arc' ? t.angle - (t.coneHalfAngle ?? (t.tier === 'T2' ? 1.1 : 1.0)) : 0;
  const end = t.shape === 'arc' ? t.angle + (t.coneHalfAngle ?? (t.tier === 'T2' ? 1.1 : 1.0)) : Math.PI * 2;
  const traceArc = (rad: number) => { ctx.beginPath(); if (t.shape === 'arc') ctx.moveTo(t.x, t.y); ctx.arc(t.x, t.y, rad, start, end); if (t.shape === 'arc') ctx.closePath(); };

  if (t.tier === 'T2') {
    if (isRadial) {
      traceArc(t.radius); ctx.fillStyle = hexToRgba(pal.danger, fillAlpha); ctx.fill();
      ctx.strokeStyle = danger; ctx.lineWidth = 2.8; ctx.stroke();
      traceArc(t.radius + 4.5); ctx.strokeStyle = hexToRgba(pal.danger, 0.72); ctx.lineWidth = 1.25; ctx.stroke();
      drawCirclePath(ctx, t.x, t.y, Math.max(8, t.radius * (1 - progress * 0.86)), start, end);
      ctx.strokeStyle = danger; ctx.lineWidth = 1.8; ctx.stroke();
      drawCrosshairBrackets(ctx, t.x, t.y, Math.max(10, t.radius * 0.34), danger, 1.8);
    } else {
      const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
      const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
      const bandW = t.width ?? 24, len = Math.hypot(tx - t.x, ty - t.y);
      ctx.translate(t.x, t.y); ctx.rotate(t.angle);
      ctx.fillStyle = hexToRgba(pal.danger, fillAlpha); ctx.fillRect(0, -bandW * 0.5, len, bandW);
      ctx.strokeStyle = danger; ctx.lineWidth = 2.6; ctx.strokeRect(0, -bandW * 0.5, len, bandW);
      const cx = len * (0.18 + progress * 0.74);
      ctx.lineWidth = 2.0; ctx.beginPath(); ctx.moveTo(cx - 10, -bandW * 0.42); ctx.lineTo(cx + 8, 0); ctx.lineTo(cx - 10, bandW * 0.42); ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.setLineDash([9, 6]);
  if (isRadial) {
    traceArc(t.radius); ctx.fillStyle = hexToRgba(pal.danger, fillAlpha * 0.75); ctx.fill();
    ctx.strokeStyle = danger; ctx.lineWidth = 2.2; ctx.stroke();
  } else {
    const tx = t.targetX ?? t.x + Math.cos(t.angle) * t.radius;
    const ty = t.targetY ?? t.y + Math.sin(t.angle) * t.radius;
    ctx.strokeStyle = danger; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(t.x, t.y); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** Draws a luminous `#fff6b8` danger telegraph line with optional heavy timing pulse. */
export function drawBlueprintDangerLine(
  ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, biomeId: BiomeId, progress: number, heavy: boolean,
): void {
  const pal = getPalette(biomeId);
  const p = clamp01(progress);
  ctx.save();
  ctx.strokeStyle = pal.danger; ctx.globalAlpha = 0.68 + p * 0.32;
  ctx.lineWidth = (heavy ? 2.8 : 2.2) + p * 0.9;
  ctx.setLineDash(heavy ? [] : [10, 5]);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Draws a luminous `#fff6b8` danger telegraph circle with translucent fill & timing ring. */
export function drawBlueprintDangerCircle(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, biomeId: BiomeId, progress: number, heavy: boolean,
): void {
  const pal = getPalette(biomeId);
  const p = clamp01(progress);
  ctx.save();
  ctx.fillStyle = hexToRgba(pal.danger, 0.14 + p * 0.1);
  ctx.strokeStyle = pal.danger; ctx.lineWidth = heavy ? 2.8 : 2.2;
  drawCirclePath(ctx, x, y, radius); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = hexToRgba(pal.danger, 0.85); ctx.lineWidth = 1.6;
  drawCirclePath(ctx, x, y, Math.max(4, radius * p)); ctx.stroke();
  ctx.restore();
}
