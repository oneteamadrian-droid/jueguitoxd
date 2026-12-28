/** Procedural switch lever, dying ballast and relight hum for Act 1 lamp panels. */
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

export function playLampLeverSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.03, 0.05, 1500, 'bandpass', 3);
  playTone(bus, 190, 0.05, 'square', 0.03, 120);
}

export function playLampsDieSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 118, 2.0, 'sawtooth', 0.06, 600, 32, 'lowpass', 1.2);
}

export function playLampsReturnSfx(bus: AudioBusContext): void {
  playFilteredSfx(bus, 46, 0.7, 'sawtooth', 0.05, 900, 120, 'lowpass', 1.2);
  playNoiseBurst(bus, 0.04, 0.04, 2600, 'bandpass', 2);
}
