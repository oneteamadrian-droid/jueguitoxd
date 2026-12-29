import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUDIO_ACT_IDS,
  AUDIO_MUSIC_STATES,
  AudioStateDirector,
  COMBAT_ECHO_MAX_EVENTS,
  COMBAT_ECHO_WINDOW_MS,
  MAX_SILENCES_PER_ACT,
  MAX_SAHRI_BREATH_BPM,
  MIN_SAHRI_BREATH_BPM,
  REFUGE_ACT_MOTIFS,
  isAudioMusicState,
  resolveRefugeActMotif,
  type AudioMusicState,
} from './audioStateDirector';
import { AdaptiveMusicLayers } from './adaptiveMusicLayers';
import {
  createConcreteImpulseBuffer,
  playAmarraBell,
  playBreathCue,
  playMedkitChannelCue,
  playMuffledDeathRadioEcho,
  playReversedRainPulse,
  renderConcreteImpulseSamples,
} from './bastionAudioSynth';
import { AudioEngine } from '../engine/AudioEngine';
import type { AudioBusContext } from '../engine/audio/audioUtils';
import { BIOME_MUSIC_PROFILES } from '../engine/audio/musicProfiles';

interface RecordedParamCall {
  op: 'cancel' | 'set' | 'linear' | 'exp';
  value?: number;
  time: number;
}

interface MockAudioRecorder {
  ctx: AudioContext;
  dest: AudioNode;
  oscillators: { type: OscillatorType; startAt: number; stopAt: number }[];
  bufferSources: { startAt: number; duration: number }[];
  filters: { type: BiquadFilterType; freqCalls: RecordedParamCall[] }[];
  gains: { value: number; calls: RecordedParamCall[] }[];
  advanceTime(sec: number): void;
}

function createMockAudioContext(): MockAudioRecorder {
  let currentTime = 10;
  const oscillators: MockAudioRecorder['oscillators'] = [];
  const bufferSources: MockAudioRecorder['bufferSources'] = [];
  const filters: MockAudioRecorder['filters'] = [];
  const gains: MockAudioRecorder['gains'] = [];

  const makeParam = (initial: number, calls: RecordedParamCall[]): AudioParam => ({
    value: initial,
    cancelScheduledValues: (t: number) => {
      calls.push({ op: 'cancel', time: t });
      return {} as AudioParam;
    },
    setValueAtTime: (v: number, t: number) => {
      calls.push({ op: 'set', value: v, time: t });
      return {} as AudioParam;
    },
    linearRampToValueAtTime: (v: number, t: number) => {
      calls.push({ op: 'linear', value: v, time: t });
      return {} as AudioParam;
    },
    exponentialRampToValueAtTime: (v: number, t: number) => {
      calls.push({ op: 'exp', value: v, time: t });
      return {} as AudioParam;
    },
  } as unknown as AudioParam);

  const dest = { connect: () => dest, disconnect: () => undefined } as unknown as AudioNode;

  const ctx = {
    sampleRate: 24000,
    state: 'running' as AudioContextState,
    get currentTime() { return currentTime; },
    createBuffer: (channels: number, length: number, sampleRate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: (idx: number) => data[idx],
      } as unknown as AudioBuffer;
    },
    createGain: () => {
      const rec = { value: 1, calls: [] as RecordedParamCall[] };
      gains.push(rec);
      const param = makeParam(1, rec.calls);
      Object.defineProperty(param, 'value', {
        get: () => rec.value,
        set: (v: number) => { rec.value = v; },
      });
      return { gain: param, connect: () => undefined, disconnect: () => undefined } as unknown as GainNode;
    },
    createBiquadFilter: () => {
      const rec = { type: 'lowpass' as BiquadFilterType, freqCalls: [] as RecordedParamCall[] };
      filters.push(rec);
      const node = {
        get type() { return rec.type; },
        set type(t: BiquadFilterType) { rec.type = t; },
        frequency: makeParam(1000, rec.freqCalls),
        Q: makeParam(1, []),
        connect: () => undefined,
        disconnect: () => undefined,
      };
      return node as unknown as BiquadFilterNode;
    },
    createOscillator: () => {
      const rec = { type: 'sine' as OscillatorType, startAt: -1, stopAt: -1 };
      oscillators.push(rec);
      return {
        get type() { return rec.type; },
        set type(t: OscillatorType) { rec.type = t; },
        frequency: makeParam(440, []),
        connect: () => undefined,
        start: (t = 0) => { rec.startAt = t; },
        stop: (t = 0) => { rec.stopAt = t; },
      } as unknown as OscillatorNode;
    },
    createBufferSource: () => {
      const rec = { startAt: -1, duration: 0 };
      bufferSources.push(rec);
      return {
        buffer: null,
        connect: () => undefined,
        start: (t = 0, _offset = 0, dur = 0) => { rec.startAt = t; rec.duration = dur; },
        stop: () => undefined,
      } as unknown as AudioBufferSourceNode;
    },
  } as unknown as AudioContext;

  return {
    ctx,
    dest,
    oscillators,
    bufferSources,
    filters,
    gains,
    advanceTime: (sec: number) => { currentTime += sec; },
  };
}

