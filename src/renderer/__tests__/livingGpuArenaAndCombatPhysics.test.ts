import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { createLampPanel } from '../../data/roomLight';
import { createLurkState } from '../../data/stalkRoom';
import { ALL_BIOME_IDS } from '../../data/visualPalette';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { createAtmosphereRuntimeState } from '../../systems/atmosphereAndCamera';
import { drawBiomeVolumetricLightShafts } from '../depth/biomeAmbientAtmosphere';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { renderEmissiveBufferFrame } from '../hybrid/emissiveBufferPass';
import { HYBRID_EMPTY_ENEMY } from '../hybrid/hybridFallbackHelper';
import {
  BIOME_LIVING_WORLD_PROFILES,
  computeForegroundHazeAttenuation,
  createGpuLivingWorldLayer,
  LOW_HP_HAZE_MULTIPLIER,
  MAX_GPU_PARTICLES_HIGH,
  MAX_GPU_PARTICLES_LOW,
  resolveGpuParticleBudget,
} from '../hybrid/gpuLivingWorldLayer';
import { drawGroundedContactShadows } from '../layers/atmosphereDepthLayer';
import { drawDirectionalCastShadows } from '../layers/dramaticLightingLayer';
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
  // Lamps out suppresses GPU god-rays completely while keeping airborne particles active
  lw.update({ biomeId: 'lava', camX: 200, camY: 140, timeSec: 1.5, quality: 'high', visible: true, localPlayerHp: 6, lampsOut: true });
  assert.equal(lw.activeGodRayCount, 0);
  assert.equal(lw.lastGodRayAlpha, 0);
  assert.ok(!lw.rays.visible, 'god-ray container hidden when lamps are out');
  assert.equal(lw.activeParticleCount, MAX_GPU_PARTICLES_HIGH);
  lw.update({ biomeId: 'lava', camX: 200, camY: 140, timeSec: 1.5, quality: 'high', visible: true, localPlayerHp: 6, lampsOut: false });
  assert.ok(lw.activeGodRayCount > 0 && lw.lastGodRayAlpha > 0 && lw.rays.visible);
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

test('drawBiomeVolumetricLightShafts skips whenever areRoomLampsOut is true and renders when lit', () => {
  const world = new World(new EventBus<GameEvents>(), 'SHAFTS-DARK-TEST');
  const countShaftFills = (): number => {
    let fills = 0;
    const gradient = { addColorStop: () => undefined };
    const ctx = new Proxy(
      {
        globalAlpha: 1,
        fillStyle: '',
        fill: () => { fills += 1; },
        createLinearGradient: () => gradient,
      } as Record<string, unknown>,
      {
        get: (t, p) => (p in t ? t[String(p)] : () => undefined),
        set: (t, p, v) => { t[String(p)] = v; return true; },
      },
    ) as unknown as CanvasRenderingContext2D;
    drawBiomeVolumetricLightShafts(ctx, world, 1.25);
    return fills;
  };

  world.room.lightKind = 'clara';
  delete world.room.lampPanel;
  assert.ok(countShaftFills() > 0, 'lit room draws volumetric light shafts');

  world.room.lightKind = 'oscura';
  assert.equal(countShaftFills(), 0, 'oscura room suppresses light shafts');

  const panel = createLampPanel(400, 200);
  world.room.lightKind = 'cambia';
  world.room.lampPanel = panel;
  panel.state = 'off';
  assert.equal(countShaftFills(), 0, 'off lamp panel suppresses light shafts');

  panel.state = 'failing';
  panel.clock = 0.1;
  assert.equal(countShaftFills(), 0, 'dark blink window suppresses light shafts');

  panel.clock = 0.5;
  assert.ok(countShaftFills() > 0, 'lit interval between blinks draws light shafts');
});

