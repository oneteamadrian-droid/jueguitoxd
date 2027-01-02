import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ACT1_LAMP_AMBER_HEX, HEAL_HEX } from '../../data/visualPalette';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import { getActiveReloadState } from '../../systems/activeReload';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import { resolveBakeScale, resolvePairBakeScale } from '../atlas/bakedBody';
import { MAX_DEFERRED_LIGHTS_LOW, packDeferredLights } from '../hybrid/deferredLightingFilter';
import { COMPANION_LIGHT } from '../layers/combatDynamicLights';
import { COMPANION_AURA_CUT, COMPANION_AURA_RADIUS_PX, createDramaticLightmapState, drawDramaticLightingPass, HERO_AURA_RADIUS_PX } from '../layers/dramaticLightingLayer';
import { createHeroGaugeState, drawHeroGauge } from '../layers/heroGaugeLayer';

interface Painted { discs: Array<{ x: number; y: number; r: number; a: number }>; bars: Array<{ color: string; y: number }> }

/** A context that notes the square pictures (the discs of light) and the filled bars, in the coordinates they are asked in. */
function recorder(): { ctx: CanvasRenderingContext2D; painted: Painted } {
  const painted: Painted = { discs: [], bars: [] };
  const gradient = { addColorStop: () => undefined };
  const state: Record<string, unknown> = { globalAlpha: 1, fillStyle: '' };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, prop) => {
      if (prop in state) return state[String(prop)];
      if (prop === 'drawImage') {
        return (_img: unknown, x: number, y: number, w: number, h: number) => {
          if (h > 0 && w === h) painted.discs.push({ x: x + w / 2, y: y + h / 2, r: w / 2, a: Number(state.globalAlpha) });
        };
      }
      if (prop === 'fillRect') return (_x: number, y: number) => { painted.bars.push({ color: String(state.fillStyle), y }); };
      return () => gradient;
    },
    set: (_t, prop, value) => { state[String(prop)] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, painted };
}

function room(mode: 'solo' | 'local'): World {
  const world = new World(new EventBus<GameEvents>(), 'LUZ');
  if (mode === 'local') {
    world.multiplayerMode = 'local';
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `J${slot + 1}`, appearance: world.appearance }));
  }
  world.resetRun('LUZ', false);
  world.enemies = [];
  world.runtime.worldRegion = null;
  world.players.forEach((p, i) => { p.x = p.prevX = 400 + i * 260; p.y = p.prevY = 360; });
  return world;
}

const POINTER = { inside: false, worldX: 0, worldY: 0 } as unknown as PointerState;
const NO_LIGHTS = { enabled: true, lowQuality: false, count: 0, maxLights: 24, lights: [] };

function carve(world: World, deferredLightingActive: boolean): Painted {
  const { ctx, painted } = recorder();
  const lightmap = createDramaticLightmapState();
  const holder = globalThis as { document?: unknown };
  const original = holder.document;
  holder.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  try {
    drawDramaticLightingPass(recorder().ctx, lightmap, {
      world, camera: new Camera(), pointer: POINTER, viewportWidth: 1280, viewportHeight: 720, dpr: 1, alpha: 1, pulseClock: 0,
      lowQuality: false, lightsSnapshot: NO_LIGHTS, deferredLightingActive,
    });
  } finally {
    if (original === undefined) delete holder.document;
    else holder.document = original;
  }
  return painted;
}

test('in a dark room the second player has an aura of their own, with and without the GPU', () => {
  const world = room('local');
  const [p1, p2] = world.players;
  const ratio = COMPANION_AURA_RADIUS_PX / HERO_AURA_RADIUS_PX;
  assert.ok(ratio >= 0.75 && ratio <= 0.8);
  for (const gpu of [false, true]) {
    // Something that throws a shadow over both of them.
    world.room.obstacles = [{ ...world.room.obstacles[0], x: 500, y: 330, w: 60, h: 60 }];
    const at = (p: { x: number; y: number }) => carve(world, gpu).discs.filter((d) => d.x === p.x && d.y === p.y);
    const [mine] = at(p1);
    const [theirs] = at(p2);
    assert.ok(mine && theirs, `both are seen (gpu: ${gpu})`);
    assert.ok(theirs.r < mine.r && theirs.r > mine.r * 0.7);
    assert.equal(theirs.a, COMPANION_AURA_CUT);
    p2.hp = 0;
    p2.downed = true;
    assert.equal(at(p2).length, 1, 'also on the ground, where they wait for a hand');
    p2.downed = false;
    assert.equal(at(p2).length, 0);
    p2.hp = p2.maxHp;
  }
  const alone = room('solo');
  alone.room.obstacles = world.room.obstacles;
  assert.equal(carve(alone, false).discs.length, 1, 'alone there is one aura, as before');
});

