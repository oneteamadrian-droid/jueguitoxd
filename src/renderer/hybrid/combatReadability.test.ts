import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents, SlashEffect } from '../../core/types';
import { World } from '../../core/World';
import { BLOOM_LIMITS, DAMAGE_FRINGE, ENEMY_VISIBILITY, FLOOR_DECOR_ALPHA, GLOW_GUARD, HERO_LIGHT_LIMITS } from '../../data/combatReadability';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import type { ActorSheet, BodyPlacement } from '../atlas/actorAtlas';
import { clearActorQueue, cutEnemiesOutOfDarkness, queueBakedActor, queueCover, queueLiveActor } from '../atlas/actorFrameQueue';
import { buildSilhouette } from '../atlas/bakeChannels';
import type { ActorSide } from '../atlas/bakedBody';
import { bakeFloorDecor } from '../depth/floorDecor';
import { COMBAT_MASK_SCALE, createCombatMaskState, ensureCombatMaskSurface, renderCombatMaskFrame } from './combatMaskPass';
import { DamageFringe, fringeWeightAt } from './damageFringe';
import { DEFERRED_LIGHTING_FRAG } from './deferredLightingShader';
import { GLOW_GUARD_FRAG } from './glowGuardFilter';
import { glslFloat } from './hybridGlProgram';

test('the colour split lasts 0.18 s at most, moves 4 px at most and leaves the centre clean', () => {
  assert.ok(DAMAGE_FRINGE.durationSec <= 0.18);
  assert.ok(DAMAGE_FRINGE.maxOffsetPx <= 4);
  let clean = 0;
  const steps = 200;
  for (let y = 0; y < steps; y++) for (let x = 0; x < steps; x++) if (fringeWeightAt((x + 0.5) / steps, (y + 0.5) / steps) === 0) clean += 1;
  assert.ok(clean / steps ** 2 >= 0.65, `${clean / steps ** 2} of the screen is clean`);
  assert.equal(fringeWeightAt(0.5, 0.5), 0);
  assert.equal(fringeWeightAt(0, 0.5), 1);
});

test('a hit starts one pulse, a flash that fades does not extend it, and a new hit starts again', () => {
  const fringe = new DamageFringe();
  const dt = 1 / 60;
  assert.equal(fringe.step(0, dt), 0);
  assert.equal(fringe.step(1, dt), 1);
  let elapsed = 0;
  // The flash of the hero outlives the split on purpose.
  for (let flash = 0.98; fringe.strength > 0; flash -= 0.02) {
    fringe.step(flash, dt);
    elapsed += dt;
    assert.ok(elapsed <= DAMAGE_FRINGE.durationSec + dt, 'too long');
  }
  assert.equal(fringe.step(0.4, dt), 0);
  assert.equal(fringe.step(1, dt), 1);
  fringe.clear();
  assert.equal(fringe.strength, 0);
  assert.equal(fringe.step(Number.NaN, Number.NaN), 0);
});

test('the lighting shader is built from the limits of the hero and the enemies', () => {
  const defines: Record<string, number> = {
    HERO_DIFFUSE_MAX: HERO_LIGHT_LIMITS.diffuseMax,
    HERO_SPECULAR_MAX: HERO_LIGHT_LIMITS.specularMax,
    HERO_RIM_MAX: HERO_LIGHT_LIMITS.rimMax,
    HERO_PEAK_MAX: HERO_LIGHT_LIMITS.peakMax,
    ENEMY_LIGHT_MIN: ENEMY_VISIBILITY.lightMin,
    ENEMY_CONTOUR_MIN: ENEMY_VISIBILITY.contourMin,
    THREAT_LIGHT_MIN: GLOW_GUARD.threatLightMin,
  };
  for (const [name, value] of Object.entries(defines)) {
    assert.ok(DEFERRED_LIGHTING_FRAG.includes(`#define ${name} ${glslFloat(value)}`), name);
    assert.ok(DEFERRED_LIGHTING_FRAG.split(name).length > 2, `${name} is used`);
  }
  assert.ok(HERO_LIGHT_LIMITS.peakMax < 1, 'never flat white');
  assert.ok(ENEMY_VISIBILITY.lightMin >= 0.5 && ENEMY_VISIBILITY.contourMin > 0, 'never lost in the dark');
});

test('glow leaves the threats free and stays under full strength', () => {
  assert.equal(GLOW_GUARD.threat, 1);
  assert.ok(GLOW_GUARD.actor >= 0.8);
  assert.ok(GLOW_GUARD_FRAG.includes(`combat.r * ${glslFloat(GLOW_GUARD.threat)}`));
  for (const limit of Object.values(BLOOM_LIMITS)) assert.ok(limit < 1);
});

interface Call { readonly name: string; readonly args: readonly unknown[]; readonly alpha: number; readonly fill: unknown; readonly op: unknown }

function recorder(): { calls: Call[]; ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000' };
  const stack: Record<string, unknown>[] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (typeof prop === 'string' && prop in state) return state[prop];
      return (...args: unknown[]) => {
        if (prop === 'save') stack.push({ ...state });
        if (prop === 'restore') Object.assign(state, stack.pop());
        calls.push({ name: String(prop), args, alpha: Number(state.globalAlpha), fill: state.fillStyle, op: state.globalCompositeOperation });
        return prop === 'measureText' ? { width: 0 } : { addColorStop: () => undefined };
      };
    },
    set: (_t, prop, value) => {
      state[String(prop)] = value;
      return true;
    },
  });
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { calls, ctx, canvas };
}

