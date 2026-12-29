import { migrateAestheticStyle } from '../../data/aesthetics';
import {
  DEFAULT_DIFFICULTY_MODE,
  sanitizeDifficultyMode,
  type DifficultyModeId,
} from '../../data/difficultyModes';
import type { HitstopScale, ShakeScale } from '../../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../../data/visualPalette';
import type { AestheticStyle, PetKind } from '../types';

const BEST_SCORE_KEY = 'solo_roguelike_normal_best_v1';
const AESTHETIC_STYLE_KEY = 'jueguitoxd.aesthetic';
const SHAKE_SCALE_KEY = 'jueguitoxd.shakeScale';
const HITSTOP_SCALE_KEY = 'jueguitoxd.hitstopScale';
const LOW_QUALITY_LIGHTING_KEY = 'jueguitoxd.lowQualityLighting';
const BLOOM_QUALITY_KEY = 'jueguitoxd.bloomQuality';
const GRAPHICS_QUALITY_KEY = 'jueguitoxd.graphicsQuality';
const MASTER_VOLUME_KEY = 'jueguitoxd.masterVolume';
const MUSIC_VOLUME_KEY = 'jueguitoxd.musicVolume';
const SFX_VOLUME_KEY = 'jueguitoxd.sfxVolume';
const DIFFICULTY_MODE_KEY = 'jueguitoxd.difficultyMode';

export type GraphicsQuality = GraphicsQualitySetting;

export const DEFAULT_AUDIO_VOLUMES = {
  masterVolume: 0.85,
  musicVolume: 0.75,
  sfxVolume: 0.9,
} as const;

export function readBestScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    return Number(window.localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function writeBestScore(score: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function petKindForStage(stageNumber: number): PetKind | null {
  if (stageNumber < 2 || stageNumber % 3 === 1) return null;
  const petCycle: PetKind[] = ['hound', 'owl', 'frost_slime'];
  const slot = Math.floor(stageNumber - 2 - Math.floor((stageNumber - 2) / 3));
  return petCycle[slot % petCycle.length];
}

export function readHapticsPref(): boolean {
  try {
    return window.localStorage.getItem('jueguitoxd.haptics') !== '0';
  } catch {
    return true;
  }
}

export function sanitizeShakeScale(raw: unknown): ShakeScale {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return 1;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 1;
  return Math.round(Math.max(0, Math.min(1, num)) * 100) / 100;
}

export function sanitizeHitstopScale(raw: unknown): HitstopScale {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (num === 0) return 0;
  if (num === 0.5) return 0.5;
  return 1;
}

export function readShakeScalePref(): ShakeScale {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(SHAKE_SCALE_KEY);
    if (raw === null) return 1;
    return sanitizeShakeScale(raw);
  } catch {
    return 1;
  }
}

export function writeShakeScalePref(scale: ShakeScale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHAKE_SCALE_KEY, String(sanitizeShakeScale(scale)));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function readHitstopScalePref(): HitstopScale {
  if (typeof window === 'undefined') return 1;
  try {
    const raw = window.localStorage.getItem(HITSTOP_SCALE_KEY);
    if (raw === null) return 1;
    return sanitizeHitstopScale(raw);
  } catch {
    return 1;
  }
}

export function writeHitstopScalePref(scale: HitstopScale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HITSTOP_SCALE_KEY, String(sanitizeHitstopScale(scale)));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function readLowQualityLightingPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LOW_QUALITY_LIGHTING_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeLowQualityLightingPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOW_QUALITY_LIGHTING_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function sanitizeAestheticStyle(raw: unknown): AestheticStyle {
  return migrateAestheticStyle(raw);
}

export function readAestheticStylePref(): AestheticStyle {
  if (typeof window === 'undefined') return 'plano';
  try {
    return sanitizeAestheticStyle(window.localStorage.getItem(AESTHETIC_STYLE_KEY));
  } catch {
    return 'plano';
  }
}

export function isMobileViewportForDefaults(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth <= 920) return true;
  try {
    return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  } catch {
    return false;
  }
}

export function sanitizeBloomQuality(raw: unknown, isMobile = false): BloomQuality {
  if (raw === 'high' || raw === 'low' || raw === 'off') return raw;
  return isMobile ? 'low' : 'high';
}

