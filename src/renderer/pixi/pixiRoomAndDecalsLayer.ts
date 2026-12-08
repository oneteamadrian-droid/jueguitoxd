import { Container, Graphics, RenderTexture, Sprite, Texture, type Renderer } from 'pixi.js';
import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import { getCityHubState } from '../../core/hub/cityHubState';
import type { FloorDecal, GamePhase } from '../../core/types';
import type { World } from '../../core/World';
import { getWorldRubbleVersion } from '../../core/world/tacticalRoomProps';
import type { AssetBiomeScope, TilesetAssetEntry } from '../../engine/assets/assetManifestTypes';
import type { AssetRegistry } from '../../engine/assets/assetRegistry';
import { getRegistryPixiTexture, parseColorHex, PIXI_GOLD_HEX, PIXI_INK_HEX } from './pixiColorAndTextureUtils';
import {
  buildHubPlazaGraphics,
  buildProceduralRoomGraphics,
  populateTilesetRoomSprites,
} from './pixiRoomGeometry';

const MAX_DECAL_RT_DIM = 2048;

/** Resolves the matching tileset manifest entry for a given room or hub scope. */
export function resolveRoomTilesetEntry(
  registry: AssetRegistry,
  scope: AssetBiomeScope,
): TilesetAssetEntry | null {
  const preferredId = scope === 'hub' ? 'city_hub_tileset' : `biome_${scope}_tileset`;
  const direct = registry.getTileset(preferredId);
  if (direct) return direct;
  const all = Object.values(registry.manifest.tilesets);
  for (let i = 0; i < all.length; i++) {
    if (all[i].biomeId === scope) return all[i];
  }
  return null;
}

/**
 * GPU Room Architecture, Real Tileset Loader (16|32|64|128 px), Dynamic Floor Features,
 * and Persistent Per-Room Decal `RenderTexture` (reset cleanly on `clearRoomCaches()`).
 */
export class PixiRoomAndDecalsLayer {
  public readonly container = new Container();

  private readonly staticRoomContainer = new Container();
  private readonly decalsSprite = new Sprite(Texture.EMPTY);
  private readonly dynamicFloorGfx = new Graphics();
  private readonly decalStampGfx = new Graphics();

  private decalTexture: RenderTexture | null = null;
  private decalScale = 1;
  private cachedRoomKey = '';
  private stampedDecals = new WeakSet<FloorDecal>();
  private lastDecalCount = 0;
  private slicedTileTextures: Texture[] = [];
  private activeTilesetUsed = false;

  constructor() {
    this.container.label = 'pixi_room_and_decals';
    this.staticRoomContainer.label = 'pixi_room_static';
    this.decalsSprite.label = 'pixi_room_decals_rt';
    this.dynamicFloorGfx.label = 'pixi_room_dynamic_floor';
    this.container.addChild(this.staticRoomContainer, this.decalsSprite, this.dynamicFloorGfx);
  }

  public get usingRealTileset(): boolean {
    return this.activeTilesetUsed;
  }

  public get hasDecalRenderTexture(): boolean {
    return this.decalTexture !== null && !this.decalTexture.destroyed;
  }

  public update(
    renderer: Renderer | null,
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    phase: GamePhase,
    clock: number,
    registry: AssetRegistry,
  ): void {
    const hub = phase === 'hub' ? getCityHubState(world) : null;
    const isHub = hub !== null;
    const room = world.room;
    const rubbleVer = getWorldRubbleVersion(world);
    const scope: AssetBiomeScope = isHub ? 'hub' : room.biomeId;
    const tileset = resolveRoomTilesetEntry(registry, scope);
    const tilesetTex =
      tileset && !tileset.placeholder ? getRegistryPixiTexture(registry, `tileset:${tileset.id}`) : null;

    const width = hub ? hub.width : room.width;
    const height = hub ? hub.height : room.height;
    const nextKey = hub
      ? `hub:${hub.evolutionTier}:${width}x${height}:${tilesetTex ? tileset?.id : 'geo'}`
      : `${room.roomNumber}:${room.biomeId}:${room.shape}:${width}x${height}:${theme.id}:${rubbleVer}:${tilesetTex ? tileset?.id : 'geo'}`;

    if (nextKey !== this.cachedRoomKey) {
      this.clearStaticChildren();
      this.resetDecalRenderTexture(renderer, width, height);
      if (tileset && tilesetTex) {
        populateTilesetRoomSprites(
          this.staticRoomContainer,
          room,
          tileset,
          tilesetTex,
          width,
          height,
          isHub,
          this.slicedTileTextures,
        );
        this.activeTilesetUsed = true;
      } else if (hub) {
        this.staticRoomContainer.addChild(buildHubPlazaGraphics(hub));
        this.activeTilesetUsed = false;
      } else {
        this.staticRoomContainer.addChild(buildProceduralRoomGraphics(room, palette, theme));
        this.activeTilesetUsed = false;
      }
      this.cachedRoomKey = nextKey;
    }

    if (!isHub && renderer) {
      this.stampNewFloorDecals(renderer, world.floorDecals);
    }
    this.drawDynamicFloorElements(world, palette, theme, isHub, clock);
  }

