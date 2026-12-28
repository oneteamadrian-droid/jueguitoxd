/**
 * Path C: the same picture as path B made of sprites. Scenery, shots and actor sheets are uploaded once; each frame
 * only moves sprites, and the normal, emission and mask channels are drawn by the GPU into its own textures.
 */
import { Container, RenderTexture, Sprite, Texture, type WebGLRenderer } from 'pixi.js';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../../core/config';
import type { ObstacleRect, ProjectileEntity } from '../../core/types';
import { World } from '../../core/World';
import { BLOOM_LIMITS } from '../../data/combatReadability';
import { getWorldTacticalProps } from '../../core/world/tacticalRoomProps';
import { beginActorFrame } from '../../renderer/atlas/actorAtlas';
import { readActorQueue, type BakedEntry } from '../../renderer/atlas/actorFrameQueue';
import { enemyTopPx } from '../../renderer/atlas/enemyBodies';
import { warmRoomFigures } from '../../renderer/atlas/warmFigures';
import { getOrBakeRoomArchitecture } from '../../renderer/depth/biomeArchitectureBake';
import { computeEnemyVisualZ, computePlayerVisualZ, computeShadowMetrics } from '../../renderer/depth/depth25DMetrics';
import { buildRoomYSortQueue } from '../../renderer/depth/ySortedWorldLayer';
import { COMBAT_MASK_SCALE } from '../../renderer/hybrid/combatMaskPass';
import { EMISSIVE_BUFFER_SCALE, getOrBakeRoomEmissiveMask } from '../../renderer/hybrid/emissiveBufferPass';
import { getEntityDomeSprite, getOrBakeRoomNormalMap } from '../../renderer/hybrid/roomNormalMapBake';
import { drawFloorDecals } from '../../renderer/layers/arenaFloorLayer';
import { drawProjectiles } from '../../renderer/layers/combatFeedbackLayer';
import { INK, playerProjectileColor } from '../../renderer/layers/drawUtils';
import { EventBus } from '../../engine/EventBus';
import { bakeDecal, bakeDisc, sheetTextures, uploadOnce, type Decal } from './gpuBake';
import { createSilentContext } from './silentContext';
import type { SpikeWorld, Viewport } from './spikePipeline';
import type { SpikeScene } from './spikeScene';

const NORMAL_SCALE = 0.5;
/** Actors have the highest ids of the Y queue: everything below is scenery that does not move. */
const FIRST_ACTOR_ID = 80000;
const SHADOW_COLOR = 0x05060a;
const WHITE = 0xffffff;

/** Reuses its sprites every frame, in the order they are asked for. */
class SpritePool {
  public readonly container = new Container();
  private used = 0;
  private readonly sprites: Sprite[] = [];

  public begin(): void { this.used = 0; }

  public next(texture: Texture, x: number, y: number, scaleX: number, scaleY: number, alpha = 1, tint = WHITE): Sprite {
    let sprite = this.sprites[this.used];
    if (!sprite) {
      sprite = new Sprite();
      this.sprites.push(sprite);
      this.container.addChild(sprite);
    }
    this.used += 1;
    sprite.visible = true;
    sprite.blendMode = 'normal';
    sprite.texture = texture;
    sprite.position.set(x, y);
    sprite.scale.set(scaleX, scaleY);
    sprite.pivot.set(0, 0);
    sprite.rotation = 0;
    sprite.alpha = alpha;
    sprite.tint = tint;
    return sprite;
  }

  public box(x: number, y: number, w: number, h: number, tint: number, alpha = 1): void {
    this.next(Texture.WHITE, x, y, w / Texture.WHITE.width, h / Texture.WHITE.height, alpha, tint);
  }

  public decal(decal: Decal, x = 0, y = 0): Sprite {
    return this.next(decal.texture, x + decal.left, y + decal.top, decal.scale, decal.scale);
  }

  /** One channel of a sheet, placed like `drawBakedBody` places it. */
  public body({ sheet, x, y, scaleX, scaleY, turn }: BakedEntry, texture: Texture, alpha = 1): Sprite {
    const perPxX = sheet.worldWidth / texture.width;
    const perPxY = sheet.worldHeight / texture.height;
    const sprite = this.next(texture, x, y, perPxX * scaleX, perPxY * scaleY, alpha);
    sprite.pivot.set(-sheet.left / perPxX, -sheet.top / perPxY);
    sprite.rotation = turn;
    return sprite;
  }

