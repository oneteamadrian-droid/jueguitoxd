import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import { SeededRng } from '../SeededRng';
import { playFilteredSfx, playNoiseBurst, type AudioBusContext } from './audioUtils';
import {
  getRadioVoiceProfile,
  RADIO_BANDPASS_HIGH_HZ,
  RADIO_BANDPASS_LOW_HZ,
  RADIO_BREATH_PROFILES,
  type RadioBreathStepParams,
  type RadioSquelchParams,
  type RadioTailParams,
  type RadioVoiceSyllableParams,
} from './radioVoiceProfiles';

export type { RadioBreathStepParams, RadioSquelchParams, RadioTailParams, RadioVoiceSyllableParams };

/** Covers squelch open, living inhale (or Echo's silent gap), formant voice syllables and static/squelch close. */
export const RADIO_MUSIC_DUCK_MS = 1800;
export const RADIO_BREATH_START_MS = 60;
const RADIO_POST_BREATH_GAP_MS = 40;
const ECHO_SILENT_GAP_MS = 380;
const RADIO_POST_VOICE_GAP_MS = 35;
export const RADIO_KNOCK_GAP_MS = 140;
export const RADIO_ECHO_KNOCK_DELAY_MS = 900;

/** Strictly positive floor so `exponentialRampToValueAtTime` never receives 0. */
const ENV_EPSILON = 0.0005;
const FORMANT_F1_SUM_GAIN = 0.62;
const FORMANT_F2_SUM_GAIN = 0.38;
const SOFT_CLIP_SAMPLES = 256;

const softClipCurves = new Map<number, Float32Array<ArrayBuffer>>();

function getSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const key = Math.round(drive * 100);
  const cached = softClipCurves.get(key);
  if (cached) return cached;
  const curve = new Float32Array(SOFT_CLIP_SAMPLES);
  const safeDrive = Math.max(1, drive);
  const norm = Math.tanh(safeDrive);
  for (let i = 0; i < SOFT_CLIP_SAMPLES; i++) {
    const x = (i * 2) / (SOFT_CLIP_SAMPLES - 1) - 1;
    curve[i] = Math.tanh(x * safeDrive) / norm;
  }
  softClipCurves.set(key, curve);
  return curve;
}

function createFilter(ctx: AudioContext, type: BiquadFilterType, freqHz: number, q: number, atSec: number): BiquadFilterNode {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqHz, atSec);
  return filter;
}

function createGain(ctx: AudioContext, value: number): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

function connectChain(nodes: readonly AudioNode[], dest: AudioNode): void {
  for (let i = 0; i < nodes.length; i++) nodes[i].connect(nodes[i + 1] ?? dest);
}

function safeDisconnect(nodes: readonly AudioNode[]): void {
  for (const node of nodes) {
    try { node.disconnect(); } catch { /* Ignore already-disconnected nodes. */ }
  }
}

function silenceAndStop(
  ctx: AudioContext,
  gains: readonly GainNode[],
  sources: readonly AudioScheduledSourceNode[],
  nodes: readonly AudioNode[],
): void {
  const t = ctx.currentTime;
  for (const g of gains) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(ENV_EPSILON, t);
  }
  for (const src of sources) {
    try { src.stop(); } catch { /* Ignore already-stopped scheduled sources. */ }
  }
  safeDisconnect(nodes);
}

function noiseStartOffset(buffer: AudioBuffer, durationSec: number, ratio: number): number {
  return ratio * Math.min(0.45, Math.max(0, buffer.duration - durationSec - 0.05));
}

export interface RadioBreathTiming {
  readonly startMs: number;
  readonly durationMs: number;
  readonly voiceStartMs: number;
  readonly breathes: boolean;
}

export type RadioSfxStepKind = 'click' | 'breath' | 'voice' | 'tail' | 'knock';
export type RadioKnockMode = 'live' | 'echo_return';

export interface RadioSfxStep {
  readonly atMs: number;
  readonly durationMs: number;
  readonly kind: RadioSfxStepKind;
  readonly squelch?: RadioSquelchParams;
  readonly breath?: RadioBreathStepParams;
  readonly voice?: RadioVoiceSyllableParams;
  readonly tail?: RadioTailParams;
  readonly play: (bus: AudioBusContext) => void;
}

