import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../AudioEngine';
import type { AudioBusContext } from './audioUtils';
import { playPlaceSfx, type PlaceSound } from './sfxPlaces';

const ALL_PLACE_SOUNDS: readonly PlaceSound[] = [
  'hammer',
  'bellows',
  'kids',
  'radio_murmur',
  'rigging',
  'hull',
  'paper',
  'broom',
  'cough',
  'rain_on_hull',
  'rat',
  'crow_wings',
  'crow_call',
  'moth',
  'drip',
  'dust',
];

interface FakeNode {
  kind: 'osc' | 'bufferSource' | 'biquad' | 'gain' | 'dest';
  connections: unknown[];
  disconnected: boolean;
  startAt: number | null;
  stopAt: number | null;
  freqs: number[];
  expRampValues: number[];
  connect: (dest: unknown) => void;
  disconnect: () => void;
}

function createFakeAudioBus(nowSec = 4.0, state: AudioContextState = 'running', muted = false) {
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
  const delayDest = makeNode('dest') as unknown as GainNode;
  const fakeBuffer = { duration: 1.2 } as AudioBuffer;
  const bus: AudioBusContext = {
    ctx: fakeCtx,
    sfxGain: sfxDest,
    musicGain: null,
    delaySend: delayDest,
    noiseBuffer: fakeBuffer,
    muted,
    musicMuted: false,
    registerVoice: (durationSec, stopFn) => { registeredVoices.push({ durationSec, stopFn }); },
  };

  return { bus, created, registeredVoices, delayDest, nowSec };
}

test('all 16 place sounds synthesize dry voices, valid ramps, and bounded durations', () => {
  for (const sound of ALL_PLACE_SOUNDS) {
    const { bus, created, registeredVoices, delayDest, nowSec } = createFakeAudioBus(2.0);
    playPlaceSfx(bus, sound, 0.8, 17);

    const sources = created.filter((n) => n.kind === 'osc' || n.kind === 'bufferSource');
    assert.ok(sources.length >= 2, `${sound} should synthesize layered voices`);
    assert.equal(registeredVoices.length, sources.length, `${sound} must register every voice`);

    let maxEnd = 0;
    for (const src of sources) {
      assert.ok(src.startAt !== null && src.startAt >= nowSec, `${sound} must start at or after now`);
      assert.ok(src.stopAt !== null && src.stopAt > src.startAt, `${sound} must stop after start`);
      maxEnd = Math.max(maxEnd, src.stopAt - nowSec);
    }

    const limitSec = sound === 'hull' ? 2.6 : 1.5;
    assert.ok(maxEnd > 0.05 && maxEnd <= limitSec, `${sound} length ${maxEnd.toFixed(3)}s exceeded ${limitSec}s`);

    for (const n of created) {
      assert.ok(!n.connections.includes(delayDest), `${sound} must stay dry (no delaySend)`);
      for (const v of n.expRampValues) {
        assert.ok(v > 0, `${sound} must never pass <= 0 to exponentialRamp`);
      }
    }

    for (const v of registeredVoices) v.stopFn();
    for (const n of created) {
      if (n.kind !== 'dest') assert.equal(n.disconnected, true, `${sound} stopFn must clean up ${n.kind}`);
    }
  }
});

test('same seed is deterministic and different seeds produce subtle variations', () => {
  const runA = createFakeAudioBus(1.0);
  const runB = createFakeAudioBus(1.0);
  const runC = createFakeAudioBus(1.0);
  playPlaceSfx(runA.bus, 'hammer', 0.9, 42);
  playPlaceSfx(runB.bus, 'hammer', 0.9, 42);
  playPlaceSfx(runC.bus, 'hammer', 0.9, 99);

  const sig = (nodes: FakeNode[]) =>
    nodes.filter((n) => n.kind === 'osc').map((n) => [n.startAt, n.stopAt, ...n.freqs]);
  assert.deepEqual(sig(runA.created), sig(runB.created));
  assert.notDeepEqual(sig(runA.created), sig(runC.created));
});

test('nothing throws without AudioContext, when muted/suspended/zero gain, or via headless AudioEngine', () => {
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
  const zeroGain = createFakeAudioBus(0, 'running', false);

  for (const sound of ALL_PLACE_SOUNDS) {
    assert.doesNotThrow(() => playPlaceSfx(emptyBus, sound, 1, 1));
    assert.doesNotThrow(() => playPlaceSfx(suspended.bus, sound, 1, 1));
    assert.doesNotThrow(() => playPlaceSfx(muted.bus, sound, 1, 1));
    assert.doesNotThrow(() => playPlaceSfx(zeroGain.bus, sound, 0, 1));
  }

  assert.equal(suspended.created.filter((n) => n.kind !== 'dest').length, 0);
  assert.equal(muted.created.filter((n) => n.kind !== 'dest').length, 0);
  assert.equal(zeroGain.created.filter((n) => n.kind !== 'dest').length, 0);

  const engine = new AudioEngine();
  for (const sound of ALL_PLACE_SOUNDS) {
    assert.doesNotThrow(() => engine.playPlace(sound, 480, 0.7, 5));
  }
});
