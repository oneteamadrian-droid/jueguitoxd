import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../engine/EventBus';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import {
  ATMOSPHERE_CONFIG, composeCinematicCamera, createFrameBudgetGuardState, DEGRADE_ORDER, ensureAtmosphereRuntime,
  getWeatherParticleCap, getWeatherVaporConductorRadiusMultiplier, isCosmeticFeatureEnabled, screenToWorldWithCamera,
  stepFrameBudgetGuard, worldToScreenWithCamera,
} from './atmosphereAndCamera';
import { onT3ChannelInterruptedSystemic, STEAM_CLOUD_RADIUS_PX, trySpawnVaporConductorCloud } from './systemicInterconnect';
import { ensureCrucibleState } from './crucibleRuntime';
import { purifyCorruptedSector } from './corruptedSectors';

test('Atmosphere & Camera invariants: composition, aim round-trip, pool caps, systemic weather, frame-budget guard', () => {
  for (const [isMobile, intensity, expCap] of [[false, 1, 55], [true, 1, 30], [false, 0, 0]] as const) {
    const c = composeCinematicCamera({ baseX: 100, baseY: 200, aimDeltaX: 900, aimDeltaY: 0, isMobile, cameraIntensity: intensity, reduceMotion: false, baseZoom: 1.2 });
    assert.equal(Math.round(Math.hypot(c.lookAheadX, c.lookAheadY)), expCap);
  }
  const bossCam = composeCinematicCamera({
    baseX: 100, baseY: 100, bossX: 200, bossY: 300, bossBlendWeight: 1, aimDeltaX: 400, aimDeltaY: 0,
    isMobile: false, cameraIntensity: 1, reduceMotion: false, baseZoom: 1.0, punchScaleOffset: 0.04, shakeX: 9, shakeY: -7, kickX: 4, kickY: 3,
  });
  assert.ok(Math.abs(bossCam.aimX - (100 * 0.72 + 200 * 0.28 + bossCam.lookAheadX)) < 1e-6);
  assert.ok(Math.abs(bossCam.aimY - (100 * 0.72 + 300 * 0.28 + bossCam.lookAheadY)) < 1e-6);
  assert.ok(bossCam.bossZoomFactor >= 0.9 && bossCam.zoom >= 0.9 && bossCam.renderX !== bossCam.aimX);
  const scr = worldToScreenWithCamera(260, 195, 1280, 720, bossCam);
  const rt = screenToWorldWithCamera(scr.x, scr.y, 1280, 720, bossCam);
  assert.ok(Math.abs(rt.x - 260) < 1e-6 && Math.abs(rt.y - 195) < 1e-6);
  assert.deepEqual([getWeatherParticleCap(false, false), getWeatherParticleCap(true, false), getWeatherParticleCap(false, true)], [72, 28, 0]);
  assert.deepEqual([getWeatherVaporConductorRadiusMultiplier('sunken_aqueduct'), getWeatherVaporConductorRadiusMultiplier('tide_pit'), getWeatherVaporConductorRadiusMultiplier('foundry_watch')], [1.15, 1.15, 1]);
  const w = new World(new EventBus<GameEvents>());
  w.runtime.activeIncursionProfile = 'tide_pit';
  assert.equal(trySpawnVaporConductorCloud(w, 200, w.room.height * 0.5)?.radius, Math.round(STEAM_CLOUD_RADIUS_PX * 1.15));
  onT3ChannelInterruptedSystemic(w, w.getLocalPlayer());
  assert.equal(ensureAtmosphereRuntime(w).corruptionClarityTimer, ATMOSPHERE_CONFIG.corruptionClaritySec);
  ensureAtmosphereRuntime(w).corruptionClarityTimer = 0;
  ensureCrucibleState(w).corruptedSectors.push({ sectorId: 'obsidian_bridge', rotatingMutatorId: 'thermal_pressure', heraldZoneId: null, heraldSpawned: false, heraldDefeated: false, purified: false, crystals: [] });
  purifyCorruptedSector(w, 'obsidian_bridge', null);
  assert.equal(ensureAtmosphereRuntime(w).corruptionClarityTimer, 3.5);
  const g = createFrameBudgetGuardState();
  for (let i = 0; i < DEGRADE_ORDER.length; i++) { stepFrameBudgetGuard(g, 24, 2.0); assert.ok(g.degradeTier === i + 1 && !isCosmeticFeatureEnabled(g.degradeTier, DEGRADE_ORDER[i])); }
  stepFrameBudgetGuard(g, 16, 4.9); assert.equal(g.degradeTier, 4);
  stepFrameBudgetGuard(g, 16, 0.1); assert.equal(g.degradeTier, 3);
});
