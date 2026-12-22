/**
 * Cached radial/cone light sprites and the light-pool draw helpers of the dramatic lighting pass
 * (sprites are baked once per color; zero per-frame canvas or gradient allocations).
 */
import type { DynamicLight2D } from '../rendererContract';

export const MAX_LIGHT_SPILL_ALPHA = 0.28;

let cachedCutoutSprite: HTMLCanvasElement | null = null;
let cachedConeCutoutSprite: HTMLCanvasElement | null = null;
const coloredConeCache = new Map<string, HTMLCanvasElement>();
const lightSpillCache = new Map<string, HTMLCanvasElement>();
const MAX_CONE_CACHE = 8;
const MAX_SPILL_CACHE = 48;
const CONE_SIZE = 256;
const CONE_ORIGIN_X = 16;
const CONE_ORIGIN_Y = 128;
const CONE_LENGTH = 232;

function makeRadialSprite(size: number, color: string, midStop: number, midColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const half = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, color);
  grad.addColorStop(midStop, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

export function getRadialCutoutSprite(): HTMLCanvasElement | null {
  if (!cachedCutoutSprite) {
    cachedCutoutSprite = makeRadialSprite(128, 'rgba(255, 255, 255, 1)', 0.55, 'rgba(255, 255, 255, 0.68)');
  }
  return cachedCutoutSprite;
}

function buildConeSprite(color: string, innerAlpha: number, outerAlpha: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = CONE_SIZE; c.height = CONE_SIZE;
  const gctx = c.getContext('2d');
  if (!gctx) return null;

  const drawWedge = (halfDeg: number, alphaAtOrigin: number, midStop: number, midAlpha: number): void => {
    const halfRad = (halfDeg * Math.PI) / 180;
    const grad = gctx.createRadialGradient(CONE_ORIGIN_X, CONE_ORIGIN_Y, 4, CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH);
    grad.addColorStop(0, color); grad.addColorStop(midStop, color); grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.save();
    gctx.globalAlpha = alphaAtOrigin;
    gctx.beginPath(); gctx.moveTo(CONE_ORIGIN_X, CONE_ORIGIN_Y);
    gctx.arc(CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH, -halfRad, halfRad);
    gctx.closePath(); gctx.fillStyle = grad; gctx.fill();
    gctx.restore();
    gctx.save();
    gctx.globalAlpha = midAlpha;
    gctx.beginPath(); gctx.moveTo(CONE_ORIGIN_X, CONE_ORIGIN_Y);
    gctx.arc(CONE_ORIGIN_X, CONE_ORIGIN_Y, CONE_LENGTH * 0.86, -halfRad * 0.78, halfRad * 0.78);
    gctx.closePath(); gctx.fillStyle = grad; gctx.fill();
    gctx.restore();
  };
  // Outer soft ~54° cone (±27°) and inner crisp ~26° beam (±13°)
  drawWedge(27, outerAlpha, 0.52, outerAlpha * 0.35);
  drawWedge(13, innerAlpha, 0.45, innerAlpha * 0.4);
  return c;
}

function getCached(map: Map<string, HTMLCanvasElement>, key: string, max: number, build: () => HTMLCanvasElement | null): HTMLCanvasElement | null {
  const hit = map.get(key);
  if (hit) return hit;
  if (map.size >= max) {
    const first = map.keys().next().value;
    if (first !== undefined) map.delete(first);
  }
  const built = build();
  if (built) map.set(key, built);
  return built;
}

export function getTacticalConeCutoutSprite(): HTMLCanvasElement | null {
  if (!cachedConeCutoutSprite) cachedConeCutoutSprite = buildConeSprite('#ffffff', 0.92, 0.58);
  return cachedConeCutoutSprite;
}

export function drawCutoutDisc(lctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, x: number, y: number, r: number, a: number): void {
  if (r <= 1 || a <= 0.005) return;
  lctx.globalAlpha = a > 1 ? 1 : a;
  lctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
}

export function drawOrientedCone(target: CanvasRenderingContext2D, sprite: HTMLCanvasElement, ox: number, oy: number, angle: number, rangePx: number, a: number): void {
  if (a <= 0.004 || rangePx <= 4) return;
  const s = rangePx / CONE_LENGTH;
  target.save();
  target.translate(ox, oy); target.rotate(angle); target.scale(s, s);
  target.globalAlpha = a > 1 ? 1 : a;
  target.drawImage(sprite, -CONE_ORIGIN_X, -CONE_ORIGIN_Y);
  target.restore();
}

export function getColoredConeSprite(tint: string): HTMLCanvasElement | null {
  return getCached(coloredConeCache, tint, MAX_CONE_CACHE, () => buildConeSprite(tint, 0.86, 0.38));
}

/** Carves room/combat light pools out of the darkness mask with deterministic flicker (zero Math.random). */
export function carveDynamicLightPools(
  lctx: CanvasRenderingContext2D, cutout: HTMLCanvasElement, lights: readonly DynamicLight2D[], pulseClock: number,
): void {
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.category === 'player') continue;
    const isFlicker = l.category === 'brazier' || l.category === 'portal' || l.category === 'thermal_zone';
    const freq = l.category === 'brazier' ? 7.8 : l.category === 'portal' ? 4.2 : 5.6;
    const amp = l.category === 'brazier' ? 0.06 : 0.035;
    const flicker = isFlicker ? 1 + Math.sin(pulseClock * freq + l.x * 0.037 + l.y * 0.053 + i * 1.7) * amp : 1;
    drawCutoutDisc(lctx, cutout, l.x, l.y, l.radius * 1.2 * flicker, Math.min(0.96, 0.46 + l.alpha * 1.9));
  }
}

/** Additive colored light spill, alpha-capped by `MAX_LIGHT_SPILL_ALPHA` (caller sets `lighter`). */
export function drawDynamicLightSpill(ctx: CanvasRenderingContext2D, lights: readonly DynamicLight2D[]): void {
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    if (l.category === 'player' || l.alpha <= 0.01) continue;
    const spill = getCached(lightSpillCache, l.color, MAX_SPILL_CACHE, () => makeRadialSprite(128, l.color, 0.35, l.color));
    if (!spill) continue;
    ctx.globalAlpha = Math.min(MAX_LIGHT_SPILL_ALPHA, l.alpha * 0.88);
    const r = l.radius * 1.08;
    ctx.drawImage(spill, l.x - r, l.y - r, r * 2, r * 2);
  }
}
