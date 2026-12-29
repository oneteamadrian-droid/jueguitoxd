/**
 * Bastion Procedural WebAudio Synth (`bastionAudioSynth.ts`):
 * - Purely deterministic procedural synthesis helpers for Act 1 Bastión & Rift cues.
 * - Damp concrete/iron convolution impulse, Amarra's 7-year iron bell, reversed rain
 *   Rift pulse, distinct human vs double-cadence Sahri breaths, Memoria del Barro
 *   muffled bedside-radio combat echo, and slow manual medkit cloth/clasp audio.
 * - Headless-safe: gracefully no-ops when `AudioContext` or destination is absent.
 */
import type { DeathRadioEchoClip, DeathRadioEchoEvent } from './audioStateDirector';

export type BreathCueKind = 'human_calm' | 'human_fear' | 'sahri_double';

const CONCRETE_IMPULSE_DEFAULT_SEC = 1.35;
const CONCRETE_IMPULSE_DEFAULT_DECAY = 2.9;

/** Deterministic Mulberry32 PRNG (never uses `Math.random()`). */
function makeDeterministicRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cachedNoiseByCtx = new WeakMap<AudioContext, AudioBuffer>();

function getSynthNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const existing = cachedNoiseByCtx.get(ctx);
  if (existing) return existing;
  const length = Math.max(1, Math.floor(ctx.sampleRate * 2.2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const next = makeDeterministicRng(0xba571041);
  for (let i = 0; i < length; i++) data[i] = next() * 2 - 1;
  cachedNoiseByCtx.set(ctx, buffer);
  return buffer;
}

function isEchoClip(x: readonly DeathRadioEchoEvent[] | DeathRadioEchoClip): x is DeathRadioEchoClip {
  return !Array.isArray(x);
}

function scheduleTone(
  ctx: AudioContext,
  dest: AudioNode,
  start: number,
  dur: number,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  peakGain: number,
  attackSec = 0,
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
  if (attackSec > 0) {
    g.gain.setValueAtTime(0.0005, start);
    g.gain.linearRampToValueAtTime(peakGain, start + attackSec);
  } else {
    g.gain.setValueAtTime(peakGain, start);
  }
  g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
  osc.connect(g); g.connect(dest);
  osc.start(start); osc.stop(start + dur + 0.02);
}

/** Pure deterministic concrete/iron impulse renderer (testable headless in Node). */
export function renderConcreteImpulseSamples(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  decay = CONCRETE_IMPULSE_DEFAULT_DECAY,
): void {
  const safeRate = Math.max(8000, sampleRate);
  const safeDecay = Number.isFinite(decay) && decay > 0.2 ? decay : CONCRETE_IMPULSE_DEFAULT_DECAY;
  const rngL = makeDeterministicRng(0x1947c0de);
  const rngR = makeDeterministicRng(0x2858d1ef);
  const tapsSec = [0.014, 0.029, 0.047, 0.071, 0.103];
  const tapGains = [0.52, 0.36, 0.24, 0.16, 0.1];

  const len = Math.min(left.length, right.length);
  for (let i = 0; i < len; i++) {
    const t = i / safeRate;
    const env = Math.exp(-t * safeDecay);
    const metallic =
      (Math.sin(2 * Math.PI * 336 * t) * 0.09 + Math.sin(2 * Math.PI * 612 * t) * 0.05) *
      Math.exp(-t * (safeDecay * 1.45));
    left[i] = Math.max(-1, Math.min(1, (rngL() * 2 - 1) * 0.34 * env + metallic));
    right[i] = Math.max(-1, Math.min(1, (rngR() * 2 - 1) * 0.34 * env - metallic * 0.85));
  }
  for (let i = 0; i < tapsSec.length; i++) {
    const idxL = Math.floor(tapsSec[i] * safeRate);
    const idxR = Math.floor((tapsSec[i] + 0.004) * safeRate);
    if (idxL < len) left[idxL] = Math.max(-1, Math.min(1, left[idxL] + tapGains[i]));
    if (idxR < len) right[idxR] = Math.max(-1, Math.min(1, right[idxR] + tapGains[i] * 0.92));
  }
}

/** Lightweight procedural convolution reverb impulse for damp Bastión concrete/iron acoustics. */
export function createConcreteImpulseBuffer(
  ctx: AudioContext | null,
  durationSec = CONCRETE_IMPULSE_DEFAULT_SEC,
  decay = CONCRETE_IMPULSE_DEFAULT_DECAY,
): AudioBuffer | null {
  if (!ctx || typeof ctx.createBuffer !== 'function') return null;
  const dur = Number.isFinite(durationSec) ? Math.max(0.2, Math.min(3.0, durationSec)) : CONCRETE_IMPULSE_DEFAULT_SEC;
  const length = Math.max(64, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  renderConcreteImpulseSamples(buffer.getChannelData(0), buffer.getChannelData(1), ctx.sampleRate, decay);
  return buffer;
}

function connectNoiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  start: number,
  dur: number,
  offsetSec: number,
  peakGain: number,
  filterType?: BiquadFilterType,
  freqHz?: number,
  q = 1,
): void {
  const src = ctx.createBufferSource();
  src.buffer = getSynthNoiseBuffer(ctx);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peakGain, start);
  g.gain.exponentialRampToValueAtTime(0.0005, start + dur);
  if (filterType && freqHz) {
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freqHz, start);
    f.Q.value = q;
    src.connect(f);
    f.connect(g);
  } else {
    src.connect(g);
  }
  g.connect(dest);
  src.start(start, offsetSec, dur + 0.01);
}

