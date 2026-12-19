import { Texture, TilingSprite } from 'pixi.js';
import type { BiomeId } from '../../core/types';
import { getPalette } from '../../data/visualPalette';
import { parseColorHex } from '../pixi/pixiColorAndTextureUtils';

export const BLUEPRINT_GRID_ALPHA = 0.055;
export const BLUEPRINT_GRID_TILE_PX = 128;
export const BLUEPRINT_GRID_SUB_PX = 32;
export const BLUEPRINT_GRID_PARALLAX = 0.14;

let cachedGridTexture: Texture | null = null;

function getBlueprintGridTexture(): Texture {
  if (cachedGridTexture && !cachedGridTexture.destroyed) {
    return cachedGridTexture;
  }
  if (typeof document === 'undefined') {
    return Texture.EMPTY;
  }

  const canvas = document.createElement('canvas');
  canvas.width = BLUEPRINT_GRID_TILE_PX;
  canvas.height = BLUEPRINT_GRID_TILE_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.EMPTY;

  ctx.clearRect(0, 0, BLUEPRINT_GRID_TILE_PX, BLUEPRINT_GRID_TILE_PX);

  // Minor blueprint subdivision lines (1px)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = BLUEPRINT_GRID_SUB_PX; i < BLUEPRINT_GRID_TILE_PX; i += BLUEPRINT_GRID_SUB_PX) {
    ctx.fillRect(i, 0, 1, BLUEPRINT_GRID_TILE_PX);
    ctx.fillRect(0, i, BLUEPRINT_GRID_TILE_PX, 1);
  }

  // Major tile border lines (1px)
  ctx.fillStyle = 'rgba(255, 255, 255, 1)';
  ctx.fillRect(0, 0, 1, BLUEPRINT_GRID_TILE_PX);
  ctx.fillRect(0, 0, BLUEPRINT_GRID_TILE_PX, 1);

  // Tiny architectural registration cross at tile origin
  ctx.fillRect(0, 0, 6, 1);
  ctx.fillRect(0, 0, 1, 6);

  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  texture.source.addressMode = 'repeat';
  cachedGridTexture = texture;
  return texture;
}

/**
 * Subtle cached architectural blueprint grid layer with minimal camera parallax.
 */
export class BlueprintGridLayer {
  public readonly sprite: TilingSprite;

  constructor() {
    this.sprite = new TilingSprite({
      texture: getBlueprintGridTexture(),
      width: BLUEPRINT_GRID_TILE_PX,
      height: BLUEPRINT_GRID_TILE_PX,
    });
    this.sprite.label = 'pixi_blueprint_grid';
    this.sprite.alpha = BLUEPRINT_GRID_ALPHA;
  }

  public update(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
    zoom: number,
    biomeId: BiomeId,
  ): void {
    const invZoom = 1 / Math.max(0.5, zoom);
    const width = viewportWidth * invZoom + 4;
    const height = viewportHeight * invZoom + 4;

    this.sprite.position.set(cameraX - width * 0.5, cameraY - height * 0.5);
    this.sprite.width = width;
    this.sprite.height = height;
    this.sprite.tilePosition.set(
      -cameraX * BLUEPRINT_GRID_PARALLAX,
      -cameraY * BLUEPRINT_GRID_PARALLAX,
    );
    this.sprite.tint = parseColorHex(getPalette(biomeId).ui, 0xcfd6e0);
  }

  public dispose(): void {
    if (!this.sprite.destroyed) {
      this.sprite.destroy({ texture: false });
    }
  }
}