test('all 6 canonical music states produce distinct layer gain curves and contracts', () => {
  const director = new AudioStateDirector();
  assert.deepEqual(AUDIO_MUSIC_STATES, ['exploration', 'squad', 'horde', 'terror', 'refuge', 'loss']);
  for (const s of AUDIO_MUSIC_STATES) assert.equal(isAudioMusicState(s), true);
  assert.equal(isAudioMusicState('explore'), false);

  // 1. Exploration: low ambient bed mixed with rain/metal/wind
  const explore = director.setState('exploration', 'act_1_bastion');
  assert.ok(explore.layers.exploration > 0 && explore.layers.exploration < 0.6);
  assert.equal(explore.layers.combat, 0);
  assert.equal(explore.layers.climax, 0);
  assert.ok(explore.layers.ambienceBed >= 0.8);
  assert.equal(explore.hardCut, false);

  // 2. Squad: dry percussion synced dynamically to Sahri squad breathing BPM
  director.setSahriBreathCadence(120);
  const squad = director.setState('squad');
  assert.equal(squad.sahriBpm, 120);
  assert.equal(squad.squadBeatMs, 500);
  assert.ok(squad.layers.combat >= 0.8 && squad.layers.climax === 0);
  assert.equal(director.setSahriBreathCadence(10).sahriBpm, MIN_SAHRI_BREATH_BPM);
  assert.equal(director.setSahriBreathCadence(999).sahriBpm, MAX_SAHRI_BREATH_BPM);

  // 3. Horde: full intense layers
  const horde = director.setState('horde');
  assert.equal(horde.layers.combat, 1);
  assert.equal(horde.layers.climax, 1);
  assert.ok(horde.layers.exploration > 0);

  // 4. Terror: progressive layer-by-layer withdrawal leaving footsteps & Tres's breathing prominent
  const t0 = director.setState('terror');
  const t1 = director.advanceTerrorWithdrawal(2.1);
  const t2 = director.advanceTerrorWithdrawal(2.1);
  const t3 = director.advanceTerrorWithdrawal(3.0);
  const energy = (g: typeof t0.layers) => g.exploration + g.combat + g.climax;
  assert.equal(t0.terrorStage, 0);
  assert.equal(t1.terrorStage, 1);
  assert.equal(t2.terrorStage, 2);
  assert.equal(t3.terrorStage, 3);
  assert.ok(energy(t0.layers) > energy(t1.layers));
  assert.ok(energy(t1.layers) > energy(t2.layers));
  assert.ok(energy(t2.layers) > energy(t3.layers));
  assert.ok(energy(t3.layers) > 0, 'terror keeps near-silence rather than hard 0 cut');
  assert.equal(t3.layers.combat, 0);
  assert.equal(t3.layers.climax, 0);
  assert.equal(t3.leaveFootstepsAndBreath, true);

  // 5. Refuge: warm, safe, distinct motif per actId (act_1_bastion..act_5_throne)
  const seenLabels = new Set<string>();
  const seenChords = new Set<string>();
  for (const actId of AUDIO_ACT_IDS) {
    const ref = director.setState('refuge', actId);
    assert.equal(ref.actId, actId);
    assert.ok(ref.layers.refuge >= 0.8);
    assert.equal(ref.layers.combat, 0);
    assert.equal(ref.layers.climax, 0);
    assert.deepEqual(ref.refugeMotif, REFUGE_ACT_MOTIFS[actId]);
    seenLabels.add(ref.refugeMotif.label);
    seenChords.add(ref.refugeMotif.chordHz.join(','));
  }
  assert.equal(seenLabels.size, 5);
  assert.equal(seenChords.size, 5);
  assert.equal(resolveRefugeActMotif('unknown_act').actId, 'act_1_bastion');

  // 6. Loss: hard-cut immediate silence with NO sad chord
  const loss = director.setState('loss');
  assert.equal(loss.hardCut, true);
  assert.equal(loss.fadeSec, 0);
  assert.equal(loss.layers.exploration, 0);
  assert.equal(loss.layers.combat, 0);
  assert.equal(loss.layers.climax, 0);
  assert.equal(loss.layers.refuge, 0);
  assert.equal(loss.layers.ambienceBed, 0);
});

