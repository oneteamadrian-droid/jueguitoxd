import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { WebGLRenderer } from 'pixi.js';
import { AESTHETIC_THEMES, BIOME_PALETTES } from '../core/config';
import type { GameEvents, GamePhase } from '../core/types';
import { World } from '../core/World';
import { getWorldTacticalProps } from '../core/world/tacticalRoomProps';
import {
  ASSET_MANIFEST_VERSION,
  ASSET_TILE_SIZES,
  SPRITE_RENDER_MODES,
} from '../engine/assets/assetManifestTypes';
import { resolveSpriteFrameAtTime, validateAssetManifest } from '../engine/assets/assetManifestValidator';
import { AssetRegistry } from '../engine/assets/assetRegistry';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { DEPTH_25D } from './depth/depth25DMetrics';
import {
  createGameRenderer,
  hasRendererBackend,
  unregisterRendererBackend,
  type IGameRenderer,
  type RendererViewportMetrics,
} from './rendererContract';
import {
  computeCompactRigWeaponTransform,
  computePixiPerformanceBudget,
  parseColorHex,
} from './pixi/pixiColorAndTextureUtils';
import {
  PixiGameRenderer,
  registerPixiRendererBackend,
} from './pixi/PixiGameRenderer';
import {
  PixiLightingAndEmissiveLayer,
  resolveAmbientLightMapColor,
} from './pixi/pixiLightingAndEmissiveLayer';
import { PixiRoomAndDecalsLayer } from './pixi/pixiRoomAndDecalsLayer';
import { computeGpuZIndex, PixiYSortedEntitiesLayer } from './pixi/pixiYSortedEntitiesLayer';

interface FakeCanvasHandle {
  readonly canvas: HTMLCanvasElement;
  dispatch(eventType: string): void;
}

function makeFakeCanvas(with2dContext = true): FakeCanvasHandle {
  const listeners = new Map<string, Array<(event: Event) => void>>();
  const ctxStub = with2dContext ? ({} as CanvasRenderingContext2D) : null;
  const fake = {
    width: 0,
    height: 0,
    style: { width: '', height: '', display: '', cssText: '' },
    className: '',
    parentElement: { clientWidth: 1280, clientHeight: 720 },
    getContext: (id: string) => (id === '2d' ? ctxStub : null),
    addEventListener: (type: string, fn: (e: Event) => void) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
  };
  return {
    canvas: fake as unknown as HTMLCanvasElement,
    dispatch: (eventType: string) => {
      const list = listeners.get(eventType) ?? [];
      const evt = { preventDefault: () => {} } as unknown as Event;
      for (const fn of [...list]) fn(evt);
    },
  };
}

class StubCanvasFallback implements IGameRenderer {
  public readonly backend = 'canvas' as const;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  public mountCalls = 0;
  public resizeCalls = 0;
  public renderCalls = 0;
  public clearCalls = 0;
  public disposeCalls = 0;

  public mount(_canvas: HTMLCanvasElement): void {
    this.mountCalls += 1;
  }
  public resize(width?: number, height?: number): void {
    this.resizeCalls += 1;
    if (typeof width === 'number' && width > 0) this.viewportWidth = width;
    if (typeof height === 'number' && height > 0) this.viewportHeight = height;
  }
  public render(
    _world: World,
    _camera: Camera,
    _pointer: PointerState,
    _phase: GamePhase,
    _alpha: number,
    _realDt: number,
  ): void {
    this.renderCalls += 1;
  }
  public getViewportMetrics(): RendererViewportMetrics {
    return { width: this.viewportWidth, height: this.viewportHeight, dpr: 1 };
  }
  public clearRoomCaches(): void {
    this.clearCalls += 1;
  }
  public dispose(): void {
    this.disposeCalls += 1;
  }
}

interface MockWebGLStats {
  initCalls: number;
  resizeCalls: number;
  renderCalls: number;
  destroyCalls: number;
}

function makeMockWebGLRenderer(rejectInit = false): { renderer: WebGLRenderer; stats: MockWebGLStats } {
  const stats: MockWebGLStats = { initCalls: 0, resizeCalls: 0, renderCalls: 0, destroyCalls: 0 };
  const mock = {
    init: async () => {
      stats.initCalls += 1;
      if (rejectInit) throw new Error('mock_webgl_init_failed');
    },
    resize: () => {
      stats.resizeCalls += 1;
    },
    render: () => {
      stats.renderCalls += 1;
    },
    destroy: () => {
      stats.destroyCalls += 1;
    },
  };
  return { renderer: mock as unknown as WebGLRenderer, stats };
}