/** Shared audio/UI timeline for the pre-speech breath window (Echo keeps the same gap, silent). */
export function getRadioBreathTiming(speaker: RadioSpeakerId): RadioBreathTiming {
  const profile = RADIO_BREATH_PROFILES[speaker];
  const durationMs = profile ? profile.durationMs : ECHO_SILENT_GAP_MS;
  return {
    startMs: RADIO_BREATH_START_MS,
    durationMs,
    voiceStartMs: RADIO_BREATH_START_MS + durationMs + RADIO_POST_BREATH_GAP_MS,
    breathes: profile !== null,
  };
}

function scheduleSquelchBurst(
  ctx: AudioContext,
  noiseBuffer: AudioBuffer,
  dest: AudioNode,
  startAt: number,
  params: RadioSquelchParams,
  gainScale = 1,
): { src: AudioBufferSourceNode; gain: GainNode; nodes: AudioNode[] } {
  const durSec = params.durationMs / 1000;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = createFilter(ctx, 'bandpass', params.centerHz, params.q, startAt);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(ENV_EPSILON, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(ENV_EPSILON, params.gain * gainScale), startAt + Math.min(0.003, durSec * 0.2));
  gain.gain.exponentialRampToValueAtTime(ENV_EPSILON, startAt + durSec);
  const nodes: AudioNode[] = [src, filter, gain];
  connectChain(nodes, dest);
  src.start(startAt, noiseStartOffset(noiseBuffer, durSec, params.noiseOffsetRatio), durSec);
  return { src, gain, nodes };
}

/** Brief filtered-noise mic squelch click (12–22 ms) strictly inside the military radio passband. */
function playRadioSquelch(bus: AudioBusContext, params: RadioSquelchParams): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const { src, gain, nodes } = scheduleSquelchBurst(ctx, noiseBuffer, sfxGain, ctx.currentTime, params);
  src.onended = () => safeDisconnect(nodes);
  registerVoice?.(params.durationMs / 1000, () => silenceAndStop(ctx, [gain], [src], nodes));
}

/** Rising filtered-noise inhale for living speakers (`playNoiseBurst` only decays). */
function playRadioBreath(bus: AudioBusContext, params: RadioBreathStepParams): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const durSec = params.durationMs / 1000;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = createFilter(ctx, 'bandpass', params.freqStartHz, params.q, now);
  filter.frequency.linearRampToValueAtTime(params.freqEndHz, now + durSec);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(ENV_EPSILON, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(ENV_EPSILON, params.peakVolume), now + durSec * 0.82);
  gain.gain.exponentialRampToValueAtTime(ENV_EPSILON, now + durSec);
  const nodes: AudioNode[] = [src, filter, gain];
  connectChain(nodes, sfxGain);
  src.onended = () => safeDisconnect(nodes);
  registerVoice?.(durSec, () => silenceAndStop(ctx, [gain], [src], nodes));
  src.start(now, noiseStartOffset(noiseBuffer, durSec, params.noiseOffsetRatio), durSec);
}

/**
 * Procedural military-radio syllable:
 * sawtooth/triangle harmonic mix (+ optional tape flutter LFO) -> parallel dual formant bandpass
 * (F1 & F2, Q 3.5–6, gain-normalized) + gated voice-grit noise -> click-free ADSR ->
 * WaveShaper soft-clip -> 350–2800 Hz military radio passband -> existing radio bus.
 */
