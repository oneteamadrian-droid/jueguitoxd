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

export type GraphicsQualitySetting = 'auto' | BloomQuality;

export const BLOOM_QUALITY_OPTIONS: ReadonlyArray<{ value: BloomQuality; label: string }> = [
  { value: 'high', label: 'Alta' },
  { value: 'low', label: 'Baja' },
  { value: 'off', label: 'Off' },
];

export const GRAPHICS_QUALITY_OPTIONS: ReadonlyArray<{ value: GraphicsQualitySetting; label: string }> = [
  { value: 'auto', label: 'Automático' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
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
/** One-frame warm-white muzzle flash that briefly illuminates the concrete room. */
export const MUZZLE_WARM_WHITE_HEX = '#fff7e6';
/** Act 1 (Bastión) lone strong colour: warm industrial lamp amber against wet slate concrete. */
export const ACT1_LAMP_AMBER_HEX = '#e09f3e';
export const ACT1_LAMP_HOT_HEX = '#fae4b4';
/** Dark coagulated blood tones: never bright crimson, so they never compete with threats or Act accents. */
export const BLOOD_DARK_HEX = '#2d1115';
export const BLOOD_MID_HEX = '#43171d';
export const BLOOD_DEEP_HEX = '#1b090c';
/** Resource family & ammo caliber tones (all outside the threat hue). */
export const AMMO_LIGHT_HEX = '#c9a66b';
export const AMMO_HEAVY_HEX = '#d98a45';
export const AMMO_EXPLOSIVE_HEX = '#c46a3e';
export const AMMO_ENERGY_HEX = '#8fb8c9';
/** Warm friendly tone that replaces red accents on anything harmless to the player. */
export const FRIENDLY_WARM_HEX = '#fbbf24';
export const HEAL_HEX = '#34d399';
/** The breath of whoever is out of it, in the cold, and a street with no light in it. */
export const BREATH_HEX = '#c9d3d6';
export const NIGHT_HEX = '#05070c';
export const PICKUP_ROLE_HEX = '#e8b84b';
export const UI_ROLE_HEX = '#cfd6e0';
/** Tres's locker in the Hub: painted steel, away from danger and pickup hues. */
export const LOCKER_ACCENT_HEX = '#8fb3a8';
export const LOCKER_HEX = { body: '#1c2624', door: '#26332f', vent: '#0e1413', shelf: '#0a0d0d', cloth: '#5a4a35' } as const;

/** Brun's radio colour: he is recognised by it before he is seen. */
export const BRUN_ROLE_HEX = '#a3e635';

/**
 * Materials of the painted characters (`src/renderer/figures/`). Each one is the middle tone: the kit derives its
 * light, its shade and its worn edge. Value bands per role are in `docs/art/VISUAL_BIBLE.md`, section 3.
 */
export const FIGURE_HEX = {
  /** Inner lines of the living and of the Noise. Never the outer contour. */
  ink: '#07080c',
  /** Inside of an empty uniform. */
  hollow: '#030406',

  noiseRim: '#7c8795',
  noiseSteel: '#4d5661',
  noiseSteelPale: '#69727d',
  noiseSteelDark: '#323943',
  noiseRust: '#6f4f3d',
  noiseRustDark: '#46342b',
  noiseCoat: '#3b3f40',
  noiseCoatOlive: '#454a3e',
  noiseCoatBrown: '#4d443a',
  noiseCoatBlue: '#39424f',
  noiseBone: '#8e897d',
  noisePaper: '#a8a08c',
  /** The one light of the Noise: a slit or a lens, like a valve about to burn out. */
  noiseSlit: '#ffa45c',

  nameRim: '#f4f1ea',
  nameInk: '#8f87a2',
  nameCloth: '#b8b4bc',
  nameClothDark: '#9f9aab',
  nameMetal: '#b9bac4',
  nameSkin: '#cfc8c4',
  nameHair: '#a8a1af',
  nameCut: '#c084fc',

  allyRim: '#dfe6ec',
  skinWarm: '#c98f6b',
  skinPale: '#d9a988',
  personLine: '#2a1a16',
  hairAsh: '#6d6258',
  hairChestnut: '#7a4a2c',
  hairGrey: '#8b8780',
  ilsaCoat: '#3a86a8',
  ilsaApron: '#a39b89',
  ilsaShield: '#5f7f90',
  teoJacket: '#d39c3f',
  teoPack: '#9a8358',
  teoCloth: '#858b8c',
  ilsaTrousers: '#626a73',
  reyesCoat: '#6f7a5a',
  reyesTrousers: '#5c5a4e',
  reyesCap: '#4f5a46',
  reyesPencil: '#9a4a3c',
  sahriCape: '#a9b1af',
  sahriCloth: '#6b7476',
  sahriSkin: '#a5a8aa',
  sahriFreckle: '#e4e6e3',
  sahriHair: '#3a3f45',
  sahriCord: '#3f6fa8',
  brunCoat: '#8aa34c',
  brunTrousers: '#858d69',
  bandage: '#cfc6ae',
  bloodOld: '#5a3a34',
  leather: '#6f543f',
  gunmetal: '#59616c',
  brass: '#b08d45',

  heroRim: '#eef4fb',
  heroSuit: '#67717f',
  heroPlateLight: '#c3ccd6',
  heroGlove: '#8a94a1',
  heroVoid: '#0a0d13',

  storeroomWall: '#262b33',
  storeroomFrame: '#4a525c',
  storeroomInside: '#0b0d12',
  crateWood: '#85704b',

  oddMedicCoat: '#8d8a7e',
  oddSlagHot: '#b86a32',
  oddSlagCrust: '#5c5856',
  oddPlasterAsh: '#a5a29a',
  oddFormalWool: '#2c2d31',
} as const;

/** Crest colours of the hero classes. None is in the threat family. */
export const CLASS_CREST_HEX = {
  iron_vanguard: '#f59e0b',
  sigil_acolyte: '#a78bfa',
  abyss_stalker: '#5eead4',
  plague_alchemist: '#84cc16',
  chrono_warden: '#22d3ee',
} as const;

/** The same trades away from the body: paint, dust and canvas on the floor and in the menus. */
export const TRADE_HEX = {
  iron_vanguard: '#d09a45',
  sigil_acolyte: '#a79bcf',
  abyss_stalker: '#83b8ad',
  plague_alchemist: '#b5c06e',
  chrono_warden: '#86b4c4',
} as const;

/** Room behind Tres in the menus. */
export const MENU_HEX = {
  lockerWall: '#15161b',
  lockerSeam: '#0b0c10',
  lockerFloor: '#1d1a17',
  lamp: '#d8a662',
  shadow: '#060609c7',
} as const;

export type ElementalKind = 'burn' | 'frost' | 'shock' | 'toxic' | 'void';

/** Light & emissive accent color of each elemental status. */
/** The rain of Salinar and the sheds people put up against it (`layers/corrosiveRainLayer.ts`). */
export const SALINAR_HEX = { drop: '#d3e29a', splash: '#a9c05e', wet: '#3a4a1c', shade: '#0b0d10', beam: '#8a7d68', post: '#4d463b', sheet: '#57544b', rib: '#2f2e2a', filter: '#8fb3a8' } as const;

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

/** Materials of the objects that stand in the connected maps (`src/renderer/figures/props/`). Middle tones, like `FIGURE_HEX`. */
export const PROP_HEX = {
  rim: '#8d8f8c',
  canvas: '#77745a',
  canvasDark: '#55543f',
  wood: '#7d6241',
  woodDark: '#574430',
  iron: '#4b5058',
  ironDark: '#2f343b',
  olive: '#5c6243',
  drum: '#8a3f2e',
  stone: '#6d6c6a',
  stoneDark: '#4a4a4c',
  brick: '#6d4a3d',
  sand: '#8b7d5e',
  cloth: '#7f3f38',
  paper: '#c7bd9f',
  copper: '#a2683f',
  yellow: '#c39a35',
  shell: '#b08d45',
  glass: '#7fa9bd',
  glassDark: '#34536a',
  moss: '#50653f',
  linen: '#cfc6b2',
  straw: '#b39a58',
  /** Gas of the lamps of the works: it stains. */
  lampGas: '#b3ab58',
  linenShade: '#9d9382',
  leather: '#6b4630',
} as const;

/** The only colours of those objects that give light. */
export const PROP_GLOW_HEX = {
  flame: '#ff9a3c',
  flameCore: '#ffe3a1',
  ready: '#6fe0b4',
  shut: '#ff5a4a',
  rune: '#7cc8f2',
  rift: '#c79bff',
  /** Heat without fire: the lamps of Amarra when brine feeds them. */
  brine: '#cfe6dc',
} as const;

/** Materials of the connected maps (`src/renderer/regionArt/`), before any lamp reaches them. */
export const TILE_HEX = {
  cobble: '#4b4d50', concrete: '#56554f', mud: '#453b2f', plank: '#5d4a34', plate: '#3f454c', brick: '#5c4238', roof: '#2b2f35',
  firebrick: '#5e3a2b', slag: '#2e2927', ashlar: '#4a5450', frost: '#4a6377', pane: '#2f4a60', furrow: '#322b24', asphalt: '#3f4242', ash: '#57564f',
  parquet: '#66442b', marble: '#6f675d', carpet: '#512029', seabed: '#574d3e', deck: '#54473a', ironwall: '#40444a', shard: '#2f4358', corn: '#2c3326', stalks: '#39402c', wallpaper: '#5c6650',
  armor: '#434842', bulkhead: '#4a5147', corrugated: '#5b5c58', tile: '#727a74', tilewall: '#6c7871', hull: '#5b3a2b', basalt: '#25272c', bone: '#33302b',
} as const;

/** Second colour of the materials that have one: soot, embers, moss, snow, leading, ears, veins. */
export const TILE_ACCENT_HEX: Partial<Record<keyof typeof TILE_HEX, string>> = {
  firebrick: '#2c2320', slag: '#e2571d', ashlar: '#46603c', frost: '#c3d6e0', pane: '#8fb4c4', furrow: '#8c7a4e', asphalt: '#8a8c84', ash: '#7d7b70',
  seabed: '#9a917d', deck: '#6f6a5e', parquet: '#80583a', marble: '#40372f', carpet: '#b0854a', ironwall: '#7a4527', shard: '#b9dcea', corn: '#8a7434', stalks: '#6d6a3c', wallpaper: '#5a3a24',
  armor: '#6a4730', bulkhead: '#6e3f26', corrugated: '#6c4229', tile: '#4a3329', tilewall: '#50372b', hull: '#3b4a4d', basalt: '#5d5a52', bone: '#8b8271',
};

export const YARD_HEX = {
  coping: '#7b7a73',
  trench: '#15171b',
  water: '#26363d',
} as const;

/** Bottom of the holes in the floor. */
export const PIT_HEX = {
  melt: '#b8420f', meltDark: '#6b2408', flood: '#101c20', frost: '#0d1a2b', frostLight: '#cfe9f5', night: '#0a0b14',
} as const;
