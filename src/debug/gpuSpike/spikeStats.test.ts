import assert from 'node:assert/strict';
import test from 'node:test';
import { decide, summarize } from './spikeStats';

test('the summary uses the median and the 95th percentile, so one slow frame does not decide', () => {
  const samples = Array.from({ length: 100 }, (_, i) => ({ cpuMs: 2, totalMs: i === 99 ? 500 : i < 90 ? 5 : 9, draws: 7, uploadBytes: i === 0 ? 1024 * 1024 * 50 : 0 }));
  assert.deepEqual(summarize(samples), { cpu: 2, total: 5, p95: 9, draws: 7, uploadMb: 0.5 });
});

test('the decision needs a real saving and no worse spikes', () => {
  const canvas = { total: 12, p95: 15 };
  assert.equal(decide(canvas, { total: 8, p95: 10 }), 'migrar');
  assert.equal(decide(canvas, { total: 8, p95: 16 }), 'dudoso');
  assert.equal(decide(canvas, { total: 10, p95: 12 }), 'dudoso');
  assert.equal(decide(canvas, { total: 11, p95: 12 }), 'no_migrar');
  assert.equal(decide(canvas, { total: Number.NaN, p95: Number.NaN }), 'no_migrar');
});