  private resetDecalRenderTexture(renderer: Renderer | null, width: number, height: number): void {
    if (this.decalTexture && !this.decalTexture.destroyed) {
      this.decalTexture.destroy(true);
    }
    this.decalTexture = null;
    this.stampedDecals = new WeakSet<FloorDecal>();
    this.lastDecalCount = 0;

    const safeW = Math.max(1, Math.round(width));
    const safeH = Math.max(1, Math.round(height));
    const maxDim = Math.max(safeW, safeH);
    this.decalScale = maxDim > MAX_DECAL_RT_DIM ? MAX_DECAL_RT_DIM / maxDim : 1;

    if (!renderer) {
      this.decalsSprite.texture = Texture.EMPTY;
      return;
    }

    const rtW = Math.max(1, Math.round(safeW * this.decalScale));
    const rtH = Math.max(1, Math.round(safeH * this.decalScale));
    this.decalTexture = RenderTexture.create({ width: rtW, height: rtH, resolution: 1 });
    this.decalsSprite.texture = this.decalTexture;
    this.decalsSprite.position.set(0, 0);
    this.decalsSprite.scale.set(1 / this.decalScale, 1 / this.decalScale);

    this.decalStampGfx.clear();
    renderer.render({
      container: this.decalStampGfx,
      target: this.decalTexture,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
  }

  private stampNewFloorDecals(renderer: Renderer, decals: readonly FloorDecal[]): void {
    if (!this.decalTexture || this.decalTexture.destroyed) return;
    if (decals.length < this.lastDecalCount) {
      this.stampedDecals = new WeakSet<FloorDecal>();
      this.decalStampGfx.clear();
      renderer.render({
        container: this.decalStampGfx,
        target: this.decalTexture,
        clear: true,
        clearColor: [0, 0, 0, 0],
      });
    }
    this.lastDecalCount = decals.length;

    let pending = 0;
    this.decalStampGfx.clear();
    this.decalStampGfx.scale.set(this.decalScale, this.decalScale);

    for (let i = 0; i < decals.length; i++) {
      const d = decals[i];
      if (this.stampedDecals.has(d)) continue;
      this.stampedDecals.add(d);
      pending += 1;

      const col = parseColorHex(d.color, 0x262936);
      const cos = Math.cos(d.rotation);
      const sin = Math.sin(d.rotation);
      if (d.kind === 'scorch') {
        this.decalStampGfx
          .circle(d.x, d.y, d.radius * 0.88).fill({ color: 0x060609, alpha: d.alpha * 0.58 })
          .circle(d.x, d.y, d.radius * 0.64).stroke({ color: col, width: 1.6, alpha: d.alpha });
      } else if (d.kind === 'slash') {
        const dx = cos * d.radius;
        const dy = sin * d.radius;
        this.decalStampGfx
          .moveTo(d.x - dx, d.y - dy).lineTo(d.x + dx, d.y + dy).stroke({ color: PIXI_INK_HEX, width: 3.8, alpha: d.alpha })
          .moveTo(d.x - dx, d.y - dy).lineTo(d.x + dx, d.y + dy).stroke({ color: col, width: 1.8, alpha: d.alpha });
      } else if (d.kind === 'crack') {
        this.decalStampGfx
          .moveTo(d.x - d.radius * 0.8, d.y - d.radius * 0.35)
          .lineTo(d.x, d.y).lineTo(d.x + d.radius * 0.78, d.y + d.radius * 0.28)
          .moveTo(d.x, d.y).lineTo(d.x - d.radius * 0.28, d.y + d.radius * 0.65)
          .stroke({ color: PIXI_INK_HEX, width: 2.3, alpha: d.alpha });
      } else {
        const r = d.radius;
        this.decalStampGfx
          .poly([
            d.x + cos * r * 0.72, d.y + sin * r * 0.72,
            d.x - sin * r * 0.46, d.y + cos * r * 0.46,
            d.x - cos * r * 0.65, d.y - sin * r * 0.65,
            d.x + sin * r * 0.52, d.y - cos * r * 0.52,
          ])
          .fill({ color: col, alpha: d.alpha })
          .stroke({ color: PIXI_INK_HEX, width: 1.2, alpha: d.alpha });
      }
    }

    if (pending > 0) {
      renderer.render({ container: this.decalStampGfx, target: this.decalTexture, clear: false });
    }
  }

  private drawDynamicFloorElements(
    world: World,
    palette: BiomePalette,
    theme: AestheticThemeConfig,
    isHub: boolean,
    clock: number,
  ): void {
    const g = this.dynamicFloorGfx;
    g.clear();
    if (isHub) return;

    const room = world.room;
    for (let i = 0; i < world.biomeTraps.length; i++) {
      const t = world.biomeTraps[i];
      const activeColor =
        t.kind === 'lava_vent'
          ? 0xf97316
          : t.kind === 'ice_patch'
            ? 0x38bdf8
            : t.kind === 'acid_pool'
              ? 0xa3e635
              : t.kind === 'void_rift'
                ? 0xa855f7
                : 0xcbd5e1;
      g.circle(t.x, t.y, t.radius)
        .fill({ color: activeColor, alpha: t.active ? 0.34 : 0.12 })
        .stroke({ color: t.active ? activeColor : PIXI_INK_HEX, width: t.active ? 2.4 : 1.5, alpha: 0.75 });
    }

    for (let i = 0; i < world.statusZones.length; i++) {
      const z = world.statusZones[i];
      const col = z.kind === 'fire' ? 0xf97316 : z.kind === 'cryo' ? 0x38bdf8 : 0xa3e635;
      const ratio = Math.max(0.15, z.life / Math.max(0.05, z.maxLife));
      g.circle(z.x, z.y, z.radius)
        .fill({ color: col, alpha: 0.22 * ratio })
        .stroke({ color: col, width: 2, alpha: 0.65 * ratio });
    }

    for (let i = 0; i < world.classSkillZones.length; i++) {
      const cz = world.classSkillZones[i];
      const col = parseColorHex(cz.color, 0x38bdf8);
      g.circle(cz.x, cz.y, cz.radius)
        .fill({ color: col, alpha: 0.16 })
        .stroke({ color: col, width: 2.2, alpha: 0.72 });
    }

    const gate = room.exitGate;
    const gateCol = gate.unlocked
      ? parseColorHex(room.isBonusRoom ? '#c9973e' : palette.accent, PIXI_GOLD_HEX)
      : 0x334155;
    const pulse = gate.unlocked ? 0.62 + 0.28 * Math.sin(clock * 6) : 0.35;
    g.rect(gate.x, gate.y, gate.width, gate.height)
      .fill({ color: gateCol, alpha: gate.unlocked ? 0.32 * pulse : 0.2 })
      .stroke({ color: gate.unlocked ? gateCol : parseColorHex(theme.trimStroke, 0x64748b), width: 3 });

    if (room.secretWall) {
      const sw = room.secretWall;
      g.rect(sw.x, sw.y, sw.w, sw.h)
        .fill({ color: sw.opened ? PIXI_GOLD_HEX : 0x1e222b, alpha: sw.opened ? 0.28 : 0.75 })
        .stroke({ color: sw.opened ? PIXI_GOLD_HEX : PIXI_INK_HEX, width: 2.2 });
    }
  }

  private clearStaticChildren(): void {
    const children = this.staticRoomContainer.removeChildren();
    for (let i = 0; i < children.length; i++) children[i].destroy({ children: true });
    for (let i = 0; i < this.slicedTileTextures.length; i++) {
      if (!this.slicedTileTextures[i].destroyed) this.slicedTileTextures[i].destroy(false);
    }
    this.slicedTileTextures = [];
  }

  public clearRoomCaches(): void {
    this.cachedRoomKey = '';
    this.activeTilesetUsed = false;
    this.clearStaticChildren();
    if (this.decalTexture && !this.decalTexture.destroyed) this.decalTexture.destroy(true);
    this.decalTexture = null;
    this.decalsSprite.texture = Texture.EMPTY;
    this.stampedDecals = new WeakSet<FloorDecal>();
    this.lastDecalCount = 0;
    this.dynamicFloorGfx.clear();
  }

  public dispose(): void {
    this.clearRoomCaches();
    this.decalStampGfx.destroy();
    this.container.destroy({ children: true });
  }
}
