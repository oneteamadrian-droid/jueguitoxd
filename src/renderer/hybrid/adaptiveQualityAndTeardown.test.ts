import { HybridRenderer } from './HybridRenderer';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Container, Texture, type TextureSource, type WebGLRenderer } from 'pixi.js';
import {
  readGraphicsQualityPref,
  sanitizeGraphicsQuality,
  writeGraphicsQualityPref,
} from '../../core/world/worldPersistence';
import { createFrameBudgetGuardState, syncFrameBudgetDegradeTier } from '../../systems/atmosphereWeather';
import {
  ADAPTIVE_QUALITY_CONFIG,
  AdaptiveQualityController,
  adaptiveTierToBloomQuality,
  adaptiveTierToDegradeTier,
} from './adaptiveQualityController';
import { resolveCinematicGrainStrength } from './cinematicAtmosphereFilter';
import { COMBAT_MASK_SCALE } from './combatMaskPass';
import { EMISSIVE_BUFFER_SCALE } from './emissiveBufferPass';
import { teardownHybridStageResources } from './hybridFallbackHelper';
import { createHybridPostFx } from './postFxFilters';
import { resolveNormalBufferScale } from './roomNormalMapBake';

function feedFrames(ctrl: AdaptiveQualityController, count: number, intervalMs: number, cpuMs: number): number {
  let changes = 0;
  for (let i = 0; i < count; i += 1) {
    if (ctrl.recordFrame(intervalMs, cpuMs)) changes += 1;
  }
  return changes;
}

test('AdaptiveQualityController steps down after 2s above 18.5ms and reaches Tier 2 under sustained load', () => {
  const ctrl = new AdaptiveQualityController('auto', 0);
  assert.equal(ctrl.tier, 0);
  // 1.9s of 20ms frames (95 frames) must NOT step down yet.
  assert.equal(feedFrames(ctrl, 95, 20, 14), 0);
  assert.equal(ctrl.tier, 0);
  // 5 more frames reaches 2.0s -> steps down to Tier 1.
  assert.equal(feedFrames(ctrl, 5, 20, 14), 1);
  assert.equal(ctrl.tier, 1);
  assert.equal(ctrl.effectiveQuality, 'low');
  assert.equal(ctrl.degradeTier, 1);
  // Another 2.0s of 22ms frames -> steps down to Tier 2.
  assert.equal(feedFrames(ctrl, 91, 22, 16), 1);
  assert.equal(ctrl.tier, 2);
  assert.equal(ctrl.effectiveQuality, 'off');
  assert.equal(ctrl.degradeTier, 4);
  // Already at Tier 2: stays clamped.
  assert.equal(feedFrames(ctrl, 120, 30, 20), 0);
  assert.equal(ctrl.tier, 2);
});

test('AdaptiveQualityController steps up under 60Hz vsync (16.7ms) when CPU < 10ms for 8s after 10s cooldown', () => {
  const ctrl = new AdaptiveQualityController('auto', 0);
  // Step down 0 -> 1
  feedFrames(ctrl, 100, 20, 15);
  assert.equal(ctrl.tier, 1);

  // Under 60Hz vsync (16.7ms <= 17.5ms) with heavy CPU (11ms >= 10ms): must NEVER step up.
  assert.equal(feedFrames(ctrl, 700, 16.7, 11.0), 0);
  assert.equal(ctrl.tier, 1);

  // Reset cleanly: step down again, then feed 16.7ms with 6ms CPU.
  const ctrl2 = new AdaptiveQualityController('auto', 0);
  feedFrames(ctrl2, 100, 20, 15);
  assert.equal(ctrl2.tier, 1);

  // 8.5s (509 * 16.7ms = 8.50s): 8s hold met, but 10s cooldown after step-down NOT met yet.
  assert.equal(feedFrames(ctrl2, 509, 16.7, 6.0), 0);
  assert.equal(ctrl2.tier, 1);

  // 1.6s more (96 * 16.7ms = 1.60s -> total 10.1s >= 10s): steps back up to Tier 0!
  assert.equal(feedFrames(ctrl2, 96, 16.7, 6.0), 1);
  assert.equal(ctrl2.tier, 0);
  assert.equal(ctrl2.effectiveQuality, 'high');
});

