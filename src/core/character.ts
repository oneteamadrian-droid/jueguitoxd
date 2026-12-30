import { BACK_OPTIONS, HEAD_OPTIONS, type HeroKit, type KitOption } from '../data/heroKit';
import { getHeroKit, randomKit, sanitizeHeroKit, wearKit } from './heroKit';
import type {
  BackGearStyle,
  CharacterAppearance,
  HelmetStyle,
  ShoulderStyle,
} from './types';
import { SeededRng } from '../engine/SeededRng';

export interface StyleOption<T extends string> {
  id: T;
  label: string;
}

export interface ColorSwatch {
  id: string;
  label: string;
  hex: string;
}

export const HELMET_OPTIONS: readonly StyleOption<HelmetStyle>[] = [
  { id: 'spartan', label: 'Casco de dique' },
  { id: 'reaper', label: 'Capucha de trinchera' },
  { id: 'cyber', label: 'Escafandra de zapa' },
  { id: 'knight', label: 'Visera de vigía' },
  { id: 'oni', label: 'Careta de asalto' },
];

export const BACK_GEAR_OPTIONS: readonly StyleOption<BackGearStyle>[] = [
  { id: 'jetpack', label: 'Bombonas' },
  { id: 'cape', label: 'Capote' },
  { id: 'katana', label: 'Machetes cruzados' },
  { id: 'halo_ring', label: 'Bobina de cable' },
  { id: 'core', label: 'Radio de campaña' },
];

export const SHOULDER_OPTIONS: readonly StyleOption<ShoulderStyle>[] = [
  { id: 'heavy', label: 'Placa remachada' },
  { id: 'scarf', label: 'Bufanda de lana' },
  { id: 'spiked', label: 'Alambre de espino' },
  { id: 'sleek', label: 'Hombrera lisa' },
];

export const ARMOR_SWATCHES: readonly ColorSwatch[] = [
  { id: 'graphite', label: 'Grafito', hex: '#475569' },
  { id: 'cobalt', label: 'Cobalto', hex: '#2563eb' },
  { id: 'violet', label: 'Púrpura', hex: '#7c3aed' },
  { id: 'obsidian', label: 'Obsidiana', hex: '#27293d' },
  { id: 'titanium', label: 'Titanio', hex: '#94a3b8' },
  { id: 'crimson', label: 'Carmesí', hex: '#be123c' },
  { id: 'olive', label: 'Oliva', hex: '#6f7b4a' },
  { id: 'sand', label: 'Arena', hex: '#a8966b' },
  { id: 'rust', label: 'Óxido', hex: '#9a5d3f' },
  { id: 'bone', label: 'Hueso', hex: '#b8b09c' },
  { id: 'moss', label: 'Musgo', hex: '#4f7058' },
  { id: 'navy', label: 'Marino', hex: '#46607f' },
];

export const VISOR_SWATCHES: readonly ColorSwatch[] = [
  { id: 'halo_blue', label: 'Azul de guardia', hex: '#38bdf8' },
  { id: 'plasma_purple', label: 'Violeta', hex: '#c084fc' },
  { id: 'amber_visor', label: 'Ámbar', hex: '#fbbf24' },
  { id: 'emerald', label: 'Esmeralda', hex: '#34d399' },
  { id: 'crimson_glow', label: 'Carmesí', hex: '#fb7185' },
  { id: 'ice_white', label: 'Blanco', hex: '#f8fafc' },
];

export interface CharacterPreset {
  id: string;
  label: string;
  appearance: CharacterAppearance;
}

const LINE_ISSUE: CharacterAppearance = {
  helmet: 'spartan',
  backGear: 'jetpack',
  shoulderStyle: 'heavy',
  armorColor: '#475569',
  visorColor: '#38bdf8',
};

const outfit = (id: string, label: string, armorColor: string, visorColor: string, kit: Partial<HeroKit>): CharacterPreset => ({
  id,
  label,
  appearance: wearKit({ ...LINE_ISSUE, armorColor, visorColor }, kit),
});

