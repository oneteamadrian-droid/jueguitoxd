import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { WebGLRenderer } from 'pixi.js';
import { resolvePreferredRendererBackend, writeRendererPreference } from '../rendererPreference';
import { createGameRenderer, parseRendererBackend, type IGameRenderer } from '../rendererContract';
import { HybridRenderer } from '../hybrid/HybridRenderer';
import { packColor, type GpuBatch } from './gpuBatch';
import { GpuPen } from './gpuPen';
import type { GpuTextures } from './gpuTextures';
import type { NativeWorld } from './gpuWorld';
import { parsePenColor } from './penColor';

/** Same arrays as a real draw, without a GPU behind. */
function createPen(size = 400): { pen: GpuPen; area(): number; bounds(): number[]; reset(): void } {
  const points: [number, number, number, number, number, number][] = [];
  const order: number[] = [];
  const chunk = {
    get indices() { return order.length; },
    vertex: (...point: [number, number, number, number, number, number]) => points.push(point) - 1,
    triangle: (...abc: number[]) => { order.push(...abc); },
    read: (i: number) => points[i],
    takeTriangles: (from: number) => Uint32Array.from(order.splice(from)),
  };
  const batch = { begin() {}, end() {}, open: () => ({ chunk, slot: 0 }) } as unknown as GpuBatch;
  const pen = new GpuPen(batch, { white: {} } as unknown as GpuTextures);
  pen.begin(size, size);
  pen.fillStyle = pen.strokeStyle = '#ffffff';
  const alpha = (i: number): number => (points[i][4] >>> 24) / 255;
  return {
    pen,
    // Area weighted by coverage: what the eye adds up. It has to be the one of the shape
    area() {
      let sum = 0;
      for (let i = 0; i < order.length; i += 3) {
        const [a, b, c] = order.slice(i, i + 3).map((k) => points[k]);
        const twice = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
        sum += (twice / 2) * ((alpha(order[i]) + alpha(order[i + 1]) + alpha(order[i + 2])) / 3);
      }
      return sum;
    },
    bounds() {
      const used = order.map((i) => points[i]);
      return [Math.min(...used.map((p) => p[0])), Math.min(...used.map((p) => p[1])), Math.max(...used.map((p) => p[0])), Math.max(...used.map((p) => p[1]))];
    },
    reset() { points.length = order.length = 0; },
  };
}

function near(actual: number, expected: number, slack: number): void {
  assert.ok(Math.abs(actual - expected) <= expected * slack, `${actual} is not about ${expected}`);
}

