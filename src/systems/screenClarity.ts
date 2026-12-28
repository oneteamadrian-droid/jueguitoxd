/**
 * Screen clarity: how much the player wants on screen, and who owns the single line of text during a fight.
 * Client-side only. The simulation never reads this, so co-op peers can choose differently.
 */
export type HudMode = 'clean' | 'full';

export const HUD_MODE_STORAGE_KEY = 'solo_roguelike_hud_mode_v1';
export const DAMAGE_NUMBERS_STORAGE_KEY = 'solo_roguelike_damage_numbers_v1';
export const REDUCED_VIOLENCE_STORAGE_KEY = 'solo_roguelike_reduced_violence_v1';

let hudMode: HudMode | null = null;
let damageNumbers: boolean | null = null;
let reducedViolence: boolean | null = null;
const listeners = new Set<() => void>();

function readPref(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: the choice still holds until the page closes.
  }
}

function notify(): void {
  for (const listener of listeners) listener();
}

export function getHudMode(): HudMode {
  hudMode ??= readPref(HUD_MODE_STORAGE_KEY) === 'full' ? 'full' : 'clean';
  return hudMode;
}

export function setHudMode(mode: HudMode): void {
  hudMode = mode;
  writePref(HUD_MODE_STORAGE_KEY, mode);
  notify();
}

/** The full HUD always shows them; the clean one only when asked. */
export function areDamageNumbersVisible(): boolean {
  return getHudMode() === 'full' || getDamageNumbersPreference();
}

export function getDamageNumbersPreference(): boolean {
  damageNumbers ??= readPref(DAMAGE_NUMBERS_STORAGE_KEY) === '1';
  return damageNumbers;
}

export function setDamageNumbersPreference(enabled: boolean): void {
  damageNumbers = enabled;
  writePref(DAMAGE_NUMBERS_STORAGE_KEY, enabled ? '1' : '0');
  notify();
}

/** Softens blood stains and body remains without removing hit feedback or threat signals. */
export function getReducedViolencePreference(): boolean {
  reducedViolence ??= readPref(REDUCED_VIOLENCE_STORAGE_KEY) === '1';
  return reducedViolence;
}

export function setReducedViolencePreference(enabled: boolean): void {
  reducedViolence = enabled;
  writePref(REDUCED_VIOLENCE_STORAGE_KEY, enabled ? '1' : '0');
  notify();
}

export function subscribeScreenClarity(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Who can hold the line of text, from the one that always wins to the one that always yields. */
export const SCREEN_TEXT_PRIORITY = ['scene', 'letter', 'radio', 'taunt', 'prompt', 'objective', 'cue', 'notice'] as const;
export type ScreenTextOwner = (typeof SCREEN_TEXT_PRIORITY)[number];

const claims = new Set<ScreenTextOwner>();

/** Each overlay says whether it has something to show. It does not mean that it gets the line. */
export function claimScreenText(owner: ScreenTextOwner, wants: boolean): void {
  if (claims.has(owner) === wants) return;
  if (wants) claims.add(owner);
  else claims.delete(owner);
  notify();
}

export function getScreenTextOwner(): ScreenTextOwner | null {
  return SCREEN_TEXT_PRIORITY.find((owner) => claims.has(owner)) ?? null;
}

let glances = 0;

/** The player asks how things stand: the objective line comes up and the gauges beside the hero wake. */
export function requestGlance(): void {
  glances += 1;
  notify();
}

export function getGlanceCount(): number {
  return glances;
}

/** Forgets the cached choices and claims, so a test starts from what is stored. */
export function resetScreenClarityForTest(): void {
  hudMode = null;
  damageNumbers = null;
  reducedViolence = null;
  claims.clear();
}
