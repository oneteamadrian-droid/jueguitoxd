import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { GameEvents, GamePhase } from '../core/types';
import { World } from '../core/World';
import { EventBus } from './EventBus';
import { SeededRng } from './SeededRng';
import type { Camera } from './Camera';
import type { PointerState } from './InputManager';
import {
  ASSET_MANIFEST_VERSION,
  CANONICAL_VERTICAL_SLICE_SPRITESHEETS,
  CANONICAL_VERTICAL_SLICE_TILESETS,
  type SpriteSheetAssetEntry,
  type TilesetAssetEntry,
} from './assets/assetManifestTypes';
import {
  computeSpriteAnchorOffsetY,
  computeSpriteDrawTopY,
  isSafeRelativeAssetPath,
  resolveManifestAssetUrl,
  resolveSpriteAnimationClip,
  resolveSpriteFrameAtTime,
  validateAssetManifest,
} from './assets/assetManifestValidator';
import { AssetRegistry } from './assets/assetRegistry';
import { computeActorFootY } from '../renderer/depth/depth25DMetrics';
import { CanvasRenderer } from '../renderer/CanvasRenderer';
import {
  createGameRenderer,
  hasRendererBackend,
  parseRendererBackend,
  registerRendererBackend,
  resolveRendererSelection,
  unregisterRendererBackend,
  type IGameRenderer,
  type RendererBackendId,
  type RendererViewportMetrics,
} from '../renderer/rendererContract';

class StubGameRenderer implements IGameRenderer {
  public readonly backend: RendererBackendId;
  public viewportWidth = 1280;
  public viewportHeight = 720;
  public mountCalls = 0;
  public resizeCalls = 0;
  public renderCalls = 0;
  public clearCacheCalls = 0;
  public disposeCalls = 0;
  private dpr = 1;

  constructor(backend: RendererBackendId) {
    this.backend = backend;
  }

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
    return { width: this.viewportWidth, height: this.viewportHeight, dpr: this.dpr };
  }

  public clearRoomCaches(): void {
    this.clearCacheCalls += 1;
  }

  public dispose(): void {
    this.disposeCalls += 1;
  }
}

function makeFakeCanvas(with2dContext = true): HTMLCanvasElement {
  const ctxStub = with2dContext ? ({} as CanvasRenderingContext2D) : null;
  const fake = {
    width: 0,
    height: 0,
    style: { width: '', height: '' },
    parentElement: { clientWidth: 1024, clientHeight: 576 },
    getContext: (id: string) => (id === '2d' ? ctxStub : null),
  };
  return fake as unknown as HTMLCanvasElement;
}

function readDiskManifestRaw(): unknown {
  const manifestPath = path.resolve(process.cwd(), 'public', 'assets', 'manifest.json');
  const rawText = fs.readFileSync(manifestPath, 'utf8');
  return JSON.parse(rawText);
}

test('parseRendererBackend handles defaults, pixi, canvas, and corrupted query strings cleanly', () => {
  assert.equal(parseRendererBackend(), 'canvas');
  assert.equal(parseRendererBackend(null), 'canvas');
  assert.equal(parseRendererBackend(''), 'canvas');
  assert.equal(parseRendererBackend('?seed=ABC123'), 'canvas');
  assert.equal(parseRendererBackend('?renderer=canvas'), 'canvas');
  assert.equal(parseRendererBackend('?renderer=CANVAS'), 'canvas');
  assert.equal(parseRendererBackend('?renderer=pixi'), 'pixi');
  assert.equal(parseRendererBackend('?seed=XYZ&renderer=%20PiXi%20&room=2'), 'pixi');
  assert.equal(parseRendererBackend('renderer=pixi'), 'pixi');

  // Corrupted or unknown backends fall back strictly to canvas
  assert.equal(parseRendererBackend('?renderer=webgl'), 'canvas');
  assert.equal(parseRendererBackend('?renderer=../../etc/passwd'), 'canvas');
  assert.equal(parseRendererBackend('?renderer='), 'canvas');
  assert.equal(parseRendererBackend('?renderer=12345'), 'canvas');
});

