import assert from 'node:assert/strict';
import test from 'node:test';
import { RunStateMachine } from './RunStateMachine';
import { World } from './World';
import type { GameController } from './GameController';
import { pause, resume, startNewRun } from './controller/controllerActions';
import {
  bindRendererContextLoss,
  CONTEXT_LOSS_NOTICE_TEXT,
  isSoloFrozenByContextLoss,
} from './controller/controllerContextLoss';
import { launchExpeditionFromHub, retryExpedition } from './controller/controllerHubActions';
import { fixedUpdate, visualUpdate } from './controller/controllerLoop';
import { getLiveRendererDiagnostics, switchRendererBackend } from './controller/controllerRenderer';
import { createControllerState, type ControllerState } from './controller/controllerState';
import type { GameEvents } from './types';
import { EventBus } from '../engine/EventBus';
import { GameLoop } from '../engine/GameLoop';
import { Camera } from '../engine/Camera';
import { InputManager } from '../engine/InputManager';
import {
  createGameRenderer,
  registerRendererBackend,
  unregisterRendererBackend,
  type IGameRenderer,
  type RendererSelectionResult,
} from '../renderer/rendererContract';
import {
  readRendererPreference,
  resolvePreferredRendererBackend,
  writeRendererPreference,
  type RendererStorageLike,
} from '../renderer/rendererPreference';
import { HybridRenderer } from '../renderer/hybrid/HybridRenderer';
import { CONTEXT_RESTORE_GRACE_MS } from '../renderer/hybrid/webglHealth';
import { resolveAct1LetterPlacement } from '../ui/Act1LetterOverlay';
import { resolveRadioPlacement } from '../ui/RadioCommsOverlay';
import { computeMobileLayout } from '../ui/mobile/viewportLayout';
import type { WebGLRenderer } from 'pixi.js';

function makeMemStorage(): RendererStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeFakeCanvas(): HTMLCanvasElement & { emit: (type: string) => void } {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  return {
    width: 1280,
    height: 720,
    className: 'game',
    style: { width: '', height: '', opacity: '', cssText: '' },
    parentElement: { clientWidth: 1280, clientHeight: 720, insertBefore: () => {} },
    getContext: (id: string) => (id === '2d' ? ({} as CanvasRenderingContext2D) : null),
    addEventListener: (type: string, fn: (e: Event) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      listeners.get(type)?.delete(fn);
    },
    remove: () => {},
    emit: (type: string) => {
      for (const fn of listeners.get(type) ?? []) fn({ preventDefault: () => {} } as unknown as Event);
    },
  } as unknown as HTMLCanvasElement & { emit: (type: string) => void };
}

