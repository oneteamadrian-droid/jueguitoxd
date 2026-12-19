import { migrateAestheticStyle } from '../../data/aesthetics';
import type { HitstopScale, ShakeScale } from '../../data/feel';
import type { BloomQuality } from '../../data/visualPalette';
import type { AestheticStyle, PetKind } from '../types';

const BEST_SCORE_KEY = 'solo_roguelike_normal_best_v1';
const AESTHETIC_STYLE_KEY = 'jueguitoxd.aesthetic';
const SHAKE_SCALE_KEY = 'jueguitoxd.shakeScale';
const HITSTOP_SCALE_KEY = 'jueguitoxd.hitstopScale';
const LOW_QUALITY_LIGHTING_KEY = 'jueguitoxd.lowQualityLighting';
const BLOOM_QUALITY_KEY = 'jueguitoxd.bloomQuality';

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
  let coarsePointer = false;
  try {
    coarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  } catch {
    coarsePointer = false;
  }
  const maxTouchPoints = typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
    ? navigator.maxTouchPoints
    : 0;
  const minSide = Math.min(window.innerWidth || Number.POSITIVE_INFINITY, window.innerHeight || Number.POSITIVE_INFINITY);
  return coarsePointer || (maxTouchPoints > 0 && minSide <= 900);
}

export function sanitizeBloomQuality(raw: unknown, isMobile = false): BloomQuality {
  if (raw === 'high' || raw === 'low' || raw === 'off') return raw;
  return isMobile ? 'low' : 'high';
}

export function readBloomQualityPref(isMobileOverride?: boolean): BloomQuality {
  const isMobile = isMobileOverride ?? isMobileViewportForDefaults();
  if (typeof window === 'undefined') return sanitizeBloomQuality(null, isMobile);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(BLOOM_QUALITY_KEY);
  } catch {
    raw = null;
  }
  if (raw === 'high' || raw === 'low' || raw === 'off') return raw;
  if (isMobileOverride === undefined) {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'off';
    } catch {
      // Ignore matchMedia errors in restricted sandboxes.
    }
  }
  return sanitizeBloomQuality(raw, isMobile);
}

export function writeBloomQualityPref(quality: BloomQuality): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BLOOM_QUALITY_KEY, sanitizeBloomQuality(quality));
  } catch {
    // Ignore storage quota errors in restricted sandboxes.
  }
}