test('2-silences-per-act budget enforces strict cap of 2 and isolates/resets per act', () => {
  assert.equal(MAX_SILENCES_PER_ACT, 2);
  const director = new AudioStateDirector();

  assert.equal(director.getRemainingActSilences('act_1_bastion'), 2);
  assert.equal(director.tryConsumeActSilence('act_1_bastion', 'amarra_bell_drop'), true);
  assert.equal(director.getRemainingActSilences('act_1_bastion'), 1);
  assert.equal(director.getSnapshot().silenceActive, true);

  assert.equal(director.tryConsumeActSilence('act_1_bastion', 'corridor_reveal'), true);
  assert.equal(director.getRemainingActSilences('act_1_bastion'), 0);

  // 3rd silence in same act MUST be rejected
  assert.equal(director.tryConsumeActSilence('act_1_bastion', 'third_attempt'), false);
  assert.equal(director.getRemainingActSilences('act_1_bastion'), 0);
  assert.deepEqual(director.getConsumedSilenceReasons('act_1_bastion'), [
    'amarra_bell_drop',
    'corridor_reveal',
  ]);

  // New act has its own fresh 2-silence budget
  assert.equal(director.getRemainingActSilences('act_2_crucible'), 2);
  assert.equal(director.tryConsumeActSilence('act_2_crucible', 'furnace_cut'), true);
  assert.equal(director.getRemainingActSilences('act_2_crucible'), 1);

  // Resetting act 1 leaves act 2 untouched
  director.resetActSilenceBudget('act_1_bastion');
  assert.equal(director.getRemainingActSilences('act_1_bastion'), 2);
  assert.equal(director.getRemainingActSilences('act_2_crucible'), 1);

  // Full reset restores all acts
  director.resetActSilenceBudget();
  assert.equal(director.getRemainingActSilences('act_2_crucible'), 2);
});

test('Memoria del Barro 2-second ring buffer trims stale events, caps size, and consumes once', () => {
  assert.equal(COMBAT_ECHO_WINDOW_MS, 2000);
  const director = new AudioStateDirector();

  director.recordCombatEchoEvent('step', 1000, 0.5);
  director.recordCombatEchoEvent('shot', 2400, 0.9);
  director.recordCombatEchoEvent('impact', 3100, 0.85);
  director.recordCombatEchoEvent('radio_crackle', 3600, 0.4);
  director.recordCombatEchoEvent('breath', 4000, 0.75);

  // At t=4000, cutoff is 2000ms -> event at t=1000 is pruned; 4 events remain
  const buffered = director.getBufferedCombatEchoEvents(4000);
  assert.equal(buffered.length, 4);
  assert.deepEqual(
    buffered.map((e) => e.kind),
    ['shot', 'impact', 'radio_crackle', 'breath'],
  );

  // Snapshot on death normalizes offsets within [0, 2000]
  const captured = director.captureDeathRadioEcho(4200);
  assert.equal(captured.events.length, 4);
  assert.ok(captured.durationMs <= 2000 && captured.durationMs > 0);
  for (const ev of captured.events) {
    assert.ok(ev.offsetMs >= 0 && ev.offsetMs <= 2000);
  }
  assert.equal(director.hasPendingDeathRadioEcho(), true);

  // Consumed exactly once upon waking at Mara's bedside radio
  const firstConsume = director.consumeDeathRadioEcho();
  assert.deepEqual(firstConsume, captured);
  assert.equal(director.hasPendingDeathRadioEcho(), false);
  assert.equal(director.consumeDeathRadioEcho(), null);

  // Ring buffer hard-caps length (zero unbounded growth)
  for (let i = 0; i < COMBAT_ECHO_MAX_EVENTS + 40; i++) {
    director.recordCombatEchoEvent('shot', 10000 + i * 5, 0.8);
  }
  assert.equal(director.getBufferedCombatEchoEvents(10600).length, COMBAT_ECHO_MAX_EVENTS);
});

