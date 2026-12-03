import type { BiomeId } from '../../core/types';

export type MusicMode = 'title' | 'explore' | 'combat' | 'boss' | 'paused';

export interface BiomeMusicProfile {
  scale: number[];
  bassPattern: number[];
  arpPattern: number[];
  padIndices: [number, number, number];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  stepMs: number;
  filterBase: number;
}

export const BIOME_MUSIC_PROFILES: Record<BiomeId, BiomeMusicProfile> = {
  tech: {
    // A minor cyber-tactical (Halo CE meets synthwave)
    scale: [110, 123.47, 130.81, 146.83, 164.81, 174.61, 196, 220],
    bassPattern: [0, 0, 0, 4, 0, 0, 5, 4, 2, 2, 4, 2, 0, 0, 6, 4],
    arpPattern: [0, 4, 7, 4, 2, 5, 7, 5, 0, 4, 6, 7, 5, 4, 2, 1],
    padIndices: [0, 4, 7],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    stepMs: 122,
    filterBase: 640,
  },
  lava: {
    // G Phrygian industrial magma
    scale: [98, 103.83, 123.47, 130.81, 146.83, 155.56, 185, 196],
    bassPattern: [0, 0, 1, 0, 0, 0, 4, 1, 0, 0, 5, 4, 3, 1, 0, 1],
    arpPattern: [0, 1, 4, 5, 4, 1, 3, 0, 0, 4, 6, 7, 5, 4, 1, 0],
    padIndices: [0, 4, 5],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    stepMs: 116,
    filterBase: 760,
  },
  ice: {
    // B minor crystalline glass
    scale: [123.47, 138.59, 146.83, 164.81, 185, 196, 220, 246.94],
    bassPattern: [0, 0, 2, 0, 4, 0, 2, 0, 5, 5, 4, 2, 0, 2, 6, 4],
    arpPattern: [0, 2, 4, 7, 6, 4, 2, 4, 0, 4, 7, 6, 4, 2, 1, 2],
    padIndices: [0, 2, 4],
    bassWave: 'triangle',
    leadWave: 'sine',
    stepMs: 128,
    filterBase: 920,
  },
  toxic: {
    // G# Locrian acid pulse
    scale: [103.83, 110, 123.47, 138.59, 146.83, 164.81, 185, 207.65],
    bassPattern: [0, 1, 0, 3, 0, 1, 4, 3, 0, 0, 5, 3, 1, 0, 6, 4],
    arpPattern: [0, 3, 4, 6, 3, 1, 4, 3, 0, 4, 6, 7, 4, 3, 1, 0],
    padIndices: [0, 3, 6],
    bassWave: 'square',
    leadWave: 'sawtooth',
    stepMs: 118,
    filterBase: 690,
  },
  void: {
    // Bb harmonic cosmic gothic
    scale: [116.54, 130.81, 138.59, 155.56, 174.61, 185, 220, 233.08],
    bassPattern: [0, 0, 4, 0, 5, 4, 2, 0, 0, 2, 5, 6, 4, 2, 1, 0],
    arpPattern: [0, 4, 5, 7, 6, 4, 2, 5, 0, 2, 6, 7, 5, 4, 2, 0],
    padIndices: [0, 4, 6],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    stepMs: 124,
    filterBase: 710,
  },
};

export const TITLE_CHIME_STEPS: Record<number, number> = {
  0: 7,
  6: 4,
  12: 5,
  18: 2,
  24: 7,
  28: 6,
};

export function computeMusicStepMs(
  mode: MusicMode,
  biome: BiomeId,
  bossIntensity: boolean | 1 | 2 | 3,
): number {
  const profile = BIOME_MUSIC_PROFILES[biome] ?? BIOME_MUSIC_PROFILES.tech;
  if (mode === 'boss') {
    const level = typeof bossIntensity === 'boolean' ? (bossIntensity ? 2 : 1) : bossIntensity;
    if (level >= 3) return 86;
    if (level === 2) return 96;
    return 106;
  }
  if (mode === 'combat') {
    return profile.stepMs;
  }
  if (mode === 'explore') {
    return Math.round(profile.stepMs * 1.24);
  }
  return 155;
}

export function computeTargetMusicGain(
  mode: MusicMode,
  muted: boolean,
  musicMuted: boolean,
  voiceDucked: boolean,
): number {
  if (muted || musicMuted) return 0.0001;
  let base = 0.78;
  if (mode === 'title') base = 0.62;
  else if (mode === 'explore') base = 0.64;
  else if (mode === 'paused') base = 0.28;
  else if (mode === 'boss') base = 0.92;
  if (voiceDucked) base *= 0.3;
  return base;
}