test('resolveRendererSelection & createGameRenderer fall back cleanly to canvas when pixi is unregistered, lacks WebGL, or throws', () => {
  const fakeCanvas = makeFakeCanvas(true);
  unregisterRendererBackend('pixi');

  assert.equal(hasRendererBackend('canvas'), true);
  assert.equal(hasRendererBackend('pixi'), false);

  // 1) Requesting ?renderer=pixi before PR #34 falls back cleanly without crashing
  const selUnregistered = resolveRendererSelection({ search: '?renderer=pixi', webglSupported: true });
  assert.deepEqual(selUnregistered, {
    requested: 'pixi',
    active: 'canvas',
    fallbackReason: 'pixi_backend_not_registered',
  });

  const createdFallback = createGameRenderer(fakeCanvas, {
    search: '?renderer=pixi',
    webglSupported: true,
    canvasFactory: () => new StubGameRenderer('canvas'),
  });
  assert.equal(createdFallback.renderer.backend, 'canvas');
  assert.equal(createdFallback.selection.active, 'canvas');
  assert.equal(createdFallback.selection.fallbackReason, 'pixi_backend_not_registered');
  assert.equal((createdFallback.renderer as StubGameRenderer).mountCalls, 1);

  // 2) Registered pixi backend: respects webglSupported flag & catches init failures
  try {
    registerRendererBackend('pixi', () => new StubGameRenderer('pixi'));
    assert.equal(hasRendererBackend('pixi'), true);

    const noWebgl = resolveRendererSelection({ search: '?renderer=pixi', webglSupported: false });
    assert.deepEqual(noWebgl, {
      requested: 'pixi',
      active: 'canvas',
      fallbackReason: 'webgl_unavailable',
    });

    const pixiOk = createGameRenderer(fakeCanvas, {
      search: '?renderer=pixi',
      webglSupported: true,
      canvasFactory: () => new StubGameRenderer('canvas'),
    });
    assert.equal(pixiOk.renderer.backend, 'pixi');
    assert.equal(pixiOk.selection.active, 'pixi');
    assert.equal(pixiOk.selection.fallbackReason, null);
    assert.equal((pixiOk.renderer as StubGameRenderer).mountCalls, 1);

    // Throwing pixi factory degrades safely to canvas
    registerRendererBackend('pixi', () => {
      throw new Error('WebGL context lost');
    });
    const pixiCrash = createGameRenderer(fakeCanvas, {
      search: '?renderer=pixi',
      webglSupported: true,
      canvasFactory: () => new StubGameRenderer('canvas'),
    });
    assert.equal(pixiCrash.renderer.backend, 'canvas');
    assert.equal(pixiCrash.selection.requested, 'pixi');
    assert.equal(pixiCrash.selection.active, 'canvas');
    assert.equal(pixiCrash.selection.fallbackReason, 'pixi_init_failed');
  } finally {
    unregisterRendererBackend('pixi');
  }
});

test('CanvasRenderer satisfies IGameRenderer mount, resize, viewport metrics, clearRoomCaches, and dispose lifecycle', () => {
  const fakeCanvas = makeFakeCanvas(true);
  const renderer: IGameRenderer = new CanvasRenderer();
  renderer.mount(fakeCanvas);
  assert.equal(renderer.backend, 'canvas');
  assert.equal(renderer.viewportWidth, 1024);
  assert.equal(renderer.viewportHeight, 576);
  assert.deepEqual(renderer.getViewportMetrics(), { width: 1024, height: 576, dpr: 1 });

  renderer.resize(1440, 810);
  assert.equal(renderer.viewportWidth, 1440);
  assert.equal(renderer.viewportHeight, 810);
  assert.equal(fakeCanvas.width, 1440);
  assert.equal(fakeCanvas.height, 810);

  // Idempotent remount on same canvas + cache clearing + dispose must not throw headless
  renderer.mount(fakeCanvas);
  renderer.clearRoomCaches();
  renderer.dispose();
});

