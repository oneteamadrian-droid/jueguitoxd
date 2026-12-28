import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpikeScene, MEASURE_ROOM, SCENE_LOADS } from './spikeScene';
import { decide, FRAME_BUDGET_MS, loadsMakeSense, pairedSaving, summarize } from './spikeStats';

test('the summary uses the median and the 95th percentile, so one slow frame does not decide', () => {
  const samples = Array.from({ length: 100 }, (_, i) => ({
    cpuMs: 2,
    totalMs: i === 99 ? 500 : i < 90 ? 5 : 9,
    draws: 7,
    uploadBytes: i === 0 ? 1024 * 1024 * 50 : 0,
  }));
  assert.deepEqual(summarize(samples), { cpu: 2, total: 5, p95: 9, draws: 7, uploadMb: 0.5 });
});

test('the decision checks both real saving over hybrid and the 16.6 ms p95 budget in loaded combat', () => {
  const hybrid = Array.from({ length: 12 }, () => 21.7);
  const less = (ms: number): number[] => hybrid.map((v) => v - ms);

  // Meets budget (<= 16.6 ms p95) and clearly beats hybrid
  assert.equal(decide(pairedSaving(hybrid, less(7)), FRAME_BUDGET_MS, true), 'cumple');
  assert.equal(decide(pairedSaving(hybrid, less(7)), 14.2, true), 'cumple');

  // Beats hybrid, but still over 16.6 ms p95 -> needs trimming
  assert.equal(decide(pairedSaving(hybrid, less(4)), 18.1, true), 'ajustar');

  // Fits under 16.6 ms p95, but tiny gain over hybrid
  assert.equal(decide(pairedSaving(hybrid, less(0.8)), 12.0, true), 'dudoso');

  // Slower, equal, or negligible gain while still over budget
  assert.equal(decide(pairedSaving(hybrid, less(0)), 15.0, true), 'no_migrar');
  assert.equal(decide(pairedSaving(hybrid, less(-2)), 23.0, true), 'no_migrar');
  assert.equal(decide(pairedSaving(hybrid, less(1)), 20.5, true), 'no_migrar');

  // Erratic rounds or empty data -> unreliable
  const erratic = hybrid.map((v, i) => (i < 7 ? v - 5 : v + 5));
  assert.equal(decide(pairedSaving(hybrid, erratic), 14.0, true), 'no_fiable');
  assert.equal(decide(pairedSaving([], []), 14.0, true), 'no_fiable');
  assert.equal(decide(pairedSaving(hybrid, less(7)), Number.NaN, true), 'no_fiable');
});

test('the first run on the Radeon 780M is rejected: the light fight took longer than the loaded one', () => {
  const consistent = loadsMakeSense([15.1, 16.0], [19.9, 14.3]);
  assert.equal(consistent, false);
  assert.equal(decide(pairedSaving([19.9], [14.3]), 15.0, consistent), 'no_fiable');
  assert.equal(loadsMakeSense([10.0, 7.5], [15.0, 11.0]), true);
  assert.equal(loadsMakeSense([], []), false);
});

test('both normal (10 enemies) and loaded (35 enemies) rooms use the same seed deterministically', () => {
  assert.deepEqual(SCENE_LOADS.map((load) => load.enemies), [10, 35]);
  for (const load of SCENE_LOADS) {
    const a = createSpikeScene(load, 1280, 720);
    const b = createSpikeScene(load, 1280, 720);
    assert.equal(a.world.seed, MEASURE_ROOM.seed);
    assert.equal(a.world.enemies.length, load.enemies);
    assert.equal(b.world.enemies.length, load.enemies);
    a.pose(40);
    b.pose(40);
    assert.deepEqual(
      a.world.enemies.map((e) => [e.archetype, e.x, e.y, e.hp]),
      b.world.enemies.map((e) => [e.archetype, e.x, e.y, e.hp]),
    );
  }
});
