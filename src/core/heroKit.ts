/** Fills, cleans and compares the kit of a look. A look saved before the kit existed keeps the same Tres. */
import { KIT_OPTIONS, SECOND_SWATCHES, type HeroKit, type KitPartKey } from '../data/heroKit';
import type { SeededRng } from '../engine/SeededRng';
import type { CharacterAppearance } from './types';

type OriginalLook = Omit<CharacterAppearance, 'kit'>;

const KIT_PARTS = Object.keys(KIT_OPTIONS) as KitPartKey[];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function baseKit(look: OriginalLook): HeroKit {
  return {
    head: look.helmet,
    back: look.backGear,
    shoulders: look.shoulderStyle,
    chest: 'line',
    legs: 'line',
    belt: 'line',
    second: look.armorColor,
    camo: 'plain',
    mark: 'none',
    wear: 'issue',
    muzzle: 'none',
    under: 'none',
    magazine: 'none',
  };
}

const kits = new WeakMap<CharacterAppearance, HeroKit>();

/** The kit of a look: its own, or the one its five original choices describe. */
export function getHeroKit(look: CharacterAppearance): HeroKit {
  if (look.kit) return look.kit;
  let kit = kits.get(look);
  if (!kit) kits.set(look, kit = baseKit(look));
  return kit;
}

/** Keeps the known pieces of an untrusted kit. Returns undefined when there is nothing to keep. */
export function sanitizeHeroKit(raw: unknown, look: OriginalLook): HeroKit | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const given = raw as Record<string, unknown>;
  const clean: Record<string, string> = { ...baseKit(look) };
  for (const part of KIT_PARTS) {
    if (KIT_OPTIONS[part].some((o) => o.id === given[part])) clean[part] = String(given[part]);
  }
  if (typeof given.second === 'string' && HEX_COLOR.test(given.second)) clean.second = given.second.toLowerCase();
  return clean as unknown as HeroKit;
}

const ORIGINAL_FIELD = { head: 'helmet', back: 'backGear', shoulders: 'shoulderStyle' } as const;

/**
 * Puts pieces on. The five original choices follow the closest piece, so a server or a guest that only knows them
 * still sees somebody alike.
 */
export function wearKit(look: CharacterAppearance, patch: Partial<HeroKit>): CharacterAppearance {
  const kit: HeroKit = { ...getHeroKit(look), ...patch };
  const next = { ...look, kit } as Record<string, unknown>;
  for (const part of ['head', 'back', 'shoulders'] as const) {
    const option = KIT_OPTIONS[part].find((o) => o.id === kit[part]);
    if (option) next[ORIGINAL_FIELD[part]] = option.like ?? option.id;
  }
  return next as unknown as CharacterAppearance;
}

export function heroKitKey(look: CharacterAppearance): string {
  const kit = getHeroKit(look);
  let key = kit.second;
  for (const part of KIT_PARTS) key += `|${kit[part]}`;
  return key;
}

/** Clothes at random. Weapon parts stay as they are: those are a decision, not a costume. */
export function randomKit(look: CharacterAppearance, rng: SeededRng): CharacterAppearance {
  const patch: Record<string, string> = { second: rng.pick(SECOND_SWATCHES).hex };
  for (const part of KIT_PARTS) {
    if (part === 'muzzle' || part === 'under' || part === 'magazine') continue;
    patch[part] = rng.pick(KIT_OPTIONS[part]).id;
  }
  return wearKit(look, patch as Partial<HeroKit>);
}
