/** Outfits kept on their hook in the locker of Tres, by whoever plays on this device. */
import { sanitizeAppearance } from './character';
import type { CharacterAppearance } from './types';

const STORAGE_KEY = 'solo_roguelike_outfits_v1';
export const OUTFIT_HOOKS = 4;

export type OutfitRack = readonly (CharacterAppearance | null)[];

/** Cleans an untrusted rack: always the same number of hooks, each one empty or with a valid look. */
export function sanitizeOutfits(raw: unknown): OutfitRack {
  const given: readonly unknown[] = Array.isArray(raw) ? raw : [];
  return Array.from({ length: OUTFIT_HOOKS }, (_, i) => {
    const look = given[i];
    return typeof look === 'object' && look !== null ? sanitizeAppearance(look) : null;
  });
}

export function loadOutfits(): OutfitRack {
  try {
    const raw = typeof window === 'undefined' ? null : window.localStorage?.getItem(STORAGE_KEY);
    return sanitizeOutfits(raw ? JSON.parse(raw) : null);
  } catch {
    return sanitizeOutfits(null);
  }
}

export function saveOutfits(rack: OutfitRack): void {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(rack));
  } catch {
    // Private windows cannot keep anything.
  }
}
