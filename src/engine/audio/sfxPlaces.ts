/**
 * Procedural place sounds for Amarra and dungeon rooms.
 * Short, dry, quiet and believable: iron, leather, planks, rigging, hull, paper, rats, crows, moths, water and dust.
 * Pure Web Audio synthesis (zero Math.random, zero DOM, no-op without a running AudioContext).
 */
import type { AudioBusContext } from './audioUtils';
import { filteredToneAt, noiseAt } from './sfxBreaking';

export type PlaceSound =
  | 'hammer'
  | 'bellows'
  | 'kids'
  | 'radio_murmur'
  | 'rigging'
  | 'hull'
  | 'paper'
  | 'broom'
  | 'cough'
  | 'rain_on_hull'
  | 'rat'
  | 'crow_wings'
  | 'crow_call'
  | 'moth'
  | 'drip'
  | 'dust';

let autoSeed = 1;

/** Deterministic float in [0, 1) from integer seed and salt (zero allocations). */
function unit(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

/** Deterministic float in [min, max). */
function range(seed: number, salt: number, min: number, max: number): number {
  return min + unit(seed, salt) * (max - min);
}

/** Iron on anvil: two or three strikes with a dead, non-musical ring. */
function playHammer(bus: AudioBusContext, g: number, s: number): void {
  const strikes = unit(s, 1) < 0.45 ? 2 : 3;
  const basePitch = range(s, 2, 0.93, 1.07);
  let at = 0;
  for (let i = 0; i < strikes; i++) {
    const p = basePitch * range(s, 10 + i, 0.97, 1.03);
    const v = g * (i === 0 ? 1 : range(s, 20 + i, 0.72, 0.92));
    noiseAt(bus, at, 0.015, 0.044 * v, 2900 * p, 1750 * p, 'bandpass', 3.8, 0.12);
    filteredToneAt(bus, at, 152 * p, 0.068, 'triangle', 0.036 * v, 420 * p, 210 * p, 'lowpass', 1.1, 118 * p, 0.08);
    // Inharmonic pair (~1 : 1.58) with short decay so it rings dead, never like a bell.
    filteredToneAt(bus, at, 718 * p, 0.17, 'triangle', 0.024 * v, 1180 * p, 860 * p, 'bandpass', 5.8, 704 * p, 0.06);
    filteredToneAt(bus, at + 0.003, 1134 * p, 0.13, 'triangle', 0.016 * v, 1650 * p, 1180 * p, 'bandpass', 6.4, 1112 * p, 0.06);
    at += range(s, 30 + i, 0.34, 0.46);
  }
}

/** Leather draw and coal puff at the forge. */
function playBellows(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.92, 1.08);
  filteredToneAt(bus, 0, 122 * p, 0.22, 'sawtooth', 0.016 * g, 340 * p, 250 * p, 'bandpass', 4.6, 104 * p, 0.42);
  noiseAt(bus, 0.03, 0.32, 0.018 * g, 460 * p, 700 * p, 'bandpass', 1.6, 0.55);
  noiseAt(bus, 0.36, 0.48, 0.03 * g, 900 * p, 410 * p, 'bandpass', 1.2, 0.24);
}

/** Far laugh (two or three short formant chirps) and a battered helmet rolling on planks. */
function playKids(bus: AudioBusContext, g: number, s: number): void {
  const chirps = unit(s, 1) < 0.5 ? 2 : 3;
  const voiceP = range(s, 2, 0.9, 1.12);
  let at = 0;
  for (let i = 0; i < chirps; i++) {
    const dur = range(s, 10 + i, 0.065, 0.09);
    const f0 = range(s, 20 + i, 330, 415) * voiceP;
    const f1 = range(s, 30 + i, 1080, 1460) * voiceP;
    filteredToneAt(bus, at, f0, dur, 'sawtooth', 0.015 * g, f1, f1 * 0.88, 'bandpass', 5.4, f0 * 0.86, 0.28);
    noiseAt(bus, at, dur * 0.85, 0.008 * g, 1750, 1300, 'bandpass', 2.4, 0.3);
    at += dur + range(s, 40 + i, 0.045, 0.085);
  }
  // Helmet landing and wobbling across wooden planks.
  let rollAt = at + range(s, 50, 0.08, 0.16);
  const taps = 4;
  for (let i = 0; i < taps; i++) {
    const decay = 1 - i * 0.2;
    const hz = range(s, 60 + i, 520, 610);
    noiseAt(bus, rollAt, 0.028, 0.022 * g * decay, 760, 440, 'bandpass', 2.4, 0.14);
    filteredToneAt(bus, rollAt, hz, 0.055, 'triangle', 0.016 * g * decay, hz * 1.7, hz * 1.35, 'bandpass', 4.6, hz * 0.97, 0.1);
    rollAt += range(s, 70 + i, 0.085, 0.135) * (1 - i * 0.12);
  }
}

