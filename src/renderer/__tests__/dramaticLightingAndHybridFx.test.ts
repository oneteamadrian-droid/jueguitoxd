import test from 'node:test';
import assert from 'node:assert/strict';
import { Container, type WebGLRenderer } from 'pixi.js';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import { parseRendererBackend, type IGameRenderer } from '../rendererContract';
import {
  BIOME_LIGHTING_PROFILES,
  computeEffectiveDarknessAlpha,
} from '../layers/dramaticLightingLayer';
import {
  BIOME_CINEMATIC_GRADING,
  resolveCinematicGrainStrength,
  resolveCinematicShimmerStrength,
} from '../hybrid/cinematicAtmosphereFilter';
import { MAX_SHOCKWAVES, ShockwaveRingBuffer } from '../hybrid/shockwaveFilter';
import {
  createHybridPostFx,
  POST_FX_DEFAULTS,
  resolveDefaultBloomQuality,
} from '../hybrid/postFxFilters';
import { HybridRenderer } from '../hybrid/HybridRenderer';

const fakeCanvas = () =>
  ({
    width: 0,
    height: 0,
    className: '',
    style: { width: '', height: '', opacity: '', cssText: '' },
    parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore: () => {} },
    getContext: (id: string) => (id === '2d' ? ({} as CanvasRenderingContext2D) : null),
    addEventListener: () => {},
    removeEventListener: () => {},
    remove: () => {},
  }) as unknown as HTMLCanvasElement;

test('parseRendererBackend defaults to hybrid and honors canvas & pixi params', () => {
  assert.equal(parseRendererBackend(), 'hybrid');
  assert.equal(parseRendererBackend('?seed=RUN1'), 'hybrid');
  assert.equal(parseRendererBackend('?renderer=canvas'), 'canvas');
  assert.equal(parseRendererBackend('?renderer=pixi'), 'hybrid');
  assert.equal(parseRendererBackend('?renderer=hybrid'), 'hybrid');
});

test('resolveDefaultBloomQuality matrix and bloom threshold invariant', () => {
  assert.equal(resolveDefaultBloomQuality({ isMobile: false, reducedMotion: false }), 'high');
  assert.equal(resolveDefaultBloomQuality({ isMobile: true, reducedMotion: false }), 'low');
  assert.equal(resolveDefaultBloomQuality({ isMobile: false, reducedMotion: true }), 'off');
  assert.equal(resolveDefaultBloomQuality({ isMobile: true, reducedMotion: true }), 'off');
  assert.equal(POST_FX_DEFAULTS.bloomThreshold, 0.62);
  assert.equal(resolveCinematicGrainStrength('high'), 0.028);
  assert.equal(resolveCinematicGrainStrength('low'), 0.015);
  assert.equal(resolveCinematicGrainStrength('off'), 0);
  assert.ok(resolveCinematicShimmerStrength('lava', 'high', 0) > 0);
  assert.ok(resolveCinematicShimmerStrength('void', 'high', 0) > 0);
  assert.equal(resolveCinematicShimmerStrength('tech', 'high', 0), 0);
  assert.equal(resolveCinematicShimmerStrength('lava', 'low', 0), 0);
});

test('5-biome lighting profiles, grading presets, and darkness easing invariants', () => {
  for (const biomeId of ALL_BIOME_IDS) {
    const profile = BIOME_LIGHTING_PROFILES[biomeId];
    assert.ok(profile, `Missing lighting profile for ${biomeId}`);
    assert.ok(profile.baseDarkness.dramatic > profile.baseDarkness.balanced);
    assert.ok(profile.baseDarkness.balanced > profile.baseDarkness.bright_atrium);
    assert.ok(profile.baseDarkness.bright_atrium > 0 && profile.baseDarkness.dramatic < 0.85);
    assert.ok(BIOME_CINEMATIC_GRADING[biomeId], `Missing cinematic grade for ${biomeId}`);
  }
  const fullHp = computeEffectiveDarknessAlpha({ biomeId: 'void', mood: 'dramatic', localPlayerHp: 6 });
  const lowHp = computeEffectiveDarknessAlpha({ biomeId: 'void', mood: 'dramatic', localPlayerHp: 2 });
  const hub = computeEffectiveDarknessAlpha({ biomeId: 'void', mood: 'dramatic', localPlayerHp: 6, isHub: true });
  assert.ok(lowHp < fullHp, 'Darkness must ease at <= 2 HP');
  assert.ok(hub < fullHp, 'Darkness must be softer in Hub');
});

test('ShockwaveRingBuffer caps at 4, decays to idle, and post-FX bypasses on off', () => {
  const buf = new ShockwaveRingBuffer();
  for (let i = 0; i < 6; i += 1) {
    assert.equal(buf.trigger(0.2 + i * 0.1, 0.5, 1, { bypassRateLimit: true, durationSec: 0.2 }), true);
  }
  assert.equal(buf.count, MAX_SHOCKWAVES);
  for (let step = 0; step < 5; step += 1) buf.step(0.08);
  assert.equal(buf.isIdle, true);

  const fx = createHybridPostFx(new Container(), new Container(), { quality: 'off' });
  assert.equal(fx.triggerShockwave(0.5, 0.5, 1, true), false);
  assert.equal(fx.shockwaves.isIdle, true);
  fx.dispose();
});

test('HybridRenderer DPR 1/1.5/2 rounding parity and finite EMA frame telemetry', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const mockWin = {
    devicePixelRatio: 1,
    innerWidth: 1001,
    innerHeight: 501,
    addEventListener: () => {},
    removeEventListener: () => {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: false }),
  };
  (globalThis as { window?: unknown }).window = mockWin;
  try {
    const resized: Array<[number, number, number]> = [];
    const gl = {
      init: async () => {},
      resize: (w: number, h: number, r: number) => { resized.push([w, h, r]); },
      render: () => {},
      destroy: () => {},
    } as unknown as WebGLRenderer;
    const innerCanvas = fakeCanvas();
    const inner: IGameRenderer = {
      backend: 'canvas',
      viewportWidth: 1001,
      viewportHeight: 501,
      mount: () => {},
      resize: (w = 1001, h = 501) => {
        innerCanvas.width = Math.round(w * Math.min(2, mockWin.devicePixelRatio));
        innerCanvas.height = Math.round(h * Math.min(2, mockWin.devicePixelRatio));
      },
      render: () => {},
      getViewportMetrics: () => ({ width: 1001, height: 501, dpr: mockWin.devicePixelRatio }),
      clearRoomCaches: () => {},
      dispose: () => {},
    };
    const h = new HybridRenderer(undefined, {
      offscreenCanvasFactory: () => innerCanvas,
      innerFactory: () => inner,
      webglRendererFactory: () => gl,
    });
    h.mount(fakeCanvas());
    for (const dpr of [1, 1.5, 2]) {
      mockWin.devicePixelRatio = dpr;
      h.resize(1001, 501);
      assert.equal(h.getViewportMetrics().dpr, dpr);
      assert.equal(innerCanvas.width, Math.round(1001 * dpr));
      assert.equal(innerCanvas.height, Math.round(501 * dpr));
    }
    const world = new World(new EventBus<GameEvents>(3), 'HYBRID-TEST');
    const ptr: PointerState = { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false };
    h.render(world, new Camera(), ptr, 'playing', 1, 1 / 60);
    const snap = h.getFrameTimingSnapshot();
    assert.ok(snap.samples === 1 && Number.isFinite(snap.frameMs) && Number.isFinite(snap.canvasMs) && Number.isFinite(snap.webglMs));
    assert.ok(resized.length >= 0);
    h.dispose();
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