test('The pen has everything that the layers draw with', () => {
  // Only for bakes, which always have a canvas of their own
  const bakesOnly = new Set(['putImageData', 'createImageData', 'getImageData', 'arcTo', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY']);
  // `ctx` that is a tick or a sector, not a surface
  const otherContexts = new Set(['sector']);
  const { pen } = createPen();
  const missing: string[] = [];
  for (const folder of ['layers', 'depth', 'hybrid', 'atlas']) {
    const root = join('src/renderer', folder);
    for (const file of readdirSync(root).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))) {
      for (const [, name] of readFileSync(join(root, file), 'utf8').matchAll(/\bctx\.([a-zA-Z]+)/g)) {
        if (!(name in pen) && !bakesOnly.has(name) && !otherContexts.has(name)) missing.push(`${file}: ${name}`);
      }
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});

test('Shapes keep their size, also turned and scaled', () => {
  const { pen, area, reset } = createPen();
  pen.fillRect(50, 50, 40, 20);
  near(area(), 800, 0.02);

  reset();
  pen.save();
  pen.translate(200, 200);
  pen.rotate(0.7);
  pen.scale(2, 2);
  pen.fillRect(-20, -10, 40, 20);
  pen.restore();
  near(area(), 3200, 0.02);

  reset();
  pen.beginPath();
  pen.arc(200, 200, 60, 0, Math.PI * 2);
  pen.fill();
  near(area(), Math.PI * 3600, 0.02);

  // An L: a fan from its first corner would also cover the hollow
  reset();
  pen.beginPath();
  for (const [x, y] of [[100, 100], [200, 100], [200, 120], [120, 120], [120, 200], [100, 200]]) pen.lineTo(x, y);
  pen.closePath();
  pen.fill();
  near(area(), 3600, 0.03);
});

test('A line has its width, and a dash its gaps', () => {
  const { pen, area, reset } = createPen();
  const line = (): void => {
    reset();
    pen.beginPath();
    pen.moveTo(50, 100);
    pen.lineTo(250, 100);
    pen.stroke();
  };
  pen.lineWidth = 6;
  line();
  near(area(), 1200, 0.03);
  pen.setLineDash([10, 10]);
  line();
  near(area(), 600, 0.06);
  pen.setLineDash([]);
  pen.lineWidth = 0.5;
  line();
  near(area(), 100, 0.35);
});

test('Clip leaves nothing outside, and restore removes it', () => {
  const { pen, area, bounds, reset } = createPen();
  pen.save();
  pen.beginPath();
  pen.rect(100, 100, 50, 50);
  pen.clip();
  pen.fillRect(0, 0, 300, 300);
  near(area(), 2500, 0.01);
  assert.deepEqual(bounds().map(Math.round), [100, 100, 150, 150]);
  pen.restore();
  reset();
  pen.fillRect(20, 20, 200, 200);
  near(area(), 40000, 0.01);
});

test('What is off the surface or invisible costs nothing', () => {
  const { pen, area } = createPen();
  pen.fillRect(900, 900, 50, 50);
  pen.globalAlpha = 0;
  pen.fillRect(50, 50, 50, 50);
  assert.equal(area(), 0);
});

test('Colours: the forms the game writes, and additive paint that covers nothing', () => {
  assert.deepEqual(parsePenColor('#f80'), { r: 255, g: 136, b: 0, a: 1 });
  assert.deepEqual(parsePenColor('#10203080'), { r: 16, g: 32, b: 48, a: 128 / 255 });
  assert.deepEqual(parsePenColor('rgba(1, 2, 3, 0.5)'), { r: 1, g: 2, b: 3, a: 0.5 });
  const red = { r: 255, g: 0, b: 0, a: 1 };
  assert.equal(packColor(red, 0.5, false), 0x80000080);
  assert.equal(packColor(red, 1, true), 0x000000ff);
});

test('The GPU backend only comes from the URL and is never remembered', () => {
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value); },
    removeItem: (key: string) => { saved.delete(key); },
  } as unknown as Storage;
  assert.equal(parseRendererBackend('?renderer=gpu'), 'gpu');
  assert.deepEqual(resolvePreferredRendererBackend({ search: '?renderer=gpu', storage }), { backend: 'gpu', source: 'query' });
  writeRendererPreference('gpu', storage);
  assert.equal(resolvePreferredRendererBackend({ search: '', storage }).backend, 'hybrid');
});

const fakeCanvas = (): HTMLCanvasElement => ({
  width: 0, height: 0, className: '', style: {}, parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore() {} },
  getContext: () => null, addEventListener() {}, removeEventListener() {}, remove() {},
}) as unknown as HTMLCanvasElement;

const stubRenderer = (): IGameRenderer => ({
  backend: 'canvas', viewportWidth: 1280, viewportHeight: 720, mount() {}, resize() {}, render() {},
  getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }), clearRoomCaches() {}, dispose() {},
});

test('Without WebGL the GPU backend ends in canvas and says what was asked for', async () => {
  const chosen = createGameRenderer(fakeCanvas(), { search: '?renderer=gpu', webglSupported: false, canvasFactory: stubRenderer });
  assert.equal(chosen.selection.requested, 'gpu');
  assert.equal(chosen.selection.active, 'canvas');

  let disposed = 0;
  const { Container } = await import('pixi.js');
  const native: NativeWorld = {
    view: new Container(), bind() {}, resize() {}, begin: () => { throw new Error('nothing to draw'); }, paint() {}, render() {}, dispose() { disposed += 1; },
  };
  const broken = { init: async () => { throw new Error('boom'); }, resize() {}, render() {}, destroy() {} } as unknown as WebGLRenderer;
  const renderer = new HybridRenderer(fakeCanvas(), {
    nativeWorldFactory: () => native, offscreenCanvasFactory: fakeCanvas, innerFactory: stubRenderer, fallbackFactory: stubRenderer, webglRendererFactory: () => broken,
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(renderer.getRuntimeDiagnostics().requested, 'gpu');
  assert.equal(renderer.getRuntimeDiagnostics().active, 'canvas');
  assert.equal(disposed, 1);
  renderer.dispose();
  assert.equal(disposed, 1);
});