function makeMinimalController(options?: {
  netRole?: 'solo' | 'host';
  playersCount?: number;
}): {
  ctrl: GameController;
  state: ControllerState;
  setContextLost: (lost: boolean) => void;
  getClearRoomCachesCalls: () => number;
  resetClearRoomCachesCalls: () => void;
} {
  const bus = new EventBus<GameEvents>(3);
  const fsm = new RunStateMachine(bus, 'playing');
  const world = new World(bus, 'CTX-LOSS');
  world.netRole = options?.netRole ?? 'solo';
  world.multiplayerMode = world.netRole === 'solo' ? 'solo' : 'lan';
  if ((options?.playersCount ?? 1) > 1) {
    world.players = [world.player, { ...world.player, slot: 1, name: 'Ally' }];
  }

  let lost = false;
  let listener: ((l: boolean) => void) | null = null;
  let clearCalls = 0;
  const renderer: IGameRenderer = {
    backend: 'hybrid',
    viewportWidth: 1280,
    viewportHeight: 720,
    mount: () => {},
    resize: () => {},
    render: () => {},
    getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
    isContextLost: () => lost,
    setContextLossListener: (fn) => { listener = fn; },
    getRuntimeDiagnostics: (): RendererSelectionResult => ({ requested: 'hybrid', active: 'hybrid', fallbackReason: null }),
    clearRoomCaches: () => { clearCalls += 1; },
    dispose: () => {},
  };

  const noop = () => {};
  const audio = {
    isMuted: false,
    isMusicMuted: false,
    unlock: noop,
    setMusicState: noop,
    setBossMusicIntensity: noop,
    updateMixState: noop,
    updateAmbientAtmosphere: noop,
    stopAmbientAtmosphere: noop,
    playDefeat: noop,
    playRoomClear: noop,
    playPickup: noop,
    playWeaponSwitch: noop,
    playBossIntroStinger: noop,
    playRelicPickup: noop,
    playReroll: noop,
    playSynergyActivated: noop,
    stopAllMusic: noop,
  };
  const canvas = makeFakeCanvas();
  const loop = new GameLoop({ onFixedUpdate: noop, onRender: noop });
  const state = createControllerState(canvas, noop, { requested: 'hybrid', active: 'hybrid', fallbackReason: null });
  const ctrl = {
    bus,
    fsm,
    world,
    camera: new Camera(),
    input: new InputManager(),
    audio,
    loop,
    renderer,
    rendererSelection: state.rendererSelection,
    net: {
      isConnected: () => false,
      telemetry: { toHudSummary: () => ({ rttMs: 12, jitterMs: 2, quality: 'good' as const }) },
      getState: () => ({ status: 'connected' as const, roomCode: null }),
      sendRoomEvent: noop,
      broadcastSnapshot: noop,
      broadcastFx: noop,
    },
    getSnapshot: () => ({
      ...world.buildHudSnapshot(fsm.phase, false, loop.tickCount, false),
      contextLost: state.contextLost,
      rendererDiagnostics: getLiveRendererDiagnostics(ctrl, state),
    }),
    startNewRun: (...args: unknown[]) => {
      startNewRun(ctrl, state, ...(args as [string?, boolean?, number?, boolean?, undefined?, boolean?]));
    },
  } as unknown as GameController;

  bindRendererContextLoss(ctrl, state);

  return {
    ctrl,
    state,
    setContextLost: (next: boolean) => {
      lost = next;
      listener?.(next);
    },
    getClearRoomCachesCalls: () => clearCalls,
    resetClearRoomCachesCalls: () => { clearCalls = 0; },
  };
}

test('1) Solo WebGL context loss freezes simulation time, preserves manual pause on recovery, and surfaces verbatim notice', () => {
  const { ctrl, state, setContextLost } = makeMinimalController({ netRole: 'solo' });
  assert.equal(CONTEXT_LOSS_NOTICE_TEXT, 'Recuperando la imagen…');

  // Normal solo tick advances simulation time.
  fixedUpdate(ctrl, state, 1 / 60);
  const tBeforeLoss = state.session.runSeconds;
  assert.ok(tBeforeLoss > 0);

  // Context loss freezes solo simulation and raises notice flag.
  setContextLost(true);
  assert.equal(state.contextLost, true);
  assert.equal(isSoloFrozenByContextLoss(ctrl, state), true);
  for (let i = 0; i < 30; i++) {
    visualUpdate(ctrl, state, 1 / 60);
    fixedUpdate(ctrl, state, 1 / 60);
  }
  assert.equal(state.session.runSeconds, tBeforeLoss, 'Solo simulation time must freeze during context loss');

  // Context restored: solo simulation resumes cleanly.
  setContextLost(false);
  assert.equal(state.contextLost, false);
  fixedUpdate(ctrl, state, 1 / 60);
  assert.ok(state.session.runSeconds > tBeforeLoss, 'Solo simulation resumes after context restoration');

  // Manual pause BEFORE context loss must stay paused AFTER recovery!
  pause(ctrl, state);
  assert.equal(ctrl.fsm.phase, 'paused');
  const tPaused = state.session.runSeconds;
  setContextLost(true);
  fixedUpdate(ctrl, state, 1 / 60);
  setContextLost(false);
  assert.equal(ctrl.fsm.phase, 'paused', 'Recovery must never unpause a manual pause');
  fixedUpdate(ctrl, state, 1 / 60);
  assert.equal(state.session.runSeconds, tPaused);

  // Manual resume restores playing.
  resume(ctrl, state);
  assert.equal(ctrl.fsm.phase, 'playing');
  fixedUpdate(ctrl, state, 1 / 60);
  assert.ok(state.session.runSeconds > tPaused);
});

