/**
 * Pure ambience profiles and deterministic stereo texture synthesis for the 5 biomes + Hub.
 * Zero Web Audio or DOM dependency; safe to run in headless Node/tests.
 */
import type { BiomeId } from '../core/types';

export type AmbienceProfileId = 'hub' | BiomeId;
export const AMBIENCE_PROFILE_IDS: readonly AmbienceProfileId[] = [
  'hub',
  'tech',
  'lava',
  'ice',
  'toxic',
  'void',
];

export type AmbienceTextureKind = 'chime' | 'relay' | 'crackle' | 'shimmer' | 'drip' | 'wash';

export interface AmbienceProfile {
  readonly id: AmbienceProfileId;
  readonly droneHz: number;
  readonly droneWave: OscillatorType;
  readonly droneDetuneCents: number;
  readonly droneCutoffHz: number;
  readonly droneGain: number;
  readonly subHz: number;
  readonly subGain: number;
  readonly harmonicHz: number;
  readonly harmonicDetuneCents: number;
  readonly harmonicGain: number;
  readonly harmonicTremoloHz: number;
  readonly bedFilter: BiquadFilterType;
  readonly bedFilterHz: number;
  readonly bedFilterQ: number;
  readonly bedLfoHz: number;
  readonly bedLfoDepthHz: number;
  readonly bedGain: number;
  readonly noiseColor: number;
  readonly texture: AmbienceTextureKind;
  readonly textureRateHz: number;
  readonly textureMix: number;
  readonly stereoWidth: number;
  readonly autoPanHz: number;
}

export const AMBIENCE_CROSSFADE_SEC = 1.2;
export const AMBIENCE_LOOP_SEC = 4;
export const AMBIENCE_MASTER_GAIN = 0.6;

export const AMBIENCE_PROFILES: Readonly<Record<AmbienceProfileId, AmbienceProfile>> = {
  hub: {
    id: 'hub',
    droneHz: 55,
    droneWave: 'sawtooth',
    droneDetuneCents: 7,
    droneCutoffHz: 180,
    droneGain: 0.05,
    subHz: 41.2,
    subGain: 0.05,
    harmonicHz: 659.25,
    harmonicDetuneCents: 3,
    harmonicGain: 0.008,
    harmonicTremoloHz: 0.25,
    bedFilter: 'lowpass',
    bedFilterHz: 320,
    bedFilterQ: 0.7,
    bedLfoHz: 0.07,
    bedLfoDepthHz: 90,
    bedGain: 0.32,
    noiseColor: 0.02,
    texture: 'chime',
    textureRateHz: 0.35,
    textureMix: 0.6,
    stereoWidth: 0.55,
    autoPanHz: 0.05,
  },
  tech: {
    id: 'tech',
    droneHz: 55,
    droneWave: 'sawtooth',
    droneDetuneCents: 4,
    droneCutoffHz: 220,
    droneGain: 0.055,
    subHz: 27.5,
    subGain: 0.035,
    harmonicHz: 165,
    harmonicDetuneCents: 5,
    harmonicGain: 0.006,
    harmonicTremoloHz: 6,
    bedFilter: 'bandpass',
    bedFilterHz: 2600,
    bedFilterQ: 1.4,
    bedLfoHz: 0.11,
    bedLfoDepthHz: 700,
    bedGain: 0.22,
    noiseColor: 0.6,
    texture: 'relay',
    textureRateHz: 0.5,
    textureMix: 0.9,
    stereoWidth: 0.6,
    autoPanHz: 0.08,
  },
  lava: {
    id: 'lava',
    droneHz: 36.7,
    droneWave: 'triangle',
    droneDetuneCents: 9,
    droneCutoffHz: 120,
    droneGain: 0.06,
    subHz: 24.5,
    subGain: 0.07,
    harmonicHz: 73.4,
    harmonicDetuneCents: 6,
    harmonicGain: 0.01,
    harmonicTremoloHz: 0.13,
    bedFilter: 'bandpass',
    bedFilterHz: 1800,
    bedFilterQ: 0.9,
    bedLfoHz: 0.05,
    bedLfoDepthHz: 500,
    bedGain: 0.3,
    noiseColor: 0.35,
    texture: 'crackle',
    textureRateHz: 10,
    textureMix: 1.0,
    stereoWidth: 0.7,
    autoPanHz: 0.06,
  },
  ice: {
    id: 'ice',
    droneHz: 123.47,
    droneWave: 'sine',
    droneDetuneCents: 12,
    droneCutoffHz: 900,
    droneGain: 0.022,
    subHz: 61.7,
    subGain: 0.02,
    harmonicHz: 1975.5,
    harmonicDetuneCents: 8,
    harmonicGain: 0.006,
    harmonicTremoloHz: 0.6,
    bedFilter: 'bandpass',
    bedFilterHz: 1150,
    bedFilterQ: 7.5,
    bedLfoHz: 0.09,
    bedLfoDepthHz: 520,
    bedGain: 0.5,
    noiseColor: 0.5,
    texture: 'shimmer',
    textureRateHz: 0.8,
    textureMix: 0.5,
    stereoWidth: 0.85,
    autoPanHz: 0.1,
  },
  toxic: {
    id: 'toxic',
    droneHz: 51.9,
    droneWave: 'square',
    droneDetuneCents: 6,
    droneCutoffHz: 160,
    droneGain: 0.04,
    subHz: 25.96,
    subGain: 0.04,
    harmonicHz: 77.8,
    harmonicDetuneCents: 4,
    harmonicGain: 0.008,
    harmonicTremoloHz: 0.21,
    bedFilter: 'lowpass',
    bedFilterHz: 520,
    bedFilterQ: 2.2,
    bedLfoHz: 0.06,
    bedLfoDepthHz: 160,
    bedGain: 0.28,
    noiseColor: 0.15,
    texture: 'drip',
    textureRateHz: 1.6,
    textureMix: 0.8,
    stereoWidth: 0.6,
    autoPanHz: 0.07,
  },
  void: {
    id: 'void',
    droneHz: 58.27,
    droneWave: 'sawtooth',
    droneDetuneCents: 14,
    droneCutoffHz: 140,
    droneGain: 0.05,
    subHz: 29.14,
    subGain: 0.06,
    harmonicHz: 174.6,
    harmonicDetuneCents: 11,
    harmonicGain: 0.012,
    harmonicTremoloHz: 0.09,
    bedFilter: 'lowpass',
    bedFilterHz: 260,
    bedFilterQ: 0.5,
    bedLfoHz: 0.03,
    bedLfoDepthHz: 80,
    bedGain: 0.3,
    noiseColor: 0.02,
    texture: 'wash',
    textureRateHz: 0.12,
    textureMix: 0.7,
    stereoWidth: 0.9,
    autoPanHz: 0.04,
  },
};