function sheet(side: ActorSide | null): ActorSheet {
  return { canvas: { side } as unknown as HTMLCanvasElement, width: 40, height: 60, left: -10, top: -25, worldWidth: 20, worldHeight: 30, glows: false, side };
}

const at = (x: number, y: number): BodyPlacement => ({ x, y, scaleX: 1, scaleY: 1, clock: 0, facing: 0 });
const VOLUME = { halfWidth: 20, top: -20, bottom: 20 };

test('the mask repeats the scene in order: cover hides whoever is behind, and threats go on top of all', () => {
  const surfaces = [recorder(), recorder()];
  let made = 0;
  const state = createCombatMaskState();
  assert.equal(ensureCombatMaskSurface(state, 1920, 1080, () => surfaces[made++].canvas), true);
  assert.equal(ensureCombatMaskSurface(state, 1920, 1080), false);
  assert.equal(state.mask?.canvas.width, 1920 * COMBAT_MASK_SCALE);

  const world = new World(new EventBus<GameEvents>(), 'MASK');
  world.enemies.length = 0;
  world.slashes.length = 0;
  world.slashes.push({ x: 5, y: 5, radius: 30, angle: 0, arc: 1, life: 1, maxLife: 1, hostile: true } as SlashEffect);
  clearActorQueue();
  queueBakedActor({}, sheet('enemy'), at(100, 100), 0, 0.5);
  queueCover({ x: 90, y: 110, w: 40, h: 20 } as Parameters<typeof queueCover>[0], 30);
  queueBakedActor({}, sheet('friendly'), at(100, 160), 0, 1);
  queueBakedActor({}, sheet(null), at(300, 160), 0, 1);
  let painted = 0;
  queueLiveActor(at(200, 100), VOLUME, () => void (painted += 1));
  const enemyVisualState = { telegraphs: [], activeTelegraphs: [] } as unknown as EnemyEncounterVisualSnapshot;
  renderCombatMaskFrame(state, {
    world, enemyVisualState, alpha: 1, timeSec: 0, isHub: false,
    viewportWidth: 1920, viewportHeight: 1080, camera: new Camera(), cameraView: null,
  });

  const mask = surfaces[0].calls.filter((c) => c.name === 'drawImage' || c.name === 'fillRect');
  assert.deepEqual(mask.map((c) => c.name), ['drawImage', 'fillRect', 'drawImage', 'drawImage', 'drawImage', 'fillRect']);
  assert.equal(mask[0].alpha, 0.5, 'a faded body counts less');
  assert.deepEqual(mask[1].args, [90, 80, 40, 50], 'cover from the floor to its top');
  assert.equal(painted, 1);
  assert.equal(mask[4].op, 'lighter', 'threats add to whoever is under them');
  assert.equal(mask[5].op, 'destination-over', 'opaque, so the upload keeps the values');
  assert.ok(surfaces[1].calls.some((c) => c.name === 'fillRect' && c.fill === 'rgb(255, 0, 0)' && c.op === 'source-in'));
});

test('enemies are cut out of the darkness, bosses and live bodies too, and the squad is not', () => {
  clearActorQueue();
  queueBakedActor({}, sheet('enemy'), at(100, 100), 0, 1);
  queueBakedActor({}, sheet('friendly'), at(100, 160), 0, 1);
  queueLiveActor(at(200, 100), VOLUME, () => undefined);
  queueCover({ x: 190, y: 110, w: 40, h: 20 } as Parameters<typeof queueCover>[0], 30);
  const { calls, ctx } = recorder();
  cutEnemiesOutOfDarkness(ctx, {} as HTMLCanvasElement, ENEMY_VISIBILITY.darknessCut);
  const cuts = calls.filter((c) => c.name === 'drawImage');
  assert.equal(cuts.length, 2);
  for (const cut of cuts) assert.equal(cut.alpha, ENEMY_VISIBILITY.darknessCut);
  assert.equal(calls.filter((c) => c.name === 'clip').length, 1, 'only the pillar in front of the second one');
});

test('silhouettes keep one channel per side and let part of the eyes glow', () => {
  const normal = new Uint8ClampedArray([128, 128, 255, 255, 128, 128, 255, 255, 0, 0, 0, 0]);
  const emission = new Uint8ClampedArray([0, 0, 0, 0, 239, 68, 68, 255, 0, 0, 0, 0]);
  const enemy = buildSilhouette({ normal, emission }, 'enemy');
  const friend = buildSilhouette({ normal, emission }, 'friendly');
  assert.deepEqual([...enemy.subarray(0, 4)], [0, 255, 0, 255]);
  assert.deepEqual([...friend.subarray(0, 4)], [0, 0, 255, 255]);
  assert.ok(enemy[7] > 100 && enemy[7] < 150);
  assert.equal(enemy[11], 0);
});

test('floor decoration is copied once under its own voice', () => {
  const layer = recorder();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => layer.canvas } });
  try {
    const floor = recorder();
    bakeFloorDecor(floor.ctx, 100, 50, (target) => target.fillRect(1, 2, 3, 4));
    const copies = floor.calls.filter((c) => c.name === 'drawImage');
    assert.equal(copies.length, 1);
    assert.equal(copies[0].alpha, FLOOR_DECOR_ALPHA);
    assert.equal(floor.calls.some((c) => c.name === 'fillRect'), false);
    assert.equal(layer.calls.some((c) => c.name === 'fillRect'), true);
  } finally {
    if (before) Object.defineProperty(globalThis, 'document', before);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  assert.ok(FLOOR_DECOR_ALPHA < 0.7);
});
