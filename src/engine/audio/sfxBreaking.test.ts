import assert from 'node:assert/strict';
import test from 'node:test';
import { WOUND } from '../../core/woundTypes';
import { AudioEngine } from '../AudioEngine';
import type { AudioBusContext } from './audioUtils';
import {
  playBodyWoundSfx,
  playBossPieceSfx,
  playDinnerOverSfx,
  playStatueSetSfx,
  playStretcherLiftSfx,
} from './sfxBreaking';

interface FakeNode {
  kind: 'osc' | 'bufferSource' | 'biquad' | 'gain' | 'dest';
  type?: string;
  connections: unknown[];
  disconnected: boolean;
  startAt: number | null;
  stopAt: number | null;
  freqs: number[];
  expRampValues: number[];
  connect: (dest: unknown) => void;
  disconnect: () => void;
  onended?: (() => void) | null;
}

function createFakeAudioBus(nowSec = 2.0, state: AudioContextState = 'running', muted = false) {
  const created: FakeNode[] = [];
  const registeredVoices: Array<{ durationSec: number; stopFn: () => void }> = [];

  const makeParam = (owner: FakeNode, recordFreq = false) => ({
    value: 0,
    setValueAtTime: (v: number) => { if (recordFreq) owner.freqs.push(v); },
    linearRampToValueAtTime: (v: number) => { if (recordFreq) owner.freqs.push(v); },
    exponentialRampToValueAtTime: (v: number) => {
      owner.expRampValues.push(v);
      if (recordFreq) owner.freqs.push(v);
    },
    cancelScheduledValues: () => undefined,
  });

  const makeNode = (kind: FakeNode['kind']): FakeNode => {
    const node: FakeNode = {
      kind,
      connections: [],
      disconnected: false,
      startAt: null,
      stopAt: null,
      freqs: [],
      expRampValues: [],
      connect(dest) { this.connections.push(dest); },
      disconnect() { this.disconnected = true; },
    };
    created.push(node);
    return node;
  };

  const fakeCtx = {
    state,
    currentTime: nowSec,
    createOscillator: () => {
      const n = makeNode('osc');
      return Object.assign(n, {
        type: 'sine',
        frequency: makeParam(n, true),
        start: (when = nowSec) => { n.startAt = when; },
        stop: (when = nowSec) => { n.stopAt = when; },
      });
    },
    createBiquadFilter: () => {
      const n = makeNode('biquad');
      return Object.assign(n, { type: 'lowpass', frequency: makeParam(n), Q: makeParam(n) });
    },
    createGain: () => {
      const n = makeNode('gain');
      return Object.assign(n, { gain: makeParam(n) });
    },
    createBufferSource: () => {
      const n = makeNode('bufferSource');
      return Object.assign(n, {
        buffer: null,
        loop: false,
        start: (when = nowSec) => { n.startAt = when; },
        stop: (when = nowSec) => { n.stopAt = when; },
      });
    },
  } as unknown as AudioContext;

  const sfxDest = makeNode('dest') as unknown as AudioNode;
  const fakeBuffer = { duration: 1.2 } as AudioBuffer;
  const bus: AudioBusContext = {
    ctx: fakeCtx,
    sfxGain: sfxDest,
    musicGain: null,
    delaySend: null,
    noiseBuffer: fakeBuffer,
    muted,
    musicMuted: false,
    registerVoice: (durationSec, stopFn) => { registeredVoices.push({ durationSec, stopFn }); },
  };

  return { bus, created, registeredVoices, nowSec };
}

test('all five breaking/odd sounds create sound nodes, stay dry, and stop within 1.6 s', () => {
  const cases: ReadonlyArray<readonly [name: string, run: (bus: AudioBusContext) => void]> = [
    ['bossPiece(0)', (b) => playBossPieceSfx(b, 0)],
    ['bossPiece(1)', (b) => playBossPieceSfx(b, 1)],
    ['bossPiece(2)', (b) => playBossPieceSfx(b, 2)],
    ['bodyWound(arms)', (b) => playBodyWoundSfx(b, WOUND.arms)],
    ['bodyWound(legs)', (b) => playBodyWoundSfx(b, WOUND.legs)],
    ['bodyWound(head)', (b) => playBodyWoundSfx(b, WOUND.head)],
    ['statueSet', (b) => playStatueSetSfx(b)],
    ['stretcherLift', (b) => playStretcherLiftSfx(b)],
    ['dinnerOver', (b) => playDinnerOverSfx(b)],
  ];

  for (const [name, run] of cases) {
    const { bus, created, registeredVoices, nowSec } = createFakeAudioBus(3.0);
    run(bus);

    const sources = created.filter((n) => n.kind === 'osc' || n.kind === 'bufferSource');
    assert.ok(sources.length >= 2, `${name} must produce multiple sound nodes`);
    assert.ok(registeredVoices.length === sources.length, `${name} must register every voice`);

    let maxEnd = 0;
    for (const src of sources) {
      assert.ok(src.startAt !== null && src.startAt >= nowSec, `${name} source must start at or after now`);
      assert.ok(src.stopAt !== null && src.stopAt > src.startAt, `${name} source must stop after start`);
      assert.ok(src.stopAt - nowSec <= 1.6, `${name} source stops at +${(src.stopAt - nowSec).toFixed(3)}s (> 1.6s)`);
      maxEnd = Math.max(maxEnd, src.stopAt - nowSec);
    }
    assert.ok(maxEnd >= 0.25 && maxEnd <= 1.15, `${name} total length ${maxEnd.toFixed(3)}s should be short (0.25-1.1s)`);

    for (const v of registeredVoices) {
      assert.ok(v.durationSec > 0 && v.durationSec <= 1.6, `${name} registered voice exceeds 1.6s`);
    }

    const expValues = created.flatMap((n) => n.expRampValues);
    assert.ok(expValues.length > 0 && expValues.every((v) => v > 0), `${name} must never pass <= 0 to exponentialRamp`);

    // Registered voice stop callbacks clean up created nodes without touching destination.
    for (const v of registeredVoices) v.stopFn();
    for (const n of created) {
      if (n.kind === 'dest') assert.equal(n.disconnected, false);
      else assert.equal(n.disconnected, true, `${name} stopFn must disconnect ${n.kind}`);
    }
  }
});

