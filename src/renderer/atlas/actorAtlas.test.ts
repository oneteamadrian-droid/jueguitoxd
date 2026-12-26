import assert from 'node:assert/strict';
import test from 'node:test';
import { facingAngle, resolveBakeScale, selectFacing, selectFrame } from './bakedBody';
import { buildBodyChannels, findPaintedBox } from './bakeChannels';
import { SheetCache } from './sheetCache';

test('the cache stays under its cap and drops what was used longest ago', () => {
  const released: string[] = [];
  const cache = new SheetCache<string>(100, (v) => released.push(v));
  cache.set('a', 'A', 40);
  cache.set('b', 'B', 40);
  assert.equal(cache.get('a'), 'A');
  cache.set('c', 'C', 40);
  assert.deepEqual(released, ['B']);
  assert.equal(cache.bytes, 80);
  cache.set('a', 'A2', 10);
  assert.equal(cache.bytes, 50);
  cache.clear();
  assert.equal(cache.bytes + cache.size, 0);
});

test('frames loop with the clock and facings snap to the nearest picture', () => {
  assert.deepEqual([0, 0.24, 0.26, 0.99, 1, -0.01].map((t) => selectFrame(t, 1, 4)), [0, 0, 1, 3, 0, 3]);
  assert.equal(selectFrame(Number.NaN, 1, 4), 0);
  assert.equal(selectFrame(5, 1, 1), 0);
  for (const angle of [-3.1, -0.2, 0, 1.4, 6.2, 40]) {
    const index = selectFacing(angle, 16);
    assert.ok(index >= 0 && index < 16);
    const off = angle - facingAngle(index, 16);
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= Math.PI / 16 + 1e-9);
  }
});

test('the bake resolution is rounded up, capped at 3 and steady under small zoom pulses', () => {
  assert.deepEqual([0.83, 1.32, 2.1, 2.64, 9].map(resolveBakeScale), [1, 2, 2, 3, 3]);
});

test('normals lean outwards from the body, glow colours reach emission and ink stays out of the flash', () => {
  const size = 32;
  const rgba = new Uint8ClampedArray(size * size * 4);
  const fill = (x0: number, y0: number, x1: number, y1: number, rgb: readonly number[]): void => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set([...rgb, 255], (y * size + x) * 4);
  };
  fill(4, 4, 28, 28, [120, 120, 140]);
  fill(4, 4, 28, 6, [6, 6, 9]);
  fill(14, 14, 18, 18, [239, 68, 68]);
  const box = findPaintedBox(rgba, size, size);
  assert.deepEqual(box, { x: 2, y: 2, width: 28, height: 28 });
  assert.ok(box);
  const c = buildBodyChannels(rgba, size, box, 2, ['#ef4444']);
  const px = (data: Uint8ClampedArray, x: number, y: number): number[] => [...data.subarray((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)];
  const mid = c.height >> 1;
  assert.ok(px(c.normal, 1, mid)[0] < 110, 'left edge looks left');
  assert.ok(px(c.normal, c.width - 2, mid)[0] > 145, 'right edge looks right');
  assert.equal(px(c.normal, 0, 0)[3], 0);
  assert.deepEqual(px(c.emission, mid, mid), [239, 68, 68, 255]);
  assert.equal(px(c.emission, 3, mid)[3], 0);
  assert.equal(px(c.flash, mid, 1)[3], 0, 'ink line');
  assert.equal(px(c.flash, 4, mid)[3], 255);
});

test('nothing painted means nothing to keep', () => {
  assert.equal(findPaintedBox(new Uint8ClampedArray(16), 2, 2), null);
});
