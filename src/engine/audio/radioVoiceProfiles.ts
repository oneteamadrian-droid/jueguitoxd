/**
 * Procedural military-radio voice & breath profiles for all 8 `RadioSpeakerId` speakers.
 * Pure static catalog: imports types only from `src/data/radioCommsCatalog.ts`.
 */
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';

/** Military-radio output passband applied AFTER soft-clip so harmonics stay strictly in-band. */
export const RADIO_BANDPASS_LOW_HZ = 350;
export const RADIO_BANDPASS_HIGH_HZ = 2800;

export interface RadioBreathProfile {
  readonly durationMs: number;
  readonly freqStartHz: number;
  readonly freqEndHz: number;
  readonly q: number;
  readonly peakVolume: number;
}

export interface RadioSyllableSpec {
  /** Onset offset in ms relative to `voiceStartMs`. */
  readonly offsetMs: number;
  /** Syllable duration in ms. */
  readonly durationMs: number;
  /** Fundamental frequency at syllable onset (Hz). */
  readonly f0StartHz: number;
  /** Fundamental frequency at syllable release (Hz). */
  readonly f0EndHz: number;
  /** Relative amplitude emphasis (0.75–1.1). */
  readonly emphasis: number;
  /** Subtle formant articulation ratio around base [F1, F2] (1.0 = exact nominal). */
  readonly formantShift: number;
}

export interface RadioVoiceProfile {
  readonly id: RadioSpeakerId;
  /** Speaker fundamental frequency bounds [minHz, maxHz]. */
  readonly f0RangeHz: readonly [number, number];
  /** Parallel dual-formant bandpass center frequencies [F1, F2] in Hz. */
  readonly formantsHz: readonly [number, number];
  /** Parallel formant bandpass Q factor (3.5–6.0). */
  readonly formantQ: number;
  /** Sawtooth weight in sawtooth/triangle harmonic blend (triangle = 1 - sawMix). */
  readonly sawMix: number;
  /** Subtle gated voice-grit noise blend injected before ADSR envelope. */
  readonly gritLevel: number;
  /** Soft-clip WaveShaper coloration drive (>= 1.0). */
  readonly drive: number;
  /** Peak syllable gain fed into the radio passband (balanced below combat danger SFX). */
  readonly voiceGain: number;
  /** Tape flutter LFO rate in Hz (0 for living speakers; > 0 for Echo). */
  readonly flutterHz: number;
  /** Tape flutter pitch depth in Hz (0 for living speakers; > 0 for Echo). */
  readonly flutterDepthHz: number;
  /** Filtered-noise mic squelch click duration in ms (12–22 ms) at transmission open/close. */
  readonly squelchClickMs: number;
  /** Mic squelch bandpass center frequency in Hz. */
  readonly squelchCenterHz: number;
  /** Mic squelch peak gain (balanced below combat danger SFX). */
  readonly squelchGain: number;
  /** Closing static tail duration in ms. */
  readonly tailDurationMs: number;
  /** Closing carrier static level. */
  readonly tailStaticLevel: number;
  /** Closing carrier static bandpass center frequency in Hz. */
  readonly tailStaticHz: number;
  /** Deterministic syllable sequence defining pitch contour and cadence. */
  readonly syllables: readonly RadioSyllableSpec[];
}

export interface RadioSquelchParams {
  readonly voiceSpeaker: RadioSpeakerId;
  readonly durationMs: number;
  readonly centerHz: number;
  readonly q: number;
  readonly gain: number;
  readonly noiseOffsetRatio: number;
}

export interface RadioBreathStepParams {
  readonly speaker: RadioSpeakerId;
  readonly durationMs: number;
  readonly freqStartHz: number;
  readonly freqEndHz: number;
  readonly q: number;
  readonly peakVolume: number;
  readonly noiseOffsetRatio: number;
}

export interface RadioVoiceSyllableParams {
  readonly voiceSpeaker: RadioSpeakerId;
  readonly f0StartHz: number;
  readonly f0EndHz: number;
  readonly durationMs: number;
  readonly f1Hz: number;
  readonly f2Hz: number;
  readonly formantQ: number;
  readonly sawMix: number;
  readonly gritLevel: number;
  readonly drive: number;
  readonly gain: number;
  readonly flutterHz: number;
  readonly flutterDepthHz: number;
  readonly noiseOffsetRatio: number;
}

export interface RadioTailParams {
  readonly voiceSpeaker: RadioSpeakerId;
  readonly durationMs: number;
  readonly staticLevel: number;
  readonly staticCenterHz: number;
  readonly staticQ: number;
  readonly squelch: RadioSquelchParams;
  readonly noiseOffsetRatio: number;
}