test('bastionAudioSynth is deterministic, headless-safe, and schedules expected WebAudio graphs', () => {
  // Deterministic concrete impulse math
  const l1 = new Float32Array(2400);
  const r1 = new Float32Array(2400);
  const l2 = new Float32Array(2400);
  const r2 = new Float32Array(2400);
  renderConcreteImpulseSamples(l1, r1, 24000);
  renderConcreteImpulseSamples(l2, r2, 24000);
  assert.deepEqual(l1, l2);
  assert.deepEqual(r1, r2);
  let energy = 0;
  for (let i = 0; i < l1.length; i++) {
    assert.ok(Number.isFinite(l1[i]) && Math.abs(l1[i]) <= 1);
    assert.ok(Number.isFinite(r1[i]) && Math.abs(r1[i]) <= 1);
    energy += Math.abs(l1[i]);
  }
  assert.ok(energy > 1);

  // Headless null no-ops
  assert.equal(createConcreteImpulseBuffer(null), null);
  assert.equal(playAmarraBell(null, null, 0), false);
  assert.equal(playReversedRainPulse(null, null, 0, 0.8), false);
  assert.equal(playBreathCue(null, null, 0, 'sahri_double'), false);
  assert.equal(playMuffledDeathRadioEcho(null, null, 0, []), false);
  assert.equal(playMedkitChannelCue(null, null, 0), false);

  // With mock AudioContext: verify all synth routines schedule cleanly
  const mock = createMockAudioContext();
  const impulse = createConcreteImpulseBuffer(mock.ctx, 1.0);
  assert.ok(impulse !== null && impulse.numberOfChannels === 2);

  assert.equal(playAmarraBell(mock.ctx, mock.dest, 10), true);
  assert.ok(mock.oscillators.length >= 7, 'Amarra bell schedules 7 inharmonic partials');

  const oscBeforeRain = mock.oscillators.length;
  assert.equal(playReversedRainPulse(mock.ctx, mock.dest, 12, 0.9), true);
  assert.ok(mock.oscillators.length > oscBeforeRain);

  const srcBeforeBreath = mock.bufferSources.length;
  assert.equal(playBreathCue(mock.ctx, mock.dest, 14, 'human_calm'), true);
  assert.equal(playBreathCue(mock.ctx, mock.dest, 16, 'human_fear'), true);
  assert.equal(playBreathCue(mock.ctx, mock.dest, 18, 'sahri_double'), true);
  assert.equal(mock.bufferSources.length - srcBeforeBreath, 6, '2 formant breath phases per cue');

  const filtersBeforeRadio = mock.filters.length;
  assert.equal(
    playMuffledDeathRadioEcho(mock.ctx, mock.dest, 20, [
      { kind: 'shot', offsetMs: 120, intensity: 0.9 },
      { kind: 'step', offsetMs: 420, intensity: 0.6 },
      { kind: 'impact', offsetMs: 780, intensity: 0.85 },
      { kind: 'radio_crackle', offsetMs: 1100, intensity: 0.5 },
      { kind: 'breath', offsetMs: 1500, intensity: 0.7 },
    ]),
    true,
  );
  assert.ok(
    mock.filters.slice(filtersBeforeRadio).some((f) => f.type === 'bandpass'),
    'Death radio echo routes through narrow bandpass filter',
  );
  assert.equal(playMedkitChannelCue(mock.ctx, mock.dest, 23), true);
});