function makePointer(): PointerState {
  return {
    screenX: 640,
    screenY: 360,
    worldX: 640,
    worldY: 360,
    inside: true,
    primaryHeld: false,
    secondaryHeld: false,
  };
}

test('PixiGameRenderer registers under pixi and degrades cleanly in headless/no-WebGL environments', () => {
  registerPixiRendererBackend();
  assert.equal(hasRendererBackend('pixi'), true);

  const { canvas } = makeFakeCanvas(true);

  // 1) Default headless probe (no WebGL) falls back cleanly with webgl_unavailable
  const headless = createGameRenderer(canvas, {
    search: '?renderer=pixi',
    canvasFactory: () => new StubCanvasFallback(),
  });
  assert.equal(headless.renderer.backend, 'canvas');
  assert.equal(headless.selection.requested, 'pixi');
  assert.equal(headless.selection.active, 'canvas');
  assert.equal(headless.selection.fallbackReason, 'webgl_unavailable');

  // 2) Forced webglSupported=true in headless Node triggers mount throw -> pixi_init_failed fallback
  const forcedWebgl = createGameRenderer(canvas, {
    search: '?renderer=pixi',
    webglSupported: true,
    canvasFactory: () => new StubCanvasFallback(),
  });
  assert.equal(forcedWebgl.renderer.backend, 'canvas');
  assert.equal(forcedWebgl.selection.active, 'canvas');
  assert.equal(forcedWebgl.selection.fallbackReason, 'pixi_init_failed');

  // 3) Explicit ?renderer=canvas keeps CanvasRenderer untouched
  const canvasMode = createGameRenderer(canvas, {
    search: '?renderer=canvas',
    canvasFactory: () => new StubCanvasFallback(),
  });
  assert.equal(canvasMode.renderer.backend, 'canvas');
  assert.equal(canvasMode.selection.fallbackReason, null);

  // Re-register check after unregister
  unregisterRendererBackend('pixi');
  assert.equal(hasRendererBackend('pixi'), false);
  registerPixiRendererBackend();
  assert.equal(hasRendererBackend('pixi'), true);
});

test('PixiGameRenderer handles resize, async init failure, and webglcontextlost with clean Canvas fallback', async () => {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'PIXI-CTX-LOSS');
  const camera = new Camera();
  const pointer = makePointer();

  // Case A: runtime webglcontextlost event switches seamlessly to CanvasRenderer fallback
  const handleA = makeFakeCanvas(true);
  const fallbackA = new StubCanvasFallback();
  const mockGlA = makeMockWebGLRenderer(false);
  const pixiA = new PixiGameRenderer(undefined, {
    webglRendererFactory: () => mockGlA.renderer,
    fallbackFactory: () => fallbackA,
    autoLoadManifest: false,
  });
  pixiA.mount(handleA.canvas);
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(pixiA.isWebGLReady, true);
  assert.equal(pixiA.isFallbackActive, false);
  pixiA.resize(1440, 810);
  assert.equal(pixiA.viewportWidth, 1440);
  assert.equal(pixiA.viewportHeight, 810);
  assert.ok(mockGlA.stats.resizeCalls >= 1);

  pixiA.render(world, camera, pointer, 'playing', 1, 0.016);
  assert.ok(mockGlA.stats.renderCalls >= 1);

  // Trigger WebGL context loss -> automatic fallback to CanvasRenderer
  handleA.dispatch('webglcontextlost');
  assert.equal(pixiA.isFallbackActive, true);
  assert.equal(pixiA.activeFallbackReason, 'webgl_context_lost');
  assert.equal(fallbackA.mountCalls, 1);
  assert.equal(mockGlA.stats.destroyCalls, 1);

  pixiA.resize(900, 500);
  pixiA.render(world, camera, pointer, 'playing', 1, 0.016);
  pixiA.clearRoomCaches();
  assert.equal(fallbackA.renderCalls, 1);
  assert.equal(fallbackA.clearCalls, 1);
  assert.deepEqual(pixiA.getViewportMetrics(), { width: 900, height: 500, dpr: 1 });
  pixiA.dispose();
  assert.equal(fallbackA.disposeCalls, 1);

  // Case B: async WebGLRenderer.init() rejection falls back cleanly
  const handleB = makeFakeCanvas(true);
  const fallbackB = new StubCanvasFallback();
  const mockGlB = makeMockWebGLRenderer(true);
  const pixiB = new PixiGameRenderer(undefined, {
    webglRendererFactory: () => mockGlB.renderer,
    fallbackFactory: () => fallbackB,
    autoLoadManifest: false,
  });
  pixiB.mount(handleB.canvas);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(pixiB.isFallbackActive, true);
  assert.equal(pixiB.activeFallbackReason, 'pixi_init_failed');
  assert.equal(fallbackB.mountCalls, 1);
  pixiB.dispose();
});