/** Deep inharmonic metallic iron bell (Amarra's 7-year bell). */
export function playAmarraBell(ctx: AudioContext | null, dest: AudioNode | null, now: number): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const start = Number.isFinite(now) ? now : ctx.currentTime;
  const baseHz = 112;
  const partials: readonly [number, number, number][] = [
    [0.5, 0.11, 3.4], [1.0, 0.14, 3.1], [1.183, 0.085, 2.5], [1.506, 0.06, 2.1],
    [2.0, 0.055, 1.85], [2.514, 0.036, 1.45], [3.011, 0.025, 1.1],
  ];

  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.setValueAtTime(2200, start);
  damp.frequency.exponentialRampToValueAtTime(420, start + 3.2);
  damp.connect(dest);

  for (let i = 0; i < partials.length; i++) {
    const [ratio, gain, dur] = partials[i];
    const hz = baseHz * ratio;
    scheduleTone(ctx, damp, start, dur, i % 2 === 0 ? 'sine' : 'triangle', hz, hz * 0.996, gain, 0.008);
  }
  connectNoiseBurst(ctx, damp, start, 0.065, 0.05, 0.12, 'bandpass', 1480, 3.6);
  return true;
}

/** Reverse-envelope filtered noise shimmer signaling Rift presence (rain rising upward). */
export function playReversedRainPulse(
  ctx: AudioContext | null,
  dest: AudioNode | null,
  now: number,
  intensity = 0.7,
): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const start = Number.isFinite(now) ? now : ctx.currentTime;
  const level = Number.isFinite(intensity) ? Math.max(0.1, Math.min(1, intensity)) : 0.7;
  const dur = 0.55 + level * 0.55;
  const peakAt = start + dur * 0.88;

  const src = ctx.createBufferSource();
  src.buffer = getSynthNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 3.2;
  bp.frequency.setValueAtTime(420, start);
  bp.frequency.exponentialRampToValueAtTime(1850 + level * 950, peakAt);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0006, start);
  g.gain.exponentialRampToValueAtTime(0.095 * level, peakAt);
  g.gain.linearRampToValueAtTime(0.0004, start + dur);
  src.connect(bp); bp.connect(g); g.connect(dest);
  src.start(start, 0.12, dur + 0.02);

  const shimmer = ctx.createOscillator();
  const sg = ctx.createGain();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(587.33, start);
  shimmer.frequency.exponentialRampToValueAtTime(1174.66, peakAt);
  sg.gain.setValueAtTime(0.0004, start);
  sg.gain.exponentialRampToValueAtTime(0.022 * level, peakAt);
  sg.gain.linearRampToValueAtTime(0.0004, start + dur);
  shimmer.connect(sg); sg.connect(dest);
  shimmer.start(start); shimmer.stop(start + dur + 0.02);
  return true;
}

