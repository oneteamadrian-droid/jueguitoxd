/**
 * Procedural combat sounds for breaking bosses, maimed soldiers and the odd enemies.
 * Short (0.25-1.1 s), dry (no delay send), metallic or bodily, with no melody and no laser sweeps.
 */
import { WOUND } from '../../core/woundTypes';
import { SeededRng } from '../SeededRng';
import type { AudioBusContext } from './audioUtils';

/** Strictly positive floor so `exponentialRampToValueAtTime` never receives 0. */
const ENV_EPSILON = 0.0005;
const breakingAudioRng = new SeededRng('breaking-combat-audio-fx');

function safeDisconnect(nodes: readonly AudioNode[]): void {
  for (const node of nodes) {
    try { node.disconnect(); } catch { /* Ignore already-disconnected nodes. */ }
  }
}

function silenceAndStop(
  ctx: AudioContext,
  gain: GainNode,
  src: AudioScheduledSourceNode,
  nodes: readonly AudioNode[],
): void {
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(ENV_EPSILON, t);
  try { src.stop(); } catch { /* Ignore already-stopped sources. */ }
  safeDisconnect(nodes);
}

function noiseOffset(buffer: AudioBuffer, durationSec: number): number {
  const maxOff = Math.max(0, buffer.duration - durationSec - 0.02);
  return maxOff > 0 ? breakingAudioRng.next() * Math.min(0.45, maxOff) : 0;
}

function toneAt(
  bus: AudioBusContext,
  delaySec: number,
  freqHz: number,
  durationSec: number,
  type: OscillatorType,
  volume: number,
  slideToHz?: number,
): void {
  const { ctx, sfxGain, muted, pitchScale = 1, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const startAt = ctx.currentTime + delaySec;
  const endAt = startAt + durationSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(24, freqHz * pitchScale), startAt);
  if (slideToHz !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideToHz * pitchScale), endAt);
  }
  gain.gain.setValueAtTime(ENV_EPSILON, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(ENV_EPSILON * 2, volume), startAt + Math.min(0.006, durationSec * 0.2));
  gain.gain.exponentialRampToValueAtTime(ENV_EPSILON, endAt);

  const nodes: AudioNode[] = [osc, gain];
  osc.connect(gain);
  gain.connect(sfxGain);
  osc.onended = () => safeDisconnect(nodes);
  registerVoice?.(delaySec + durationSec, () => silenceAndStop(ctx, gain, osc, nodes));
  osc.start(startAt);
  osc.stop(endAt);
}

export function filteredToneAt(
  bus: AudioBusContext,
  delaySec: number,
  freqHz: number,
  durationSec: number,
  type: OscillatorType,
  volume: number,
  cutoffStartHz: number,
  cutoffEndHz: number,
  filterType: BiquadFilterType,
  q: number,
  slideToHz?: number,
  peakRatio = 0.14,
): void {
  const { ctx, sfxGain, muted, pitchScale = 1, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const startAt = ctx.currentTime + delaySec;
  const endAt = startAt + durationSec;
  const peakAt = startAt + Math.max(0.004, Math.min(durationSec * 0.7, durationSec * peakRatio));

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(24, freqHz * pitchScale), startAt);
  if (slideToHz !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideToHz * pitchScale), endAt);
  }

  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(80, cutoffStartHz), startAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoffEndHz), endAt);

  gain.gain.setValueAtTime(ENV_EPSILON, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(ENV_EPSILON * 2, volume), peakAt);
  gain.gain.exponentialRampToValueAtTime(ENV_EPSILON, endAt);

  const nodes: AudioNode[] = [osc, filter, gain];
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  osc.onended = () => safeDisconnect(nodes);
  registerVoice?.(delaySec + durationSec, () => silenceAndStop(ctx, gain, osc, nodes));
  osc.start(startAt);
  osc.stop(endAt);
}

export function noiseAt(
  bus: AudioBusContext,
  delaySec: number,
  durationSec: number,
  volume: number,
  freqStartHz: number,
  freqEndHz: number,
  filterType: BiquadFilterType,
  q: number,
  peakRatio = 0.12,
): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const startAt = ctx.currentTime + delaySec;
  const endAt = startAt + durationSec;
  const peakAt = startAt + Math.max(0.003, Math.min(durationSec * 0.78, durationSec * peakRatio));

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  if (durationSec >= noiseBuffer.duration - 0.02) src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(80, freqStartHz), startAt);
  if (freqEndHz !== freqStartHz) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEndHz), endAt);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(ENV_EPSILON, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(ENV_EPSILON * 2, volume), peakAt);
  gain.gain.exponentialRampToValueAtTime(ENV_EPSILON, endAt);

  const nodes: AudioNode[] = [src, filter, gain];
  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  src.onended = () => safeDisconnect(nodes);
  registerVoice?.(delaySec + durationSec, () => silenceAndStop(ctx, gain, src, nodes));
  src.start(startAt, noiseOffset(noiseBuffer, durationSec));
  src.stop(endAt);
}