function isAmbienceProfileId(id: string | null | undefined): id is AmbienceProfileId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(AMBIENCE_PROFILES, id);
}

export function resolveAmbienceProfileId(
  inHub: boolean,
  biome: string | null | undefined,
): AmbienceProfileId {
  if (inHub) return 'hub';
  return isAmbienceProfileId(biome) ? biome : 'tech';
}

export function resolveAmbienceProfile(id: string | null | undefined): AmbienceProfile {
  return isAmbienceProfileId(id) ? AMBIENCE_PROFILES[id] : AMBIENCE_PROFILES.hub;
}

function hash01(seed: number): number {
  let x = Math.imul(seed | 0, 0x9e3779b1) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function hashSigned(seed: number): number {
  return hash01(seed) * 2 - 1;
}

/** Synthesizes one seamlessly looping deterministic stereo channel for an ambience profile. */
export function renderAmbienceTextureChannel(
  out: Float32Array,
  sampleRate: number,
  profile: AmbienceProfile,
  channel: 0 | 1,
): void {
  const len = out.length;
  const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
  if (len <= 0) return;

  const profileIdx = Math.max(0, AMBIENCE_PROFILE_IDS.indexOf(profile.id));
  const seedBase = profileIdx * 7919 + channel * 104729;

  // 1. One-pole colored noise bed with seamless head/tail crossfade
  const fade = Math.min(Math.floor(sr * 0.08), Math.floor(len / 4));
  const tmp = new Float32Array(len + fade);
  const color = Math.max(0.001, Math.min(1, profile.noiseColor));
  let lp = 0;
  for (let i = 0; i < tmp.length; i++) {
    lp += (hashSigned(seedBase + i) - lp) * color;
    tmp[i] = lp;
  }
  let bedPeak = 0;
  for (let i = 0; i < len; i++) {
    let sample = tmp[i];
    if (i < fade && fade > 0) {
      const t = i / fade;
      sample = tmp[i] * t + tmp[len + i] * (1 - t);
    }
    out[i] = sample;
    const abs = Math.abs(sample);
    if (abs > bedPeak) bedPeak = abs;
  }
  const bedNorm = bedPeak > 1e-6 ? 1 / bedPeak : 1;
  for (let i = 0; i < len; i++) out[i] *= bedNorm * 0.55;

  // 2. Shared-time stereo procedural texture events wrapping modulo loop length
  const eventCount = Math.max(1, Math.round((profile.textureRateHz * len) / sr));
  const eventSeedBase = profileIdx * 13397;
  const twoPi = Math.PI * 2;
  for (let e = 0; e < eventCount; e++) {
    const start = Math.floor(hash01(eventSeedBase + e * 31 + 1) * len) % len;
    const pr = hash01(eventSeedBase + e * 31 + 7);
    const ampRoll = hash01(eventSeedBase + e * 31 + 13);
    const stereoScale = channel === 0 ? 1 - profile.stereoWidth * pr : 1 - profile.stereoWidth * (1 - pr);
    const scale = profile.textureMix * stereoScale;

    if (profile.texture === 'chime') {
      const dur = Math.floor(sr * 1.8);
      for (let n = 0; n < dur; n++) {
        const t = n / sr;
        const env = Math.exp(-t / 1.6) * Math.min(1, t / 0.008);
        const s = (Math.sin(twoPi * 880 * t) * 0.65 + Math.sin(twoPi * 1318.5 * t) * 0.35) * env * 0.28 * scale;
        out[(start + n) % len] += s;
      }
    } else if (profile.texture === 'relay') {
      const dur = Math.floor(sr * 0.03);
      for (let n = 0; n < dur; n++) {
        const t = n / sr;
        const click = t < 0.003 ? hashSigned(seedBase + e * 257 + n) * Math.exp(-t / 0.0015) * 0.7 : 0;
        const ring = Math.sin(twoPi * 2000 * t) * Math.exp(-t / 0.012) * 0.35;
        out[(start + n) % len] += (click + ring) * scale;
      }
    } else if (profile.texture === 'crackle') {
      const dur = Math.max(2, Math.floor(sr * 0.002));
      const amp = ampRoll * ampRoll * 0.9;
      for (let n = 0; n < dur; n++) {
        const env = 1 - n / dur;
        out[(start + n) % len] += hashSigned(seedBase + e * 97 + n) * env * amp * scale;
      }
    } else if (profile.texture === 'shimmer') {
      const dur = Math.floor(sr * 1.2);
      const freq = 2600 + ampRoll * 1600;
      for (let n = 0; n < dur; n++) {
        const t = n / sr;
        const env = Math.exp(-t / 0.9) * Math.min(1, t / 0.02);
        out[(start + n) % len] += Math.sin(twoPi * freq * t) * env * 0.22 * scale;
      }
    } else if (profile.texture === 'drip') {
      const dur = Math.floor(sr * 0.14);
      let phase = 0;
      for (let n = 0; n < dur; n++) {
        const t = n / sr;
        const sweep = Math.min(1, t / 0.045);
        const freq = 320 + (980 - 320) * sweep;
        phase += (twoPi * freq) / sr;
        const env = Math.exp(-t / 0.06) * Math.min(1, t / 0.004);
        out[(start + n) % len] += Math.sin(phase) * env * 0.32 * scale;
      }
    } else {
      // Cavernous raised-cosine wash swell at harmonicHz * 0.5
      const dur = Math.floor(sr * 2.5);
      const freq = profile.harmonicHz * 0.5;
      for (let n = 0; n < dur; n++) {
        const u = n / dur;
        const env = 0.5 - 0.5 * Math.cos(twoPi * u);
        out[(start + n) % len] += Math.sin(twoPi * freq * (n / sr)) * env * 0.26 * scale;
      }
    }
  }

  // 3. Final peak normalization to 0.85 and finite sanitization
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const v = Number.isFinite(out[i]) ? out[i] : 0;
    out[i] = v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }
  const finalScale = peak > 1e-6 ? 0.85 / peak : 1;
  for (let i = 0; i < len; i++) out[i] *= finalScale;
}
