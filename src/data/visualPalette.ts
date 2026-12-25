import type { BiomeId } from '../core/types';

export type VisualRole = 'world' | 'construct' | 'hero' | 'danger' | 'pickup' | 'ui';

export const VISUAL_ROLES: readonly VisualRole[] = [
  'world',
  'construct',
  'hero',
  'danger',
  'pickup',
  'ui',
];

export const ALL_BIOME_IDS: readonly BiomeId[] = ['tech', 'lava', 'ice', 'toxic', 'void'];

export type BloomQuality = 'high' | 'low' | 'off';

export const BLOOM_QUALITY_OPTIONS: ReadonlyArray<{ value: BloomQuality; label: string }> = [
  { value: 'high', label: 'Alta' },
  { value: 'low', label: 'Baja' },
  { value: 'off', label: 'Off' },
];

export const VISUAL_PALETTE_BALANCE = {
  minHeroConstructHueDeg: 60,
} as const;

export const HERO_ROLE_HEX = '#f4a8f4';
export const DANGER_ROLE_HEX = '#fff6b8';
/** Reserved for what damages the player: heavy telegraphs, hostile hits, lost HP. */
export const PLAYER_THREAT_HEX = '#f43f5e';
/** The player's own rockets and blasts. */
export const PLAYER_ROCKET_HEX = '#f59e0b';
/** The player's own blades and slash waves. */
export const PLAYER_SLASH_HEX = '#bae6fd';
/** Solid flash of any body that has just been hit. */
export const HIT_FLASH_HEX = '#ffffff';
/** Warm friendly tone that replaces red accents on anything harmless to the player. */
export const FRIENDLY_WARM_HEX = '#fbbf24';
export const HEAL_HEX = '#34d399';
export const PICKUP_ROLE_HEX = '#e8b84b';
export const UI_ROLE_HEX = '#cfd6e0';

export type ElementalKind = 'burn' | 'frost' | 'shock' | 'toxic' | 'void';

/** Light & emissive accent color of each elemental status. */
export const ELEMENTAL_LIGHT_HEX: Readonly<Record<ElementalKind, string>> = {
  burn: '#fb923c',
  frost: '#38bdf8',
  shock: '#60a5fa',
  toxic: '#a3e635',
  void: '#c084fc',
};

export const BIOME_HUES: Record<BiomeId, number> = {
  tech: 210,
  lava: 24,
  ice: 185,
  toxic: 82,
  void: 228,
};

export interface VisualRolePalette {
  readonly world: string;
  readonly construct: string;
  readonly hero: string;
  readonly danger: string;
  readonly pickup: string;
  readonly ui: string;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function byteToHex(v: number): string {
  return Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [r / 255, g / 255, b / 255];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r / 255 : 0,
    Number.isFinite(g) ? g / 255 : 0,
    Number.isFinite(b) ? b / 255 : 0,
  ];
}

/** Converts HSL (h in degrees, s/l in 0..100) into a lowercase `#rrggbb` string. */
export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp01(s / 100);
  const light = clamp01(l / 100);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return `#${byteToHex(r + m)}${byteToHex(g + m)}${byteToHex(b + m)}`;
}

/** Returns the HSL hue angle in `[0, 360)` for a hex color string. */
export function hexToHue(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;

  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;

  const deg = hue * 60;
  return deg < 0 ? deg + 360 : deg;
}

/** Circular angular distance in `[0, 180]` between two hue angles in degrees. */
export function hueDistanceDeg(hueA: number, hueB: number): number {
  const diff = Math.abs((((hueA - hueB) % 360) + 360) % 360);
  return diff > 180 ? 360 - diff : diff;
}

const DANGER_HUE_HALF_WIDTH_DEG = 18;
const DANGER_MIN_SATURATION = 0.3;
const dangerHueCache = new Map<string, boolean>();

/** True for the crimson/rose/red family that players read as "this hurts me". */
export function isDangerHue(hex: string): boolean {
  const cached = dangerHueCache.get(hex);
  if (cached !== undefined) return cached;
  let result = false;
  if (/^#[0-9a-f]{6}$/i.test(hex)) {
    const [r, g, b] = parseHexRgb(hex);
    const max = Math.max(r, g, b);
    const saturation = max > 0 ? (max - Math.min(r, g, b)) / max : 0;
    result =
      saturation >= DANGER_MIN_SATURATION &&
      hueDistanceDeg(hexToHue(hex), hexToHue(PLAYER_THREAT_HEX)) <= DANGER_HUE_HALF_WIDTH_DEG;
  }
  dangerHueCache.set(hex, result);
  return result;
}

/** Keeps a colour unless it reads as danger, in which case it returns the friendly fallback. */
export function avoidDangerHue(hex: string, fallback: string = FRIENDLY_WARM_HEX): string {
  return isDangerHue(hex) ? fallback : hex;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Computes WCAG 2.x relative luminance in `[0, 1]` for a hex color string. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function buildBiomePalette(biomeId: BiomeId): VisualRolePalette {
  const hue = BIOME_HUES[biomeId];
  return {
    world: hslToHex(hue, 24, 12),
    construct: hslToHex(hue, 66, 54),
    hero: HERO_ROLE_HEX,
    danger: DANGER_ROLE_HEX,
    pickup: PICKUP_ROLE_HEX,
    ui: UI_ROLE_HEX,
  };
}

const PALETTES_BY_BIOME: Record<BiomeId, VisualRolePalette> = {
  tech: buildBiomePalette('tech'),
  lava: buildBiomePalette('lava'),
  ice: buildBiomePalette('ice'),
  toxic: buildBiomePalette('toxic'),
  void: buildBiomePalette('void'),
};

/** Returns the deterministic role-based hex palette for the given biome. */
export function getPalette(biomeId: BiomeId): VisualRolePalette {
  return PALETTES_BY_BIOME[biomeId] ?? PALETTES_BY_BIOME.tech;
}