/** Snap of a bolt, tearing plate, then the detached piece landing ~0.35 s later. Heavier and lower for index 2. */
export function playBossPieceSfx(bus: AudioBusContext, index = 0): void {
  const idx = Math.max(0, Math.min(2, Math.round(Number.isFinite(index) ? index : 0)));
  const pitch = idx === 2 ? 0.72 : idx === 1 ? 0.88 : 1;
  const weight = idx === 2 ? 1.22 : idx === 1 ? 1.08 : 1;
  const landAt = 0.35 + idx * 0.035;

  // Bolt shear snap
  noiseAt(bus, 0, 0.018, 0.072, 2900 * pitch, 1900 * pitch, 'bandpass', 4.2, 0.12);
  filteredToneAt(bus, 0, 1140 * pitch, 0.038, 'triangle', 0.044, 1850 * pitch, 980 * pitch, 'bandpass', 3.6, 980 * pitch);

  // Tearing iron plate
  noiseAt(bus, 0.024, 0.21, 0.056 * weight, 1380 * pitch, 690 * pitch, 'bandpass', 2.4, 0.18);
  filteredToneAt(bus, 0.03, 152 * pitch, 0.19, 'sawtooth', 0.04 * weight, 540 * pitch, 310 * pitch, 'bandpass', 3.8, 126 * pitch, 0.22);
  noiseAt(bus, 0.115, 0.068, 0.044, 2150 * pitch, 1280 * pitch, 'bandpass', 3.4, 0.16);

  // Detached piece landing on stone + dull iron clank + short bounce
  toneAt(bus, landAt, 94 * pitch, 0.16, 'sine', 0.082 * Math.min(1.15, weight), 42 * pitch);
  noiseAt(bus, landAt, 0.095, 0.062 * Math.min(1.15, weight), 520 * pitch, 240 * pitch, 'lowpass', 0.9, 0.08);
  filteredToneAt(bus, landAt, 336 * pitch, 0.17, 'triangle', 0.045, 680 * pitch, 420 * pitch, 'bandpass', 4.2, 318 * pitch, 0.08);
  filteredToneAt(bus, landAt + 0.005, 502 * pitch, 0.13, 'triangle', 0.03, 980 * pitch, 620 * pitch, 'bandpass', 4.6, 486 * pitch, 0.08);
  toneAt(bus, landAt + 0.145, 76 * pitch, 0.085, 'sine', 0.04, 46 * pitch);
  noiseAt(bus, landAt + 0.145, 0.052, 0.032, 1180 * pitch, 840 * pitch, 'bandpass', 3.4, 0.15);
}

/** Dull bodily blow, then what falls: rifle clatter (arms=1), heavy drop (legs=2), or helmet rolling (head=4). */
export function playBodyWoundSfx(bus: AudioBusContext, wound: number = WOUND.arms): void {
  // Shared dull impact on body and cloth
  toneAt(bus, 0, 112, 0.065, 'sine', 0.072, 56);
  noiseAt(bus, 0, 0.046, 0.05, 680, 390, 'bandpass', 1.4, 0.12);

  if (wound === WOUND.legs) {
    // Heavy body dropping onto knees and floor
    toneAt(bus, 0.12, 82, 0.145, 'sine', 0.085, 38);
    noiseAt(bus, 0.12, 0.115, 0.058, 390, 210, 'lowpass', 0.9, 0.1);
    toneAt(bus, 0.23, 68, 0.095, 'sine', 0.048, 42);
    noiseAt(bus, 0.235, 0.095, 0.034, 540, 320, 'bandpass', 1.3, 0.22);
    return;
  }

  if (wound === WOUND.head) {
    // Hollow steel helmet hitting stone and rolling/wobbling to a stop
    filteredToneAt(bus, 0.11, 615, 0.115, 'triangle', 0.046, 1220, 920, 'bandpass', 4.8, 598, 0.08);
    filteredToneAt(bus, 0.114, 945, 0.095, 'triangle', 0.03, 1750, 1380, 'bandpass', 5.2, 924, 0.08);
    noiseAt(bus, 0.11, 0.024, 0.044, 2550, 1950, 'bandpass', 4.5, 0.12);
    noiseAt(bus, 0.16, 0.42, 0.018, 1380, 880, 'bandpass', 3.0, 0.35);

    const rollTaps: readonly [at: number, hz: number, noiseHz: number, vol: number][] = [
      [0.23, 632, 1980, 0.036],
      [0.34, 594, 1820, 0.029],
      [0.435, 648, 2140, 0.022],
      [0.515, 608, 1720, 0.017],
      [0.575, 624, 1620, 0.012],
    ];
    for (const [at, hz, nHz, vol] of rollTaps) {
      noiseAt(bus, at, 0.026, vol, nHz, nHz * 0.85, 'bandpass', 5.2, 0.15);
      filteredToneAt(bus, at, hz, 0.042, 'triangle', vol * 0.72, hz * 1.8, hz * 1.5, 'bandpass', 4.8, hz * 0.98, 0.1);
    }
    return;
  }

  // WOUND.arms (1): rifle bouncing and clattering on the floor
  noiseAt(bus, 0.09, 0.032, 0.052, 1480, 1180, 'bandpass', 3.4, 0.14);
  filteredToneAt(bus, 0.09, 412, 0.048, 'triangle', 0.04, 940, 680, 'bandpass', 3.2, 368, 0.1);
  noiseAt(bus, 0.17, 0.026, 0.046, 2480, 2100, 'bandpass', 4.8, 0.14);
  filteredToneAt(bus, 0.172, 920, 0.056, 'triangle', 0.03, 2150, 1650, 'bandpass', 5.0, 892, 0.08);
  noiseAt(bus, 0.255, 0.024, 0.03, 1960, 1640, 'bandpass', 4.2, 0.18);
  filteredToneAt(bus, 0.258, 676, 0.034, 'triangle', 0.02, 1520, 1280, 'bandpass', 4.2, 648, 0.12);
}

