import test from 'node:test';
import assert from 'node:assert/strict';
import { Container } from 'pixi.js';
import { ALL_BIOME_IDS, relativeLuminance } from '../../data/visualPalette';
import { getAbyssFloorPalette } from '../layers/architectAbyssFloor';
import {
  computeExtrudedBoxGeometry,
  EXTRUSION_HEIGHTS,
  getExtrudedArchitectureColors,
} from '../layers/architectExtrusionLayer';
import { getArchitectPropCoreColors } from '../layers/architectPropsPrimitives';
import {
  MAX_SHOCKWAVES,
  SHOCKWAVE_DURATION_SEC,
  ShockwaveRingBuffer,
} from '../hybrid/architectShockwaveFilter';
import { createHybridPostFx, POST_FX_DEFAULTS } from '../hybrid/postFxFilters';

test('computeExtrudedBoxGeometry produces finite 2.5D rects matching heightPx', () => {
  for (const h of [EXTRUSION_HEIGHTS.wall, EXTRUSION_HEIGHTS.pillar, EXTRUSION_HEIGHTS.barrier]) {
    const geom = computeExtrudedBoxGeometry(100, 200, 64, 48, h);
    assert.equal(geom.topRect.y, 200 - h);
    assert.equal(geom.frontFaceRect.h, h);
    assert.equal(geom.frontFaceRect.y + geom.frontFaceRect.h, 200 + 48);
    assert.equal(geom.shadowRect.y, 204);
    for (const r of [geom.topRect, geom.frontFaceRect, geom.shadowRect]) {
      assert.ok(Number.isFinite(r.x + r.y + r.w + r.h) && r.w > 0 && r.h > 0);
    }
  }
});

test('Architect abyss floor, extrusion rims, and luminous props honor bloom threshold', () => {
  for (const biomeId of ALL_BIOME_IDS) {
    const abyss = getAbyssFloorPalette(biomeId);
    assert.ok(relativeLuminance(abyss.voidHex) < 0.12, `${biomeId}.abyss.voidHex`);
    assert.ok(relativeLuminance(abyss.draftingHex) < 0.35, `${biomeId}.abyss.draftingHex`);
    assert.ok(relativeLuminance(abyss.draftingHex) < POST_FX_DEFAULTS.bloomThreshold);

    const arch = getExtrudedArchitectureColors(biomeId);
    for (const hex of Object.values(arch)) {
      const lum = relativeLuminance(hex);
      assert.ok(lum < 0.44 && lum < POST_FX_DEFAULTS.bloomThreshold, `${biomeId}.arch ${hex}`);
    }

    const cores = getArchitectPropCoreColors(biomeId);
    assert.ok(relativeLuminance(cores.pickupCore) > POST_FX_DEFAULTS.bloomThreshold);
    assert.ok(relativeLuminance(cores.pickupSpark) > 0.55);
    assert.ok(relativeLuminance(cores.shrineCore) > 0.60);
    assert.ok(relativeLuminance(cores.terminalStrip) > POST_FX_DEFAULTS.bloomThreshold);
    assert.ok(relativeLuminance(cores.terminalUiStrip) > POST_FX_DEFAULTS.bloomThreshold);
  }
});

test('Shockwave ring buffer caps at MAX_SHOCKWAVES, decays to 0, and respects quality off', () => {
  const buf = new ShockwaveRingBuffer();
  for (let i = 0; i < 6; i += 1) buf.trigger(0.1 * i, 0.5, 1.0);
  assert.equal(buf.count, MAX_SHOCKWAVES);
  assert.ok(Array.from(buf.uniformData).every((v) => Number.isFinite(v)));
  assert.equal(buf.step(SHOCKWAVE_DURATION_SEC + 0.05), 0);
  assert.equal(buf.count, 0);
  for (let i = 0; i < MAX_SHOCKWAVES; i += 1) assert.equal(buf.uniformData[i * 4 + 3], 0);

  const fxHigh = createHybridPostFx(new Container(), new Container(), { quality: 'high' });
  assert.equal(fxHigh.shockwaveFilterEnabled, false);
  fxHigh.triggerShockwave(0.5, 0.5, 1.0);
  assert.equal(fxHigh.activeShockwaveCount, 1);
  assert.equal(fxHigh.shockwaveFilterEnabled, true);
  fxHigh.stepPostFx(SHOCKWAVE_DURATION_SEC + 0.05);
  assert.equal(fxHigh.activeShockwaveCount, 0);
  assert.equal(fxHigh.shockwaveFilterEnabled, false);
  fxHigh.setQuality('off');
  fxHigh.triggerShockwave(0.5, 0.5, 1.0);
  assert.equal(fxHigh.activeShockwaveCount, 0);
  assert.equal(fxHigh.shockwaveFilterEnabled, false);
  fxHigh.dispose();
});
