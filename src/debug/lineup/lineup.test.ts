import assert from 'node:assert/strict';
import test from 'node:test';
import { ACT1_CAST, createLineupStage } from './act1Cast';
import { luminance, luminanceToL, measureBody, toGreyscale } from './lineupMetrics';
import { LINEUP_POSES, parseLineupRequest } from './lineupRequest';

test('the lineup only opens with ?lineup=act1 and sanitizes its options', () => {
  for (const search of ['', '?autostart=1', '?lineup=', '?lineup=act2', '?debug=1&pose=hit']) {
    assert.equal(parseLineupRequest(search), null, search);
  }
  assert.deepEqual(parseLineupRequest('?lineup=act1'), { pose: 'idle', zoom: null, clockSec: 0.6, animate: false });
  assert.deepEqual(parseLineupRequest('?lineup=act1&pose=fall&zoom=99&t=2&play=1'), {
    pose: 'fall', zoom: 6, clockSec: 2, animate: true,
  });
  assert.equal(parseLineupRequest('?lineup=act1&pose=dance&t=-1&zoom=x')?.pose, 'idle');
});

test('every Act 1 member goes through the real draw code in every pose', () => {
  const stage = createLineupStage();
  let ops = 0;
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 40 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient;
      return () => {
        if (prop === 'fill' || prop === 'fillRect' || prop === 'stroke') ops++;
      };
    },
    set: () => true,
  });
  assert.equal(new Set(ACT1_CAST.map((m) => m.id)).size, ACT1_CAST.length);
  for (const member of ACT1_CAST) {
    for (const pose of LINEUP_POSES) {
      ops = 0;
      member.draw(ctx, stage, pose, 0.6);
      // A solo hero at 0 HP is not drawn at all today; M5 adds the fall and drops this exception.
      if (member.id === 'hero' && pose === 'fall') continue;
      assert.ok(ops > 0, `${member.id}/${pose} drew nothing`);
    }
  }
});

test('metrics: size, value and greyscale ignore translucent pixels and keep luminance', () => {
  const data = new Uint8ClampedArray(4 * 4 * 4);
  const put = (x: number, y: number, rgba: number[]) => data.set(rgba, (y * 4 + x) * 4);
  put(0, 0, [255, 0, 0, 120]);
  put(1, 1, [255, 255, 255, 255]);
  put(2, 3, [0, 0, 0, 255]);
  const buffer = { width: 4, height: 4, data };
  assert.deepEqual(measureBody(buffer, 2), { widthPx: 1, heightPx: 1.5, meanL: 50, p10L: 0, p90L: 0 });
  assert.equal(measureBody(buffer, 1, 2)?.meanL, 0);
  assert.equal(measureBody({ width: 1, height: 1, data: new Uint8ClampedArray(4) }, 1), null);

  const red = { width: 1, height: 1, data: new Uint8ClampedArray([244, 63, 94, 255]) };
  const before = luminanceToL(luminance(244, 63, 94));
  toGreyscale(red);
  const [r, g, b] = red.data;
  assert.ok(r === g && g === b);
  assert.ok(Math.abs(luminanceToL(luminance(r, g, b)) - before) < 0.5);
});