function scheduleFormantBreath(
  ctx: AudioContext,
  dest: AudioNode,
  start: number,
  dur: number,
  f1Hz: number,
  f2Hz: number,
  q: number,
  gain: number,
  noiseOffsetSec: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = getSynthNoiseBuffer(ctx);
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.setValueAtTime(f1Hz, start);
  f1.Q.value = q;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.setValueAtTime(f2Hz, start);
  f2.Q.value = q * 1.15;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0005, start);
  env.gain.linearRampToValueAtTime(gain, start + dur * 0.34);
  env.gain.exponentialRampToValueAtTime(0.0005, start + dur);
  src.connect(f1); src.connect(f2);
  f1.connect(env); f2.connect(env);
  env.connect(dest);
  src.start(start, noiseOffsetSec, dur + 0.02);
}

/** Distinct human (`human_calm` / `human_fear`) vs double-cadence Sahri (`sahri_double`) breath formants. */
export function playBreathCue(
  ctx: AudioContext | null,
  dest: AudioNode | null,
  now: number,
  kind: BreathCueKind,
): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const start = Number.isFinite(now) ? now : ctx.currentTime;

  if (kind === 'human_calm') {
    scheduleFormantBreath(ctx, dest, start, 0.44, 520, 1340, 3.0, 0.045, 0.1);
    scheduleFormantBreath(ctx, dest, start + 0.48, 0.62, 460, 1180, 2.8, 0.036, 0.65);
    return true;
  }
  if (kind === 'human_fear') {
    scheduleFormantBreath(ctx, dest, start, 0.24, 790, 2060, 4.8, 0.068, 0.22);
    scheduleFormantBreath(ctx, dest, start + 0.27, 0.32, 690, 1840, 4.4, 0.052, 0.85);
    return true;
  }

  // `sahri_double`: paired double-cadence unison breath + hollow chest formant
  scheduleFormantBreath(ctx, dest, start, 0.17, 440, 1160, 6.0, 0.066, 0.3);
  scheduleFormantBreath(ctx, dest, start + 0.21, 0.22, 485, 1240, 6.2, 0.074, 0.9);
  scheduleTone(ctx, dest, start, 0.45, 'triangle', 168, 168, 0.022, 0.06);
  scheduleTone(ctx, dest, start + 0.2, 0.25, 'sine', 173.5, 173.5, 0.024, 0.05);
  return true;
}