test('2) Co-op host does NOT freeze simulation during local WebGL context loss', () => {
  const { ctrl, state, setContextLost } = makeMinimalController({ netRole: 'host', playersCount: 2 });
  fixedUpdate(ctrl, state, 1 / 60);
  const t0 = state.session.runSeconds;

  setContextLost(true);
  assert.equal(isSoloFrozenByContextLoss(ctrl, state), false);
  for (let i = 0; i < 10; i++) fixedUpdate(ctrl, state, 1 / 60);
  assert.ok(state.session.runSeconds > t0, 'Co-op host must keep advancing simulation when local WebGL context is lost');
});

test('3) HybridRenderer keeps isContextLost true until restoration or first canvas fallback frame and logs fallback diagnostics', async () => {
  const canvas = makeFakeCanvas();
  let fallbackRenders = 0;
  const fallbackStub: IGameRenderer = {
    backend: 'canvas',
    viewportWidth: 1280,
    viewportHeight: 720,
    mount: () => {},
    resize: () => {},
    render: () => { fallbackRenders += 1; },
    getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
    clearRoomCaches: () => {},
    dispose: () => {},
  };
  const okGl = { init: async () => {}, resize: () => {}, render: () => {}, destroy: () => {} } as unknown as WebGLRenderer;
  const innerStub: IGameRenderer = { ...fallbackStub, render: () => {} };

  const h = new HybridRenderer(undefined, {
    offscreenCanvasFactory: makeFakeCanvas,
    innerFactory: () => innerStub,
    fallbackFactory: () => fallbackStub,
    webglRendererFactory: () => okGl,
  });
  h.mount(canvas);
  await new Promise((r) => setTimeout(r, 5));

  const lostEvents: boolean[] = [];
  const fallbackEvents: RendererSelectionResult[] = [];
  h.setContextLossListener((l) => lostEvents.push(l));
  h.setFallbackListener((sel) => fallbackEvents.push(sel));

  const origNow = performance.now.bind(performance);
  let fakeNow = 1000;
  performance.now = () => fakeNow;
  try {
    canvas.emit('webglcontextlost');
    assert.equal(h.isContextLost(), true);
    assert.deepEqual(lostEvents, [true]);

    // Still within grace period -> stays context-lost, no fallback yet.
    fakeNow = 1000 + CONTEXT_RESTORE_GRACE_MS - 100;
    const world = new World(new EventBus<GameEvents>(), 'HYBRID-LOSS');
    const cam = new Camera();
    const ptr = { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false };
    h.render(world, cam, ptr, 'playing', 0, 0.016);
    assert.equal(h.isFallbackActive, false);
    assert.equal(h.isContextLost(), true);

    // Past grace period -> activates canvas fallback, renders first frame, clears context loss, exposes exact reason!
    fakeNow = 1000 + CONTEXT_RESTORE_GRACE_MS + 10;
    h.render(world, cam, ptr, 'playing', 0, 0.016);
    assert.equal(h.isFallbackActive, true);
    assert.equal(fallbackRenders, 1);
    assert.equal(h.isContextLost(), false, 'First canvas fallback frame must clear context-loss pause');
    assert.deepEqual(lostEvents, [true, false]);
    assert.equal(fallbackEvents.length, 1);
    assert.equal(fallbackEvents[0].active, 'canvas');
    assert.equal(fallbackEvents[0].fallbackReason, 'webgl_context_lost');
    assert.equal(h.getRuntimeDiagnostics().fallbackReason, 'webgl_context_lost');
  } finally {
    performance.now = origNow;
    h.dispose();
  }
});

