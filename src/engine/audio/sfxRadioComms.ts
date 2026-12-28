import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import { SeededRng } from '../SeededRng';
import { playFilteredSfx, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

/** Covers the click, the inhale (or Echo's empty gap), the voice blips and the static tail. */
export const RADIO_MUSIC_DUCK_MS = 1800;
export const RADIO_BREATH_START_MS = 60;
const RADIO_POST_BREATH_GAP_MS = 40;
const ECHO_SILENT_GAP_MS = 380;
export const RADIO_KNOCK_GAP_MS = 140;
export const RADIO_ECHO_KNOCK_DELAY_MS = 900;

/** Strictly cosmetic noise-offset PRNG for radio breath synthesis; never shared with simulation RNG. */
const radioBreathRng = new SeededRng('radio-breath-fx');

interface RadioVoice {
  readonly wave: OscillatorType;
  readonly blipSec: number;
  readonly gapMs: number;
  /** One pitch (Hz) per voice blip. */
  readonly pitches: readonly number[];
}

interface RadioBreathProfile {
  readonly durationMs: number;
  readonly freqStartHz: number;
  readonly freqEndHz: number;
  readonly q: number;
  readonly peakVolume: number;
}

export interface RadioBreathTiming {
  readonly startMs: number;
  readonly durationMs: number;
  readonly voiceStartMs: number;
  readonly breathes: boolean;
}

const RADIO_VOICES: Readonly<Record<RadioSpeakerId, RadioVoice>> = {
  kael: { wave: 'square', blipSec: 0.1, gapMs: 165, pitches: [138, 130, 146] },
  orin: { wave: 'triangle', blipSec: 0.13, gapMs: 190, pitches: [236, 262, 222, 248] },
  mara: { wave: 'sine', blipSec: 0.12, gapMs: 150, pitches: [392, 370, 415, 349] },
  echo: { wave: 'sawtooth', blipSec: 0.15, gapMs: 215, pitches: [196, 131, 277, 98] },
  ilsa: { wave: 'triangle', blipSec: 0.11, gapMs: 160, pitches: [311, 294, 330] },
  teo: { wave: 'square', blipSec: 0.085, gapMs: 135, pitches: [466, 523, 440, 494] },
  brun: { wave: 'triangle', blipSec: 0.12, gapMs: 180, pitches: [175, 165, 185, 156] },
  reyes: { wave: 'triangle', blipSec: 0.115, gapMs: 170, pitches: [262, 247, 277] },
};

/** Subtle speaker-specific inhales (300–450 ms). Echo never breathes (null). */
const RADIO_BREATHS: Readonly<Record<RadioSpeakerId, RadioBreathProfile | null>> = {
  teo: { durationMs: 300, freqStartHz: 1180, freqEndHz: 1620, q: 1.9, peakVolume: 0.026 },
  ilsa: { durationMs: 360, freqStartHz: 960, freqEndHz: 1320, q: 1.7, peakVolume: 0.027 },
  mara: { durationMs: 380, freqStartHz: 1050, freqEndHz: 1420, q: 2.0, peakVolume: 0.025 },
  kael: { durationMs: 400, freqStartHz: 840, freqEndHz: 1160, q: 1.5, peakVolume: 0.029 },
  orin: { durationMs: 450, freqStartHz: 680, freqEndHz: 960, q: 1.1, peakVolume: 0.032 },
  // Brun is wounded: a long, ragged inhale. The Portavoz copies his voice, never this.
  brun: { durationMs: 440, freqStartHz: 760, freqEndHz: 1080, q: 1.3, peakVolume: 0.034 },
  reyes: { durationMs: 340, freqStartHz: 900, freqEndHz: 1240, q: 1.6, peakVolume: 0.027 },
  echo: null,
};

export type RadioSfxStepKind = 'click' | 'breath' | 'voice' | 'tail' | 'knock';
export type RadioKnockMode = 'live' | 'echo_return';

export interface RadioSfxStep {
  readonly atMs: number;
  readonly kind: RadioSfxStepKind;
  readonly play: (bus: AudioBusContext) => void;
}

/** Shared audio/UI timeline for the pre-speech breath window (Echo keeps the same gap, silent). */
export function getRadioBreathTiming(speaker: RadioSpeakerId): RadioBreathTiming {
  const profile = RADIO_BREATHS[speaker];
  const durationMs = profile ? profile.durationMs : ECHO_SILENT_GAP_MS;
  return {
    startMs: RADIO_BREATH_START_MS,
    durationMs,
    voiceStartMs: RADIO_BREATH_START_MS + durationMs + RADIO_POST_BREATH_GAP_MS,
    breathes: profile !== null,
  };
}

/** Rising filtered-noise inhale for living speakers (`playNoiseBurst` only decays). */
function playRadioBreath(bus: AudioBusContext, profile: RadioBreathProfile): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const durationSec = profile.durationMs / 1000;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = profile.q;
  filter.frequency.setValueAtTime(profile.freqStartHz, now);
  filter.frequency.linearRampToValueAtTime(profile.freqEndHz, now + durationSec);

  const gain = ctx.createGain();
  const peakAt = now + durationSec * 0.82;
  gain.gain.setValueAtTime(0.0005, now);
  gain.gain.exponentialRampToValueAtTime(profile.peakVolume, peakAt);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);

  registerVoice?.(durationSec, () => src.stop());
  const maxOffset = Math.max(0, noiseBuffer.duration - durationSec - 0.05);
  src.start(now, radioBreathRng.next() * Math.min(0.4, maxOffset), durationSec);
}