/** Subtle speaker-specific inhales (300–450 ms). Echo never breathes (null). */
export const RADIO_BREATH_PROFILES: Readonly<Record<RadioSpeakerId, RadioBreathProfile | null>> = {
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

export const RADIO_VOICE_PROFILES: Readonly<Record<RadioSpeakerId, RadioVoiceProfile>> = {
  // Commander, low baritone: f0 112–128 Hz, formants 420 / 1050 Hz, clipped steady bursts, falling assertive ending, light dry gravel.
  kael: {
    id: 'kael',
    f0RangeHz: [112, 128],
    formantsHz: [420, 1050],
    formantQ: 4.2,
    sawMix: 0.55,
    gritLevel: 0.14,
    drive: 2.1,
    voiceGain: 0.064,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 16,
    squelchCenterHz: 1920,
    squelchGain: 0.038,
    tailDurationMs: 190,
    tailStaticLevel: 0.022,
    tailStaticHz: 1850,
    syllables: [
      { offsetMs: 0, durationMs: 105, f0StartHz: 124, f0EndHz: 122, emphasis: 1.0, formantShift: 1.0 },
      { offsetMs: 175, durationMs: 110, f0StartHz: 128, f0EndHz: 123, emphasis: 1.05, formantShift: 0.97 },
      { offsetMs: 350, durationMs: 125, f0StartHz: 120, f0EndHz: 112, emphasis: 0.96, formantShift: 1.0 },
    ],
  },

  // Medic, calm alto: f0 195–218 Hz, formants 480 / 1380 Hz, measured unhurried cadence with brief pause, cleanest signal.
  mara: {
    id: 'mara',
    f0RangeHz: [195, 218],
    formantsHz: [480, 1380],
    formantQ: 3.8,
    sawMix: 0.36,
    gritLevel: 0.04,
    drive: 1.35,
    voiceGain: 0.06,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 13,
    squelchCenterHz: 2150,
    squelchGain: 0.032,
    tailDurationMs: 180,
    tailStaticLevel: 0.015,
    tailStaticHz: 2050,
    syllables: [
      { offsetMs: 0, durationMs: 125, f0StartHz: 208, f0EndHz: 212, emphasis: 0.96, formantShift: 1.0 },
      { offsetMs: 175, durationMs: 120, f0StartHz: 218, f0EndHz: 213, emphasis: 1.02, formantShift: 1.03 },
      { offsetMs: 420, durationMs: 130, f0StartHz: 206, f0EndHz: 201, emphasis: 0.98, formantShift: 0.98 },
      { offsetMs: 595, durationMs: 140, f0StartHz: 200, f0EndHz: 195, emphasis: 0.92, formantShift: 1.0 },
    ],
  },

  // Veteran, firm contralto: f0 178–202 Hz, formants 520 / 1500 Hz, crisp even rhythm, light mic pop.
  ilsa: {
    id: 'ilsa',
    f0RangeHz: [178, 202],
    formantsHz: [520, 1500],
    formantQ: 4.5,
    sawMix: 0.48,
    gritLevel: 0.1,
    drive: 1.85,
    voiceGain: 0.062,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 19,
    squelchCenterHz: 1780,
    squelchGain: 0.044,
    tailDurationMs: 180,
    tailStaticLevel: 0.021,
    tailStaticHz: 1920,
    syllables: [
      { offsetMs: 0, durationMs: 100, f0StartHz: 194, f0EndHz: 190, emphasis: 1.02, formantShift: 1.0 },
      { offsetMs: 165, durationMs: 100, f0StartHz: 202, f0EndHz: 195, emphasis: 1.04, formantShift: 1.02 },
      { offsetMs: 330, durationMs: 110, f0StartHz: 186, f0EndHz: 178, emphasis: 0.96, formantShift: 1.0 },
    ],
  },

  // Younger squadmate, restless tenor: f0 152–188 Hz, formants 560 / 1720 Hz, quicker uneven bursts with slight upward inflection.
  teo: {
    id: 'teo',
    f0RangeHz: [152, 188],
    formantsHz: [560, 1720],
    formantQ: 4.0,
    sawMix: 0.46,
    gritLevel: 0.08,
    drive: 1.65,
    voiceGain: 0.06,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 15,
    squelchCenterHz: 2280,
    squelchGain: 0.036,
    tailDurationMs: 170,
    tailStaticLevel: 0.019,
    tailStaticHz: 2150,
    syllables: [
      { offsetMs: 0, durationMs: 82, f0StartHz: 158, f0EndHz: 166, emphasis: 0.96, formantShift: 1.0 },
      { offsetMs: 118, durationMs: 92, f0StartHz: 174, f0EndHz: 182, emphasis: 1.04, formantShift: 1.04 },
      { offsetMs: 265, durationMs: 78, f0StartHz: 152, f0EndHz: 160, emphasis: 0.94, formantShift: 0.97 },
      { offsetMs: 385, durationMs: 96, f0StartHz: 172, f0EndHz: 188, emphasis: 1.05, formantShift: 1.0 },
    ],
  },

  // Act 3 guide, tense tenor: f0 162–182 Hz, formants 460 / 1620 Hz, hesitant staggered syllables, faint static crackle.
  orin: {
    id: 'orin',
    f0RangeHz: [162, 182],
    formantsHz: [460, 1620],
    formantQ: 4.8,
    sawMix: 0.5,
    gritLevel: 0.17,
    drive: 2.0,
    voiceGain: 0.061,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 18,
    squelchCenterHz: 2040,
    squelchGain: 0.04,
    tailDurationMs: 220,
    tailStaticLevel: 0.028,
    tailStaticHz: 2200,
    syllables: [
      { offsetMs: 0, durationMs: 110, f0StartHz: 172, f0EndHz: 168, emphasis: 0.95, formantShift: 1.0 },
      { offsetMs: 215, durationMs: 95, f0StartHz: 182, f0EndHz: 176, emphasis: 1.0, formantShift: 1.03 },
      { offsetMs: 365, durationMs: 115, f0StartHz: 166, f0EndHz: 162, emphasis: 0.92, formantShift: 0.96 },
      { offsetMs: 600, durationMs: 125, f0StartHz: 176, f0EndHz: 169, emphasis: 0.94, formantShift: 1.0 },
    ],
  },

  // Wounded corporal, strained baritone: f0 124–144 Hz, formants 450 / 1200 Hz, short strained bursts with downward droop, raspy noise blend + radio grit.
  brun: {
    id: 'brun',
    f0RangeHz: [124, 144],
    formantsHz: [450, 1200],
    formantQ: 4.4,
    sawMix: 0.58,
    gritLevel: 0.28,
    drive: 2.5,
    voiceGain: 0.063,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 20,
    squelchCenterHz: 1680,
    squelchGain: 0.042,
    tailDurationMs: 220,
    tailStaticLevel: 0.032,
    tailStaticHz: 1750,
    syllables: [
      { offsetMs: 0, durationMs: 92, f0StartHz: 144, f0EndHz: 134, emphasis: 1.0, formantShift: 1.0 },
      { offsetMs: 170, durationMs: 88, f0StartHz: 138, f0EndHz: 128, emphasis: 0.94, formantShift: 0.97 },
      { offsetMs: 380, durationMs: 96, f0StartHz: 140, f0EndHz: 129, emphasis: 0.98, formantShift: 1.02 },
      { offsetMs: 545, durationMs: 108, f0StartHz: 134, f0EndHz: 124, emphasis: 0.88, formantShift: 1.0 },
    ],
  },

  // Sergeant, warm clear mezzo: f0 210–236 Hz, formants 540 / 1650 Hz, articulate composed phrasing, low static.
  reyes: {
    id: 'reyes',
    f0RangeHz: [210, 236],
    formantsHz: [540, 1650],
    formantQ: 3.7,
    sawMix: 0.38,
    gritLevel: 0.06,
    drive: 1.45,
    voiceGain: 0.061,
    flutterHz: 0,
    flutterDepthHz: 0,
    squelchClickMs: 14,
    squelchCenterHz: 2100,
    squelchGain: 0.035,
    tailDurationMs: 185,
    tailStaticLevel: 0.017,
    tailStaticHz: 1980,
    syllables: [
      { offsetMs: 0, durationMs: 110, f0StartHz: 224, f0EndHz: 228, emphasis: 0.98, formantShift: 1.0 },
      { offsetMs: 165, durationMs: 115, f0StartHz: 236, f0EndHz: 230, emphasis: 1.04, formantShift: 1.03 },
      { offsetMs: 340, durationMs: 110, f0StartHz: 220, f0EndHz: 216, emphasis: 0.98, formantShift: 0.98 },
      { offsetMs: 515, durationMs: 120, f0StartHz: 218, f0EndHz: 210, emphasis: 0.94, formantShift: 1.0 },
    ],
  },

  // Hollow recording, uncanny: flat monotone f0 138–146 Hz, rigid uniform spacing, hollow narrow formants 650 / 1450 Hz, subtle tape flutter/static tail, zero breath.
  echo: {
    id: 'echo',
    f0RangeHz: [138, 146],
    formantsHz: [650, 1450],
    formantQ: 5.8,
    sawMix: 0.62,
    gritLevel: 0.18,
    drive: 2.2,
    voiceGain: 0.058,
    flutterHz: 5.5,
    flutterDepthHz: 2.2,
    squelchClickMs: 21,
    squelchCenterHz: 1580,
    squelchGain: 0.04,
    tailDurationMs: 350,
    tailStaticLevel: 0.036,
    tailStaticHz: 1650,
    syllables: [
      { offsetMs: 0, durationMs: 135, f0StartHz: 142, f0EndHz: 142, emphasis: 0.96, formantShift: 1.0 },
      { offsetMs: 210, durationMs: 135, f0StartHz: 141.5, f0EndHz: 142, emphasis: 0.96, formantShift: 1.0 },
      { offsetMs: 420, durationMs: 135, f0StartHz: 142.5, f0EndHz: 142, emphasis: 0.96, formantShift: 1.0 },
      { offsetMs: 630, durationMs: 135, f0StartHz: 142, f0EndHz: 141.5, emphasis: 0.96, formantShift: 1.0 },
    ],
  },
};

export function getRadioVoiceProfile(speaker: RadioSpeakerId): RadioVoiceProfile {
  return RADIO_VOICE_PROFILES[speaker];
}
