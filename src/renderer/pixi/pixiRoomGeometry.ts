import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { CityHubState } from '../../core/hub/cityHubState';
import type { RoomLayout } from '../../core/types';
import type { TilesetAssetEntry } from '../../engine/assets/assetManifestTypes';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';
import { DEPTH_25D, hashString32, hashVisual32 } from '../depth/depth25DMetrics';
import { parseColorHex, PIXI_GOLD_HEX, PIXI_INK_HEX } from './pixiColorAndTextureUtils';

/** Tiles a room or hub plaza from a loaded real `AssetRegistry` tileset (`16 | 32 | 64 | 128 px`). */
export function populateTilesetRoomSprites(
  target: Container,
  room: RoomLayout,
  tileset: TilesetAssetEntry,
  baseTex: Texture,
  width: number,
  height: number,
  isHub: boolean,
  ownedTexturesOut: Texture[],
): void {
  const ts = tileset.tileSizePx;
  const cols = Math.max(1, Math.min(tileset.columns, Math.floor(baseTex.width / ts)));
  const rows = Math.max(1, Math.min(tileset.rows, Math.floor(baseTex.height / ts)));
  const floorTiles: Texture[] = [];
  const wallTiles: Texture[] = [];

  for (let c = 0; c < Math.min(4, cols); c++) {
    const floorFrame = new Texture({
      source: baseTex.source,
      frame: new Rectangle(c * ts, 0, ts, ts),
    });
    floorTiles.push(floorFrame);
    ownedTexturesOut.push(floorFrame);

    const wallRow = rows > 1 ? 1 : 0;
    const wallFrame = new Texture({
      source: baseTex.source,
      frame: new Rectangle(c * ts, wallRow * ts, ts, ts),
    });
    wallTiles.push(wallFrame);
    ownedTexturesOut.push(wallFrame);
  }

  const wall = ARENA_CONFIG.wallThickness;
  const seed = hashString32(`${isHub ? 'hub' : room.roomNumber}:${tileset.id}:${ts}`);
  const tilesX = Math.ceil(width / ts);
  const tilesY = Math.ceil(height / ts);

  for (let ty = 0; ty < tilesY; ty++) {
    const py = ty * ts;
    for (let tx = 0; tx < tilesX; tx++) {
      const px = tx * ts;
      const isWall = px < wall || py < wall || px + ts > width - wall || py + ts > height - wall;
      const pool = isWall ? wallTiles : floorTiles;
      const idx = hashVisual32(tx, ty, seed) % pool.length;
      const sp = new Sprite(pool[idx]);
      sp.position.set(px, py);
      target.addChild(sp);
    }
  }

  const trim = new Graphics();
  trim.rect(wall, wall, width - wall * 2, height - wall * 2).stroke({ color: PIXI_INK_HEX, width: 3.4 });
  target.addChild(trim);
}

/** Builds clean monumental City-Hub plaza geometry when tilesets are placeholders. */
export function buildHubPlazaGraphics(hub: CityHubState): Graphics {
  const { width, height, wallThickness: wt } = hub;
  const innerW = width - wt * 2;
  const innerH = height - wt * 2;
  const g = new Graphics();

  g.rect(0, 0, width, height).fill({ color: 0x090b10 });
  g.rect(wt, wt, innerW, innerH).fill({ color: 0x141720 });

  const tile = 64;
  for (let sx = wt; sx < width - wt; sx += tile) {
    for (let sy = wt; sy < height - wt; sy += tile) {
      const h = hashVisual32(sx, sy, 771 + hub.evolutionTier) % 8;
      if (h === 0 || h === 1) g.rect(sx, sy, tile, tile).fill({ color: 0x05060a, alpha: 0.18 });
      else if (h === 2) g.rect(sx, sy, tile, tile).fill({ color: 0xe5dfd2, alpha: 0.035 });
    }
  }
  for (let x = wt + tile; x < width - wt; x += tile) {
    g.moveTo(x, wt).lineTo(x, height - wt).stroke({ color: 0x05060a, width: 1.5, alpha: 0.5 });
  }
  for (let y = wt + tile; y < height - wt; y += tile) {
    g.moveTo(wt, y).lineTo(width - wt, y).stroke({ color: 0x05060a, width: 1.5, alpha: 0.5 });
  }
  g.circle(hub.spawnPoint.x, hub.spawnPoint.y, 130).stroke({
    color: hub.evolutionTier >= 3 ? PIXI_GOLD_HEX : 0x94a3b8,
    width: 3,
    alpha: 0.34,
  });
  g.rect(0, 0, width, wt).fill({ color: 0x1e222e });
  g.rect(wt, wt - 22, innerW, 22).fill({ color: 0x05060a, alpha: 0.5 });
  g.rect(wt, wt, innerW, innerH).stroke({ color: PIXI_INK_HEX, width: 3.4 });
  return g;
}