test('AdaptiveQualityController ignores outlier frames > 250ms and invalid inputs', () => {
  const ctrl = new AdaptiveQualityController('auto', 0);
  // Feed 60 healthy frames, then inject huge tab-switch / GC spikes (> 250ms) and invalid numbers.
  assert.equal(feedFrames(ctrl, 60, 16.7, 5), 0);
  for (const bad of [250.1, 500, 3000, -10, 0, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(ctrl.recordFrame(bad, 100), false);
  }
  assert.equal(ctrl.tier, 0);
  assert.ok(ctrl.getSnapshot().avgIntervalMs <= 16.8);
  assert.equal(ctrl.getSnapshot().sampleCount, ADAPTIVE_QUALITY_CONFIG.windowFrames);
});

test('AdaptiveQualityController locks out step-up for the run if a step-up rebounds within 20s', () => {
  const ctrl = new AdaptiveQualityController('auto', 0);
  // Step down 0 -> 1
  feedFrames(ctrl, 100, 20, 15);
  assert.equal(ctrl.tier, 1);
  // Step up 1 -> 0 after 10.02s of smooth vsync frames
  feedFrames(ctrl, 600, 16.7, 5);
  assert.equal(ctrl.tier, 0);
  assert.equal(ctrl.isStepUpLocked, false);

  // Within 20s (~2.1s later), slow frames force another step down 0 -> 1 -> latches stepUpLockedForRun!
  assert.equal(feedFrames(ctrl, 110, 20, 15), 1);
  assert.equal(ctrl.tier, 1);
  assert.equal(ctrl.isStepUpLocked, true);

  // Even after 60s of super-fast 16.6ms / 3ms CPU frames, it will NOT step up again in this run.
  assert.equal(feedFrames(ctrl, 3600, 16.6, 3), 0);
  assert.equal(ctrl.tier, 1);

  // Starting a new run clears the per-run lock.
  ctrl.resetRun();
  assert.equal(ctrl.isStepUpLocked, false);
  assert.equal(feedFrames(ctrl, 500, 16.7, 4), 1);
  assert.equal(ctrl.tier, 0);
});

test('AdaptiveQualityController never overrides explicit High, Low, or Off settings', () => {
  for (const [mode, expectedTier] of [['high', 0], ['low', 1], ['off', 2]] as const) {
    const ctrl = new AdaptiveQualityController(mode);
    assert.equal(ctrl.tier, expectedTier);
    assert.equal(ctrl.effectiveQuality, adaptiveTierToBloomQuality(expectedTier));
    assert.equal(feedFrames(ctrl, 400, 40, 35), 0);
    assert.equal(ctrl.tier, expectedTier);
    assert.equal(feedFrames(ctrl, 1000, 16.6, 2), 0);
    assert.equal(ctrl.tier, expectedTier);
  }
});

test('Graphics quality persistence defaults to auto, preserves saved High/Low/Off, and honors prefers-reduced-motion', () => {
  const prevWin = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  let reducedMotion = false;
  (globalThis as { window?: unknown }).window = {
    innerWidth: 1920,
    matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') ? reducedMotion : false }),
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  };
  try {
    assert.equal(readGraphicsQualityPref(), 'auto');
    assert.equal(sanitizeGraphicsQuality('garbage'), 'auto');

    reducedMotion = true;
    assert.equal(readGraphicsQualityPref(), 'off');

    // Explicit saved preference is preserved verbatim.
    for (const saved of ['high', 'low', 'off', 'auto'] as const) {
      writeGraphicsQualityPref(saved);
      assert.equal(readGraphicsQualityPref(), saved);
    }
  } finally {
    (globalThis as { window?: unknown }).window = prevWin;
  }
});

test('1920x1080 High upload budget stays <= 12.5 MB/frame and Tier 1 disables grain and chromatic fringe', () => {
  const w = 1920;
  const h = 1080;
  const albedoBytes = w * h * 4;
  const normalScale = resolveNormalBufferScale('high');
  const normalBytes = Math.round(w * normalScale) * Math.round(h * normalScale) * 4;
  const emissiveBytes = Math.round(w * EMISSIVE_BUFFER_SCALE) * Math.round(h * EMISSIVE_BUFFER_SCALE) * 4;
  const maskBytes = Math.round(w * COMBAT_MASK_SCALE) * Math.round(h * COMBAT_MASK_SCALE) * 4;
  const totalMb = (albedoBytes + normalBytes + emissiveBytes + maskBytes) / 1e6;

  assert.equal(normalScale, 0.5);
  assert.equal(resolveNormalBufferScale('low'), 0.5);
  assert.equal(EMISSIVE_BUFFER_SCALE, 0.35);
  assert.ok(totalMb <= 12.5, `Expected <= 12.5 MB/frame at 1920x1080 High, got ${totalMb.toFixed(3)} MB`);
  assert.equal(resolveCinematicGrainStrength('low'), 0);

  const fx = createHybridPostFx(new Container(), new Container(), { quality: 'low' });
  fx.updateFrame({ dtSec: 1 / 60, timeSec: 1, biomeId: 'tech', hitFlash01: 1, lowHpRatio: 0, degradeTier: 1, aspectRatio: 16 / 9 });
  assert.equal(fx.chromaticIntensity, 0, 'Tier 1 (low) must suppress chromatic aberration');
  fx.dispose();

  const guard = createFrameBudgetGuardState();
  syncFrameBudgetDegradeTier(guard, adaptiveTierToDegradeTier(2), 16.7);
  assert.equal(guard.degradeTier, 4);
});

test('teardownHybridStageResources clears filters and rebinds shader textures before destroying any source', () => {
  const order: string[] = [];
  const makeSprite = (name: string) => ({
    _filters: ['active'] as unknown[],
    _texture: 'live' as unknown as Texture,
    set filters(v: unknown[]) { order.push(`${name}.filters=${v.length}`); this._filters = v; },
    get filters() { return this._filters; },
    set texture(v: Texture) { order.push(`${name}.texture=${v === Texture.EMPTY ? 'EMPTY' : 'OTHER'}`); this._texture = v; },
    get texture() { return this._texture; },
  });
  const makeContainer = (name: string) => ({
    _filters: ['active'] as unknown[],
    set filters(v: unknown[]) { order.push(`${name}.filters=${v.length}`); this._filters = v; },
    get filters() { return this._filters; },
  });

  teardownHybridStageResources({
    baseSprite: makeSprite('baseSprite') as unknown as Parameters<typeof teardownHybridStageResources>[0]['baseSprite'],
    glow: makeContainer('glow') as unknown as Parameters<typeof teardownHybridStageResources>[0]['glow'],
    bloomCoreSprite: makeSprite('bloomCoreSprite') as unknown as Parameters<typeof teardownHybridStageResources>[0]['bloomCoreSprite'],
    bloomWideSprite: makeSprite('bloomWideSprite') as unknown as Parameters<typeof teardownHybridStageResources>[0]['bloomWideSprite'],
    stage: makeContainer('stage') as unknown as Parameters<typeof teardownHybridStageResources>[0]['stage'],
    deferredLighting: {
      setNormalSource(src: TextureSource) { order.push(`deferred.normal=${src === Texture.WHITE.source ? 'WHITE' : 'OTHER'}`); },
      setCombatMask(src: TextureSource) { order.push(`deferred.mask=${src === Texture.EMPTY.source ? 'EMPTY' : 'OTHER'}`); },
    },
    glowGuard: {
      setCombatMask(src: TextureSource) { order.push(`glowGuard.mask=${src === Texture.EMPTY.source ? 'EMPTY' : 'OTHER'}`); },
    },
    screenTexture: { destroy: () => { order.push('destroy.screenTexture'); } },
    canvasSource: { destroy: () => { order.push('destroy.canvasSource'); } },
    channels: { release: () => { order.push('channels.release'); } },
    webglRenderer: { destroy: () => { order.push('destroy.webglRenderer'); } } as unknown as WebGLRenderer,
  });

  const firstDestroyIdx = order.findIndex((e) => e.startsWith('destroy.') || e === 'channels.release');
  assert.ok(firstDestroyIdx > 0, 'Destructions must occur after unbinding');
  for (const requiredBefore of [
    'baseSprite.filters=0',
    'glow.filters=0',
    'bloomCoreSprite.filters=0',
    'bloomWideSprite.filters=0',
    'stage.filters=0',
    'deferred.normal=WHITE',
    'deferred.mask=EMPTY',
    'glowGuard.mask=EMPTY',
    'baseSprite.texture=EMPTY',
    'bloomCoreSprite.texture=EMPTY',
    'bloomWideSprite.texture=EMPTY',
  ]) {
    const idx = order.indexOf(requiredBefore);
    assert.ok(idx !== -1 && idx < firstDestroyIdx, `Expected ${requiredBefore} before any destroy (order: ${order.join(', ')})`);
  }
  assert.ok(order.indexOf('channels.release') < order.indexOf('destroy.webglRenderer'));
});

test('bloom Off never turns the room lights off: only the lights toggle does', () => {
  const lowLit: boolean[] = [];
  const renderer = new HybridRenderer();
  Object.assign(renderer, { inner: { setLowQualityLighting: (v: boolean) => lowLit.push(v), setExternalDegradeTier: () => {} } });
  renderer.setBloomQuality('off');
  assert.equal(lowLit.at(-1), false);
  renderer.setLowQualityLighting(true);
  assert.equal(lowLit.at(-1), true);
});
