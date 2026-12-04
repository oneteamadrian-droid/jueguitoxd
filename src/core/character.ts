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
  { id: 'spartan', label: 'Visor MK-V' },
  { id: 'reaper', label: 'Capucha' },
  { id: 'cyber', label: 'Cíclope' },
  { id: 'knight', label: 'Yelmo' },
  { id: 'oni', label: 'Máscara Oni' },
];

export const BACK_GEAR_OPTIONS: readonly StyleOption<BackGearStyle>[] = [
  { id: 'jetpack', label: 'Propulsor' },
  { id: 'cape', label: 'Capa Táctica' },
  { id: 'katana', label: 'Doble Katana' },
  { id: 'halo_ring', label: 'Aro Orbital' },
  { id: 'core', label: 'Núcleo Dorsal' },
];

export const SHOULDER_OPTIONS: readonly StyleOption<ShoulderStyle>[] = [
  { id: 'heavy', label: 'Blindaje Pesado' },
  { id: 'scarf', label: 'Bufanda' },
  { id: 'spiked', label: 'Púas' },
  { id: 'sleek', label: 'Sigilo' },
];

export const ARMOR_SWATCHES: readonly ColorSwatch[] = [
  { id: 'graphite', label: 'Grafito', hex: '#475569' },
  { id: 'cobalt', label: 'Cobalto', hex: '#2563eb' },
  { id: 'violet', label: 'Púrpura', hex: '#7c3aed' },
  { id: 'obsidian', label: 'Obsidiana', hex: '#27293d' },
  { id: 'titanium', label: 'Titanio', hex: '#94a3b8' },
  { id: 'crimson', label: 'Carmesí', hex: '#be123c' },
];

export const VISOR_SWATCHES: readonly ColorSwatch[] = [
  { id: 'halo_blue', label: 'Azul CE', hex: '#38bdf8' },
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

export const CHARACTER_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'spartan_ce',
    label: 'Centinela CE',
    appearance: {
      helmet: 'spartan',
      backGear: 'jetpack',
      shoulderStyle: 'heavy',
      armorColor: '#475569',
      visorColor: '#38bdf8',
    },
  },
  {
    id: 'covenant_wraith',
    label: 'Espectro Violeta',
    appearance: {
      helmet: 'reaper',
      backGear: 'cape',
      shoulderStyle: 'spiked',
      armorColor: '#7c3aed',
      visorColor: '#c084fc',
    },
  },
  {
    id: 'cyber_ronin',
    label: 'Ciber-Ronin',
    appearance: {
      helmet: 'oni',
      backGear: 'katana',
      shoulderStyle: 'scarf',
      armorColor: '#27293d',
      visorColor: '#fb7185',
    },
  },
  {
    id: 'orbital_knight',
    label: 'Caballero Orbital',
    appearance: {
      helmet: 'knight',
      backGear: 'halo_ring',
      shoulderStyle: 'heavy',
      armorColor: '#2563eb',
      visorColor: '#f8fafc',
    },
  },
];

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  ...CHARACTER_PRESETS[0].appearance,
};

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

  return { helmet, backGear, shoulderStyle, armorColor, visorColor };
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

export function randomizeCharacterAppearance(rng?: SeededRng): CharacterAppearance {
  const source = rng ?? SeededRng.fromEntropy();
  return {
    helmet: source.pick(HELMET_OPTIONS).id,
    backGear: source.pick(BACK_GEAR_OPTIONS).id,
    shoulderStyle: source.pick(SHOULDER_OPTIONS).id,
    armorColor: source.pick(ARMOR_SWATCHES).hex,
    visorColor: source.pick(VISOR_SWATCHES).hex,
  };
}

export function summarizeAppearance(appearance: CharacterAppearance): string {
  const helmet = HELMET_OPTIONS.find((o) => o.id === appearance.helmet)?.label ?? 'Visor MK-V';
  const back = BACK_GEAR_OPTIONS.find((o) => o.id === appearance.backGear)?.label ?? 'Propulsor';
  return `${helmet} · ${back}`;
}
