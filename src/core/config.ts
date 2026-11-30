import type { BiomeId, PlayerStats, WeaponId } from './types';

export const ENGINE_CONFIG = {
  fixedDt: 1 / 60,
  fixedHz: 60,
  maxFrameDt: 0.05,
  maxSubSteps: 5,
  spatialCellSize: 96,
  projectilePoolCapacity: 240,
  particlePoolCapacity: 420,
  floatingTextPoolCapacity: 72,
} as const;

export const ARENA_CONFIG = {
  roomWidth: 1280,
  roomHeight: 820,
  wallThickness: 44,
  tileSize: 64,
  safeSpawnRadius: 270,
  maxAttackTokens: 4,
  roomsPerStage: 5,
} as const;

export const BASE_PLAYER_STATS: PlayerStats = {
  maxHp: 6,
  moveSpeed: 315,
  flickDamage: 28,
  flickCooldown: 0.24,
  flickSpeed: 1080,
  sniperDamage: 82,
  sniperCooldown: 0.78,
  rocketDamage: 68,
  rocketCooldown: 0.92,
  rocketSplashRadius: 128,
  trackDps: 52,
  trackRange: 440,
  dashCooldown: 1.05,
  dashSpeed: 760,
  reflexCritMultiplier: 2.0,
  pierceCount: 0,
};

export interface WeaponMeta {
  id: WeaponId;
  keyHint: string;
  label: string;
  shortLabel: string;
  color: string;
  tagline: string;
}

export const WEAPON_LIST: readonly WeaponMeta[] = [
  {
    id: 'flick',
    keyHint: '1',
    label: 'Flick Pulse',
    shortLabel: 'Flick',
    color: '#22d3ee',
    tagline: 'Rapid reflex bolts',
  },
  {
    id: 'sniper',
    keyHint: '2',
    label: 'Rail Sniper',
    shortLabel: 'Sniper',
    color: '#fbbf24',
    tagline: 'Instant hitscan · High dmg',
  },
  {
    id: 'rocket',
    keyHint: '3',
    label: 'Blast Rocket',
    shortLabel: 'Rocket',
    color: '#fb7185',
    tagline: 'Slow AoE · Self-dmg',
  },
];

export interface BiomePalette {
  id: BiomeId;
  name: string;
  bossName: string;
  voidFill: string;
  floorBase: string;
  floorGrid: string;
  floorAccent: string;
  wallFill: string;
  wallBorder: string;
  pillarFill: string;
  pillarHighlight: string;
  accent: string;
}

export const BIOME_PALETTES: readonly BiomePalette[] = [
  {
    id: 'tech',
    name: 'Cyber Foundry',
    bossName: 'NEXUS-09 CORE',
    voidFill: '#060a12',
    floorBase: '#0d1526',
    floorGrid: 'rgba(56, 189, 248, 0.22)',
    floorAccent: 'rgba(34, 211, 238, 0.14)',
    wallFill: '#18243a',
    wallBorder: '#3e5c8a',
    pillarFill: '#1f304d',
    pillarHighlight: '#5579b0',
    accent: '#22d3ee',
  },
  {
    id: 'lava',
    name: 'Magma Crucible',
    bossName: 'IGNIS SOVEREIGN',
    voidFill: '#140808',
    floorBase: '#1b1113',
    floorGrid: 'rgba(249, 115, 22, 0.22)',
    floorAccent: 'rgba(239, 68, 68, 0.24)',
    wallFill: '#2f1817',
    wallBorder: '#9a3412',
    pillarFill: '#3b1e1c',
    pillarHighlight: '#ea580c',
    accent: '#f97316',
  },
  {
    id: 'ice',
    name: 'Cryo Vault',
    bossName: 'ZERO-POINT WARDEN',
    voidFill: '#050d17',
    floorBase: '#0d1d2e',
    floorGrid: 'rgba(125, 211, 252, 0.26)',
    floorAccent: 'rgba(186, 230, 253, 0.18)',
    wallFill: '#17324d',
    wallBorder: '#38bdf8',
    pillarFill: '#1e3f5e',
    pillarHighlight: '#7dd3fc',
    accent: '#38bdf8',
  },
  {
    id: 'toxic',
    name: 'Venom Sector',
    bossName: 'BLIGHT MATRIARCH',
    voidFill: '#06110a',
    floorBase: '#0e1b13',
    floorGrid: 'rgba(74, 222, 128, 0.2)',
    floorAccent: 'rgba(132, 204, 22, 0.22)',
    wallFill: '#192e20',
    wallBorder: '#4d7c0f',
    pillarFill: '#213a28',
    pillarHighlight: '#84cc16',
    accent: '#84cc16',
  },
  {
    id: 'void',
    name: 'Astral Citadel',
    bossName: 'ECLIPSE ARBITER',
    voidFill: '#0a0714',
    floorBase: '#151026',
    floorGrid: 'rgba(167, 139, 250, 0.24)',
    floorAccent: 'rgba(192, 132, 252, 0.18)',
    wallFill: '#251a40',
    wallBorder: '#7c3aed',
    pillarFill: '#2f2152',
    pillarHighlight: '#a78bfa',
    accent: '#a78bfa',
  },
];
