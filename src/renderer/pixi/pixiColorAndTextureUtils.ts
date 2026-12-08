import { Texture, type TextureSourceLike } from 'pixi.js';
import type { SpriteWeaponPivot } from '../../engine/assets/assetManifestTypes';
import type { AssetRegistry } from '../../engine/assets/assetRegistry';

export const PIXI_INK_HEX = 0x060609;
export const PIXI_BONE_HEX = 0xf5f1e6;
export const PIXI_CRIMSON_HEX = 0xd92638;
export const PIXI_GOLD_HEX = 0xfbbf24;
export const PIXI_PARRY_HEX = 0xfef08a;

export interface CompactRigWeaponTransform {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly flipY: boolean;
}

export interface PixiPerformanceBudget {
  readonly isMobile: boolean;
  readonly lightMapScale: number;
  readonly maxLights: number;
  readonly maxParticles: number;
  readonly maxProjectilesGlow: number;
}

const imageTextureCache = new Map<string, Texture>();
let cachedRadialGlowTexture: Texture | null = null;

/** Parses CSS `#rgb`, `#rrggbb`, or `rgb(a)` color strings into a 24-bit hex integer. */
export function parseColorHex(color: string | undefined, fallback = 0xffffff): number {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const raw = trimmed.slice(1);
    if (raw.length === 3) {
      const r = parseInt(raw[0] + raw[0], 16);
      const g = parseInt(raw[1] + raw[1], 16);
      const b = parseInt(raw[2] + raw[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return (r << 16) | (g << 8) | b;
      }
    } else if (raw.length >= 6) {
      const parsed = parseInt(raw.slice(0, 6), 16);
      if (Number.isFinite(parsed)) return parsed & 0xffffff;
    }
    return fallback;
  }
  const match = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(trimmed);
  if (match) {
    const r = Math.max(0, Math.min(255, Number(match[1])));
    const g = Math.max(0, Math.min(255, Number(match[2])));
    const b = Math.max(0, Math.min(255, Number(match[3])));
    return (r << 16) | (g << 8) | b;
  }
  return fallback;
}

/** Resolves a deterministic GPU performance budget scaled for 60 FPS on mobile viewports. */
export function computePixiPerformanceBudget(viewportWidth: number): PixiPerformanceBudget {
  const isMobile = viewportWidth <= 920;
  return isMobile
    ? {
        isMobile: true,
        lightMapScale: 0.5,
        maxLights: 18,
        maxParticles: 64,
        maxProjectilesGlow: 10,
      }
    : {
        isMobile: false,
        lightMapScale: 0.75,
        maxLights: 32,
        maxParticles: 160,
        maxProjectilesGlow: 18,
      };
}

/**
 * Pure deterministic 360° weapon rig transform relative to actor center, honoring
 * `compact_rig` weaponPivot normalized coordinates, aimAngle, and recoil kick.
 */
export function computeCompactRigWeaponTransform(
  actorX: number,
  actorY: number,
  aimAngle: number,
  recoilKick: number,
  pivot?: SpriteWeaponPivot,
  frameWidth = 32,
  frameHeight = 32,
): CompactRigWeaponTransform {
  const px = pivot ? (pivot.x - 0.5) * frameWidth : 2;
  const py = pivot ? (pivot.y - 0.5) * frameHeight : 1;
  const offset = pivot?.offsetPx ?? 8;
  const aim360 = pivot?.aim360 ?? true;
  const cos = Math.cos(aimAngle);
  const sin = Math.sin(aimAngle);
  const effectiveDist = Math.max(0, offset - recoilKick * 0.65);
  return {
    x: actorX + px + cos * effectiveDist,
    y: actorY + py + sin * effectiveDist,
    rotation: aim360 ? aimAngle : cos < 0 ? Math.PI : 0,
    flipY: cos < 0,
  };
}

function isSupportedImageSource(source: unknown): source is HTMLImageElement | HTMLCanvasElement {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return source.complete && (source.naturalWidth > 0 || source.width > 0);
  }
  if (typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement) {
    return source.width > 0 && source.height > 0;
  }
  return false;
}

/**
 * Resolves and caches a crisp nearest-neighbor Pixi Texture from an AssetRegistry loaded image.
 * Returns `null` if the asset is not loaded or not a valid browser image source.
 */
export function getRegistryPixiTexture(registry: AssetRegistry, assetKey: string): Texture | null {
  const existing = imageTextureCache.get(assetKey);
  if (existing && !existing.destroyed) return existing;

  const loaded = registry.getLoadedImage(assetKey);
  if (!loaded || !isSupportedImageSource(loaded.source)) return null;

  const tex = Texture.from(loaded.source as TextureSourceLike);
  tex.source.scaleMode = 'nearest';
  imageTextureCache.set(assetKey, tex);
  return tex;
}

/** Generates a single cached white radial falloff texture for tintable GPU 2D lights. */
export function getRadialLightTexture(size = 128): Texture {
  if (cachedRadialGlowTexture && !cachedRadialGlowTexture.destroyed) {
    return cachedRadialGlowTexture;
  }
  if (typeof document === 'undefined') {
    return Texture.WHITE;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.WHITE;

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cachedRadialGlowTexture = Texture.from(canvas);
  return cachedRadialGlowTexture;
}

/** Disposes cached Pixi textures created from registry images and radial light sprite. */
export function clearPixiTextureCaches(): void {
  for (const tex of imageTextureCache.values()) {
    if (!tex.destroyed) tex.destroy(false);
  }
  imageTextureCache.clear();
  if (cachedRadialGlowTexture && !cachedRadialGlowTexture.destroyed) {
    cachedRadialGlowTexture.destroy(true);
  }
  cachedRadialGlowTexture = null;
}