test('boss piece index 2 is heavier/lower than 0 with ~0.35 s landing, and wound types differ', () => {
  const light = createFakeAudioBus(1.0);
  playBossPieceSfx(light.bus, 0);
  const heavy = createFakeAudioBus(1.0);
  playBossPieceSfx(heavy.bus, 2);

  const lightLandStarts = light.created.filter((n) => n.startAt !== null && n.startAt - 1.0 >= 0.32);
  assert.ok(lightLandStarts.length >= 2, 'boss piece must schedule landing impact ~0.35 s after onset');

  const avgOscFreq = (nodes: FakeNode[]): number => {
    const freqs = nodes.filter((n) => n.kind === 'osc').flatMap((n) => n.freqs);
    return freqs.reduce((s, f) => s + f, 0) / Math.max(1, freqs.length);
  };
  assert.ok(avgOscFreq(heavy.created) < avgOscFreq(light.created), 'boss piece index 2 must be lower than index 0');

  const arms = createFakeAudioBus(1.0);
  playBodyWoundSfx(arms.bus, WOUND.arms);
  const legs = createFakeAudioBus(1.0);
  playBodyWoundSfx(legs.bus, WOUND.legs);
  const head = createFakeAudioBus(1.0);
  playBodyWoundSfx(head.bus, WOUND.head);

  const span = (nodes: FakeNode[]): number =>
    Math.max(...nodes.map((n) => (n.stopAt ?? 1.0) - 1.0));
  assert.ok(avgOscFreq(legs.created) < avgOscFreq(arms.created), 'legs heavy drop must be lower than arms rifle clatter');
  assert.ok(span(head.created) > span(arms.created), 'head helmet rolling must last longer than arms rifle clatter');
});

test('nothing throws without an AudioContext, when suspended, when muted, or via headless AudioEngine', () => {
  const emptyBus: AudioBusContext = {
    ctx: null,
    sfxGain: null,
    musicGain: null,
    delaySend: null,
    noiseBuffer: null,
    muted: false,
    musicMuted: false,
  };
  const suspended = createFakeAudioBus(0, 'suspended');
  const muted = createFakeAudioBus(0, 'running', true);

  for (const bus of [emptyBus, suspended.bus, muted.bus]) {
    assert.doesNotThrow(() => playBossPieceSfx(bus, 0));
    assert.doesNotThrow(() => playBossPieceSfx(bus, 2));
    assert.doesNotThrow(() => playBodyWoundSfx(bus, WOUND.arms));
    assert.doesNotThrow(() => playBodyWoundSfx(bus, WOUND.legs));
    assert.doesNotThrow(() => playBodyWoundSfx(bus, WOUND.head));
    assert.doesNotThrow(() => playStatueSetSfx(bus));
    assert.doesNotThrow(() => playStretcherLiftSfx(bus));
    assert.doesNotThrow(() => playDinnerOverSfx(bus));
  }

  assert.equal(suspended.created.filter((n) => n.kind !== 'dest').length, 0);
  assert.equal(muted.created.filter((n) => n.kind !== 'dest').length, 0);

  const engine = new AudioEngine();
  assert.doesNotThrow(() => engine.playBossPiece(0));
  assert.doesNotThrow(() => engine.playBossPiece(2));
  assert.doesNotThrow(() => engine.playBodyWound(WOUND.arms));
  assert.doesNotThrow(() => engine.playBodyWound(WOUND.legs));
  assert.doesNotThrow(() => engine.playBodyWound(WOUND.head));
  assert.doesNotThrow(() => engine.playStatueSet());
  assert.doesNotThrow(() => engine.playStretcherLift());
  assert.doesNotThrow(() => engine.playDinnerOver());
});