test('stalker fade-out scales contact shadows, cast shadows, anchored shadows, and live emissive eyes by lurk.shown', () => {
  const world = new World(new EventBus<GameEvents>(), 'STALK-FADE-TEST');
  world.enemies = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.lightKind = 'oscura';
  world.player.hp = 0; // isolate enemy draws
  const stalker = createEnemy(world.allocId(), 'phase_stalker', { x: 460, y: 340 }, 1, new SeededRng('stalk-fade'), { noHpBloat: true });
  stalker.lurk = createLurkState(stalker.hp, 1);
  stalker.lurk.shown = 0.25;
  stalker.attackState = 'windup';
  world.enemies.push(stalker);

  const captureFillOps = (fn: (ctx: CanvasRenderingContext2D) => void): Array<{ fillStyle: string; globalAlpha: number }> => {
    const ops: Array<{ fillStyle: string; globalAlpha: number }> = [];
    const state = { fillStyle: '', globalAlpha: 1 };
    const stack: Array<{ fillStyle: string; globalAlpha: number }> = [];
    const ctx = new Proxy(
      {
        save: () => { stack.push({ ...state }); },
        restore: () => { const prev = stack.pop(); if (prev) Object.assign(state, prev); },
        fill: () => { ops.push({ fillStyle: state.fillStyle, globalAlpha: state.globalAlpha }); },
      } as Record<string, unknown>,
      {
        get: (t, p) => (p === 'fillStyle' ? state.fillStyle : p === 'globalAlpha' ? state.globalAlpha : p in t ? t[String(p)] : () => undefined),
        set: (_t, p, v) => {
          if (p === 'fillStyle') state.fillStyle = String(v);
          else if (p === 'globalAlpha') state.globalAlpha = Number(v);
          return true;
        },
      },
    ) as unknown as CanvasRenderingContext2D;
    fn(ctx);
    return ops;
  };

  const atmo = createAtmosphereRuntimeState();
  const contactOps = captureFillOps((ctx) => drawGroundedContactShadows(ctx, world, EMPTY_LIGHTS, atmo, 1));
  assert.equal(contactOps.length, 1);
  assert.equal(contactOps[0].fillStyle, 'rgba(3, 5, 10, 0.105)', 'grounded contact shadow scales 0.42 * 0.25');

  const castOps = captureFillOps((ctx) => drawDirectionalCastShadows(ctx, world, EMPTY_LIGHTS, atmo, 1, false));
  assert.equal(castOps.length, 1);
  assert.equal(castOps[0].fillStyle, 'rgba(2, 4, 9, 0.055)', 'directional cast shadow scales 0.22 * 0.25');

  const anchoredOps = captureFillOps((ctx) => {
    ctx.globalAlpha = 0.25;
    drawAnchoredShadow(ctx, 0, 12, 20, 8, 0, 0.72);
  });
  assert.equal(anchoredOps.length, 1);
  assert.ok(Math.abs(anchoredOps[0].globalAlpha - 0.18) < 1e-6, `anchored shadow fades smoothly below 0.2 (got ${anchoredOps[0].globalAlpha})`);

  const camera = new Camera();
  camera.snapTo(460, 340);
  const emissiveOps = captureFillOps((ctx) => {
    renderEmissiveBufferFrame(
      { ctx, width: 448, height: 252 },
      {
        world,
        camera,
        cameraView: null,
        viewportWidth: 1280,
        viewportHeight: 720,
        enemyVisualState: HYBRID_EMPTY_ENEMY,
        alpha: 1,
        timeSec: 1,
        isHub: false,
        quality: 'high',
      },
    );
  });
  const eyeOp = emissiveOps.find((op) => op.fillStyle === '#ff6b6b');
  assert.ok(eyeOp !== undefined, 'stalker windup live eye drawn in emissive pass');
  assert.ok(Math.abs(eyeOp!.globalAlpha - 0.95 * 0.25) < 1e-6, `stalker live eye alpha scales by lurk.shown (got ${eyeOp!.globalAlpha})`);
});