/** Replays Memoria del Barro 2-second combat echo through narrow radio bandpass + vinyl/static crackle. */
export function playMuffledDeathRadioEcho(
  ctx: AudioContext | null,
  dest: AudioNode | null,
  now: number,
  eventsOrClip: readonly DeathRadioEchoEvent[] | DeathRadioEchoClip,
): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const clip = isEchoClip(eventsOrClip) ? eventsOrClip : null;
  const events = clip ? clip.events : (eventsOrClip as readonly DeathRadioEchoEvent[]);
  const start = Number.isFinite(now) ? now : ctx.currentTime;
  const lastMs = clip ? (clip.durationMs || 1200) : (events[events.length - 1]?.offsetMs ?? 1200);
  const clipDurSec = Math.max(0.8, Math.min(2.0, lastMs / 1000 + 0.35));

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(920, start);
  bp.Q.value = 2.4;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1680, start);
  const radioBus = ctx.createGain();
  radioBus.gain.setValueAtTime(0.001, start);
  radioBus.gain.linearRampToValueAtTime(0.68, start + 0.06);
  radioBus.gain.setValueAtTime(0.68, start + Math.max(0.12, clipDurSec - 0.18));
  radioBus.gain.exponentialRampToValueAtTime(0.0008, start + clipDurSec);
  bp.connect(lp); lp.connect(radioBus); radioBus.connect(dest);

  connectNoiseBurst(ctx, bp, start, clipDurSec, 0.04, 0.022, 'highpass', 1150, 1);

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const t = start + Math.max(0, Math.min(2.0, ev.offsetMs / 1000));
    const amp = Math.max(0.05, Math.min(1, ev.intensity));
    if (ev.kind === 'shot') scheduleTone(ctx, bp, t, 0.085, 'sawtooth', 240, 68, 0.095 * amp);
    else if (ev.kind === 'step') scheduleTone(ctx, bp, t, 0.07, 'sine', 112, 52, 0.065 * amp);
    else if (ev.kind === 'radio_crackle') scheduleTone(ctx, bp, t, 0.045, 'square', 1440, 1440, 0.04 * amp);
    else if (ev.kind === 'impact') connectNoiseBurst(ctx, bp, t, 0.09, (i * 0.13) % 1.2, 0.085 * amp);
    else scheduleFormantBreath(ctx, bp, t, 0.24, 620, 1520, 4.2, 0.045 * amp, (i * 0.17) % 1.1);
  }
  return true;
}

/** Tactile low cloth/clasp audio for slow manual medkit healing. */
export function playMedkitChannelCue(ctx: AudioContext | null, dest: AudioNode | null, now: number): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const start = Number.isFinite(now) ? now : ctx.currentTime;

  scheduleTone(ctx, dest, start, 0.028, 'triangle', 1720, 640, 0.052);
  const cloth = ctx.createBufferSource();
  cloth.buffer = getSynthNoiseBuffer(ctx);
  const clothFilter = ctx.createBiquadFilter();
  clothFilter.type = 'bandpass';
  clothFilter.frequency.setValueAtTime(620, start + 0.055);
  clothFilter.frequency.exponentialRampToValueAtTime(380, start + 0.29);
  clothFilter.Q.value = 1.9;
  const clothGain = ctx.createGain();
  clothGain.gain.setValueAtTime(0.0005, start + 0.05);
  clothGain.gain.linearRampToValueAtTime(0.058, start + 0.11);
  clothGain.gain.exponentialRampToValueAtTime(0.0006, start + 0.31);
  cloth.connect(clothFilter); clothFilter.connect(clothGain); clothGain.connect(dest);
  cloth.start(start + 0.05, 0.42, 0.28);
  scheduleTone(ctx, dest, start + 0.29, 0.07, 'sine', 152, 74, 0.044);
  return true;
}

export type DoorAmbienceCueKind = 'dry_dead_air' | 'warm_hum' | 'lamp_double_beat';

/** Subtle diegetic "Oído en la Puerta" cues synthesized behind a sealed bulkhead. */
export function playDoorAmbienceCue(
  ctx: AudioContext | null,
  dest: AudioNode | null,
  now: number,
  kind: DoorAmbienceCueKind,
): boolean {
  if (!ctx || !dest || ctx.state !== 'running') return false;
  const start = Number.isFinite(now) ? now : ctx.currentTime;
  if (kind === 'dry_dead_air') {
    connectNoiseBurst(ctx, dest, start, 0.55, 0.18, 0.018, 'highpass', 1850, 0.9);
    return true;
  }
  if (kind === 'warm_hum') {
    scheduleTone(ctx, dest, start, 0.65, 'sine', 100, 100, 0.032);
    scheduleTone(ctx, dest, start + 0.03, 0.58, 'triangle', 200, 198, 0.014);
    return true;
  }
  // lamp_double_beat: two quiet sodium ballast flickers paired with reversed rain behind a Rift bulkhead
  scheduleTone(ctx, dest, start, 0.055, 'sawtooth', 120, 112, 0.026);
  scheduleTone(ctx, dest, start + 0.24, 0.055, 'sawtooth', 118, 108, 0.024);
  return true;
}