/** Band-passed unintelligible voice murmur over low radio static. */
function playRadioMurmur(bus: AudioBusContext, g: number, s: number): void {
  const total = range(s, 1, 0.78, 1.08);
  noiseAt(bus, 0, total, 0.014 * g, 2150, 1820, 'bandpass', 1.7, 0.14);
  const syllables = 3 + Math.floor(unit(s, 2) * 3);
  let at = 0.06;
  for (let i = 0; i < syllables && at < total - 0.12; i++) {
    const dur = range(s, 10 + i, 0.09, 0.15);
    const f0 = range(s, 20 + i, 118, 174);
    const formant = range(s, 30 + i, 720, 1580);
    filteredToneAt(bus, at, f0, dur, 'sawtooth', 0.019 * g, formant, formant * range(s, 40 + i, 0.84, 1.12), 'bandpass', 6.4, f0 * range(s, 50 + i, 0.9, 1.08), 0.3);
    noiseAt(bus, at + 0.01, 0.024, 0.009 * g, 2400, 1800, 'bandpass', 2.8, 0.2);
    at += dur + range(s, 60 + i, 0.04, 0.095);
  }
}

/** Strained rope creak and a slack halyard tapping against a mast. */
function playRigging(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.9, 1.12);
  const creakDur = range(s, 2, 0.26, 0.38);
  filteredToneAt(bus, 0, 154 * p, creakDur, 'sawtooth', 0.02 * g, 470 * p, 355 * p, 'bandpass', 6.2, 130 * p, 0.42);
  noiseAt(bus, 0.02, creakDur * 0.85, 0.014 * g, 1080 * p, 820 * p, 'bandpass', 2.8, 0.38);
  const taps = unit(s, 3) < 0.5 ? 2 : 3;
  let at = creakDur * 0.72;
  for (let i = 0; i < taps; i++) {
    const v = g * (1 - i * 0.22);
    const hz = range(s, 10 + i, 315, 385) * p;
    noiseAt(bus, at, 0.016, 0.022 * v, 1280 * p, 880 * p, 'bandpass', 3.4, 0.14);
    filteredToneAt(bus, at, hz, 0.046, 'triangle', 0.018 * v, 720 * p, 520 * p, 'bandpass', 4.4, hz * 0.94, 0.1);
    at += range(s, 20 + i, 0.16, 0.27);
  }
}

/** Long low groan of a beached ship hull, rare. */
function playHull(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.9, 1.1);
  const dur = range(s, 2, 1.85, 2.35);
  filteredToneAt(bus, 0, 48 * p, dur, 'sawtooth', 0.046 * g, 165 * p, 94 * p, 'lowpass', 1.8, 37 * p, 0.38);
  filteredToneAt(bus, 0.12, 84 * p, dur * 0.78, 'sawtooth', 0.024 * g, 245 * p, 152 * p, 'bandpass', 5.2, 68 * p, 0.44);
  noiseAt(bus, 0.18, dur * 0.7, 0.02 * g, 195 * p, 118 * p, 'bandpass', 2.4, 0.45);
}

/** Dry sheet turned or smoothed on a board or chart table. */
function playPaper(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.92, 1.1);
  noiseAt(bus, 0, 0.095, 0.024 * g, 2600 * p, 1850 * p, 'bandpass', 1.3, 0.26);
  noiseAt(bus, 0.055, 0.105, 0.015 * g, 3900 * p, 2850 * p, 'highpass', 0.9, 0.34);
}

