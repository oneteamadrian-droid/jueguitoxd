/** Paper and pencil, for the notebook of Sergeant Reyes. Nothing musical on any page. */
import { playNoiseBurst, type AudioBusContext } from './audioUtils';

export function playPageTurnSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.11, 0.03, 2600, 'bandpass', 0.9);
  playNoiseBurst(bus, 0.05, 0.016, 5200, 'highpass', 1);
}

export function playPencilStrokeSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.09, 0.026, 3200, 'bandpass', 3.2);
}