/** Rising breath-only step for living speakers (`null` for Echo, which never breathes). */
export function buildRadioBreathStep(speaker: RadioSpeakerId): RadioSfxStep | null {
  const breath = RADIO_BREATHS[speaker];
  if (!breath) return null;
  return {
    atMs: 0,
    kind: 'breath',
    play: (bus) => playRadioBreath(bus, breath),
  };
}

/** Opening click, living inhale (or Echo's silent gap), 3–4 voice blips and a static tail. */
/** `voiceAs` borrows another speaker's voice; the breath (or its absence) always stays the real speaker's. */
export function buildRadioCommSteps(speaker: RadioSpeakerId, voiceAs?: RadioSpeakerId): RadioSfxStep[] {
  const voice = RADIO_VOICES[voiceAs ?? speaker];
  const breath = RADIO_BREATHS[speaker];
  const timing = getRadioBreathTiming(speaker);
  // A borrowed voice drops the Echo's detune too: only the silent breath window remains.
  const isEcho = speaker === 'echo' && !voiceAs;
  const steps: RadioSfxStep[] = [
    {
      atMs: 0,
      kind: 'click',
      play: (bus) => playFilteredSfx(bus, 1450, 0.035, 'square', 0.05, 2600, 620, 'bandpass', 3),
    },
  ];
  if (breath) {
    steps.push({
      atMs: timing.startMs,
      kind: 'breath',
      play: (bus) => playRadioBreath(bus, breath),
    });
  }
  voice.pitches.forEach((hz, i) => {
    steps.push({
      atMs: timing.voiceStartMs + i * voice.gapMs,
      kind: 'voice',
      play: (bus) => {
        playTone(bus, hz, voice.blipSec, voice.wave, voice.wave === 'sine' ? 0.06 : 0.036, isEcho ? hz * 0.62 : hz * 0.94);
        // A detuned twin beats against the main voice: the Echo never sounds like one person.
        if (isEcho) playTone(bus, hz * 1.06, voice.blipSec, 'square', 0.02, hz * 1.4);
      },
    });
  });
  steps.push({
    atMs: timing.voiceStartMs + voice.pitches.length * voice.gapMs,
    kind: 'tail',
    play: (bus) => playNoiseBurst(bus, isEcho ? 0.42 : 0.24, isEcho ? 0.05 : 0.03, 2300, 'bandpass', 0.8),
  });
  return steps;
}

/**
 * Two dry handheld-mic knocks (~140 ms apart), or Echo's muffled ~900 ms playback of them
 * without breath.
 */
export function buildRadioKnockSteps(mode: RadioKnockMode = 'live'): RadioSfxStep[] {
  const baseAtMs = mode === 'echo_return' ? RADIO_ECHO_KNOCK_DELAY_MS : 0;
  const playTap = (bus: AudioBusContext, weight: number): void => {
    if (mode === 'echo_return') {
      // Muffled, narrow-band recording of the player's own two knocks; zero breath.
      playFilteredSfx(bus, 210, 0.044, 'triangle', 0.04 * weight, 540, 72, 'bandpass', 3.4);
      playNoiseBurst(bus, 0.024, 0.024 * weight, 720, 'bandpass', 3.0);
      playNoiseBurst(bus, 0.08, 0.012 * weight, 1450, 'bandpass', 1.8);
      return;
    }
    playFilteredSfx(bus, 210, 0.042, 'triangle', 0.075 * weight, 920, 72, 'bandpass', 2.0);
    playNoiseBurst(bus, 0.018, 0.05 * weight, 1750, 'bandpass', 2.4);
  };
  return [
    { atMs: baseAtMs, kind: 'knock', play: (bus) => playTap(bus, 1) },
    { atMs: baseAtMs + RADIO_KNOCK_GAP_MS, kind: 'knock', play: (bus) => playTap(bus, 0.94) },
  ];
}