/** Coarse bristles sweeping across stone or timber. */
function playBroom(bus: AudioBusContext, g: number, s: number): void {
  const strokes = unit(s, 1) < 0.45 ? 1 : 2;
  let at = 0;
  for (let i = 0; i < strokes; i++) {
    const p = range(s, 10 + i, 0.92, 1.08);
    const dur = range(s, 20 + i, 0.26, 0.34);
    const v = g * (i === 0 ? 1 : 0.76);
    noiseAt(bus, at, dur, 0.022 * v, 860 * p, 600 * p, 'bandpass', 1.5, 0.34);
    noiseAt(bus, at + 0.02, dur * 0.88, 0.018 * v, 2550 * p, 1700 * p, 'bandpass', 1.2, 0.38);
    at += dur + range(s, 30 + i, 0.14, 0.22);
  }
}

/** One dry, tired cough from the infirmary. */
function playCough(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.88, 1.14);
  const twice = unit(s, 2) < 0.4;
  filteredToneAt(bus, 0, 146 * p, 0.11, 'sawtooth', 0.024 * g, 520 * p, 330 * p, 'bandpass', 3.2, 94 * p, 0.18);
  noiseAt(bus, 0, 0.13, 0.028 * g, 980 * p, 610 * p, 'bandpass', 1.9, 0.2);
  if (twice) {
    const at = range(s, 3, 0.19, 0.26);
    filteredToneAt(bus, at, 134 * p, 0.09, 'sawtooth', 0.017 * g, 480 * p, 310 * p, 'bandpass', 3.2, 90 * p, 0.18);
    noiseAt(bus, at, 0.11, 0.02 * g, 920 * p, 580 * p, 'bandpass', 2.0, 0.22);
  }
}

/** A small cluster of raindrops hitting riveted iron hull plates. */
function playRainOnHull(bus: AudioBusContext, g: number, s: number): void {
  const drops = 3 + Math.floor(unit(s, 1) * 3);
  let at = 0;
  for (let i = 0; i < drops; i++) {
    const hz = range(s, 10 + i, 780, 1320);
    const v = g * range(s, 20 + i, 0.65, 1.0);
    noiseAt(bus, at, 0.011, 0.018 * v, range(s, 30 + i, 3300, 5000), 2200, 'bandpass', 3.0, 0.14);
    filteredToneAt(bus, at, hz, 0.032, 'triangle', 0.014 * v, hz * 1.5, hz * 1.15, 'bandpass', 5.4, hz * 0.96, 0.1);
    at += range(s, 40 + i, 0.055, 0.14);
  }
}

/** Scuttling claws and one thin squeak. */
function playRat(bus: AudioBusContext, g: number, s: number): void {
  const steps = 4 + Math.floor(unit(s, 1) * 3);
  let at = 0;
  for (let i = 0; i < steps; i++) {
    const v = g * (1 - i * 0.1);
    noiseAt(bus, at, 0.013, 0.018 * v, range(s, 10 + i, 3200, 4600), 2400, 'bandpass', 3.6, 0.16);
    at += range(s, 20 + i, 0.038, 0.068);
  }
  const sqAt = range(s, 30, 0.04, 0.11);
  const sqHz = range(s, 31, 3150, 3850);
  filteredToneAt(bus, sqAt, sqHz, 0.062, 'sine', 0.017 * g, sqHz, sqHz * 0.78, 'bandpass', 5.0, sqHz * 0.74, 0.25);
}

/** Three or four heavy dry wing beats taking off. */
function playCrowWings(bus: AudioBusContext, g: number, s: number): void {
  const flaps = unit(s, 1) < 0.5 ? 3 : 4;
  let at = 0;
  for (let i = 0; i < flaps; i++) {
    const v = g * (1 - i * 0.18);
    const p = range(s, 10 + i, 0.92, 1.08);
    noiseAt(bus, at, 0.095, 0.034 * v, 420 * p, 210 * p, 'bandpass', 1.3, 0.28);
    noiseAt(bus, at + 0.01, 0.075, 0.02 * v, 1450 * p, 880 * p, 'bandpass', 1.8, 0.32);
    at += range(s, 20 + i, 0.115, 0.145);
  }
}

/** One dry, raspy crow caw. */
function playCrowCall(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.9, 1.12);
  const dur = range(s, 2, 0.22, 0.28);
  filteredToneAt(bus, 0, 540 * p, dur, 'sawtooth', 0.026 * g, 1260 * p, 900 * p, 'bandpass', 3.8, 405 * p, 0.22);
  filteredToneAt(bus, 0.008, 276 * p, dur * 0.9, 'sawtooth', 0.018 * g, 820 * p, 620 * p, 'bandpass', 3.0, 214 * p, 0.24);
  noiseAt(bus, 0.01, dur * 0.78, 0.016 * g, 1650 * p, 1120 * p, 'bandpass', 2.2, 0.25);
}

