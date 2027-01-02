/** Procedural sounds of the endings: a glass, a colony that calls, the pendulum in the hand, a wheel and one heart. */
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';
import { filteredToneAt, noiseAt } from './sfxBreaking';

export type EndingSound = 'salt' | 'call' | 'answer' | 'grip' | 'colony_out' | 'heart' | 'wheel' | 'bolt' | 'name' | 'chair' | 'sugar' | 'evening';

export function playEndingSfx(bus: AudioBusContext, sound: EndingSound, weight = 1): void {
  switch (sound) {
    case 'salt':
      playTone(bus, 1720, 0.05, 'sine', 0.05, 1640);
      noiseAt(bus, 0.05, 0.16, 0.03, 5200, 4300, 'bandpass', 2.2, 0.3);
      return;
    case 'evening':
      // A whole table that laughs with the sound off: only the cutlery is left.
      for (const [at, f] of [[0, 2300], [0.13, 1960], [0.31, 2540], [0.44, 2110]] as const) filteredToneAt(bus, at, f, 0.09, 'triangle', 0.028, f, f * 0.9, 'bandpass', 5, f * 0.98, 0.05);
      return;
    case 'call':
      // A field telephone, small and far.
      for (const at of [0, 0.09, 0.18, 0.27]) filteredToneAt(bus, at, 940, 0.07, 'square', 0.022, 1500, 1300, 'bandpass', 6, 930, 0.05);
      return;
    case 'answer':
      playNoiseBurst(bus, 0.05, 0.05, 1500, 'bandpass', 3);
      filteredToneAt(bus, 0.08, 210, 0.5, 'sine', 0.05, 700, 500, 'lowpass', 1, 205, 0.4);
      return;
    case 'grip':
      playTone(bus, 52, 1.5, 'sine', 0.16, 24);
      playNoiseBurst(bus, 0.4, 0.09, 420, 'bandpass', 2.4);
      filteredToneAt(bus, 0.05, 640, 1.1, 'sawtooth', 0.035, 1900, 240, 'bandpass', 7, 120, 0.8);
      return;
    case 'colony_out':
      playFilteredSfx(bus, 104, 1.5, 'sawtooth', 0.045, 520, 30, 'lowpass', 1.2);
      return;
    case 'heart':
      playTone(bus, 62, 0.16, 'sine', 0.2 * weight, 38);
      filteredToneAt(bus, 0.2, 54, 0.2, 'sine', 0.13 * weight, 220, 120, 'lowpass', 0.8, 34, 0.12);
      return;
    case 'wheel':
      playNoiseBurst(bus, 0.05, 0.06, 900, 'bandpass', 4);
      playTone(bus, 128, 0.11, 'square', 0.025, 96);
      return;
    case 'bolt':
      playNoiseBurst(bus, 0.5, 0.13, 240, 'lowpass', 0.8);
      playTone(bus, 47, 1.1, 'sine', 0.17, 26);
      noiseAt(bus, 0.32, 0.08, 0.1, 1700, 1500, 'bandpass', 2.4, 0.2);
      return;
    case 'name':
      // Somebody lets go of the air they were keeping.
      noiseAt(bus, 0, 0.7, 0.045, 820, 380, 'bandpass', 1.6, 0.6);
      return;
    case 'chair':
      noiseAt(bus, 0, 0.22, 0.045, 620, 500, 'bandpass', 3.5, 0.2);
      return;
    case 'sugar':
      for (const at of [0, 0.17, 0.3]) noiseAt(bus, at, 0.03, 0.04, 3100, 2500, 'bandpass', 3, 0.1);
  }
}