test('Asset manifest supports 64 | 128 px tileSizePx and compact_rig with 360° weaponPivot', () => {
  assert.deepEqual([...ASSET_TILE_SIZES], [16, 32, 64, 128]);
  assert.deepEqual([...SPRITE_RENDER_MODES], ['sheet', 'compact_rig']);

  // Verify real disk manifest declares compact_rig + 64px tileset cleanly
  const diskRaw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public', 'assets', 'manifest.json'), 'utf8'),
  );
  const diskRes = validateAssetManifest(diskRaw);
  assert.equal(diskRes.valid, true, JSON.stringify(diskRes.errors));
  assert.ok(diskRes.manifest);
  assert.equal(diskRes.manifest.spritesheets.player_default.renderMode, 'compact_rig');
  assert.equal(diskRes.manifest.spritesheets.player_default.weaponPivot?.aim360, true);
  assert.equal(diskRes.manifest.tilesets.biome_tech_tileset.tileSizePx, 64);

  // Verify 64 and 128 px root/tileset sizes + compact_rig weaponPath validation
  const hiResManifest = {
    version: ASSET_MANIFEST_VERSION,
    basePath: 'assets',
    tileSizePx: 128,
    defaultPivotY: 0.88,
    spritesheets: {
      hero_rig: {
        id: 'hero_rig',
        path: 'sprites/hero_body.png',
        frameWidth: 64,
        frameHeight: 64,
        pivotX: 0.5,
        pivotY: 0.88,
        renderMode: 'compact_rig',
        weaponPivot: {
          x: 0.6,
          y: 0.55,
          offsetPx: 12,
          aim360: true,
          weaponPath: 'sprites/hero_rifle.png',
        },
        placeholder: true,
        animations: {
          idle: { row: 0, startFrame: 0, frameCount: 4, fps: 8, loop: true },
        },
      },
    },
    tilesets: {
      hi_64: {
        id: 'hi_64',
        biomeId: 'tech',
        path: 'tilesets/hi_64.png',
        tileSizePx: 64,
        columns: 8,
        rows: 8,
        placeholder: true,
      },
      hi_128: {
        id: 'hi_128',
        biomeId: 'void',
        path: 'tilesets/hi_128.png',
        tileSizePx: 128,
        columns: 4,
        rows: 4,
        placeholder: true,
      },
    },
  };

  const validHiRes = validateAssetManifest(hiResManifest);
  assert.equal(validHiRes.valid, true, JSON.stringify(validHiRes.errors));
  assert.equal(validHiRes.manifest?.tileSizePx, 128);
  assert.equal(validHiRes.manifest?.tilesets.hi_64.tileSizePx, 64);
  assert.equal(validHiRes.manifest?.tilesets.hi_128.tileSizePx, 128);

  const heroEntry = validHiRes.manifest?.spritesheets.hero_rig;
  assert.ok(heroEntry);
  const frame = resolveSpriteFrameAtTime(heroEntry, 'idle', 0.25);
  assert.equal(frame?.renderMode, 'compact_rig');
  assert.equal(frame?.weaponPivot?.weaponPath, 'sprites/hero_rifle.png');

  // Verify 360° compact_rig weapon transform flips cleanly when aiming left
  const aimRight = computeCompactRigWeaponTransform(100, 200, 0, 0, heroEntry.weaponPivot, 64, 64);
  const aimLeft = computeCompactRigWeaponTransform(100, 200, Math.PI, 4, heroEntry.weaponPivot, 64, 64);
  assert.equal(aimRight.flipY, false);
  assert.equal(aimLeft.flipY, true);
  assert.ok(aimRight.x > 100);
  assert.ok(aimLeft.x < aimRight.x);

  // Reject invalid renderMode, unsafe weaponPath traversal, and non-power-of-two tileSizePx
  const badManifest = {
    version: ASSET_MANIFEST_VERSION,
    basePath: 'assets',
    tileSizePx: 96,
    spritesheets: {
      bad_rig: {
        id: 'bad_rig',
        path: 'sprites/bad.png',
        frameWidth: 32,
        frameHeight: 32,
        renderMode: 'skeletal_3d',
        weaponPivot: { x: 1.5, y: -0.2, weaponPath: '../leak.png' },
        placeholder: true,
        animations: { idle: { row: 0, startFrame: 0, frameCount: 1, fps: 6, loop: true } },
      },
    },
    tilesets: {},
  };
  const badRes = validateAssetManifest(badManifest);
  assert.equal(badRes.valid, false);
  const badCodes = new Set(badRes.errors.map((e) => e.code));
  assert.ok(badCodes.has('invalid_tile_size'));
  assert.ok(badCodes.has('invalid_render_mode'));
  assert.ok(badCodes.has('invalid_weapon_pivot_x'));
  assert.ok(badCodes.has('invalid_weapon_pivot_y'));
  assert.ok(badCodes.has('unsafe_weapon_path'));
});