test('the lights of the GPU keep one for the second player, whatever else burns, and none when alone', () => {
  const posRad = new Float32Array(64);
  const colorZ = new Float32Array(64);
  const camera = new Camera();
  camera.x = 530;
  camera.y = 360;
  const pack = (world: World, lights = NO_LIGHTS.lights as never[]): number => packDeferredLights(
    { world, lightsSnapshot: { ...NO_LIGHTS, count: lights.length, lights }, camera, viewportWidth: 1280, viewportHeight: 720, quality: 'low', timeSec: 0, cameraProjection: { aimX: 530, aimY: 360, zoom: 1, shakeX: 0, shakeY: 0 } as never },
    posRad, colorZ,
  );
  const world = room('local');
  world.room.lightKind = 'oscura';
  const fires = Array.from({ length: 24 }, () => ({ x: 530, y: 360, radius: 180, color: '#f97316', alpha: 0.24, priority: 90, category: 'explosion' })) as never[];
  assert.equal(pack(world, fires), MAX_DEFERRED_LIGHTS_LOW, 'no light more than there were');
  assert.ok(Math.abs(posRad[0] - (640 + 130) / 1280) < 1e-6, 'the first one is theirs');
  const dark = posRad[3];
  // The hero's own aura in the shader: 0.24 of the height, 0.92 strong.
  assert.ok(posRad[2] > 0.2 && posRad[2] < 0.28 && dark > 0.8 && dark <= 1);
  const [r, g, b] = colorZ;
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 0.1, 'neutral, not neon');
  assert.ok(COMPANION_LIGHT.intensity.bright_atrium < COMPANION_LIGHT.intensity.dramatic);
  assert.equal(pack(room('solo')), 0);
});

test('reload and medkit are drawn on the second player too, only while they last and only on one machine', () => {
  const barsOf = (world: World): Painted['bars'] => {
    const { ctx, painted } = recorder();
    drawHeroGauge(ctx, world, createHeroGaugeState(), 1, false);
    return painted.bars;
  };
  const busy = (world: World, slot: number): void => {
    const p = world.getPlayerBySlot(slot)!;
    Object.assign(getActiveReloadState(world, slot, p.activeWeapon), { active: true, progress: 0.3, jammed: false, riftSynced: false });
    Object.assign(getPlayerMedkitState(world, p), { channeling: true, channelElapsedSec: 1 });
  };
  const world = room('local');
  assert.deepEqual(barsOf(world), [], 'nothing stays on screen');
  busy(world, 1);
  const theirs = barsOf(world);
  assert.ok(theirs.some((b) => b.color === ACT1_LAMP_AMBER_HEX && b.y < 0) && theirs.some((b) => b.color === HEAL_HEX && b.y > 0));
  world.getLocalPlayer().hp = 0;
  assert.deepEqual(barsOf(world), theirs, 'also while player 1 is on the ground');
  world.getPlayerBySlot(1)!.hp = 0;
  assert.deepEqual(barsOf(world), []);

  const alone = room('solo');
  busy(alone, 0);
  assert.deepEqual(barsOf(alone), theirs, 'the same two bars as always');
  const online = room('local');
  busy(online, 1);
  online.netRole = 'host';
  online.multiplayerMode = 'lan';
  assert.deepEqual(barsOf(online), []);
});

test('the camera of two does not bake every body again each time it opens', () => {
  let scale = resolveBakeScale(1.32);
  let changes = 0;
  for (let i = 0; i < 400; i++) {
    const next = resolvePairBakeScale(1.05 + Math.sin(i * 0.1) * 0.27, scale);
    if (next !== scale) changes += 1;
    scale = next;
  }
  assert.equal(changes, 0);
  assert.equal(resolvePairBakeScale(2.4, 2), 3, 'it still gets sharper at once');
  assert.equal(resolvePairBakeScale(0.5, 2), 1, 'and smaller when the window is');
});