  public end(): void {
    for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}

const tints = new Map<string, number>();
function tintOf(hex: string): number {
  let tint = tints.get(hex);
  if (tint === undefined) tints.set(hex, tint = Number.parseInt(hex.slice(1), 16));
  return tint;
}

interface StaticItem { readonly decal: Decal | null; readonly cover: ObstacleRect | null }

export function createGpuWorld(scene: SpikeScene, { width, height, dpr }: Viewport): SpikeWorld {
  const { world, camera } = scene;
  const { room } = world;
  const palette = BIOME_PALETTES[room.biomeIndex % BIOME_PALETTES.length];
  const theme = AESTHETIC_THEMES[world.resolveAesthetic()];
  const pxPerWorldPx = camera.zoom * dpr;
  const color = new SpritePool();
  const normal = new SpritePool();
  const glow = new SpritePool();
  const mask = new SpritePool();
  const target = (scale: number): RenderTexture => RenderTexture.create({ width: Math.round(width * scale), height: Math.round(height * scale), resolution: 1 });
  const normalTarget = target(NORMAL_SCALE);
  const glowTarget = target(EMISSIVE_BUFFER_SCALE);
  const maskTarget = target(COMBAT_MASK_SCALE);
  const silent = createSilentContext();
  const disc = bakeDisc();

  const requireBake = (canvas: HTMLCanvasElement | null): Texture => {
    if (!canvas) throw new Error('No se ha podido preparar la sala');
    return uploadOnce(canvas);
  };
  const floor = requireBake(getOrBakeRoomArchitecture(room, palette, theme, 0, true));
  const roomNormals = requireBake(getOrBakeRoomNormalMap(room));
  const roomGlow = requireBake(getOrBakeRoomEmissiveMask(room));
  const dome = requireBake(getEntityDomeSprite());

  // Marks on the floor are painted once, however many there are.
  const marks = bakeDecal(room.width, room.height, pxPerWorldPx, (ctx) => drawFloorDecals(ctx, world));

  const statics = new Map<number, StaticItem>();
  beginActorFrame(pxPerWorldPx);
  for (const item of buildRoomYSortQueue(world, palette, theme, 1, 0).queue) {
    if (item.stableId >= FIRST_ACTOR_ID) continue;
    const before = readActorQueue().length;
    const decal = bakeDecal(room.width, room.height, pxPerWorldPx, item.draw);
    const entry = readActorQueue()[before];
    statics.set(item.stableId, { decal, cover: entry?.kind === 'cover' ? entry.box : null });
  }

  // One picture per kind of shot, painted by the game looking right; the sprite turns it.
  const range = new World(new EventBus(), 'MEDIR:SHOTS');
  range.projectiles.clear();
  const shotDecals = new Map<string, Decal>();
  const shotDecal = (shot: ProjectileEntity): Decal => {
    const key = `${shot.owner}|${shot.isHeavyTelegraph}|${shot.color}|${shot.radius}`;
    let decal = shotDecals.get(key);
    if (!decal) {
      const model = range.projectiles.acquire();
      if (model) Object.assign(model, shot, { x: 64, y: 64, prevX: 64, prevY: 64, vx: 520, vy: 0, active: true });
      const baked = bakeDecal(128, 128, pxPerWorldPx, (ctx) => drawProjectiles(ctx, range, 1));
      range.projectiles.clear();
      if (!baked) throw new Error('Disparo sin dibujo');
      decal = { ...baked, left: baked.left - 64, top: baked.top - 64 };
      shotDecals.set(key, decal);
    }
    return decal;
  };

  const place = (container: Container, scale: number): void => {
    container.scale.set(scale * camera.zoom);
    container.position.set((width * 0.5 - camera.x * camera.zoom) * scale, (height * 0.5 - camera.y * camera.zoom) * scale);
  };
  const enemies = new Map(world.enemies.map((enemy) => [FIRST_ACTOR_ID + enemy.id, enemy]));

  const shadow = (x: number, y: number, rx: number, ry: number, z: number, opacity: number): void => {
    const m = computeShadowMetrics(rx, ry, z, opacity);
    color.next(disc, x + m.offsetX - m.rx, y - m.ry, m.rx / 64, m.ry / 64, m.alpha, SHADOW_COLOR);
  };
  const circle = (pool: SpritePool, x: number, y: number, r: number, tint: number, opacity: number): Sprite =>
    pool.next(disc, x - r, y - r, r / 64, r / 64, opacity, tint);

  const layActors = (timeSec: number): void => {
    const { queue } = buildRoomYSortQueue(world, palette, theme, 1, timeSec);
    const hero = world.getLocalPlayer();
    for (const item of queue) {
      const fixed = statics.get(item.stableId);
      if (fixed) {
        if (fixed.decal) color.decal(fixed.decal);
        if (fixed.cover) mask.box(fixed.cover.x, fixed.cover.y, fixed.cover.w, fixed.cover.h, 0);
        continue;
      }
      const enemy = enemies.get(item.stableId);
      if (enemy) shadow(enemy.x, enemy.y + enemy.radius * 0.9, enemy.radius * 1.3, enemy.radius * 0.46, computeEnemyVisualZ(enemy, timeSec), 0.72);
      else shadow(hero.x, hero.y + hero.radius * 0.96, hero.radius * 1.18, hero.radius * 0.46, computePlayerVisualZ(hero), 0.78);
      const before = readActorQueue().length;
      item.draw(silent);
      const entries = readActorQueue();
      for (let i = before; i < entries.length; i++) {
        const entry = entries[i];
        if (entry.kind !== 'baked') continue;
        const textures = sheetTextures(entry.sheet);
        color.body(entry, textures.color, entry.opacity);
        if (enemy && enemy.hitFlashTimer > 0) color.body(entry, textures.flash);
        normal.body(entry, textures.normal);
        if (entry.sheet.glows) glow.body(entry, textures.emission, 0.9).blendMode = 'add';
        if (entry.sheet.side) mask.body(entry, textures.silhouette, entry.opacity);
      }
      if (enemy && enemy.hp < enemy.maxHp) {
        const barW = enemy.radius * 2.2;
        const bx = enemy.x - barW * 0.5;
        const by = enemy.y - enemyTopPx(enemy) - 10;
        color.box(bx - 1.5, by - 1.5, barW + 3, 7, tintOf(INK));
        color.box(bx, by, barW, 4, 0x1b1d24);
        color.box(bx, by, barW * (enemy.hp / enemy.maxHp), 4, 0xd92638);
      }
    }
  };

  const layParticles = (): void => {
    world.particles.forEachActive((spark) => {
      const ratio = Math.max(0, spark.life / spark.maxLife);
      const size = spark.size * (0.45 + ratio * 0.68);
      if (size >= 3.4) color.box(spark.x - size * 0.5 - 1, spark.y - size * 0.5 - 1, size + 2, size + 2, tintOf(INK), ratio);
      color.box(spark.x - size * 0.5, spark.y - size * 0.5, size, size, tintOf(spark.color), ratio);
      if (ratio > 0.64 && size >= 3.4) {
        const core = size * 0.42;
        color.box(spark.x - core * 0.5, spark.y - core * 0.5, core, core, 0xf5f1e6, (ratio - 0.64) * 1.8);
      }
    });
  };

  const layShots = (): void => {
    world.projectiles.forEachActive((shot) => {
      const decal = shotDecal(shot);
      const sprite = color.next(decal.texture, shot.x, shot.y, decal.scale, decal.scale);
      sprite.pivot.set(-decal.left / decal.scale, -decal.top / decal.scale);
      sprite.rotation = Math.atan2(shot.vy, shot.vx);
      const hostile = shot.owner === 'enemy';
      circle(glow, shot.x, shot.y, shot.radius * 1.2, tintOf(hostile ? shot.color : playerProjectileColor(shot)), 0.9).blendMode = 'add';
      if (hostile) circle(mask, shot.x, shot.y, (shot.radius + 1) * (shot.isHeavyTelegraph ? 1.5 : 1.35), 0xff0000, 1).blendMode = 'add';
    });
  };

  const layScenery = (): void => {
    color.next(floor, 0, 0, 1, 1);
    if (marks) color.decal(marks);
    normal.next(roomNormals, 0, 0, 1, 1);
    glow.next(roomGlow, 0, 0, 1, 1, BLOOM_LIMITS.roomEmissive);
    const bump = (x: number, y: number, r: number, lift: number): void => {
      normal.next(dome, x - r, y - r * lift, (r * 2) / dome.width, (r * 2) / dome.height);
    };
    for (const prop of getWorldTacticalProps(world)) if (prop.state !== 'collapsed') bump(prop.x, prop.y, Math.max(18, prop.radius * 1.45), 1.15);
    for (const hazard of world.hazards) if (!hazard.detonated) bump(hazard.x, hazard.y, hazard.radius * 1.35, 1);
  };

  const pools = [color, normal, glow, mask];
  const view = new Container();
  view.addChild(color.container);
  const draw = (renderer: WebGLRenderer, _scene: SpikeScene, timeSec: number): void => {
    beginActorFrame(pxPerWorldPx);
    for (const pool of pools) pool.begin();
    layScenery();
    layActors(timeSec);
    layParticles();
    layShots();
    for (const pool of pools) pool.end();
    warmRoomFigures(world);
    place(color.container, 1);
    place(normal.container, NORMAL_SCALE);
    place(glow.container, EMISSIVE_BUFFER_SCALE);
    place(mask.container, COMBAT_MASK_SCALE);
    renderer.render({ container: normal.container, target: normalTarget, clearColor: [0.5, 0.5, 1, 1] });
    renderer.render({ container: glow.container, target: glowTarget, clearColor: [0, 0, 0, 1] });
    renderer.render({ container: mask.container, target: maskTarget, clearColor: [0, 0, 0, 1] });
  };
  return { view, normals: normalTarget.source, emission: glowTarget, mask: maskTarget.source, draw };
}
