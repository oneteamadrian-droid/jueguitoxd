import assert from 'node:assert/strict';
import test from 'node:test';
import { decide, loadsMakeSense, pairedSaving, summarize } from './spikeStats';

test('the summary uses the median and the 95th percentile, so one slow frame does not decide', () => {
  const samples = Array.from({ length: 100 }, (_, i) => ({ cpuMs: 2, totalMs: i === 99 ? 500 : i < 90 ? 5 : 9, draws: 7, uploadBytes: i === 0 ? 1024 * 1024 * 50 : 0 }));
  assert.deepEqual(summarize(samples), { cpu: 2, total: 5, p95: 9, draws: 7, uploadMb: 0.5 });
});

test('the decision needs a real saving that nearly every round repeats', () => {
  const canvas = Array.from({ length: 10 }, () => 12);
  const less = (ms: number): number[] => canvas.map((v) => v - ms);
  assert.equal(decide(pairedSaving(canvas, less(4)), true), 'migrar');
  assert.equal(decide(pairedSaving(canvas, less(2)), true), 'dudoso');
  assert.equal(decide(pairedSaving(canvas, less(1)), true), 'no_migrar');
  assert.equal(decide(pairedSaving(canvas, less(-3)), true), 'no_migrar');
  const erratic = canvas.map((v, i) => (i < 6 ? v - 5 : v + 5));
  assert.equal(decide(pairedSaving(canvas, erratic), true), 'no_fiable');
  assert.equal(decide(pairedSaving([], []), true), 'no_fiable');
});

test('the first run on the Radeon 780M is rejected: the light fight took longer than the loaded one', () => {
  const consistent = loadsMakeSense([15.1, 16.0, 15.7], [19.9, 14.3, 9.0]);
  assert.equal(consistent, false);
  assert.equal(decide(pairedSaving([14.3], [9.0]), consistent), 'no_fiable');
});