test('4) New run start paths (startNewRun, launchExpeditionFromHub, retryExpedition) clear baked room caches once', () => {
  const { ctrl, state, getClearRoomCachesCalls, resetClearRoomCachesCalls } = makeMinimalController({ netRole: 'solo' });

  // Standalone startNewRun
  resetClearRoomCachesCalls();
  startNewRun(ctrl, state, 'SEED-A', false);
  assert.equal(getClearRoomCachesCalls(), 1, 'startNewRun must clear room caches exactly once');

  // launchExpeditionFromHub
  resetClearRoomCachesCalls();
  launchExpeditionFromHub(ctrl, state, 'act_1_bastion');
  assert.equal(getClearRoomCachesCalls(), 1, 'launchExpeditionFromHub must clear room caches exactly once');

  // retryExpedition during an expedition (routes through launchExpeditionFromHub)
  resetClearRoomCachesCalls();
  retryExpedition(ctrl, state);
  assert.equal(getClearRoomCachesCalls(), 1, 'retryExpedition (expedition) must clear room caches exactly once');

  // startNewRun with default args during an expedition (delegates to launchExpeditionFromHub)
  resetClearRoomCachesCalls();
  startNewRun(ctrl, state);
  assert.equal(getClearRoomCachesCalls(), 1, 'startNewRun delegating to expedition must still clear caches once');

  // retryExpedition outside an expedition (delegates to startNewRun)
  ctrl.world.runtime.stageGraph = null;
  if (ctrl.world.runtime.campaignCtx) ctrl.world.runtime.campaignCtx.inCampaignExpedition = false;
  resetClearRoomCachesCalls();
  retryExpedition(ctrl, state);
  assert.equal(getClearRoomCachesCalls(), 1, 'retryExpedition (standalone) must clear room caches exactly once');
});

test('5) Renderer selection precedence: default is hybrid, query overrides preference, and runtime fallback never latches', () => {
  const storage = makeMemStorage();

  // Default with no query param and no saved preference -> hybrid.
  assert.deepEqual(resolvePreferredRendererBackend({ search: '', storage }), { backend: 'hybrid', source: 'default' });
  assert.deepEqual(resolvePreferredRendererBackend({ search: '?seed=ABC', storage }), { backend: 'hybrid', source: 'default' });

  // Explicit user toggle to canvas persists cleanly when no ?renderer= query is present.
  writeRendererPreference('canvas', storage);
  assert.equal(readRendererPreference(storage), 'canvas');
  assert.deepEqual(resolvePreferredRendererBackend({ search: '', storage }), { backend: 'canvas', source: 'preference' });

  // Explicit ?renderer=hybrid or ?renderer=pixi overrides saved canvas preference cleanly.
  assert.deepEqual(resolvePreferredRendererBackend({ search: '?renderer=hybrid', storage }), { backend: 'hybrid', source: 'query' });
  assert.deepEqual(resolvePreferredRendererBackend({ search: '?renderer=pixi', storage }), { backend: 'hybrid', source: 'query' });

  // Explicit ?renderer=canvas overrides saved hybrid preference cleanly.
  writeRendererPreference('hybrid', storage);
  assert.deepEqual(resolvePreferredRendererBackend({ search: '?renderer=canvas', storage }), { backend: 'canvas', source: 'query' });

  // Corrupted / stale fallback latch values in storage are ignored and default back to hybrid.
  storage.map.set('jueguitoxd.rendererPreference', 'webgl_context_lost');
  assert.equal(readRendererPreference(storage), null);
  assert.deepEqual(resolvePreferredRendererBackend({ search: '', storage }), { backend: 'hybrid', source: 'default' });

  // Runtime fallback in createGameRenderer never writes a persistent canvas latch to storage.
  storage.map.clear();
  unregisterRendererBackend('hybrid');
  try {
    registerRendererBackend('hybrid', () => { throw new Error('driver crash'); });
    const fake = makeFakeCanvas();
    const res = createGameRenderer(fake, {
      preferredBackend: 'hybrid',
      webglSupported: true,
      canvasFactory: () => ({
        backend: 'canvas', viewportWidth: 1280, viewportHeight: 720,
        mount: () => {}, resize: () => {}, render: () => {},
        getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
        clearRoomCaches: () => {}, dispose: () => {},
      }),
    });
    assert.equal(res.selection.active, 'canvas');
    assert.equal(res.selection.fallbackReason, 'pixi_init_failed');
    assert.equal(res.selection.fallbackDetail, 'driver crash');
    assert.equal(readRendererPreference(storage), null, 'Auto-fallback must never persist a canvas latch');
  } finally {
    unregisterRendererBackend('hybrid');
  }
});