test('PixiJS layers enforce GPU Y-sorting, 0.44 occlusion, LightMap/emissive layering, decal reset, and ZERO world.rng mutations', () => {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'PIXI-DETERMINISM-1');
  world.rng = new SeededRng('SENTINEL-PIXI-RNG');

  // Seed combat state: player with 0.16s parry window, squash/stretch, decals, heavy telegraph, projectile
  const p = world.player;
  p.parryWindowTimer = 0.16;
  p.hitFlashTimer = 0.1;
  p.squashX = 1.18;
  p.squashY = 0.84;
  world.floorDecals.push({ x: 320, y: 260, radius: 18, rotation: 0.4, kind: 'scorch', color: '#d92638', alpha: 0.8 });
  world.mortarTelegraphs.push({ id: 91, x: 400, y: 300, radius: 48, timer: 0.3, maxTimer: 0.8, damage: 2, color: '#d92638', isHeavyTelegraph: true });

  // Place player directly behind first obstacle if present to verify 0.44 occlusion rule
  const firstObstacle = world.room.obstacles[0];
  if (firstObstacle) {
    p.x = firstObstacle.x + firstObstacle.w * 0.5;
    p.y = firstObstacle.y - 6;
    p.prevX = p.x;
    p.prevY = p.y;
  }

  const rngBefore = world.rng.getState();
  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  const theme = AESTHETIC_THEMES[world.resolveAesthetic()];
  const registry = new AssetRegistry();
  const pointer = makePointer();
  const mockGl = makeMockWebGLRenderer(false);

  const roomLayer = new PixiRoomAndDecalsLayer();
  const yLayer = new PixiYSortedEntitiesLayer();
  const lightLayer = new PixiLightingAndEmissiveLayer();

  // Verify Y-sorting monotonicity & Pixi sortableChildren flag
  assert.equal(yLayer.container.sortableChildren, true);
  assert.ok(computeGpuZIndex(100, 4, 1) < computeGpuZIndex(101, 2, 1));
  assert.ok(computeGpuZIndex(100, 2, 1) < computeGpuZIndex(100, 4, 1));

  // Verify LightMap multiply & additive shafts & mobile budget
  assert.equal(lightLayer.lightMapSprite.blendMode, 'multiply');
  assert.equal(lightLayer.volumetricGfx.blendMode, 'add');
  assert.equal(computePixiPerformanceBudget(760).isMobile, true);
  assert.equal(computePixiPerformanceBudget(760).lightMapScale, 0.5);
  assert.equal(computePixiPerformanceBudget(1280).isMobile, false);
  assert.equal(parseColorHex('#d92638'), 0xd92638);
  assert.equal(resolveAmbientLightMapColor(world.room, 'playing').length, 4);

  // Run full layer update pass (with mock renderer)
  roomLayer.update(mockGl.renderer, world, palette, theme, 'playing', 1.25, registry);
  yLayer.update(world, palette, theme, 'playing', 1, 1.25, registry);
  lightLayer.update(mockGl.renderer, world, palette, theme, pointer, 'playing', 1280, 720, 1, 1.25);

  assert.equal(roomLayer.hasDecalRenderTexture, true);
  assert.equal(lightLayer.hasLightMapRenderTexture, true);
  assert.ok(yLayer.activeNodeCount >= 1 + getWorldTacticalProps(world).length);
  assert.equal(DEPTH_25D.occlusionAlpha, 0.44);

  // Clear room caches must destroy persistent decal RenderTexture cleanly
  roomLayer.clearRoomCaches();
  assert.equal(roomLayer.hasDecalRenderTexture, false);
  lightLayer.clearRoomCaches();
  assert.equal(lightLayer.hasLightMapRenderTexture, false);

  roomLayer.dispose();
  yLayer.dispose();
  lightLayer.dispose();

  // STRICT DETERMINISM INVARIANT: zero mutations to world.rng
  assert.equal(world.rng.getState(), rngBefore, 'PixiJS renderer layers must never mutate world.rng');
});