export function readBloomQualityPref(isMobileOverride?: boolean): BloomQuality {
  const isMobile = isMobileOverride ?? isMobileViewportForDefaults();
  if (typeof window === 'undefined') return sanitizeBloomQuality(null, isMobile);
  try {
    const raw = window.localStorage.getItem(BLOOM_QUALITY_KEY);
    if (raw === null && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return 'off';
    }
    return sanitizeBloomQuality(raw, isMobile);
  } catch {
    return sanitizeBloomQuality(null, isMobile);
  }
}

export function writeBloomQualityPref(quality: BloomQuality): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeBloomQuality(quality);
    window.localStorage.setItem(BLOOM_QUALITY_KEY, clean);
    window.localStorage.setItem(GRAPHICS_QUALITY_KEY, clean);
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function sanitizeVolume(raw: unknown, fallback: number): number {
  const safeFallback = Number.isFinite(fallback) ? Math.max(0, Math.min(1, fallback)) : 0.85;
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return safeFallback;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return safeFallback;
  return Math.round(Math.max(0, Math.min(1, num)) * 100) / 100;
}

function readVolumePref(key: string, fallback: number): number {
  if (typeof window === 'undefined') return sanitizeVolume(null, fallback);
  try {
    return sanitizeVolume(window.localStorage.getItem(key), fallback);
  } catch {
    return sanitizeVolume(null, fallback);
  }
}

function writeVolumePref(key: string, value: number, fallback: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, String(sanitizeVolume(value, fallback)));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function readMasterVolumePref(): number {
  return readVolumePref(MASTER_VOLUME_KEY, DEFAULT_AUDIO_VOLUMES.masterVolume);
}

export function writeMasterVolumePref(volume: number): void {
  writeVolumePref(MASTER_VOLUME_KEY, volume, DEFAULT_AUDIO_VOLUMES.masterVolume);
}

export function readMusicVolumePref(): number {
  return readVolumePref(MUSIC_VOLUME_KEY, DEFAULT_AUDIO_VOLUMES.musicVolume);
}

export function writeMusicVolumePref(volume: number): void {
  writeVolumePref(MUSIC_VOLUME_KEY, volume, DEFAULT_AUDIO_VOLUMES.musicVolume);
}

export function readSfxVolumePref(): number {
  return readVolumePref(SFX_VOLUME_KEY, DEFAULT_AUDIO_VOLUMES.sfxVolume);
}

export function writeSfxVolumePref(volume: number): void {
  writeVolumePref(SFX_VOLUME_KEY, volume, DEFAULT_AUDIO_VOLUMES.sfxVolume);
}

export function readDifficultyModePref(): DifficultyModeId {
  if (typeof window === 'undefined') return DEFAULT_DIFFICULTY_MODE;
  try {
    return sanitizeDifficultyMode(window.localStorage.getItem(DIFFICULTY_MODE_KEY));
  } catch {
    return DEFAULT_DIFFICULTY_MODE;
  }
}

export function writeDifficultyModePref(mode: DifficultyModeId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DIFFICULTY_MODE_KEY, sanitizeDifficultyMode(mode));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}

export function sanitizeGraphicsQuality(raw: unknown, _isMobile = false): GraphicsQuality {
  if (raw === 'auto' || raw === 'high' || raw === 'low' || raw === 'off') return raw;
  return 'auto';
}

export function resolveEffectiveBloomQuality(quality: GraphicsQuality, isMobileOverride?: boolean): BloomQuality {
  if (quality === 'high' || quality === 'low' || quality === 'off') return quality;
  const isMobile = isMobileOverride ?? isMobileViewportForDefaults();
  if (typeof window !== 'undefined') {
    try {
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return 'off';
      }
    } catch {
      // Ignore matchMedia errors in restricted sandboxes.
    }
  }
  return isMobile ? 'low' : 'high';
}

export function readGraphicsQualityPref(_isMobileOverride?: boolean): GraphicsQuality {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(GRAPHICS_QUALITY_KEY) ?? window.localStorage.getItem(BLOOM_QUALITY_KEY);
    if (raw === null) {
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return 'off';
      }
      return 'auto';
    }
    return sanitizeGraphicsQuality(raw);
  } catch {
    return 'auto';
  }
}

export function writeGraphicsQualityPref(quality: GraphicsQuality): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeGraphicsQuality(quality);
    window.localStorage.setItem(GRAPHICS_QUALITY_KEY, clean);
    if (clean === 'auto') {
      window.localStorage.removeItem(BLOOM_QUALITY_KEY);
    } else {
      window.localStorage.setItem(BLOOM_QUALITY_KEY, clean);
    }
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}
