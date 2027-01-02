import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCityHubState } from '../../core/hub/cityHubState';
import { createEmptyRpgProfile } from '../../core/rpg/rpgCharacter';
import { getReduceMotionPreference, setReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import {
  AMARRA_MAX_WEATHER_PARTICLES,
  drawAmarraGrade,
  drawAmarraWeather,
  resolveAmarraHourTier,
} from './amarraSky';

interface SkyRecorder {
  readonly ctx: CanvasRenderingContext2D;
  readonly ops: string[];
  readonly composites: string[];
  gradientCreations: number;
  rects: number;
  lines: number;
  ellipses: number;
  beginPaths: number;
  strokes: number;
  fills: number;
  usedGetImageData: boolean;
}

function makeSkyRecorder(): SkyRecorder {
  const ops: string[] = [];
  const composites: string[] = [];
  let composite = 'source-over';
  const rec: SkyRecorder = {
    ctx: null as unknown as CanvasRenderingContext2D,
    ops,
    composites,
    gradientCreations: 0,
    rects: 0,
    lines: 0,
    ellipses: 0,
    beginPaths: 0,
    strokes: 0,
    fills: 0,
    usedGetImageData: false,
  };
  const grad = { addColorStop: () => undefined };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_target, prop) => {
      if (prop === 'globalCompositeOperation') return composite;
      if (prop === 'getImageData') {
        return () => {
          rec.usedGetImageData = true;
          return { data: new Uint8ClampedArray(0) };
        };
      }
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return (...args: number[]) => {
          for (const v of args) assert.ok(Number.isFinite(v));
          rec.gradientCreations += 1;
          return grad;
        };
      }
      return (...args: unknown[]) => {
        for (const a of args) {
          if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite in ${String(prop)}`);
        }
        if (prop === 'beginPath') rec.beginPaths += 1;
        if (prop === 'stroke') rec.strokes += 1;
        if (prop === 'fill') rec.fills += 1;
        if (prop === 'rect') rec.rects += 1;
        if (prop === 'lineTo') rec.lines += 1;
        if (prop === 'ellipse') rec.ellipses += 1;
        if (prop === 'fillRect' || prop === 'rect' || prop === 'moveTo' || prop === 'lineTo' || prop === 'ellipse' || prop === 'translate') {
          ops.push(`${String(prop)}(${args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join(',')})`);
        }
      };
    },
    set: (_target, prop, value) => {
      if (prop === 'globalCompositeOperation' && typeof value === 'string') {
        composite = value;
        composites.push(value);
      }
      return true;
    },
  });
  return Object.assign(rec, { ctx });
}

test('resolveAmarraHourTier clamps evolutionTier into 0..4', () => {
  assert.equal(resolveAmarraHourTier(-3), 0);
  assert.equal(resolveAmarraHourTier(0), 0);
  assert.equal(resolveAmarraHourTier(2.9), 2);
  assert.equal(resolveAmarraHourTier(4), 4);
  assert.equal(resolveAmarraHourTier(9), 4);
  assert.equal(resolveAmarraHourTier(Number.NaN), 0);
});

test('all 5 Amarra hours grade with multiply, stay under 90 particles, cache gradients and never call getImageData', () => {
  const prevReduce = getReduceMotionPreference();
  setReduceMotionPreference(false);
  try {
    for (const tier of [0, 1, 2, 3, 4] as const) {
      const hub = createCityHubState(createEmptyRpgProfile());
      hub.evolutionTier = tier;

      const rec = makeSkyRecorder();
      drawAmarraGrade(rec.ctx, hub, 1.25);
      drawAmarraWeather(rec.ctx, hub, 1.25);
      assert.ok(rec.composites.includes('multiply'), `tier ${tier} grade must use multiply`);
      assert.equal(rec.usedGetImageData, false, `tier ${tier} must never call getImageData`);

      const gradsAfterFirst = rec.gradientCreations;
      const beforeSecond = { rects: rec.rects, lines: rec.lines, ellipses: rec.ellipses };
      drawAmarraGrade(rec.ctx, hub, 2.5);
      drawAmarraWeather(rec.ctx, hub, 2.5);
      assert.equal(rec.gradientCreations, gradsAfterFirst, `tier ${tier} must cache gradients across frames`);

      const particlePrimitives =
        (rec.rects - beforeSecond.rects) +
        (rec.lines - beforeSecond.lines) +
        (rec.ellipses - beforeSecond.ellipses);
      if (tier === 4) {
        assert.equal(rec.rects - beforeSecond.rects, 0, 'tier 4 last dawn draws no particle rects');
        assert.equal(rec.ellipses - beforeSecond.ellipses, 0, 'tier 4 last dawn draws no particle ellipses');
      } else {
        assert.ok(
          particlePrimitives <= AMARRA_MAX_WEATHER_PARTICLES + 24,
          `tier ${tier} exceeded particle budget (${particlePrimitives})`,
        );
      }

      // Determinism check for identical clock
      const a = makeSkyRecorder();
      const b = makeSkyRecorder();
      drawAmarraGrade(a.ctx, hub, 3.7);
      drawAmarraWeather(a.ctx, hub, 3.7);
      drawAmarraGrade(b.ctx, hub, 3.7);
      drawAmarraWeather(b.ctx, hub, 3.7);
      assert.deepEqual(a.ops, b.ops, `tier ${tier} must be strictly deterministic`);
    }
  } finally {
    setReduceMotionPreference(prevReduce);
  }
});

test('reduced motion freezes Amarra weather particles across clock changes', () => {
  const prevReduce = getReduceMotionPreference();
  setReduceMotionPreference(true);
  try {
    for (const tier of [0, 1, 2, 3, 4] as const) {
      const hub = createCityHubState(createEmptyRpgProfile());
      hub.evolutionTier = tier;
      const a = makeSkyRecorder();
      const b = makeSkyRecorder();
      drawAmarraWeather(a.ctx, hub, 0.5);
      drawAmarraWeather(b.ctx, hub, 14.2);
      assert.deepEqual(a.ops, b.ops, `tier ${tier} weather must stand still under reduced motion`);
    }
  } finally {
    setReduceMotionPreference(prevReduce);
  }
});

test('Amarra sky, lock gate, stations and hub depth files contain zero hardcoded hex literals or Math.random/Date', () => {
  const hexRegex = /#[0-9a-f]{3,8}\b/i;
  const files = [
    'src/renderer/depth/amarraSky.ts',
    'src/renderer/figures/props/lockGateProps.ts',
    'src/renderer/depth/cityHubStations25D.ts',
    'src/renderer/depth/cityHubDepth25D.ts',
    'src/renderer/depth/hubFurnaceLight.ts',
  ];
  for (const path of files) {
    const src = readFileSync(path, 'utf8');
    assert.equal(hexRegex.test(src), false, `${path} must not contain hardcoded hex colors`);
    assert.equal(src.includes('Math.random'), false, `${path} must not use Math.random`);
    assert.equal(/\bDate\b/.test(src), false, `${path} must not use Date`);
  }
});
