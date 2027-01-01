import type { PlayerStats } from './types';

export {
  COOP_SCALING,
  crowdFor,
  getCoopScaling,
  PLAYER_SLOT_COLORS,
  PLAYER_SLOT_PRESETS,
  type CoopScalingConfig,
} from '../data/coopPresets';
export {
  WEAPON_LIST,
  WEAPON_META_MAP,
  WEAPON_RARITY_META,
  WEAPON_MECHANIC_LABELS,
  type WeaponMeta,
} from '../data/weapons';
export { PET_CONFIGS, type PetMeta } from '../data/pets';
export { AESTHETIC_OPTIONS, AESTHETIC_THEMES, type AestheticThemeConfig } from '../data/aesthetics';
export { BIOME_PALETTES, type BiomePalette } from '../data/biomes';

export const ENGINE_CONFIG = {
  fixedDt: 1 / 60,
  fixedHz: 60,
  maxFrameDt: 0.05,
  maxSubSteps: 5,
  spatialCellSize: 96,
  projectilePoolCapacity: 560,
  projectilePoolMaxCapacity: 1120,
  particlePoolCapacity: 700,
  floatingTextPoolCapacity: 80,
} as const;

export const ARENA_CONFIG = {
  roomWidth: 1440,
  roomHeight: 920,
  wallThickness: 48,
  tileSize: 64,
  safeSpawnRadius: 280,
  maxAttackTokens: 4,
  roomsPerStage: 5,
  stagesPerBoss: 1,
} as const;

export const MAX_EQUIPPED_WEAPONS = 2;
export const MAX_PLAYERS = 4;

export const BASE_PLAYER_STATS: PlayerStats = {
  maxHp: 6,
  maxMana: 100,
  manaRegen: 3.8,
  manaCostMultiplier: 1.0,
  moveSpeed: 320,
  flickDamage: 24,
  flickCooldown: 0.24,
  flickSpeed: 1080,
  flickManaBonus: 0,
  sniperDamage: 112,
  sniperCooldown: 0.72,
  sniperShieldBreak: 1.0,
  rocketDamage: 116,
  rocketCooldown: 0.84,
  rocketSplashRadius: 132,
  rocketSelfDamage: 1,
  shotgunDamage: 14,
  shotgunCooldown: 0.64,
  shotgunPellets: 5,
  plasmaDamage: 46,
  plasmaCooldown: 0.4,
  plasmaChains: 2,
  stingerDamage: 22,
  stingerCooldown: 0.16,
  stingerThreshold: 5,
  stingerDetonationDamage: 64,
  meleeDamage: 40,
  meleeRange: 92,
  meleeCooldown: 0.35,
  abilityCooldown: 10.0,
  trackDps: 50,
  trackRange: 430,
  dashCooldown: 1.0,
  dashSpeed: 775,
  reflexCritMultiplier: 2.0,
  pierceCount: 0,
  enemySpeedModifier: 1.0,
  exoticDamageMult: 1.0,
  exoticCooldownMult: 1.0,
};
