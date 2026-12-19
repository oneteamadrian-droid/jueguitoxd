import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { EventBus } from '../../engine/EventBus';
import {
  BIOME_LIVING_WORLD_PROFILES,
  computeForegroundHazeAttenuation,
  createGpuLivingWorldLayer,
  LOW_HP_HAZE_MULTIPLIER,
  MAX_GPU_PARTICLES_HIGH,
  MAX_GPU_PARTICLES_LOW,
  resolveGpuParticleBudget,
} from '../hybrid/gpuLivingWorldLayer';
import {
  createCombatPhysicsDebrisState,
  MAX_DEBRIS_HIGH,
  MAX_SHELLS_HIGH,
  MAX_SMOKE_HIGH,
  spawnDebrisBurst,
  spawnShellCasing,
  spawnSmokePlumes,
  stepCombatPhysicsDebris,
} from '../layers/combatPhysicsDebrisLayer';
import {
  applyShockwaveImpulseToCables,
  buildLivingFloorRoomLayout,
  createLivingFloorSurfacesState,
  ensureLivingFloorStateForRoom,
  MAX_CABLE_SWAY_PX,
  stepLivingFloorDynamics,
} from '../layers/livingFloorSurfacesLayer';

const EMPTY_LIGHTS = { enabled: true, lowQuality: false, count: 0, maxLights: 24, lights: [] } as const;

test('gpuLivingWorldLayer enforces 160/48/0 caps, all 5 biome profiles, and <=2 HP god-ray attenuation', () => {
  assert.equal(resolveGpuParticleBudget('high'), MAX_GPU_PARTICLES_HIGH);
  assert.equal(resolveGpuParticleBudget('low'), MAX_GPU_PARTICLES_LOW);
  assert.equal(resolveGpuParticleBudget('off'), 0);
  assert.equal(new Set(ALL_BIOME_IDS.map((b) => BIOME_LIVING_WORLD_PROFILES[b].motionMode)).size, 5);
  assert.equal(computeForegroundHazeAttenuation(2), LOW_HP_HAZE_MULTIPLIER);
  assert.equal(computeForegroundHazeAttenuation(6), 1);

  const lw = createGpuLivingWorldLayer(1280, 720);
  lw.update({ biomeId: 'lava', camX: 200, camY: 140, timeSec: 1.5, quality: 'high', visible: true, localPlayerHp: 6 });
  const fullAlpha = lw.lastGodRayAlpha;
  assert.equal(lw.activeParticleCount, MAX_GPU_PARTICLES_HIGH);
  lw.update({ biomeId: 'lava', camX: 200, camY: 140, timeSec: 1.5, quality: 'high', visible: true, localPlayerHp: 2 });
  assert.ok(fullAlpha > 0 && Math.abs(lw.lastGodRayAlpha - fullAlpha * LOW_HP_HAZE_MULTIPLIER) < 1e-6);
  lw.update({ biomeId: 'ice', camX: 0, camY: 0, timeSec: 1, quality: 'low', visible: true, localPlayerHp: 6 });
  assert.equal(lw.activeParticleCount, MAX_GPU_PARTICLES_LOW);
  lw.update({ biomeId: 'void', camX: 0, camY: 0, timeSec: 1, quality: 'off', visible: true, localPlayerHp: 6 });
  assert.equal(lw.activeParticleCount, 0);
  lw.dispose();
});

test('livingFloorSurfacesLayer generates deterministic room features and bounded cable sway on shockwave', () => {
  const world = new World(new EventBus<GameEvents>(3), 'LIVING-FLOOR-SEED');
  if (world.room.obstacles.length === 0) world.room.obstacles.push({ x: 220, y: 200, w: 60, h: 60 });
  const a = buildLivingFloorRoomLayout(world.room);
  const b = buildLivingFloorRoomLayout(world.room);
  assert.deepEqual(a.pools, b.pools);
  assert.deepEqual(a.vents, b.vents);
  assert.equal(a.cables.length, b.cables.length);
  assert.ok(a.currents.length >= 2 && a.cables.length >= 1 && a.vents.length >= 1);

  const state = createLivingFloorSurfacesState();
  const layout = ensureLivingFloorStateForRoom(state, world.room);
  const c0 = layout.cables[0];
  applyShockwaveImpulseToCables(state, (c0.x1 + c0.x2) * 0.5, (c0.y1 + c0.y2) * 0.5, 180, 1.4);
  for (let i = 0; i < 40; i++) stepLivingFloorDynamics(state, world, 1 / 60);
  assert.ok(Number.isFinite(c0.swayAmp) && Math.abs(c0.swayAmp) <= MAX_CABLE_SWAY_PX && Math.abs(c0.swayVel) > 0.01);
});

test('combatPhysicsDebrisLayer enforces ring caps, settles 2.5D casings to z===0, and resets on room transition', () => {
  const world = new World(new EventBus<GameEvents>(3), 'DEBRIS-RING-SEED');
  const state = createCombatPhysicsDebrisState();
  stepCombatPhysicsDebris(state, world, EMPTY_LIGHTS, 1 / 60, false);

  for (let i = 0; i < 160; i++) spawnShellCasing(state, 400, 320, 0.4, '#f59e0b', false);
  spawnDebrisBurst(state, 420, 320, 110, '#334155', '#fb923c', false);
  spawnSmokePlumes(state, 420, 320, 70, '#fb923c', false);
  stepCombatPhysicsDebris(state, world, EMPTY_LIGHTS, 1 / 60, false);
  assert.equal(state.activeShells, MAX_SHELLS_HIGH);
  assert.equal(state.activeDebris, MAX_DEBRIS_HIGH);
  assert.equal(state.activeSmoke, MAX_SMOKE_HIGH);

  for (let i = 0; i < 140; i++) stepCombatPhysicsDebris(state, world, EMPTY_LIGHTS, 1 / 60, false);
  for (let i = 0; i < MAX_SHELLS_HIGH; i++) {
    const s = state.shells[i];
    assert.ok(s.settled && s.z === 0 && Number.isFinite(s.x + s.y + s.rot));
  }

  world.room.roomNumber += 1;
  stepCombatPhysicsDebris(state, world, EMPTY_LIGHTS, 1 / 60, false);
  assert.equal(state.activeShells, 0);
  assert.equal(state.activeDebris, 0);
  assert.equal(state.activeSmoke, 0);
});