test('public/assets/manifest.json on disk is valid v1 and declares all canonical Vertical Slice placeholder slots', () => {
  const parsed = readDiskManifestRaw();
  const result = validateAssetManifest(parsed);
  assert.equal(result.valid, true, `Disk manifest errors: ${JSON.stringify(result.errors)}`);
  assert.equal(result.errors.length, 0);
  const manifest = result.manifest;
  assert.ok(manifest);
  assert.equal(manifest.version, ASSET_MANIFEST_VERSION);
  assert.ok(manifest.tileSizePx === 16 || manifest.tileSizePx === 32);

  for (const sheetId of CANONICAL_VERTICAL_SLICE_SPRITESHEETS) {
    const sheet: SpriteSheetAssetEntry | undefined = manifest.spritesheets[sheetId];
    assert.ok(sheet, `Missing canonical spritesheet slot "${sheetId}" in public/assets/manifest.json`);
    assert.equal(sheet.placeholder, true, `Initial vertical slice slot "${sheetId}" must start as placeholder`);
    assert.ok(sheet.pivotY >= 0 && sheet.pivotY <= 1);
    assert.ok(sheet.frameWidth > 0 && sheet.frameHeight > 0);
    assert.ok(sheet.animations.idle, `Canonical slot "${sheetId}" must define an idle animation clip`);
  }

  for (const tilesetId of CANONICAL_VERTICAL_SLICE_TILESETS) {
    const tileset: TilesetAssetEntry | undefined = manifest.tilesets[tilesetId];
    assert.ok(tileset, `Missing canonical tileset slot "${tilesetId}" in public/assets/manifest.json`);
    assert.equal(tileset.placeholder, true, `Initial vertical slice tileset "${tilesetId}" must start as placeholder`);
    assert.ok(tileset.columns > 0 && tileset.rows > 0);
  }
});

test('validateAssetManifest strictly rejects path traversal, external URLs, and corrupt numeric fields', () => {
  const unsafePaths = [
    '../secret.png',
    'sprites/../../etc/passwd.png',
    'sprites/%2e%2e/leak.png',
    '/absolute/path.png',
    'C:\\windows\\sprite.png',
    'sprites\\backslash.png',
    'https://evil.example/sprite.png',
    'http://localhost:8080/sprite.png',
    'data:image/png;base64,AAAA',
    'sprites/hero.png?cache=1',
    'sprites/hero.png#hash',
    'sprites//double.png',
    '',
  ];
  for (const p of unsafePaths) {
    assert.equal(isSafeRelativeAssetPath(p), false, `Unsafe path must be rejected: "${p}"`);
  }
  assert.equal(isSafeRelativeAssetPath('sprites/player_default.png'), true);
  assert.equal(resolveManifestAssetUrl('assets', 'sprites/player_default.png'), './assets/sprites/player_default.png');
  assert.throws(() => resolveManifestAssetUrl('assets', '../evil.png'));

  // Corrupt root / version / tileSizePx / pivotY / frameCount / fps / normalMap traversal
  assert.equal(validateAssetManifest(null).valid, false);
  assert.equal(validateAssetManifest([]).valid, false);

  const corruptManifest = {
    version: 2,
    basePath: '../assets',
    tileSizePx: 24,
    defaultPivotY: 1.5,
    spritesheets: {
      player_default: {
        id: 'player_default',
        path: 'https://cdn.example/player.png',
        normalMap: '../leak_n.png',
        frameWidth: 0,
        frameHeight: -32,
        pivotY: -0.2,
        placeholder: true,
        animations: {
          idle: { row: -1, startFrame: 0, frameCount: 0, fps: 0, loop: true },
          unknown_state: { row: 0, startFrame: 0, frameCount: 2, fps: 8, loop: true },
        },
      },
    },
    tilesets: {
      bad_tileset: {
        id: 'bad_tileset',
        biomeId: 'mars',
        path: '../../tiles.png',
        tileSizePx: 48,
        columns: 0,
        rows: -2,
        placeholder: 'yes',
      },
    },
  };

  const res = validateAssetManifest(corruptManifest);
  assert.equal(res.valid, false);
  assert.equal(res.manifest, null);
  const codes = new Set(res.errors.map((e) => e.code));
  assert.ok(codes.has('unsupported_version'));
  assert.ok(codes.has('unsafe_base_path'));
  assert.ok(codes.has('invalid_tile_size'));
  assert.ok(codes.has('invalid_default_pivot_y'));
  assert.ok(codes.has('unsafe_asset_path'));
  assert.ok(codes.has('unsafe_normal_map_path'));
  assert.ok(codes.has('invalid_frame_width'));
  assert.ok(codes.has('invalid_frame_height'));
  assert.ok(codes.has('invalid_pivot_y'));
  assert.ok(codes.has('invalid_frame_count'));
  assert.ok(codes.has('invalid_fps'));
  assert.ok(codes.has('unknown_animation_state'));
});

