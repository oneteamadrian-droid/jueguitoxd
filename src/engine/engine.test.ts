import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { ObjectPool } from './ObjectPool';
import { SeededRng } from './SeededRng';
import { SpatialHashGrid } from './SpatialHashGrid';
import { InputManager } from './InputManager';
import { buildChallengeUrl, parseChallengeParams } from '../core/challenge';

test('GameLoop runs exact fixed-timestep updates and computes interpolation alpha', () => {
  const fixedSteps: number[] = [];
  const alphas: number[] = [];
  const fixedDt = 1 / 60;

  const loop = new GameLoop(
    {
      onFixedUpdate: (dt) => fixedSteps.push(dt),
      onRender: (alpha) => alphas.push(alpha),
    },
    { fixedDt, maxFrameDt: 0.05, maxSubSteps: 5 },
  );

  // 2.5 fixed ticks -> executes 2 fixed steps, leaves 0.5 alpha
  const res = loop.stepFrame(fixedDt * 2.5);
  assert.equal(res.stepsExecuted, 2);
  assert.equal(fixedSteps.length, 2);
  assert.ok(Math.abs(fixedSteps[0] - fixedDt) < 1e-9);
  assert.ok(Math.abs(res.alpha - 0.5) < 1e-6);
  assert.equal(loop.tickCount, 2);
});

test('GameLoop clamps huge frame deltas and caps substeps to prevent spiral of death', () => {
  let steps = 0;
  const loop = new GameLoop(
    {
      onFixedUpdate: () => {
        steps += 1;
      },
      onRender: () => {},
    },
    { fixedDt: 1 / 60, maxFrameDt: 0.05, maxSubSteps: 5 },
  );

  const res = loop.stepFrame(4.0); // Simulated tab background stall
  assert.equal(res.clampedDt, 0.05);
  assert.equal(res.stepsExecuted, 3); // floor(0.05 / (1/60)) = 3
  assert.equal(steps, 3);
});

test('GameLoop pauses simulation during hitstop while continuing visual updates', () => {
  let simTicks = 0;
  let visualTicks = 0;
  const loop = new GameLoop(
    {
      onFixedUpdate: () => {
        simTicks += 1;
      },
      onVisualUpdate: () => {
        visualTicks += 1;
      },
      onRender: () => {},
    },
    { fixedDt: 1 / 60, maxFrameDt: 0.05, maxSubSteps: 5 },
  );

  loop.triggerHitstop(0.05);
  loop.stepFrame(0.03);
  assert.equal(simTicks, 0);
  assert.equal(visualTicks, 1);

  // Finish hitstop
  loop.stepFrame(0.03);
  assert.equal(simTicks, 0);
  assert.equal(visualTicks, 2);

  // Next frame resumes fixed simulation
  loop.stepFrame(1 / 60);
  assert.equal(simTicks, 1);
  assert.equal(visualTicks, 3);
});

test('SeededRng produces identical sequences for the same seed', () => {
  const a = new SeededRng('NEURO-77');
  const b = new SeededRng('NEURO-77');
  for (let i = 0; i < 20; i++) {
    assert.equal(a.next(), b.next());
  }
});

test('EventBus enforces recursion depth guard to prevent infinite synergy cascades', () => {
  const bus = new EventBus<{ ping: number }>(3);
  let calls = 0;
  bus.on('ping', (n) => {
    calls += 1;
    bus.emit('ping', n + 1);
  });

  bus.emit('ping', 0);
  assert.equal(calls, 3);
});

test('ObjectPool reuses pre-allocated slots without growing capacity', () => {
  const pool = new ObjectPool(3, () => ({ active: false, value: 0 }));
  const a = pool.acquire();
  const b = pool.acquire();
  assert.ok(a && b);
  a.value = 10;
  b.value = 20;
  assert.equal(pool.activeCount(), 2);

  pool.release(a);
  assert.equal(pool.activeCount(), 1);

  const c = pool.acquire();
  assert.ok(c);
  assert.equal(pool.capacity, 3);
  assert.equal(pool.activeCount(), 2);
  assert.notEqual(c, b);
});

test('SpatialHashGrid returns nearby entities and excludes distant ones', () => {
  const grid = new SpatialHashGrid<{ id: number; x: number; y: number; radius: number }>(64);
  grid.insert({ id: 1, x: 100, y: 100, radius: 16 });
  grid.insert({ id: 2, x: 120, y: 110, radius: 16 });
  grid.insert({ id: 3, x: 900, y: 900, radius: 16 });

  const hits = grid.queryRadius(105, 105, 40);
  const ids = hits.map((h) => h.id).sort((x, y) => x - y);
  assert.deepEqual(ids, [1, 2]);
});

test('InputManager blends virtual mobile twin-stick inputs cleanly', () => {
  const input = new InputManager();
  input.setVirtualMove(2, 0);
  input.setVirtualAim(0, -1, true);
  input.setVirtualTrack(true);
  input.triggerVirtualDash();

  const snap = input.getSnapshot();
  assert.equal(snap.moveX, 1);
  assert.equal(snap.moveY, 0);
  assert.equal(snap.virtualAimActive, true);
  assert.ok(Math.abs(snap.virtualAimAngle - (-Math.PI / 2)) < 1e-6);
  assert.equal(snap.primaryHeld, true);
  assert.equal(snap.secondaryHeld, true);
  assert.equal(snap.dashBuffered, true);
  assert.equal(input.consumeDashBuffer(), true);
  assert.equal(input.consumeDashBuffer(), false);
});

test('Friend challenge URL builder and parser round-trip seed and score cleanly', () => {
  const url = buildChallengeUrl('https://neuro-drift.app/', 'friend7', 2450, 5);
  const parsed = parseChallengeParams(new URL(url).search);
  assert.deepEqual(parsed, {
    seed: 'FRIEND7',
    targetScore: 2450,
    targetRoom: 5,
  });
});