export function playRadioSyllable(bus: AudioBusContext, params: RadioVoiceSyllableParams): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const durSec = params.durationMs / 1000;
  const endAt = now + durSec;

  const sawOsc = ctx.createOscillator();
  sawOsc.type = 'sawtooth';
  sawOsc.frequency.setValueAtTime(params.f0StartHz, now);
  sawOsc.frequency.linearRampToValueAtTime(params.f0EndHz, endAt);

  const triOsc = ctx.createOscillator();
  triOsc.type = 'triangle';
  const triDetune = params.flutterHz > 0 ? 1 : 1.003;
  triOsc.frequency.setValueAtTime(params.f0StartHz * triDetune, now);
  triOsc.frequency.linearRampToValueAtTime(params.f0EndHz * triDetune, endAt);

  const sawGain = createGain(ctx, params.sawMix);
  const triGain = createGain(ctx, 1 - params.sawMix);
  const sourceBus = createGain(ctx, 1);
  connectChain([sawOsc, sawGain], sourceBus);
  connectChain([triOsc, triGain], sourceBus);

  const oscillators: OscillatorNode[] = [sawOsc, triOsc];
  const sources: AudioScheduledSourceNode[] = [sawOsc, triOsc];
  const nodes: AudioNode[] = [sawOsc, triOsc, sawGain, triGain, sourceBus];

  if (params.flutterHz > 0 && params.flutterDepthHz > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(params.flutterHz, now);
    const lfoGain = createGain(ctx, params.flutterDepthHz);
    lfo.connect(lfoGain);
    lfoGain.connect(sawOsc.frequency);
    lfoGain.connect(triOsc.frequency);
    oscillators.push(lfo);
    sources.push(lfo);
    nodes.push(lfo, lfoGain);
  }

  // Parallel dual formant bandpass filters (gain-normalized 0.62 + 0.38 = 1.0).
  const f1 = createFilter(ctx, 'bandpass', params.f1Hz, params.formantQ, now);
  const f1Gain = createGain(ctx, FORMANT_F1_SUM_GAIN);
  const f2 = createFilter(ctx, 'bandpass', params.f2Hz, Math.min(6, params.formantQ * 1.06), now);
  const f2Gain = createGain(ctx, FORMANT_F2_SUM_GAIN);
  const voiceSum = createGain(ctx, 1);
  connectChain([sourceBus, f1, f1Gain], voiceSum);
  connectChain([sourceBus, f2, f2Gain], voiceSum);
  nodes.push(f1, f1Gain, f2, f2Gain, voiceSum);

  // Subtle gated voice-grit noise (fed BEFORE ADSR so grit tracks syllable envelope).
  if (noiseBuffer && params.gritLevel > 0) {
    const gritSrc = ctx.createBufferSource();
    gritSrc.buffer = noiseBuffer;
    const gritFilter = createFilter(ctx, 'bandpass', params.f2Hz, 2.2, now);
    const gritGain = createGain(ctx, params.gritLevel);
    connectChain([gritSrc, gritFilter, gritGain], voiceSum);
    sources.push(gritSrc);
    nodes.push(gritSrc, gritFilter, gritGain);
    gritSrc.start(now, noiseStartOffset(noiseBuffer, durSec, params.noiseOffsetRatio), durSec);
  }

  // Click-free ADSR envelope (strictly >= ENV_EPSILON for every exponential ramp).
  const envGain = ctx.createGain();
  const peak = Math.max(ENV_EPSILON * 2, params.gain);
  const sustain = Math.max(ENV_EPSILON * 1.5, peak * 0.72);
  const attack = Math.min(0.014, durSec * 0.16);
  const decay = Math.min(0.024, durSec * 0.22);
  const releaseStart = Math.max(now + attack + decay, endAt - Math.min(0.022, durSec * 0.24));
  envGain.gain.setValueAtTime(ENV_EPSILON, now);
  envGain.gain.linearRampToValueAtTime(peak, now + attack);
  envGain.gain.exponentialRampToValueAtTime(sustain, now + attack + decay);
  envGain.gain.setValueAtTime(sustain, releaseStart);
  envGain.gain.exponentialRampToValueAtTime(ENV_EPSILON, endAt);

  // Soft-clip coloration followed by 350–2800 Hz military radio passband.
  const shaper = ctx.createWaveShaper();
  shaper.curve = getSoftClipCurve(params.drive);
  shaper.oversample = '2x';
  const radioHp = createFilter(ctx, 'highpass', RADIO_BANDPASS_LOW_HZ, 0.85, now);
  const radioLp = createFilter(ctx, 'lowpass', RADIO_BANDPASS_HIGH_HZ, 0.85, now);
  connectChain([voiceSum, envGain, shaper, radioHp, radioLp], sfxGain);
  nodes.push(envGain, shaper, radioHp, radioLp);

  sawOsc.onended = () => safeDisconnect(nodes);
  registerVoice?.(durSec, () => silenceAndStop(ctx, [envGain], sources, nodes));
  for (const osc of oscillators) {
    osc.start(now);
    osc.stop(endAt + 0.008);
  }
}

