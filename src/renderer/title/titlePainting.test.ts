import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { TITLE_ACT_VIEWS } from '../../data/titleTable';
import type { TitleOptionId } from '../../ui/title/titleMenu';
import { TITLE_LAYOUT } from './titleObjects';
import {
  computeCoverTransform,
  createFocusState,
  paintTitleLive,
  paintTitleStill,
  stepFocusState,
  TITLE_FOCUS_DURATION_SEC,
  TITLE_STAGE_H,
  TITLE_STAGE_W,
} from './titlePainting';

interface MockStats {
  drawImageCalls: number;
  clipCalls: number;
  arcCalls: Array<readonly [number, number, number]>;
  strokeCalls: number;
  fillCalls: number;
  getImageDataCalls: number;
}

function makeMockCanvas(width: number, height: number, stats: MockStats): HTMLCanvasElement {
  const gradient = { addColorStop: () => undefined };
  const ctx = {
    width,
    height,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'start',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: () => undefined,
    restore: () => undefined,
    setTransform: () => undefined,
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }),
    translate: () => undefined,
    scale: () => undefined,
    rotate: () => undefined,
    transform: () => undefined,
    clearRect: () => undefined,
    fillRect: () => { stats.fillCalls += 1; },
    strokeRect: () => { stats.strokeCalls += 1; },
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    quadraticCurveTo: () => undefined,
    bezierCurveTo: () => undefined,
    arcTo: () => undefined,
    arc: (x: number, y: number, r: number) => { stats.arcCalls.push([x, y, r]); },
    ellipse: () => undefined,
    rect: () => undefined,
    roundRect: () => undefined,
    clip: () => { stats.clipCalls += 1; },
    fill: () => { stats.fillCalls += 1; },
    stroke: () => { stats.strokeCalls += 1; },
    fillText: () => undefined,
    drawImage: () => { stats.drawImageCalls += 1; },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: () => undefined,
    getImageData: () => {
      stats.getImageDataCalls += 1;
      throw new Error('pixel readback is forbidden');
    },
  };
  return {
    width,
    height,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

function withMockDocument<T>(stats: MockStats, fn: () => T): T {
  const g = globalThis as unknown as { document?: unknown };
  const prev = g.document;
  g.document = {
    createElement: () => makeMockCanvas(256, 256, stats),
  };
  try {
    return fn();
  } finally {
    if (prev === undefined) delete g.document;
    else g.document = prev;
  }
}

test('computeCoverTransform covers the viewport and anchors x at 60%', () => {
  const exact = computeCoverTransform(1280, 720);
  assert.equal(exact.scale, 2);
  assert.equal(exact.ox, 0);
  assert.equal(exact.oy, 0);

  const narrow = computeCoverTransform(800, 900);
  assert.equal(narrow.scale, 900 / TITLE_STAGE_H);
  assert.ok(narrow.ox < 0);
  assert.ok(narrow.ox + TITLE_STAGE_W * narrow.scale >= 800);
  assert.ok(Math.abs((narrow.ox + TITLE_STAGE_W * narrow.scale * 0.6) - 800 * 0.6) < 1e-6);

  const wide = computeCoverTransform(2560, 900);
  assert.equal(wide.scale, 2560 / TITLE_STAGE_W);
  assert.equal(wide.ox, 0);
  assert.ok(wide.oy < 0);
  assert.ok(wide.oy + TITLE_STAGE_H * wide.scale >= 900);
});

test('focus weights ease smoothly over 0.35 s and snap in reduced motion', () => {
  const state = createFocusState('continue');
  assert.equal(state.eased.continue, 1);
  assert.equal(state.eased.coop, 0);

  const movedHalf = stepFocusState(state, 'coop', TITLE_FOCUS_DURATION_SEC / 2);
  assert.equal(movedHalf, true);
  assert.ok(Math.abs(state.eased.coop - 0.5) < 1e-6);
  assert.ok(Math.abs(state.eased.continue - 0.5) < 1e-6);

  const movedRest = stepFocusState(state, 'coop', TITLE_FOCUS_DURATION_SEC / 2);
  assert.equal(movedRest, true);
  assert.equal(state.eased.coop, 1);
  assert.equal(state.eased.continue, 0);

  assert.equal(stepFocusState(state, 'coop', 0.05), false);

  stepFocusState(state, 'settings', 0, true);
  assert.equal(state.eased.settings, 1);
  assert.equal(state.eased.coop, 0);
});

test('still and live paint every Act, trace count and menu focus without reading pixels back', () => {
  const stats: MockStats = {
    drawImageCalls: 0,
    clipCalls: 0,
    arcCalls: [],
    strokeCalls: 0,
    fillCalls: 0,
    getImageDataCalls: 0,
  };

  withMockDocument(stats, () => {
    const still = makeMockCanvas(1280, 720, stats);
    const live = makeMockCanvas(1280, 720, stats);
    const liveCtx = live.getContext('2d')!;
    const plateCounts = [0, 4, 9, 10, 14] as const;
    const focusOptions: readonly TitleOptionId[] = ['continue', 'new_campaign', 'coop', 'settings'];

    CAMPAIGN_ACTS.forEach((act, idx) => {
      const view = TITLE_ACT_VIEWS[act.id];
      assert.equal(view.id, act.id);
      const scene = {
        view,
        traces: {
          plates: plateCounts[idx % plateCounts.length],
          corrections: idx + 1,
          hotCoffee: idx % 2 === 0,
        },
      };
      paintTitleStill(still, scene);
      for (const focus of focusOptions) {
        const focusState = createFocusState(focus);
        paintTitleLive(liveCtx, still, scene, { clock: 1.25 + idx * 0.4, weights: focusState.eased });
      }
    });
  });

  assert.equal(stats.getImageDataCalls, 0);
  assert.ok(stats.drawImageCalls > 20, 'still canvas and cached sprites should be blitted cleanly');
  assert.ok(stats.clipCalls > 20, 'porthole glass and chair horizon clips must be applied');
  assert.ok(
    stats.arcCalls.some(
      ([x, y, r]) =>
        x === TITLE_LAYOUT.porthole.cx &&
        y === TITLE_LAYOUT.porthole.cy &&
        r === TITLE_LAYOUT.porthole.glassR,
    ),
    'porthole aperture arc should be drawn at the configured brass porthole anchor',
  );
});
