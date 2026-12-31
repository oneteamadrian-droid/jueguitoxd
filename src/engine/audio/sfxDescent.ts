/** Procedural sounds of the loading shaft (`src/data/descent.ts`): iron, stone, what falls, and one man breathing. */
import type { DescentCueKind } from '../../core/gameEventTypes';
import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';
import { playCorpseKnockSfx } from './sfxCorpses';
import { playSluiceDropSfx } from './sfxInterludes';
import { playLampLeverSfx } from './sfxLamps';

const CUES: Readonly<Record<DescentCueKind, (bus: AudioBusContext) => void>> = {
  // The lever gives and the chain runs. The whole floor hears it.
  brake(bus) {
    playLampLeverSfx(bus);
    playNoiseBurst(bus, 1.1, 0.12, 1500, 'bandpass', 2.6, true);
    playTone(bus, 74, 1.2, 'sawtooth', 0.05, 38, true);
  },
  cage_called(bus) {
    playTone(bus, 660, 1.6, 'triangle', 0.11, 652, true);
    playTone(bus, 1322, 0.9, 'sine', 0.05, 1310, true);
    playNoiseBurst(bus, 2.4, 0.05, 240, 'lowpass', 1.4);
  },
  cage_here: playSluiceDropSfx,
  body(bus) {
    playTone(bus, 66, 0.22, 'sine', 0.13, 38);
    playNoiseBurst(bus, 0.16, 0.09, 330, 'lowpass', 1);
  },
  // A dry neck turning. It is the only warning.
  heard(bus) {
    playNoiseBurst(bus, 0.05, 0.075, 2300, 'bandpass', 5);
    playNoiseBurst(bus, 0.09, 0.05, 700, 'bandpass', 3);
  },
  knock: playCorpseKnockSfx,
  line_cut(bus) {
    playNoiseBurst(bus, 0.34, 0.09, 3100, 'bandpass', 0.9);
    playTone(bus, 1150, 0.09, 'square', 0.03, 180);
  },
  door(bus) {
    playNoiseBurst(bus, 1.5, 0.12, 170, 'lowpass', 0.9);
    playTone(bus, 46, 1.7, 'sine', 0.13, 27);
  },
};

export const playDescentCueSfx = (bus: AudioBusContext, kind: DescentCueKind): void => CUES[kind](bus);

/** In through the nose while he can, and through the mouth when he cannot. */
export function playOwnBreathSfx(bus: AudioBusContext, note: 'in' | 'out', breath: number): void {
  const hard = 0.022 + breath * 0.062;
  if (note === 'in') playNoiseBurst(bus, 0.62 - breath * 0.36, hard, 1500 + breath * 700, 'bandpass', 1.3);
  else playNoiseBurst(bus, 0.85 - breath * 0.45, hard * 1.15, 760 + breath * 380, 'bandpass', 0.9);
}

/** Somebody a long way inside the metal. It is never clear enough to be sure. */
export function playMetalWhisperSfx(bus: AudioBusContext): void {
  playNoiseBurst(bus, 0.7, 0.045, 2700, 'bandpass', 6, true);
  playNoiseBurst(bus, 0.42, 0.035, 1350, 'bandpass', 8, true);
  playTone(bus, 212, 0.9, 'sine', 0.018, 188, true);
}
