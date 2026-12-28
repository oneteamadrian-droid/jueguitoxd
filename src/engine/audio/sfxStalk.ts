/** Procedural footstep of somebody walking in the dark. */
import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

export function playStalkStepSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.05, 0.06, 420, 'lowpass', 1.1);
  playTone(bus, 82, 0.07, 'sine', 0.05, 54);
}
