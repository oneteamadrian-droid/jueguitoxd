import assert from 'node:assert/strict';
import test from 'node:test';
import type { WebGLRenderer } from 'pixi.js';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import {
  computeDeferredAmbientLift,
  MAX_DEFERRED_LIGHTS_HIGH,
  MAX_DEFERRED_LIGHTS_LOW,
  packDeferredLights,
} from '../hybrid/deferredLightingFilter';
import { HybridRenderer } from '../hybrid/HybridRenderer';
import { BIOME_ABYSS_PROFILES, createParallaxAbyssLayer, resolveAbyssActiveLayerCount } from '../hybrid/parallaxAbyssLayer';
import { rasterizeBiomeNormalSampleRGBA } from '../hybrid/roomNormalMapBake';
import { parseRendererBackend, type DynamicLight2D, type IGameRenderer } from '../rendererContract';

test('roomNormalMapBake produces opaque normalized RGB across all 5 biomes (zero alpha < 255)', () => {
  for (const biomeId of ALL_BIOME_IDS) {
    const rgba = rasterizeBiomeNormalSampleRGBA(biomeId, 24);
    let nonFlat = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      assert.equal(rgba[i + 3], 255, `Premultiplied alpha risk in ${biomeId}`);
      const nx = (rgba[i] / 255) * 2 - 1;
      const ny = (rgba[i + 1] / 255) * 2 - 1;
      const nz = (rgba[i + 2] / 255) * 2 - 1;
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Number.isFinite(len) && len > 0.85 && len < 1.15 && nz > 0);
      if (Math.abs(rgba[i] - 128) > 8 || Math.abs(rgba[i + 1] - 128) > 8) nonFlat += 1;
    }
    assert.ok(nonFlat > 20, `Expected non-flat relief normals for ${biomeId}`);
  }
});

test('deferredLightingFilter caps lights at 16/8, outputs finite arrays, and raises uAmbientLift at <=2 HP & Hub', () => {
  const cam = new Camera();
  cam.x = 640; cam.y = 360;
  const lights: DynamicLight2D[] = Array.from({ length: 24 }, (_, i) => ({
    x: 420 + (i % 6) * 80, y: 240 + Math.floor(i / 6) * 70, radius: 180, color: '#38bdf8', alpha: 0.25, priority: 80 - i, category: 'brazier',
  }));
  const posRad = new Float32Array(MAX_DEFERRED_LIGHTS_HIGH * 4);
  const colZ = new Float32Array(MAX_DEFERRED_LIGHTS_HIGH * 4);
  const snap = { enabled: true, lowQuality: false, count: lights.length, maxLights: 24, lights };
  assert.equal(packDeferredLights({ lightsSnapshot: snap, camera: cam, viewportWidth: 1280, viewportHeight: 720, quality: 'high', timeSec: 1 }, posRad, colZ), MAX_DEFERRED_LIGHTS_HIGH);
  assert.equal(packDeferredLights({ lightsSnapshot: snap, camera: cam, viewportWidth: 1280, viewportHeight: 720, quality: 'low', timeSec: 1 }, posRad, colZ), MAX_DEFERRED_LIGHTS_LOW);
  for (let i = 0; i < posRad.length; i++) assert.ok(Number.isFinite(posRad[i]) && Number.isFinite(colZ[i]));
  const baseLift = computeDeferredAmbientLift({ mood: 'dramatic', localPlayerHp: 6 });
  assert.ok(computeDeferredAmbientLift({ mood: 'dramatic', localPlayerHp: 2 }) > baseLift);
  assert.ok(computeDeferredAmbientLift({ mood: 'dramatic', localPlayerHp: 6, isHub: true }) > baseLift);
});

test('parallaxAbyssLayer resolves distinct profiles for all 5 biomes and scales across high/low/off', () => {
  const accents = new Set(ALL_BIOME_IDS.map((b) => BIOME_ABYSS_PROFILES[b].megaAccentHex));
  assert.equal(accents.size, ALL_BIOME_IDS.length);
  assert.equal(resolveAbyssActiveLayerCount('high'), 3);
  assert.equal(resolveAbyssActiveLayerCount('low'), 1);
  assert.equal(resolveAbyssActiveLayerCount('off'), 0);
  const abyss = createParallaxAbyssLayer(1280, 720);
  abyss.update({ biomeId: 'void', camX: 120, camY: 80, timeSec: 2, quality: 'high', visible: true });
  assert.equal(abyss.activeLayerCount, 3);
  abyss.update({ biomeId: 'void', camX: 120, camY: 80, timeSec: 2, quality: 'low', visible: true });
  assert.equal(abyss.activeLayerCount, 1);
  abyss.update({ biomeId: 'void', camX: 120, camY: 80, timeSec: 2, quality: 'off', visible: true });
  assert.equal(abyss.activeLayerCount, 0);
  abyss.dispose();
});

test('HybridRenderer toggles deferredLightingActive, preserves ?renderer=canvas fallback, and tracks finite EMA timing', () => {
  assert.equal(parseRendererBackend('?renderer=canvas'), 'canvas');
  let innerDeferred = false;
  const fakeCanvas = () => ({ width: 0, height: 0, className: '', style: { width: '', height: '', opacity: '', cssText: '' }, parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore: () => {} }, getContext: () => null, addEventListener: () => {}, removeEventListener: () => {}, remove: () => {} }) as unknown as HTMLCanvasElement;
  const gl = { init: async () => {}, resize: () => {}, render: () => {}, destroy: () => {} } as unknown as WebGLRenderer;
  const inner: IGameRenderer = {
    backend: 'canvas', viewportWidth: 1280, viewportHeight: 720, mount: () => {}, resize: () => {}, render: () => {},
    setDeferredLightingActive: (v: boolean) => { innerDeferred = v; }, isDeferredLightingActive: () => innerDeferred,
    getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }), clearRoomCaches: () => {}, dispose: () => {},
  };
  const h = new HybridRenderer(undefined, { offscreenCanvasFactory: fakeCanvas, innerFactory: () => inner, webglRendererFactory: () => gl });
  h.mount(fakeCanvas());
  h.setBloomQuality('high');
  assert.equal(h.isDeferredLightingActive(), true);
  assert.equal(innerDeferred, true);
  h.setBloomQuality('off');
  assert.equal(h.isDeferredLightingActive(), false);
  assert.equal(innerDeferred, false);
  h.setBloomQuality('low');
  const world = new World(new EventBus<GameEvents>(3), 'DEFERRED-HYBRID');
  const ptr: PointerState = { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false };
  h.render(world, new Camera(), ptr, 'playing', 1, 1 / 60);
  const timing = h.getFrameTimingSnapshot();
  assert.ok(timing.samples === 1 && Number.isFinite(timing.frameMs) && Number.isFinite(timing.canvasMs) && Number.isFinite(timing.webglMs));
  h.dispose();
});
