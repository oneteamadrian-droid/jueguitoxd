/**
 * Procedural WebAudio synthesis for the 5 Echo Names moments (zero audio files, strictly deterministic noise offsets).
 * - Plate pickup: small metallic clink
 * - Wavering onset: subtle fragile signal dip (paired with continuous music/ambience ducking)
 * - Holding Interact: advancing stone/metal scraping stroke per etched letter
 * - Rest: a single exhalation (first and last) followed by brief silence on music & ambience
 * - Revive: harsh signal snapping back abruptly
 */
import { SeededRng } from '../SeededRng';
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

const echoAudioRng = new SeededRng('echo-names-audio-fx');

export const ECHO_WAVER_MUSIC_DUCK_GAIN = 0.24;
export const ECHO_WAVER_AMBIENT_DUCK_GAIN = 0.3;
export const ECHO_REST_SILENCE_SEC = 1.35;
export const ECHO_REST_SILENCE_BED_GAIN = 0.015;

/** Small metallic clink of a stamped dog-tag / name plate. */
export function playEchoPlatePickupSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.014, 0.032, 4600, 'highpass', 1.4);
  playTone(bus, 2180, 0.09, 'triangle', 0.042, 2120);
  playTone(bus, 3470, 0.135, 'sine', 0.028, 3410, true);
}

/** Quiet fragile signal drop as a named echo begins to waver. */
export function playEchoWaverOnsetSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 520, 0.24, 'triangle', 0.032, 960, 240, 'bandpass', 2.4);
  playNoiseBurst(bus, 0.18, 0.016, 1850, 'bandpass', 2.8);
}

/** Advancing scraping grain synced to each newly etched letter (`progress` in 0..1). */
export function playEchoEtchStrokeSfx(bus: AudioBusContext, progress: number): void {
  const p = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  playNoiseBurst(bus, 0.068, 0.042 + p * 0.014, 1550 + p * 1050, 'bandpass', 4.8);
  playTone(bus, 640 + p * 340, 0.055, 'triangle', 0.022, 520 + p * 260);
}

/** Plays a falling filtered-noise breath layer (inverse of living radio's rising inhale). */
function playExhaleLayer(
  bus: AudioBusContext,
  durationSec: number,
  freqStartHz: number,
  freqEndHz: number,
  q: number,
  peakVolume: number,
): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqStartHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEndHz), now + durationSec);

  const gain = ctx.createGain();
  const peakAt = now + Math.min(0.09, durationSec * 0.16);
  gain.gain.setValueAtTime(0.0005, now);
  gain.gain.exponentialRampToValueAtTime(peakVolume, peakAt);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);

  registerVoice?.(durationSec, () => src.stop());
  const maxOffset = Math.max(0, noiseBuffer.duration - durationSec - 0.05);
  src.start(now, echoAudioRng.next() * Math.min(0.4, maxOffset), durationSec);
}

/** A single exhalation (first and last) as a recognized echo rests. Zero impact, zero chime. */
export function playEchoRestExhaleSfx(bus: AudioBusContext): void {
  playExhaleLayer(bus, 0.62, 1260, 380, 1.35, 0.052);
  playExhaleLayer(bus, 0.56, 580, 240, 2.1, 0.026);
}

/** Harsh signal snapping back abruptly when a wavering echo times out and revives. */
export function playEchoReviveSnapSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 190, 0.075, 'sawtooth', 0.062, 3200, 960, 'bandpass', 2.0);
  playFilteredSfx(bus, 227, 0.065, 'square', 0.038, 3600, 1140, 'bandpass', 2.4);
  playNoiseBurst(bus, 0.095, 0.055, 2650, 'bandpass', 1.3);
  playTone(bus, 105, 0.085, 'sine', 0.075, 52);
}
