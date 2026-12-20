import { FEEL } from '../../data/feel';
import { SeededRng } from '../SeededRng';

/** Strictly cosmetic audio PRNG; never shared with simulation RNG. */
const audioCosmeticRng = new SeededRng('audio-cosmetic-fx');

export interface AudioBusContext {
  readonly ctx: AudioContext | null;
  readonly sfxGain: AudioNode | null;
  readonly musicGain: GainNode | null;
  readonly delaySend: GainNode | null;
  readonly noiseBuffer: AudioBuffer | null;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly pitchScale?: number;
  readonly registerVoice?: (durationSec: number, stopFn: () => void) => void;
}

/** Applies subtle organic volume variation (±10% from FEEL) so rapid bursts never sound robotic. */
export function jitterVolume(baseVolume: number): number {
  const span = FEEL.audio.volumeJitterMax - FEEL.audio.volumeJitterMin;
  return baseVolume * (FEEL.audio.volumeJitterMin + audioCosmeticRng.next() * span);
}

/** Returns a random pitch multiplier centered at 1.0 using a FEEL jitter spread. */
export function jitterPitch(spread: number = FEEL.audio.pitchJitterMedium): number {
  return 1 + (audioCosmeticRng.next() * 2 - 1) * spread;
}

export function createWhiteNoiseBuffer(ctx: AudioContext, durationSec = 1.2): AudioBuffer {
  // Pre-build reusable 1.2s white noise buffer to avoid per-shot GC allocations
  const sampleCount = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = audioCosmeticRng.next() * 2 - 1;
  }
  return buffer;
}

export function playMusicPad(
  bus: AudioBusContext,
  freq: number,
  duration: number,
  volume: number,
  cutoffHz: number,
): void {
  const { ctx, musicGain, delaySend } = bus;
  if (!ctx || !musicGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  // Subtle detuned unison pair for wide atmospheric synth pad
  oscA.type = 'sawtooth';
  oscB.type = 'triangle';
  oscA.frequency.setValueAtTime(freq, now);
  oscB.frequency.setValueAtTime(freq * 1.0045, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz * 0.65, now);
  filter.frequency.linearRampToValueAtTime(cutoffHz, now + duration * 0.45);
  filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoffHz * 0.4), now + duration);

  gain.gain.setValueAtTime(0.0005, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.32, duration * 0.28));
  gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(gain);
  gain.connect(musicGain);
  if (delaySend) gain.connect(delaySend);

  oscA.start(now);
  oscB.start(now);
  oscA.stop(now + duration + 0.02);
  oscB.stop(now + duration + 0.02);
}

export function playMusicTone(
  bus: AudioBusContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  slideTo: number | undefined,
  cutoffHz: number,
  sendToDelay: boolean,
): void {
  const { ctx, musicGain, delaySend } = bus;
  if (!ctx || !musicGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(110, cutoffHz * 0.35), now + duration);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(musicGain);
  if (sendToDelay && delaySend) gain.connect(delaySend);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playMusicNoise(
  bus: AudioBusContext,
  duration: number,
  volume: number,
  highpassHz: number,
  sendToDelay: boolean,
): void {
  const { ctx, musicGain, noiseBuffer, delaySend } = bus;
  if (!ctx || !musicGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(highpassHz, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(musicGain);
  if (sendToDelay && delaySend) gain.connect(delaySend);

  src.start(now, audioCosmeticRng.next() * 0.4, duration);
}

export function playFilteredSfx(
  bus: AudioBusContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  cutoffHz: number,
  slideTo?: number,
  filterType: BiquadFilterType = 'lowpass',
  q = 1.2,
  sendToDelay = false,
): void {
  const { ctx, sfxGain, delaySend, muted, pitchScale = 1, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq * pitchScale, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo * pitchScale), now + duration);
  }

  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(cutoffHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(100, cutoffHz * 0.35), now + duration);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  if (sendToDelay && delaySend) gain.connect(delaySend);

  registerVoice?.(duration, () => osc.stop());
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playNoiseBurst(
  bus: AudioBusContext,
  duration: number,
  volume: number,
  freqHz: number,
  filterType: BiquadFilterType = 'highpass',
  q = 1.0,
  sendToDelay = false,
): void {
  const { ctx, sfxGain, noiseBuffer, delaySend, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqHz, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  if (sendToDelay && delaySend) gain.connect(delaySend);

  registerVoice?.(duration, () => src.stop());
  src.start(now, audioCosmeticRng.next() * 0.45, duration);
}

export function playTone(
  bus: AudioBusContext,
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  slideTo?: number,
  sendToDelay = false,
): void {
  const { ctx, sfxGain, delaySend, muted, pitchScale = 1, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * pitchScale, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo * pitchScale), now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);
  osc.connect(gain);
  gain.connect(sfxGain);
  if (sendToDelay && delaySend) gain.connect(delaySend);
  registerVoice?.(duration, () => osc.stop());
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

/**
 * Short, crisp high-definition impact confirmation transient (crunch + click)
 * tuned low enough to reinforce crits, kills, and parries without saturating the compressor.
 */
export function playImpactCrunch(bus: AudioBusContext, volume: number, freqHz = 1850): void {
  const v = jitterVolume(volume);
  const p = jitterPitch(FEEL.audio.pitchJitterTight);
  playNoiseBurst(bus, 0.024, v, freqHz * p, 'bandpass', 2.6);
  playTone(bus, freqHz * 0.48 * p, 0.032, 'triangle', v * 0.72, freqHz * 0.22 * p);
}