/** Delicate wing ticks against lamp glass. */
function playMoth(bus: AudioBusContext, g: number, s: number): void {
  const ticks = unit(s, 1) < 0.5 ? 2 : 3;
  let at = 0;
  for (let i = 0; i < ticks; i++) {
    const hz = range(s, 10 + i, 2400, 3150);
    const v = g * range(s, 20 + i, 0.7, 1.0);
    filteredToneAt(bus, at, hz, 0.018, 'triangle', 0.014 * v, hz * 1.15, hz * 0.95, 'bandpass', 6.0, hz * 0.98, 0.12);
    noiseAt(bus, at, 0.024, 0.014 * v, 4300, 3000, 'bandpass', 2.5, 0.2);
    at += range(s, 30 + i, 0.065, 0.15);
  }
}

/** One water drop landing with a small dry cave tail. */
function playDrip(bus: AudioBusContext, g: number, s: number): void {
  const p = range(s, 1, 0.88, 1.15);
  filteredToneAt(bus, 0, 820 * p, 0.036, 'sine', 0.03 * g, 1100 * p, 1680 * p, 'bandpass', 3.2, 1480 * p, 0.12);
  noiseAt(bus, 0, 0.014, 0.013 * g, 3400 * p, 2200 * p, 'bandpass', 2.4, 0.15);
  // Short cave reflection tail kept dry on sfxGain.
  filteredToneAt(bus, 0.075, 960 * p, 0.055, 'sine', 0.011 * g, 1280 * p, 920 * p, 'bandpass', 2.6, 1260 * p, 0.16);
  filteredToneAt(bus, 0.165, 790 * p, 0.07, 'sine', 0.005 * g, 1080 * p, 680 * p, 'lowpass', 1.2, 920 * p, 0.2);
  noiseAt(bus, 0.02, 0.19, 0.008 * g, 1200 * p, 620 * p, 'bandpass', 1.8, 0.18);
}

/** Dry grit and plaster trickling down from the ceiling. */
function playDust(bus: AudioBusContext, g: number, s: number): void {
  noiseAt(bus, 0, 0.28, 0.016 * g, 320, 180, 'lowpass', 1.0, 0.2);
  const grains = 5 + Math.floor(unit(s, 1) * 3);
  let at = 0.03;
  for (let i = 0; i < grains; i++) {
    const dur = range(s, 10 + i, 0.018, 0.036);
    const v = g * range(s, 20 + i, 0.55, 1.0);
    const hz = range(s, 30 + i, 2400, 4700);
    noiseAt(bus, at, dur, 0.017 * v, hz, hz * 0.72, 'bandpass', range(s, 40 + i, 2.2, 3.4), 0.2);
    at += range(s, 50 + i, 0.06, 0.13);
  }
}

export function playPlaceSfx(bus: AudioBusContext, sound: PlaceSound, gain = 1, seed?: number): void {
  if (!Number.isFinite(gain) || gain <= 0) return;
  const { ctx, sfxGain, muted } = bus;
  if (muted || !ctx || !sfxGain || ctx.state !== 'running') return;
  const g = Math.min(1, gain);
  const s = seed !== undefined && Number.isFinite(seed) ? (seed | 0) : autoSeed++;
  switch (sound) {
    case 'hammer': playHammer(bus, g, s); return;
    case 'bellows': playBellows(bus, g, s); return;
    case 'kids': playKids(bus, g, s); return;
    case 'radio_murmur': playRadioMurmur(bus, g, s); return;
    case 'rigging': playRigging(bus, g, s); return;
    case 'hull': playHull(bus, g, s); return;
    case 'paper': playPaper(bus, g, s); return;
    case 'broom': playBroom(bus, g, s); return;
    case 'cough': playCough(bus, g, s); return;
    case 'rain_on_hull': playRainOnHull(bus, g, s); return;
    case 'rat': playRat(bus, g, s); return;
    case 'crow_wings': playCrowWings(bus, g, s); return;
    case 'crow_call': playCrowCall(bus, g, s); return;
    case 'moth': playMoth(bus, g, s); return;
    case 'drip': playDrip(bus, g, s); return;
    case 'dust': playDust(bus, g, s); return;
  }
}
