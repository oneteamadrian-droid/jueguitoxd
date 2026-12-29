import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, type CanvasSource, type WebGLRenderer } from 'pixi.js';
import { BIOME_PALETTES } from '../../core/config';
import { createCityHubState, setCityHubState } from '../../core/hub/cityHubState';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import { damageRegionCoverAtCell, damageRegionSecretWallAtCell } from '../../systems/worldRegionCollision';
import { enterWorldRegion, getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import type { NativeWorld } from '../gpu/gpuWorld';
import { HybridFramePipeline } from '../hybrid/hybridFramePipeline';
import { WebGLHealth } from '../hybrid/webglHealth';
import type { HostedRenderer } from '../rendererContract';
import { drawWorldRegionSector } from './worldRegionLayer';
import {
  buildWorldRegionCacheKeyForSector,
  clearWorldRegionTileCache,
  computeWorldRegionCacheKey,
  drawWorldRegionSurfaceShimmer,
  getOrBakeWorldRegionSector,
  getWorldRegionTileCacheSnapshot,
  resolveWorldRegionPaletteKey,
} from './worldRegionTileCache';

interface Mock2DRecorder {
  readonly ctx: CanvasRenderingContext2D;
  fillRects: number;
  drawImages: number;
}

function createMock2DRecorder(): Mock2DRecorder {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const rec: Mock2DRecorder = {
    fillRects: 0,
    drawImages: 0,
    ctx: null as unknown as CanvasRenderingContext2D,
  };
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    font: '11px monospace',
    textAlign: 'center',
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    clip: noop,
    rect: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    stroke: noop,
    fill: noop,
    clearRect: noop,
    strokeRect: noop,
    setLineDash: noop,
    fillText: noop,
    setTransform: noop,
    fillRect() { rec.fillRects += 1; },
    drawImage() { rec.drawImages += 1; },
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => null,
  } as unknown as CanvasRenderingContext2D;
  return Object.assign(rec, { ctx });
}

function createMockCanvasFactory(): { make: () => HTMLCanvasElement; created: number } {
  const tracker = {
    created: 0,
    make: (): HTMLCanvasElement => {
      tracker.created += 1;
      const rec = createMock2DRecorder();
      return {
        width: 0,
        height: 0,
        getContext: (id: string) => (id === '2d' ? rec.ctx : null),
      } as unknown as HTMLCanvasElement;
    },
  };
  return tracker;
}

test('computeWorldRegionCacheKey is deterministic across static frames and invalidates on cover, secret, sector, or palette changes', () => {
  const base = {
    regionId: 'crucible_region_1',
    sectorId: 'slag_gate',
    cols: 30,
    rows: 22,
    tileSize: 64,
    paletteKey: resolveWorldRegionPaletteKey(BIOME_PALETTES[0]),
    brokenCovers: [12, 45],
    crackedCovers: [88, 19],
    openedSecrets: [] as number[],
    secretWallHits: undefined as Record<number, number> | undefined,
    secretDiscovered: false,
  };

  const k1 = computeWorldRegionCacheKey(base);
  const k2 = computeWorldRegionCacheKey({
    ...base,
    brokenCovers: [45, 12],
    crackedCovers: [19, 88],
  });
  assert.equal(k1, k2, 'Static frame with reordered cover indices must produce identical key');

  const kCracked = computeWorldRegionCacheKey({ ...base, crackedCovers: [...base.crackedCovers, 102] });
  assert.notEqual(kCracked, k1, 'Cracking a cover must change key');

  const kBroken = computeWorldRegionCacheKey({ ...base, brokenCovers: [...base.brokenCovers, 102] });
  assert.notEqual(kBroken, k1, 'Breaking a cover must change key');

  const kSecretHit = computeWorldRegionCacheKey({ ...base, secretWallHits: { 205: 1 } });
  assert.notEqual(kSecretHit, k1, 'Hitting a secret wall must change key');

  const kSecretHit2 = computeWorldRegionCacheKey({ ...base, secretWallHits: { 205: 2 } });
  assert.notEqual(kSecretHit2, kSecretHit, 'Incrementing secret wall hits must change key');

  const kSecretOpened = computeWorldRegionCacheKey({ ...base, openedSecrets: [205, 206] });
  assert.notEqual(kSecretOpened, k1, 'Opening a secret wall must change key');

  const kSecretDiscovered = computeWorldRegionCacheKey({ ...base, secretDiscovered: true });
  assert.notEqual(kSecretDiscovered, k1, 'Sector-wide secret discovery must change key');

  const kSector = computeWorldRegionCacheKey({ ...base, sectorId: 'obsidian_bridge' });
  assert.notEqual(kSector, k1, 'Switching sector must change key');

  const kPalette = computeWorldRegionCacheKey({ ...base, paletteKey: resolveWorldRegionPaletteKey(BIOME_PALETTES[1]) });
  assert.notEqual(kPalette, k1, 'Changing palette must change key');
});