/** Whole outfits, each one with a story behind it. */
export const CHARACTER_PRESETS: readonly CharacterPreset[] = [
  outfit('line', 'Recién llegado', '#475569', '#38bdf8', { second: '#6f7a88', mark: 'three' }),
  outfit('breach', 'Primero en la brecha', '#9a5d3f', '#fbbf24', { head: 'bell', back: 'shovel', shoulders: 'shield', chest: 'welded', legs: 'greaves', belt: 'tools', second: '#3f434a', camo: 'splinter', mark: 'gear', wear: 'battered' }),
  outfit('coast', 'Vuelto de la costa', '#46607f', '#f8fafc', { head: 'reaper', back: 'cape', shoulders: 'rope', chest: 'tunic', legs: 'waders', belt: 'canteen', second: '#b9ad93', camo: 'mud', mark: 'wave', wear: 'used' }),
  outfit('stretcher', 'Camillero sin camilla', '#b8b09c', '#34d399', { head: 'brim', back: 'stretcher', shoulders: 'sleek', chest: 'vest', legs: 'puttees', belt: 'canteen', second: '#8a4038', mark: 'cross', wear: 'used' }),
  outfit('pit', 'Lo que salió del pozo', '#6f7b4a', '#fbbf24', { head: 'gasmask', back: 'lantern', shoulders: 'fur', chest: 'apron', legs: 'skirt', belt: 'tags', second: '#8f8257', camo: 'blotch', mark: 'tally', wear: 'burnt' }),
  outfit('belt', 'Nido vacío', '#a8966b', '#fb7185', { head: 'crew', back: 'beltbox', shoulders: 'bare', chest: 'bandolier', legs: 'puttees', belt: 'grenades', second: '#66713f', camo: 'bands', mark: 'none', wear: 'battered' }),
];

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = LINE_ISSUE;

const STORAGE_KEY = 'solo_roguelike_character_v1';

export function sanitizeAppearance(raw: Partial<CharacterAppearance> | null | undefined): CharacterAppearance {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHARACTER_APPEARANCE };
  }
  const helmet = HELMET_OPTIONS.some((o) => o.id === raw.helmet)
    ? (raw.helmet as HelmetStyle)
    : DEFAULT_CHARACTER_APPEARANCE.helmet;
  const backGear = BACK_GEAR_OPTIONS.some((o) => o.id === raw.backGear)
    ? (raw.backGear as BackGearStyle)
    : DEFAULT_CHARACTER_APPEARANCE.backGear;
  const shoulderStyle = SHOULDER_OPTIONS.some((o) => o.id === raw.shoulderStyle)
    ? (raw.shoulderStyle as ShoulderStyle)
    : DEFAULT_CHARACTER_APPEARANCE.shoulderStyle;
  const armorColor = ARMOR_SWATCHES.some((s) => s.hex === raw.armorColor)
    ? (raw.armorColor as string)
    : DEFAULT_CHARACTER_APPEARANCE.armorColor;
  const visorColor = VISOR_SWATCHES.some((s) => s.hex === raw.visorColor)
    ? (raw.visorColor as string)
    : DEFAULT_CHARACTER_APPEARANCE.visorColor;

  const look = { helmet, backGear, shoulderStyle, armorColor, visorColor };
  const kit = sanitizeHeroKit(raw.kit, look);
  return kit ? { ...look, kit } : look;
}

export function loadCharacterAppearance(): CharacterAppearance {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_CHARACTER_APPEARANCE };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHARACTER_APPEARANCE };
    return sanitizeAppearance(JSON.parse(raw) as Partial<CharacterAppearance>);
  } catch {
    return { ...DEFAULT_CHARACTER_APPEARANCE };
  }
}

export function saveCharacterAppearance(appearance: CharacterAppearance): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function randomizeCharacterAppearance(current?: CharacterAppearance, rng?: SeededRng): CharacterAppearance {
  const source = rng ?? SeededRng.fromEntropy();
  return randomKit(
    { ...(current ?? LINE_ISSUE), armorColor: source.pick(ARMOR_SWATCHES).hex, visorColor: source.pick(VISOR_SWATCHES).hex },
    source,
  );
}

export function summarizeAppearance(appearance: CharacterAppearance): string {
  const { head, back } = getHeroKit(appearance);
  const label = (options: readonly KitOption[], id: string): string => options.find((o) => o.id === id)?.label ?? '';
  return `${label(HEAD_OPTIONS, head)} · ${label(BACK_OPTIONS, back)}`;
}