test('6) Act 1 letter overlay placement stays separated from radio overlay across desktop and mobile layouts', () => {
  const desktop = computeMobileLayout({ width: 1280, height: 720, coarsePointer: false, hasTouchPoints: false, touchOverride: 'auto' });
  const dRadio = resolveRadioPlacement(desktop);
  const dLetter = resolveAct1LetterPlacement(desktop);
  assert.ok(dRadio.bottom !== undefined && dLetter.top !== undefined, 'Desktop radio is bottom-left while letter is top-center');

  const mobileLand = computeMobileLayout({ width: 844, height: 390, coarsePointer: true, hasTouchPoints: true, touchOverride: 'auto' });
  const mlRadio = resolveRadioPlacement(mobileLand);
  const mlLetter = resolveAct1LetterPlacement(mobileLand);
  assert.ok(mlRadio.left !== undefined && mlLetter.right !== undefined, 'Mobile landscape radio is left while letter is right');
});

test('7) Live switchRendererBackend toggles canvas <-> hybrid cleanly without stale fallback latch', async () => {
  const { ctrl, state } = makeMinimalController({ netRole: 'solo' });
  let hybridMounts = 0;
  let canvasMounts = 0;
  const makeStub = (backend: 'hybrid' | 'canvas'): IGameRenderer => ({
    backend,
    viewportWidth: 1280,
    viewportHeight: 720,
    mount: () => { if (backend === 'hybrid') hybridMounts += 1; else canvasMounts += 1; },
    resize: () => {},
    render: () => {},
    getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
    getRuntimeDiagnostics: () => ({ requested: backend, active: backend, fallbackReason: null }),
    clearRoomCaches: () => {},
    dispose: () => {},
  });

  unregisterRendererBackend('hybrid');
  registerRendererBackend('canvas', () => makeStub('canvas'));
  try {
    // Switch to canvas cleanly.
    const toCanvas = await switchRendererBackend(ctrl, state, 'canvas', { persist: false, syncUrl: false });
    assert.equal(toCanvas.active, 'canvas');
    assert.equal(toCanvas.fallbackReason, null);
    assert.equal(canvasMounts, 1);

    // Switch back to hybrid with WebGL unavailable -> surfaces exact fallbackReason without losing requested='hybrid'.
    const toHybridNoGl = await switchRendererBackend(ctrl, state, 'hybrid', {
      persist: false,
      syncUrl: false,
      webglSupported: false,
      ensureHybrid: async () => {
        registerRendererBackend('hybrid', () => makeStub('hybrid'));
      },
    });
    assert.equal(toHybridNoGl.requested, 'hybrid');
    assert.equal(toHybridNoGl.active, 'canvas');
    assert.equal(toHybridNoGl.fallbackReason, 'webgl_unavailable');
    assert.equal(hybridMounts, 0);

    // Switching back to hybrid once WebGL is available succeeds cleanly (no stale fallback latch!).
    const toHybridOk = await switchRendererBackend(ctrl, state, 'hybrid', {
      persist: false,
      syncUrl: false,
      webglSupported: true,
    });
    assert.equal(toHybridOk.requested, 'hybrid');
    assert.equal(toHybridOk.active, 'hybrid');
    assert.equal(toHybridOk.fallbackReason, null);
    assert.equal(hybridMounts, 1);
  } finally {
    unregisterRendererBackend('hybrid');
    unregisterRendererBackend('canvas');
  }
});