test('getOrBakeWorldRegionSector caches static frames, rebakes into fresh canvas on mutation, and resets cleanly', () => {
  clearWorldRegionTileCache();
  const world = new World(new EventBus<GameEvents>(3), 'REGION-CACHE-TEST');
  assert.ok(enterWorldRegion(world));
  const active = getActiveWorldRegion(world);
  assert.ok(active);
  const { region, sector, state } = active;
  const palette0 = BIOME_PALETTES[0];
  const palette1 = BIOME_PALETTES[1];
  const factory = createMockCanvasFactory();

  // First frame bakes once
  const baked1 = getOrBakeWorldRegionSector(region.regionId, sector, state, palette0, factory.make);
  assert.ok(baked1);
  assert.equal(factory.created, 1);
  assert.equal(getWorldRegionTileCacheSnapshot().bakeCount, 1);

  // Subsequent static frames reuse the exact same cached canvas (0 rebakes)
  for (let i = 0; i < 5; i++) {
    const again = getOrBakeWorldRegionSector(region.regionId, sector, state, palette0, factory.make);
    assert.strictEqual(again, baked1);
  }
  assert.equal(factory.created, 1);
  assert.equal(getWorldRegionTileCacheSnapshot().bakeCount, 1);

  // Find a COVER cell in the active sector and crack -> break it
  let coverCol = -1;
  let coverRow = -1;
  for (let r = 0; r < sector.rows && coverCol < 0; r++) {
    for (let c = 0; c < sector.cols; c++) {
      if (sector.collisionGrid[r * sector.cols + c] === REGION_CELL.COVER) {
        coverCol = c;
        coverRow = r;
        break;
      }
    }
  }
  assert.ok(coverCol >= 0, 'Active WorldRegion sector should have at least one COVER cell');
  assert.equal(damageRegionCoverAtCell(world, coverCol, coverRow, false), 'cracked');
  const bakedCracked = getOrBakeWorldRegionSector(region.regionId, sector, state, palette0, factory.make);
  assert.ok(bakedCracked);
  assert.notStrictEqual(bakedCracked.canvas, baked1.canvas, 'Rebake must allocate a fresh canvas for GpuTextures');
  assert.equal(factory.created, 2);

  assert.equal(damageRegionCoverAtCell(world, coverCol, coverRow, false), 'broken');
  const bakedBroken = getOrBakeWorldRegionSector(region.regionId, sector, state, palette0, factory.make);
  assert.ok(bakedBroken);
  assert.notStrictEqual(bakedBroken.canvas, bakedCracked.canvas);
  assert.equal(factory.created, 3);

  // Hit a SECRET_WALL cell if present in the sector (or simulate secret wall hit on state)
  let secretCol = -1;
  let secretRow = -1;
  for (let r = 0; r < sector.rows && secretCol < 0; r++) {
    for (let c = 0; c < sector.cols; c++) {
      if (sector.collisionGrid[r * sector.cols + c] === REGION_CELL.SECRET_WALL) {
        secretCol = c;
        secretRow = r;
        break;
      }
    }
  }
  const keyBeforeSecret = buildWorldRegionCacheKeyForSector(region.regionId, sector, state, palette0);
  if (secretCol >= 0) {
    damageRegionSecretWallAtCell(world, secretCol, secretRow, 'heavy');
  } else {
    state.secretWallHitsBySector = { [sector.id]: { 7: 1 } };
  }
  const keyAfterSecret = buildWorldRegionCacheKeyForSector(region.regionId, sector, state, palette0);
  assert.notEqual(keyAfterSecret, keyBeforeSecret);
  const bakedSecret = getOrBakeWorldRegionSector(region.regionId, sector, state, palette0, factory.make);
  assert.ok(bakedSecret && bakedSecret.canvas !== bakedBroken.canvas);
  assert.equal(factory.created, 4);

  // Palette change triggers rebake
  const bakedPalette = getOrBakeWorldRegionSector(region.regionId, sector, state, palette1, factory.make);
  assert.ok(bakedPalette && bakedPalette.canvas !== bakedSecret.canvas);
  assert.equal(factory.created, 5);

  // Surface shimmer draws cleanly on mock 2D context
  const shimmerRec = createMock2DRecorder();
  drawWorldRegionSurfaceShimmer(shimmerRec.ctx, bakedPalette, sector, 1.25);

  // Clearing cache resets snapshot cleanly and triggers a fresh bake on next call
  clearWorldRegionTileCache();
  assert.deepEqual(getWorldRegionTileCacheSnapshot(), { key: '', hasCanvas: false, bakeCount: 0 });
  const bakedAfterClear = getOrBakeWorldRegionSector(region.regionId, sector, state, palette1, factory.make);
  assert.ok(bakedAfterClear);
  assert.equal(getWorldRegionTileCacheSnapshot().bakeCount, 1);

  // Headless drawWorldRegionSector falls back cleanly when document is unavailable
  clearWorldRegionTileCache();
  const directRec = createMock2DRecorder();
  assert.equal(drawWorldRegionSector(directRec.ctx, world, palette0, 0.5), true);
  assert.ok(directRec.fillRects > 100);
});