/** Builds clean brutalist 2.5D room architecture geometry when tilesets are placeholders. */
export function buildProceduralRoomGraphics(
  room: RoomLayout,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
): Graphics {
  const { width, height, floorDetails, wallBlocks, obstacles } = room;
  const w = ARENA_CONFIG.wallThickness;
  const innerW = width - w * 2;
  const innerH = height - w * 2;
  const desc = getRoomArchitectureDescriptor(room);
  const seed = hashString32(`${room.roomNumber}:${room.biomeId}:${desc.theme}:${room.shape}`);
  const g = new Graphics();

  const floorCol = parseColorHex(desc.floorTone, 0x181a1f);
  const wallFill = parseColorHex(palette.wallFill, 0x151820);
  const wallTop = parseColorHex(palette.wallTop, 0x262a36);
  const trimAccent = parseColorHex(desc.trimAccent, 0x38bdf8);
  const floorSubtle = parseColorHex(palette.floorSubtle, 0x242834);
  const floorAccent = parseColorHex(palette.floorAccent, 0x38bdf8);
  const voidCol = parseColorHex(palette.voidFill, 0x07080d);

  g.rect(0, 0, width, height).fill({ color: wallFill });
  g.rect(w, w, innerW, innerH).fill({ color: floorCol });

  const slab = desc.slabSize;
  for (let sx = w; sx < width - w; sx += slab) {
    for (let sy = w; sy < height - w; sy += slab) {
      const sw = Math.min(slab, width - w - sx);
      const sh = Math.min(slab, height - w - sy);
      const h = hashVisual32(sx, sy, seed) % 9;
      if (h === 0 || h === 1) g.rect(sx, sy, sw, sh).fill({ color: 0x05060a, alpha: 0.16 });
      else if (h === 2) g.rect(sx, sy, sw, sh).fill({ color: 0xe5dfd2, alpha: 0.032 });
    }
  }
  for (let x = w + slab; x < width - w; x += slab) {
    g.moveTo(x, w).lineTo(x, height - w).stroke({ color: 0x06070a, width: 2, alpha: 0.56 });
  }
  for (let y = w + slab; y < height - w; y += slab) {
    g.moveTo(w, y).lineTo(width - w, y).stroke({ color: 0x06070a, width: 2, alpha: 0.56 });
  }

  for (let i = 0; i < floorDetails.length; i++) {
    const d = floorDetails[i];
    if (d.variant === 'stone') {
      g.rect(d.x - d.size * 0.5, d.y - d.size * 0.32, d.size, d.size * 0.64)
        .fill({ color: floorSubtle, alpha: 0.85 })
        .stroke({ color: PIXI_INK_HEX, width: 1, alpha: 0.48 });
    } else if (d.variant === 'crack') {
      g.moveTo(d.x - d.size * 0.5, d.y)
        .lineTo(d.x - d.size * 0.08, d.y - d.size * 0.2)
        .lineTo(d.x + d.size * 0.2, d.y + d.size * 0.1)
        .lineTo(d.x + d.size * 0.5, d.y + d.size * 0.16)
        .stroke({ color: 0x05060a, width: 2, alpha: 0.68 });
    } else {
      g.rect(d.x - 2.5, d.y - 2.5, 5, 5).fill({ color: floorAccent, alpha: 0.72 });
    }
  }

  // Contact AO & 2.5D Extruded North Parapet
  g.rect(w, w, innerW, 28).fill({ color: 0x040508, alpha: 0.42 });
  g.rect(w, w, 18, innerH).fill({ color: 0x040508, alpha: 0.3 });
  for (let i = 0; i < obstacles.length; i++) {
    const ob = obstacles[i];
    g.rect(ob.x - 4, ob.y + ob.h - 4, ob.w + 16, 14).fill({ color: 0x040509, alpha: 0.44 });
  }

  const parapetH = Math.max(16, w - Math.min(26, Math.round(DEPTH_25D.northWallExtrudeH * 0.68)));
  const facadeH = w - parapetH;
  g.rect(3, 3, width - 6, parapetH).fill({ color: wallTop });
  g.rect(3, height - w + 5, width - 6, w - 8).fill({ color: wallTop });
  g.rect(3, 3, w - 12, height - 6).fill({ color: wallTop });
  g.rect(width - w + 9, 3, w - 12, height - 6).fill({ color: wallTop });
  g.rect(w, parapetH + 2, innerW, facadeH - 2).fill({ color: 0x05060a, alpha: 0.52 });
  g.rect(w, parapetH, innerW, 2).fill({ color: 0xe5dfd2, alpha: 0.22 });

  for (let i = 0; i < wallBlocks.length; i++) {
    const b = wallBlocks[i];
    g.rect(b.x - 6, b.y - 4, b.w + 16, b.h + 18).fill({ color: 0x05060a, alpha: 0.44 });
    g.rect(b.x, b.y, b.w, b.h).fill({ color: wallFill });
    g.rect(b.x + 2, b.y + 2, b.w - 4, b.h - 4).fill({ color: wallTop });
    const faceH = Math.min(22, Math.max(12, Math.round(w * 0.44)));
    g.rect(b.x, b.y + b.h - faceH, b.w, faceH).fill({ color: 0x05060a, alpha: 0.5 });
    if (b.w >= 88 && b.h >= 88) {
      g.rect(b.x + 24, b.y + 24, b.w - 48, b.h - 48)
        .fill({ color: voidCol })
        .stroke({ color: PIXI_INK_HEX, width: 2.2 });
    }
    g.rect(b.x, b.y, b.w, b.h).stroke({ color: PIXI_INK_HEX, width: 3 });
  }

  g.rect(w - 4, w - 4, innerW + 8, innerH + 8).stroke({
    color: parseColorHex(theme.trimStroke, trimAccent),
    width: 1.6,
    alpha: 0.36,
  });
  g.rect(w, w, innerW, innerH).stroke({ color: PIXI_INK_HEX, width: 3.4 });
  return g;
}