/** Carrier static tail (350–2800 Hz) plus brief closing filtered-noise mic squelch click (12–22 ms). */
function playRadioTail(bus: AudioBusContext, params: RadioTailParams): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const tailSec = params.durationMs / 1000;
  const squelchStart = now + Math.max(0.015, tailSec - params.squelch.durationMs / 1000);

  const tailSrc = ctx.createBufferSource();
  tailSrc.buffer = noiseBuffer;
  const radioHp = createFilter(ctx, 'highpass', RADIO_BANDPASS_LOW_HZ, 0.85, now);
  const tailBand = createFilter(ctx, 'bandpass', params.staticCenterHz, params.staticQ, now);
  const radioLp = createFilter(ctx, 'lowpass', RADIO_BANDPASS_HIGH_HZ, 0.85, now);
  const tailGain = ctx.createGain();
  tailGain.gain.setValueAtTime(ENV_EPSILON, now);
  tailGain.gain.linearRampToValueAtTime(Math.max(ENV_EPSILON, params.staticLevel), now + Math.min(0.012, tailSec * 0.15));
  tailGain.gain.exponentialRampToValueAtTime(ENV_EPSILON, now + tailSec);
  const tailNodes: AudioNode[] = [tailSrc, radioHp, tailBand, radioLp, tailGain];
  connectChain(tailNodes, sfxGain);

  const sq = scheduleSquelchBurst(ctx, noiseBuffer, sfxGain, squelchStart, params.squelch, 0.85);
  const allNodes: AudioNode[] = [...tailNodes, ...sq.nodes];
  tailSrc.onended = () => safeDisconnect(allNodes);
  registerVoice?.(tailSec, () => silenceAndStop(ctx, [tailGain, sq.gain], [tailSrc, sq.src], allNodes));
  tailSrc.start(now, noiseStartOffset(noiseBuffer, tailSec, params.noiseOffsetRatio), tailSec);
}

/** Rising breath-only step for living speakers (`null` for Echo, which never breathes). */
export function buildRadioBreathStep(speaker: RadioSpeakerId): RadioSfxStep | null {
  const breath = RADIO_BREATH_PROFILES[speaker];
  if (!breath) return null;
  const params: RadioBreathStepParams = { speaker, ...breath, noiseOffsetRatio: new SeededRng(`radio-breath:${speaker}`).next() };
  return { atMs: 0, durationMs: breath.durationMs, kind: 'breath', breath: params, play: (bus) => playRadioBreath(bus, params) };
}

/**
 * Pure deterministic schedule for one military-radio transmission:
 * mic open squelch, living inhale (or Echo's silent gap), procedural formant-filtered voice
 * syllables, and carrier static + mic close squelch.
 * `voiceAs` selects 100% of voice/squelch/tail parameters from the target speaker while
 * preserving the real speaker's breath rule (zero bleed from Echo).
 */