/** Hot slag cooling into a statue: dry surface hiss with iron contraction creaks and ticks. */
export function playStatueSetSfx(bus: AudioBusContext): void {
  // Dry cooling crust hiss and dull iron stiffening
  noiseAt(bus, 0, 0.78, 0.044, 3400, 1480, 'bandpass', 1.8, 0.08);
  noiseAt(bus, 0.02, 0.62, 0.03, 390, 240, 'bandpass', 2.6, 0.16);

  // First contraction creak + brittle surface snap
  filteredToneAt(bus, 0.14, 196, 0.17, 'sawtooth', 0.038, 760, 560, 'bandpass', 5.8, 178, 0.28);
  noiseAt(bus, 0.22, 0.022, 0.04, 2950, 2400, 'bandpass', 5.0, 0.15);

  // Sharp cast-iron cooling tick
  noiseAt(bus, 0.35, 0.015, 0.036, 3750, 3100, 'bandpass', 6.0, 0.14);
  filteredToneAt(bus, 0.35, 1630, 0.046, 'triangle', 0.024, 2400, 1900, 'bandpass', 5.4, 1600, 0.08);

  // Heavier lock-in creak + final cooling tick
  filteredToneAt(bus, 0.46, 138, 0.21, 'sawtooth', 0.044, 520, 380, 'bandpass', 6.2, 119, 0.32);
  noiseAt(bus, 0.56, 0.019, 0.042, 2450, 1980, 'bandpass', 4.8, 0.14);
  noiseAt(bus, 0.76, 0.016, 0.03, 3200, 2750, 'bandpass', 5.5, 0.15);
  filteredToneAt(bus, 0.76, 1285, 0.055, 'triangle', 0.02, 1950, 1620, 'bandpass', 5.2, 1265, 0.1);
}

/** Stretcher lifting a dead man upright: taut canvas, wood pole strain, then one dry breath. */
export function playStretcherLiftSfx(bus: AudioBusContext): void {
  // Canvas pulling taut under dead weight
  noiseAt(bus, 0, 0.34, 0.046, 1140, 1640, 'bandpass', 1.7, 0.52);
  noiseAt(bus, 0.04, 0.26, 0.024, 2650, 2150, 'bandpass', 2.4, 0.45);

  // Wood pole flexing and creaking
  filteredToneAt(bus, 0.14, 166, 0.18, 'sawtooth', 0.04, 460, 540, 'bandpass', 5.6, 188, 0.42);
  noiseAt(bus, 0.21, 0.022, 0.034, 1420, 1180, 'bandpass', 4.0, 0.18);
  filteredToneAt(bus, 0.33, 148, 0.15, 'sawtooth', 0.036, 410, 345, 'bandpass', 5.4, 134, 0.36);

  // One rough breath as the body stands
  noiseAt(bus, 0.44, 0.48, 0.05, 530, 760, 'bandpass', 2.6, 0.56);
  noiseAt(bus, 0.46, 0.42, 0.025, 1340, 1060, 'bandpass', 3.2, 0.48);
}

/** Dinner is over: several chairs dragged back across stone at once, then dry silence. */
export function playDinnerOverSfx(bus: AudioBusContext): void {
  const chairs: readonly [at: number, dur: number, noiseFrom: number, noiseTo: number, woodFrom: number, woodTo: number, vol: number][] = [
    [0.0, 0.41, 690, 590, 174, 162, 0.042],
    [0.028, 0.46, 940, 810, 218, 202, 0.04],
    [0.062, 0.38, 495, 435, 136, 128, 0.044],
    [0.095, 0.43, 1310, 1120, 282, 264, 0.032],
  ];

  for (const [at, dur, nFrom, nTo, wFrom, wTo, vol] of chairs) {
    noiseAt(bus, at, dur, vol, nFrom, nTo, 'bandpass', 3.5, 0.24);
    filteredToneAt(bus, at + 0.015, wFrom, dur * 0.86, 'sawtooth', vol * 0.68, nFrom * 0.82, nTo * 0.78, 'bandpass', 5.4, wTo, 0.28);
  }

  // Last two chair legs settling, then abrupt silence
  noiseAt(bus, 0.44, 0.028, 0.032, 430, 320, 'lowpass', 1.0, 0.14);
  noiseAt(bus, 0.525, 0.024, 0.024, 510, 360, 'lowpass', 1.0, 0.14);
}
