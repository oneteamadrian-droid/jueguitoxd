import type { PetKind } from '../types';

const BEST_SCORE_KEY = 'solo_roguelike_normal_best_v1';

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
