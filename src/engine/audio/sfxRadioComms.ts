import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/** Covers the click, the voice blips and the static tail. */
export const RADIO_MUSIC_DUCK_MS = 1300;

interface RadioVoice {
  readonly wave: OscillatorType;
  readonly blipSec: number;
  readonly gapMs: number;
  /** One pitch (Hz) per voice blip. */
  readonly pitches: readonly number[];
}

const RADIO_VOICES: Readonly<Record<RadioSpeakerId, RadioVoice>> = {
  kael: { wave: 'square', blipSec: 0.1, gapMs: 165, pitches: [138, 130, 146] },
  orin: { wave: 'triangle', blipSec: 0.13, gapMs: 190, pitches: [236, 262, 222, 248] },
  mara: { wave: 'sine', blipSec: 0.12, gapMs: 150, pitches: [392, 370, 415, 349] },
  echo: { wave: 'sawtooth', blipSec: 0.15, gapMs: 215, pitches: [196, 131, 277, 98] },
  ilsa: { wave: 'triangle', blipSec: 0.11, gapMs: 160, pitches: [311, 294, 330] },
  teo: { wave: 'square', blipSec: 0.085, gapMs: 135, pitches: [466, 523, 440, 494] },
};

export interface RadioSfxStep {
  readonly atMs: number;
  readonly play: (bus: AudioBusContext) => void;
}

/** Opening click, 3–4 voice blips and a static tail, as timed steps the engine schedules. */
export function buildRadioCommSteps(speaker: RadioSpeakerId): RadioSfxStep[] {
  const voice = RADIO_VOICES[speaker];
  const isEcho = speaker === 'echo';
  const steps: RadioSfxStep[] = [
    { atMs: 0, play: (bus) => playFilteredSfx(bus, 1450, 0.035, 'square', 0.05, 2600, 620, 'bandpass', 3) },
  ];
  voice.pitches.forEach((hz, i) => {
    steps.push({
      atMs: 110 + i * voice.gapMs,
      play: (bus) => {
        playTone(bus, hz, voice.blipSec, voice.wave, voice.wave === 'sine' ? 0.06 : 0.036, isEcho ? hz * 0.62 : hz * 0.94);
        // A detuned twin beats against the main voice: the Echo never sounds like one person.
        if (isEcho) playTone(bus, hz * 1.06, voice.blipSec, 'square', 0.02, hz * 1.4);
      },
    });
  });
  steps.push({
    atMs: 110 + voice.pitches.length * voice.gapMs,
    play: (bus) => playNoiseBurst(bus, isEcho ? 0.42 : 0.24, isEcho ? 0.05 : 0.03, 2300, 'bandpass', 0.8),
  });
  return steps;
}