test('AdaptiveMusicLayers and AudioEngine wire 6-state director, loss hard-cut, and headless API cleanly', () => {
  const mock = createMockAudioContext();
  const musicGain = mock.ctx.createGain();
  const bus: AudioBusContext = {
    ctx: mock.ctx,
    sfxGain: mock.dest,
    musicGain,
    delaySend: null,
    noiseBuffer: mock.ctx.createBuffer(1, 24000, 24000),
    muted: false,
    musicMuted: false,
  };
  const layers = new AdaptiveMusicLayers(bus);
  layers.attach(mock.ctx, musicGain);

  const director = new AudioStateDirector();
  const squadSnap = director.setSahriBreathCadence(120);
  layers.applyDirectorSnapshot(director.setState('squad'));
  assert.equal(layers.musicState, 'squad');
  assert.equal(squadSnap.sahriBpm, 120);

  // Legacy setTier must not clobber active 6-state director override
  layers.setTier('exploration');
  assert.equal(layers.musicState, 'squad');

  const oscBeforeSquad = mock.oscillators.length;
  layers.scheduleStep(0, BIOME_MUSIC_PROFILES.tech, 0);
  assert.ok(mock.oscillators.length > oscBeforeSquad, 'squad schedules dry BPM percussion');

  // Refuge schedules warm act-specific chord motif
  layers.applyDirectorSnapshot(director.setState('refuge', 'act_3_veil'));
  assert.equal(layers.isRefugeAudible(), true);
  const oscBeforeRefuge = mock.oscillators.length;
  layers.scheduleStep(0, BIOME_MUSIC_PROFILES.tech, 0);
  assert.ok(mock.oscillators.length > oscBeforeRefuge);

  // Loss hard-cuts ALL layers immediately to 0 with no ramp and schedules nothing
  layers.applyDirectorSnapshot(director.setState('loss'));
  assert.equal(layers.isLayerAudible('exploration'), false);
  assert.equal(layers.isLayerAudible('combat'), false);
  assert.equal(layers.isLayerAudible('climax'), false);
  assert.equal(layers.isRefugeAudible(), false);
  const layerGains = mock.gains.slice(1, 5);
  for (const g of layerGains) {
    const last = g.calls[g.calls.length - 1];
    assert.equal(last.op, 'set');
    assert.equal(last.value, 0);
  }
  const oscBeforeLoss = mock.oscillators.length;
  layers.scheduleStep(0, BIOME_MUSIC_PROFILES.tech, 3);
  assert.equal(mock.oscillators.length, oscBeforeLoss, 'loss schedules zero notes (no sad chord)');
  layers.dispose();

  // Headless AudioEngine integration smoke & contract verification
  const engine = new AudioEngine();
  const states: AudioMusicState[] = ['exploration', 'squad', 'horde', 'terror', 'refuge', 'loss'];
  for (const st of states) {
    engine.setMusicState(st, 'act_1_bastion');
    assert.equal(engine.getMusicDirectorState().state, st);
  }
  assert.equal(engine.setSahriBreathCadence(104), 104);
  assert.equal(engine.triggerActSilence('act_1_bastion', 'first'), true);
  assert.equal(engine.triggerActSilence('act_1_bastion', 'second'), true);
  assert.equal(engine.triggerActSilence('act_1_bastion', 'third'), false);
  assert.equal(engine.getRemainingActSilences('act_1_bastion'), 0);
  engine.resetActSilenceBudget('act_1_bastion');
  assert.equal(engine.getRemainingActSilences('act_1_bastion'), 2);

  // Legacy 3-arg setMusicState overload remains intact
  engine.setMusicState('explore', 'tech', false);

  // Headless synth cues no-op safely without throwing
  assert.equal(engine.playAmarraBell(), false);
  assert.equal(engine.playReversedRainPulse(0.8), false);
  assert.equal(engine.playBreathCue('human_fear'), false);
  assert.equal(engine.playBreathCue('sahri_double'), false);
  assert.equal(engine.playMedkitChannelCue(), false);

  // Combat echo capture & single-shot consumption through AudioEngine
  engine.recordCombatEchoEvent('shot', 0.9, 5000);
  engine.recordCombatEchoEvent('breath', 0.6, 5400);
  const clip = engine.captureDeathRadioEcho(5600);
  assert.equal(clip.events.length, 2);
  assert.equal(engine.playDeathRadioEcho(), false); // headless returns false after consuming
  assert.equal(engine.playDeathRadioEcho(), false); // already consumed
});
