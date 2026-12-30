/** Procedural sounds of the places between acts: a sheet of steel falling into its groove, and one pair of hands. */
import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

export function playSluiceDropSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.5, 0.11, 260, 'lowpass', 0.8);
  playTone(bus, 58, 0.9, 'sine', 0.13, 31);
  playNoiseBurst(bus, 0.08, 0.09, 1900, 'bandpass', 2.4);
}

/** Dry, close, with no room around it. */
export function playCalClapSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.035, 0.12, 1250, 'bandpass', 1.4);
  playNoiseBurst(bus, 0.06, 0.04, 480, 'lowpass', 0.9);
}
