import assert from 'node:assert/strict';
import test from 'node:test';
import type { WebGLRenderer } from 'pixi.js';
import type { World } from '../../core/World';
import type { Camera } from '../../engine/Camera';
import type { PointerState } from '../../engine/InputManager';
import { ALL_BIOME_IDS, getPalette, relativeLuminance } from '../../data/visualPalette';
import { getBlueprintWallTones } from '../layers/blueprintStylePrimitives';
import { HybridRenderer } from '../hybrid/HybridRenderer';
import { POST_FX_DEFAULTS, resolveDefaultBloomQuality } from '../hybrid/postFxFilters';
import { parseRendererBackend, type IGameRenderer } from '../rendererContract';

const makeCanvas = () => ({
  width: 0, height: 0, className: '', style: { width: '', height: '', opacity: '', cssText: '' },
  parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore: () => {} },
  getContext: (id: string) => (id === '2d' ? ({} as CanvasRenderingContext2D) : null),
  addEventListener: () => {}, removeEventListener: () => {}, remove: () => {},
}) as unknown as HTMLCanvasElement;

test('parseRendererBackend defaults to hybrid and honors escape hatch & alias', () => {
  const cases: ReadonlyArray<readonly [string | undefined, 'hybrid' | 'canvas']> = [
    [undefined, 'hybrid'], ['', 'hybrid'], ['?seed=ABC', 'hybrid'], ['?renderer=invalid', 'hybrid'],
    ['?renderer=hybrid', 'hybrid'], ['?renderer=pixi', 'hybrid'], ['?renderer=canvas', 'canvas'],
  ];
  for (const [search, expected] of cases) assert.equal(parseRendererBackend(search), expected);
});

test('resolveDefaultBloomQuality follows Steam-first, mobile, and reduced-motion matrix', () => {
  assert.equal(resolveDefaultBloomQuality({}), 'high');
  assert.equal(resolveDefaultBloomQuality({ maxTouchPoints: 5, viewportMinSide: 1080 }), 'high');
  assert.equal(resolveDefaultBloomQuality({ coarsePointer: true }), 'low');
  assert.equal(resolveDefaultBloomQuality({ maxTouchPoints: 5, viewportMinSide: 844 }), 'low');
  assert.equal(resolveDefaultBloomQuality({ reducedMotion: true }), 'off');
  assert.equal(resolveDefaultBloomQuality({ reducedMotion: true, coarsePointer: true }), 'off');
});

test('Blueprint luminance contract keeps world/walls un-bloomed and hero/danger above threshold', () => {
  for (const biomeId of ALL_BIOME_IDS) {
    const pal = getPalette(biomeId);
    const walls = getBlueprintWallTones(biomeId);
    assert.ok(relativeLuminance(pal.world) < Math.min(0.45, POST_FX_DEFAULTS.bloomThreshold), `${biomeId}.world`);
    for (const key of ['fill', 'cap', 'edge'] as const) {
      assert.ok(relativeLuminance(walls[key]) < Math.min(0.45, POST_FX_DEFAULTS.bloomThreshold), `${biomeId}.wall.${key}`);
    }
    assert.ok(relativeLuminance(pal.danger) >= 0.85 && relativeLuminance(pal.danger) > POST_FX_DEFAULTS.bloomThreshold);
    assert.ok(relativeLuminance(pal.hero) > POST_FX_DEFAULTS.bloomThreshold);
    assert.ok(relativeLuminance(pal.danger) > relativeLuminance(pal.hero));
  }
});

test('HybridRenderer preserves DPR viewport parity on resize and records finite EMA timings', () => {
  const prevWin = (globalThis as { window?: unknown }).window;
  const mockWin = { devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, addEventListener: () => {}, removeEventListener: () => {} };
  (globalThis as { window?: unknown }).window = mockWin;
  const main = makeCanvas();
  const off = makeCanvas();
  let innerW = 1280;
  let innerH = 720;
  const inner: IGameRenderer = {
    backend: 'canvas',
    get viewportWidth() { return innerW; },
    get viewportHeight() { return innerH; },
    mount: () => {}, render: () => {}, clearRoomCaches: () => {}, dispose: () => {},
    resize(w = 1280, h = 720) {
      innerW = w; innerH = h;
      off.width = Math.round(w * mockWin.devicePixelRatio);
      off.height = Math.round(h * mockWin.devicePixelRatio);
    },
    getViewportMetrics: () => ({ width: innerW, height: innerH, dpr: mockWin.devicePixelRatio }),
  };
  const gl = { init: async () => {}, resize: () => {}, render: () => {}, destroy: () => {} } as unknown as WebGLRenderer;
  const h = new HybridRenderer(undefined, { offscreenCanvasFactory: () => off, innerFactory: () => inner, webglRendererFactory: () => gl });
  try {
    h.mount(main);
    for (const dpr of [1, 1.5, 2]) {
      mockWin.devicePixelRatio = dpr;
      h.resize(1281, 721);
      assert.deepEqual(h.getViewportMetrics(), { width: 1281, height: 721, dpr });
      assert.equal(main.style.width, '1281px');
      assert.equal(main.style.height, '721px');
      assert.equal(off.width, Math.round(1281 * dpr));
      assert.equal(off.height, Math.round(721 * dpr));
    }
    const world = { getLocalPlayer: () => ({ hitFlashTimer: 0 }) } as unknown as World;
    h.render(world, {} as Camera, {} as PointerState, 'playing', 1, 0.016);
    const snap = h.getFrameTimingSnapshot();
    assert.ok(snap.samples >= 1 && Number.isFinite(snap.canvasDrawMs) && snap.canvasDrawMs >= 0);
    assert.ok(Number.isFinite(snap.gpuUploadAndPostFxMs) && snap.gpuUploadAndPostFxMs >= 0);
    assert.ok(Number.isFinite(snap.totalFrameMs) && snap.totalFrameMs >= 0);
  } finally {
    h.dispose();
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWin;
  }
});
