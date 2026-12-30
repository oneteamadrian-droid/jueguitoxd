/** Procedural knocks of the bodies that beat. Dry and airless: there is no breath in any of them. */
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/** Time between the two knocks of a pair: the same gap the chest shows on screen. */
export const SECOND_KNOCK_MS = 65;

/** One knuckle on a chest plate, heard from the floor. */
export function playCorpseKnockSfx(bus: AudioBusContext): void {
  playTone(bus, 128, 0.045, 'sine', 0.06, 74);
  playNoiseBurst(bus, 0.012, 0.03, 940, 'bandpass', 2.6);
}

/** The same knock inside a standing body: lower, longer and with metal. */
export function playLevantadoKnockSfx(bus: AudioBusContext): void {
  playTone(bus, 78, 0.075, 'sine', 0.085, 44);
  playNoiseBurst(bus, 0.018, 0.036, 520, 'bandpass', 3.2);
}

/** Throats that try the same word a moment apart, without air: one more for each phase of the infection. */
export function playJoinedVoicesSfx(bus: AudioBusContext, voices: number): void {
  for (let i = 0; i < voices; i++) {
    const pitch = 92 + i * 17;
    setTimeout(() => {
      playFilteredSfx(bus, pitch, 0.42 + i * 0.07, 'sawtooth', 0.034, 620 - i * 60, 210, 'bandpass', 4.2);
      playFilteredSfx(bus, pitch * 1.06, 0.34, 'sawtooth', 0.02, 980, 380, 'bandpass', 6);
      playNoiseBurst(bus, 0.2, 0.014, 1500, 'bandpass', 1.1);
    }, 90 + i * 130);
  }
}

/** Cloth and strap parting. The next knock does not come. */
export function playCorpseCutSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.09, 0.05, 2300, 'bandpass', 1.6);
  playFilteredSfx(bus, 150, 0.11, 'triangle', 0.05, 900, 180, 'lowpass', 1.2);
}