export function buildRadioCommSteps(speaker: RadioSpeakerId, voiceAs?: RadioSpeakerId): RadioSfxStep[] {
  const voiceSpeaker = voiceAs ?? speaker;
  const profile = getRadioVoiceProfile(voiceSpeaker);
  const voiceRng = new SeededRng(`radio-voice:${voiceSpeaker}`);
  const breath = RADIO_BREATH_PROFILES[speaker];
  const timing = getRadioBreathTiming(speaker);

  const openSquelch: RadioSquelchParams = {
    voiceSpeaker, durationMs: profile.squelchClickMs, centerHz: profile.squelchCenterHz,
    q: 2.6, gain: profile.squelchGain, noiseOffsetRatio: voiceRng.next(),
  };
  const steps: RadioSfxStep[] = [
    { atMs: 0, durationMs: openSquelch.durationMs, kind: 'click', squelch: openSquelch, play: (bus) => playRadioSquelch(bus, openSquelch) },
  ];

  if (breath) {
    const breathParams: RadioBreathStepParams = { speaker, ...breath, noiseOffsetRatio: new SeededRng(`radio-breath:${speaker}`).next() };
    steps.push({ atMs: timing.startMs, durationMs: breath.durationMs, kind: 'breath', breath: breathParams, play: (bus) => playRadioBreath(bus, breathParams) });
  }

  let voiceEndMs = timing.voiceStartMs;
  for (const syl of profile.syllables) {
    const voiceParams: RadioVoiceSyllableParams = {
      voiceSpeaker, f0StartHz: syl.f0StartHz, f0EndHz: syl.f0EndHz, durationMs: syl.durationMs,
      f1Hz: Math.round(profile.formantsHz[0] * syl.formantShift),
      f2Hz: Math.round(profile.formantsHz[1] * syl.formantShift),
      formantQ: profile.formantQ, sawMix: profile.sawMix, gritLevel: profile.gritLevel,
      drive: profile.drive, gain: +(profile.voiceGain * syl.emphasis).toFixed(4),
      flutterHz: profile.flutterHz, flutterDepthHz: profile.flutterDepthHz, noiseOffsetRatio: voiceRng.next(),
    };
    const atMs = timing.voiceStartMs + syl.offsetMs;
    voiceEndMs = Math.max(voiceEndMs, atMs + syl.durationMs);
    steps.push({ atMs, durationMs: syl.durationMs, kind: 'voice', voice: voiceParams, play: (bus) => playRadioSyllable(bus, voiceParams) });
  }

  const closeSquelch: RadioSquelchParams = {
    voiceSpeaker, durationMs: profile.squelchClickMs, centerHz: Math.round(profile.squelchCenterHz * 0.92),
    q: 2.8, gain: profile.squelchGain, noiseOffsetRatio: voiceRng.next(),
  };
  const tailParams: RadioTailParams = {
    voiceSpeaker, durationMs: profile.tailDurationMs, staticLevel: profile.tailStaticLevel,
    staticCenterHz: profile.tailStaticHz, staticQ: profile.flutterHz > 0 ? 1.5 : 0.95,
    squelch: closeSquelch, noiseOffsetRatio: voiceRng.next(),
  };
  steps.push({ atMs: voiceEndMs + RADIO_POST_VOICE_GAP_MS, durationMs: tailParams.durationMs, kind: 'tail', tail: tailParams, play: (bus) => playRadioTail(bus, tailParams) });
  return steps;
}

/** Two dry handheld-mic knocks (~140 ms apart), or Echo's muffled ~900 ms playback without breath. */
export function buildRadioKnockSteps(mode: RadioKnockMode = 'live'): RadioSfxStep[] {
  const baseAtMs = mode === 'echo_return' ? RADIO_ECHO_KNOCK_DELAY_MS : 0;
  const tapDurationMs = mode === 'echo_return' ? 80 : 42;
  const playTap = (bus: AudioBusContext, weight: number): void => {
    if (mode === 'echo_return') {
      playFilteredSfx(bus, 210, 0.044, 'triangle', 0.04 * weight, 540, 72, 'bandpass', 3.4);
      playNoiseBurst(bus, 0.024, 0.024 * weight, 720, 'bandpass', 3.0);
      playNoiseBurst(bus, 0.08, 0.012 * weight, 1450, 'bandpass', 1.8);
      return;
    }
    playFilteredSfx(bus, 210, 0.042, 'triangle', 0.075 * weight, 920, 72, 'bandpass', 2.0);
    playNoiseBurst(bus, 0.018, 0.05 * weight, 1750, 'bandpass', 2.4);
  };
  return [
    { atMs: baseAtMs, durationMs: tapDurationMs, kind: 'knock', play: (bus) => playTap(bus, 1) },
    { atMs: baseAtMs + RADIO_KNOCK_GAP_MS, durationMs: tapDurationMs, kind: 'knock', play: (bus) => playTap(bus, 0.94) },
  ];
}
