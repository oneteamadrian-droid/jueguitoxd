/** What whoever plays on this device keeps in the locker of Tres: outfits on their hook, and the name on the plate. */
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

// ---------------------------------------------------------------- the plate

const NAME_KEY = 'jueguitoxd.playerName';
export const PLAYER_NAME_MAX = 16;
/** The seat of whoever plays alone and has not written anything. */
export const UNNAMED_SEAT = 'J1';

export const cleanPlayerName = (raw: string): string => raw.replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, PLAYER_NAME_MAX);

/** Others read it in a squad. Alone the game says it once, and it is not you who says it (`systems/companionEchoes.ts`). */
export function loadPlayerName(): string {
  try {
    return cleanPlayerName(typeof window === 'undefined' ? '' : window.localStorage?.getItem(NAME_KEY) ?? '');
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    window.localStorage?.setItem(NAME_KEY, cleanPlayerName(name));
  } catch {
    // Private windows cannot keep anything.
  }
}