test('HybridFramePipeline enables GpuWorld natively for combat rooms, Hub, and WorldRegion when deferred + WebGL ready', () => {
  let beginCalls = 0;
  let paintCalls = 0;
  let renderCalls = 0;
  let lastPaintIsHub: boolean | null = null;
  let canvasUploads = 0;
  const surfaceCtx = createMock2DRecorder().ctx;

  const nativeWorld: NativeWorld = {
    view: new Container(),
    bind() {},
    resize() {},
    begin() {
      beginCalls += 1;
      return surfaceCtx;
    },
    paint(frame) {
      paintCalls += 1;
      lastPaintIsHub = frame.isHub;
    },
    render() {
      renderCalls += 1;
    },
    dispose() {},
  };

  const pipeline = new HybridFramePipeline({
    viewportWidth: 1280,
    viewportHeight: 720,
    bloomQuality: 'high',
    nativeWorldFactory: () => nativeWorld,
  });
  pipeline.mount(1280, 720, 'high');
  pipeline.syncDeferredMode(true, 0);

  let receivedSurface: CanvasRenderingContext2D | null = null;
  const inner: HostedRenderer = {
    backend: 'canvas',
    viewportWidth: 1280,
    viewportHeight: 720,
    mount() {},
    resize() {},
    render() {},
    setSurface(ctx) { receivedSurface = ctx; },
    getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
    clearRoomCaches() {},
    dispose() {},
  };
  const webglRenderer = { render() {} } as unknown as WebGLRenderer;
  const canvasSource = { update() { canvasUploads += 1; } } as unknown as CanvasSource;
  const health = new WebGLHealth();
  const world = new World(new EventBus<GameEvents>(3), 'GPU-HUB-REGION-TEST');
  const camera = new Camera();
  const pointer: PointerState = {
    screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false,
  };

  const runFrame = (phase: 'hub' | 'playing', deferredActive = true) =>
    pipeline.renderFrame({
      world,
      camera,
      pointer,
      phase,
      alpha: 1,
      realDt: 1 / 60,
      dtSec: 1 / 60,
      elapsedTimeSec: 1,
      viewportWidth: 1280,
      viewportHeight: 720,
      bloomQuality: deferredActive ? 'high' : 'off',
      degradeTier: 0,
      deferredActive,
      webglReady: true,
      inner,
      webglRenderer,
      canvasSource,
      health,
    });

  // 1. Combat room uses GpuWorld natively
  runFrame('playing', true);
  assert.strictEqual(receivedSurface, surfaceCtx);
  assert.equal(beginCalls, 1);
  assert.equal(paintCalls, 1);
  assert.equal(renderCalls, 1);
  assert.equal(lastPaintIsHub, false);
  assert.equal(canvasUploads, 0);

  // 2. City Hub uses GpuWorld natively (no canvas upload fallback)
  setCityHubState(world, createCityHubState(world.rpgProfile));
  runFrame('hub', true);
  assert.strictEqual(receivedSurface, surfaceCtx);
  assert.equal(beginCalls, 2);
  assert.equal(paintCalls, 2);
  assert.equal(renderCalls, 2);
  assert.equal(lastPaintIsHub, true);
  assert.equal(canvasUploads, 0);

  // 3. WorldRegion uses GpuWorld natively (no canvas upload fallback)
  assert.ok(enterWorldRegion(world));
  runFrame('playing', true);
  assert.strictEqual(receivedSurface, surfaceCtx);
  assert.equal(beginCalls, 3);
  assert.equal(paintCalls, 3);
  assert.equal(renderCalls, 3);
  assert.equal(lastPaintIsHub, false);
  assert.equal(canvasUploads, 0);

  // 4. Quality 'off' (deferredActive = false) stays on canvas upload path
  runFrame('playing', false);
  assert.strictEqual(receivedSurface, null);
  assert.equal(beginCalls, 3);
  assert.equal(canvasUploads, 1);

  pipeline.dispose();
});
