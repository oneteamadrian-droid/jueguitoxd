import test from 'node:test';
import assert from 'node:assert/strict';
import type { WebGLRenderer } from 'pixi.js';
import { createGameRenderer, parseRendererBackend, type IGameRenderer } from '../rendererContract';
import { HybridRenderer, registerHybridRendererBackend } from './HybridRenderer';

const METHODS: ReadonlyArray<keyof IGameRenderer> = [
  'mount', 'resize', 'render', 'getViewportMetrics', 'notifyFantasyTier', 'notifyCatalyst',
  'notifyPeakMoment', 'getActivePeakMomentState', 'getActiveDeployableLinks', 'getRecentSynergyEvents',
  'getEnemyVisualState', 'getCameraFeedbackState', 'getDynamicLightsSnapshot', 'getWorldRegionVisualState',
  'getFactionWorldVisualState', 'getSystemicWorldVisualState', 'getCoopAndBossVisualState',
  'getSubBiomeAmbienceState', 'getCrucibleEndgameVisualState', 'getAtmosphereAndCameraState',
  'getVoltaicTerrainVisualState', 'setLowQualityLighting', 'setBloomQuality', 'notifyParryPulse',
  'setLocalHitstopState', 'clearRoomCaches', 'dispose',
];

const fakeCanvas = () => ({
  width: 0, height: 0, className: '', style: { width: '', height: '', opacity: '', cssText: '' },
  parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore: () => {} },
  getContext: (id: string) => (id === '2d' ? ({} as CanvasRenderingContext2D) : null),
  addEventListener: () => {}, removeEventListener: () => {}, remove: () => {},
}) as unknown as HTMLCanvasElement;

const stub = (calls: string[]): IGameRenderer => ({
  backend: 'canvas', viewportWidth: 1280, viewportHeight: 720,
  mount: () => { calls.push('mount'); }, resize: () => { calls.push('resize'); }, render: () => { calls.push('render'); },
  getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
  setLowQualityLighting: () => { calls.push('lowQ'); }, setBloomQuality: () => { calls.push('bloom'); },
  notifyParryPulse: () => { calls.push('parry'); }, clearRoomCaches: () => { calls.push('clear'); }, dispose: () => { calls.push('dispose'); },
});

test('parseRendererBackend defaults to hybrid and honors canvas escape', () => {
  assert.equal(parseRendererBackend(), 'hybrid');
  assert.equal(parseRendererBackend('?renderer=hybrid'), 'hybrid');
  assert.equal(parseRendererBackend('?renderer=pixi'), 'hybrid');
  assert.equal(parseRendererBackend('?renderer=canvas'), 'canvas');
});

test('HybridRenderer falls back to canvas with fallbackReason on Pixi init failure', async () => {
  registerHybridRendererBackend();
  const calls: string[] = [];
  const res = createGameRenderer(fakeCanvas(), { search: '?renderer=hybrid', webglSupported: true, canvasFactory: () => stub(calls) });
  assert.equal(res.selection.active, 'canvas');
  assert.ok(res.selection.fallbackReason);
  const badGl = { init: async () => { throw new Error('boom'); }, resize: () => {}, render: () => {}, destroy: () => {} } as unknown as WebGLRenderer;
  const h = new HybridRenderer(undefined, { offscreenCanvasFactory: fakeCanvas, innerFactory: () => stub(calls), fallbackFactory: () => stub(calls), webglRendererFactory: () => badGl });
  h.mount(fakeCanvas());
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(h.isFallbackActive, true);
  assert.equal(h.activeFallbackReason, 'pixi_init_failed');
  h.dispose();
});

test('HybridRenderer exposes full IGameRenderer API and delegates calls', () => {
  const calls: string[] = [];
  const okGl = { init: async () => {}, resize: () => {}, render: () => {}, destroy: () => {} } as unknown as WebGLRenderer;
  const h = new HybridRenderer(undefined, { offscreenCanvasFactory: fakeCanvas, innerFactory: () => stub(calls), webglRendererFactory: () => okGl });
  for (const k of METHODS) assert.equal(typeof h[k], 'function', `Missing ${String(k)}`);
  h.mount(fakeCanvas()); h.setLowQualityLighting(true); h.notifyParryPulse(0.2); h.clearRoomCaches(); h.dispose();
  assert.ok(calls.includes('lowQ') && calls.includes('parry') && calls.includes('clear') && calls.includes('dispose'));
});