test('Deterministic sprite animation frames, state fallback, footY pivot alignment, and ZERO world.rng mutation', async () => {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'ASSET-DET-1');
  world.rng = new SeededRng('SENTINEL-ASSET-RNG');
  const rngBefore = world.rng.getState();

  const registry = new AssetRegistry();
  const loadRes = registry.loadManifestFromData(readDiskManifestRaw());
  assert.equal(loadRes.status, 'ready');
  assert.equal(registry.status, 'ready');

  // Looping clip wraps deterministically (player_default.run: row 1, 6 frames @ 12 fps)
  const runF0 = registry.resolveSpriteFrame('player_default', 'run', 0);
  const runF3 = registry.resolveSpriteFrame('player_default', 'run', 3 / 12 + 0.001);
  const runWrap = registry.resolveSpriteFrame('player_default', 'run', 8 / 12 + 0.001); // 8 % 6 = 2
  assert.ok(runF0 && runF3 && runWrap);
  assert.equal(runF0.frameIndex, 0);
  assert.equal(runF0.sourceX, 0);
  assert.equal(runF0.sourceY, 32);
  assert.equal(runF3.frameIndex, 3);
  assert.equal(runF3.sourceX, 96);
  assert.equal(runWrap.frameIndex, 2);
  assert.equal(runWrap.sourceX, 64);
  assert.equal(runWrap.usedFallbackState, false);

  // Non-looping clip clamps cleanly at last frame (player_default.death: 4 frames @ 10 fps)
  const deathEnd = registry.resolveSpriteFrame('player_default', 'death', 99);
  const deathNeg = registry.resolveSpriteFrame('player_default', 'death', -5);
  assert.ok(deathEnd && deathNeg);
  assert.equal(deathEnd.frameIndex, 3);
  assert.equal(deathNeg.frameIndex, 0);

  // Missing animation state on a sheet falls back deterministically to fallbackState ('idle')
  const swarmerParry = registry.resolveSpriteFrame('enemy_swarmer', 'parry', 0.2);
  assert.ok(swarmerParry);
  assert.equal(swarmerParry.requestedState, 'parry');
  assert.equal(swarmerParry.resolvedState, 'idle');
  assert.equal(swarmerParry.usedFallbackState, true);

  // Missing idle falls back deterministically in canonical SPRITE_ANIMATION_STATES order
  const customSheet: SpriteSheetAssetEntry = {
    id: 'custom_unit',
    path: 'sprites/custom.png',
    frameWidth: 32,
    frameHeight: 32,
    pivotX: 0.5,
    pivotY: 0.85,
    placeholder: false,
    fallbackState: 'idle',
    animations: {
      attack: { row: 0, startFrame: 0, frameCount: 3, fps: 12, loop: false },
      run: { row: 1, startFrame: 0, frameCount: 4, fps: 10, loop: true },
    },
  };
  const clipFallback = resolveSpriteAnimationClip(customSheet, 'dash');
  assert.ok(clipFallback);
  assert.equal(clipFallback.resolvedState, 'run');
  assert.equal(clipFallback.usedFallbackState, true);
  assert.equal(resolveSpriteFrameAtTime(customSheet, 'dash', 0.25)?.resolvedState, 'run');

  // Foot-Y pivot alignment matches depth25DMetrics.computeActorFootY exactly
  const actorFootY = computeActorFootY(300, 16); // 300 + 14.08 = 314.08
  const expectedOffset = computeSpriteAnchorOffsetY(32, 0.86); // 27.52
  const expectedTopY = computeSpriteDrawTopY(actorFootY, 32, 0.86, 2); // 314.08 - 55.04 = 259.04
  assert.ok(Math.abs(runF0.anchorOffsetY - expectedOffset) < 1e-9);
  assert.ok(Math.abs((registry.computeSpriteDrawTopY('player_default', actorFootY, 2) ?? 0) - expectedTopY) < 1e-9);

  // Preload skips all placeholder:true entries cleanly in headless Node (zero 404s / zero throw)
  const preload = await registry.preloadTextures();
  assert.equal(preload.loaded.length, 0);
  assert.equal(preload.failed.length, 0);
  assert.ok(preload.skippedPlaceholders.length >= 8);
  assert.equal(registry.isSlotRenderableAsImage('player_default'), false);

  // Failed fetch transitions cleanly to fallback status without throwing
  const offlineRegistry = new AssetRegistry();
  const offlineRes = await offlineRegistry.loadManifest('./assets/manifest.json', async () => ({
    ok: false,
    status: 404,
    json: async () => ({}),
  }));
  assert.equal(offlineRes.status, 'fallback');
  assert.equal(offlineRegistry.status, 'fallback');
  assert.equal(offlineRes.errorMessage, 'manifest_http_404');

  // Verify ZERO mutation of simulation RNG
  assert.equal(world.rng.getState(), rngBefore, 'Asset manifest validation and frame resolution must never touch world.rng');
});
