/**
 * Static RPG Core Catalog & Data Schema:
 * - Versioned RPG profile (`version: 2`)
 * - 5 Attributes (Fuerza, Destreza, Intelecto, Vigor, Suerte)
 * - 3 Factions (La Forja Férrea, El Cónclave Sigilista, Carroñeros del Abismo)
 * - XP curve, XP rewards, and Active Skill [C] modifier IDs
 * Pure static data + deterministic curve helpers (zero DOM / runtime side effects).
 */
import { RPG_BALANCE } from './balance';
import type { RpgClassId } from './classes';
import type { EquipmentInstance, EquipmentSlot } from './equipment';

export type RpgAttributeId = 'strength' | 'dexterity' | 'intellect' | 'vigor' | 'luck';

export type RpgFactionId = 'iron_forge' | 'sigil_conclave' | 'abyss_scavengers';

export type FactionRankId = 'hostile' | 'neutral' | 'allied' | 'exalted';

export type WeaponFamilyId =
  | 'ballistic'
  | 'heavy_ordnance'
  | 'arcane_beam'
  | 'blade_melee'
  | 'kinetic_thrown'
  | 'summon_pact';

export type RpgAbilityModId =
  | 'pulse_standard'
  | 'pulse_wide_nova'
  | 'pulse_chain_surge'
  | 'pulse_vampiric_siphon'
  | 'pulse_frost_shatter'
  | 'pulse_crit_overclock';

export type RpgAttributes = Record<RpgAttributeId, number>;
export type RpgFactions = Record<RpgFactionId, number>;

export interface WeaponFamilyMasteryEntry {
  xp: number;
  rank: number;
  kills: number;
}

export type RpgWeaponMasteryState = Record<WeaponFamilyId, WeaponFamilyMasteryEntry>;

export interface RpgLevelMilestone {
  level: number;
  totalXp: number;
}

export interface RpgProfileV2 {
  version: 2;
  level: number;
  xp: number;
  totalXp: number;
  unspentPoints: number;
  attributes: RpgAttributes;
  factions: RpgFactions;
  masteries: RpgWeaponMasteryState;
  selectedAbilityMod: RpgAbilityModId;
  levelHistory: RpgLevelMilestone[];
  // Preserved v1 run profile telemetry
  runs: number;
  coopRuns: number;
  bestStage: number;
  bestRoom: number;
  kills: number;
  playSeconds: number;
  daily: Record<string, number>;
}

export interface RpgProfileV3 extends Omit<RpgProfileV2, 'version'> {
  version: 3;
  selectedClassId: RpgClassId;
  skillPointsAvailable: number;
  unlockedSkills: Record<string, number>;
  activeSpecBranchByClass?: Partial<Record<RpgClassId, string>>;
}

export interface ExpeditionLogEntry {
  readonly id: string;
  readonly actId: string;
  readonly actName: string;
  readonly seed: string;
  readonly outcome: 'victory' | 'defeat';
  readonly roomsCleared: number;
  readonly kills: number;
  readonly score: number;
  readonly bossDefeated?: string;
  readonly routeStyle?: string;
}

export interface CampaignPersistentState {
  unlockedActIds: string[];
  completedActIds: string[];
  selectedActId: string;
  selectedRouteStyle: string;
  actBossesDefeated: string[];
  activeEndgameModifiers: string[];
  pendingCrossroadsActId?: string | null;
  contractBoardRotation: number;
  contractRerollsUsed: number;
  claimedContractHistory: string[];
  completedContractIds: string[];
  discoveredRegions: string[];
  discoveredAffixes: string[];
  expeditionLog: ExpeditionLogEntry[];
}

export interface ActiveContractState {
  contractId: string;
  factionId: string;
  progress: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  acceptedRotation: number;
}

export interface FactionStandingState {
  reputation: number;
  rankTier: 0 | 1 | 2 | 3;
  contractsCompleted: number;
  unlockedMilestones: string[];
}

export interface RpgProfileV4 extends Omit<RpgProfileV3, 'version'> {
  version: 4;
  equippedGear: Partial<Record<EquipmentSlot, string>>;
  gearInventory: EquipmentInstance[];
  craftMaterials: Record<string, number>;
  runeInventory?: Record<string, number>;
  lockedGearUids?: string[];
  unlockedForgeRecipes?: string[];
  campaignState?: CampaignPersistentState;
  activeContracts?: ActiveContractState[];
  factionRanks?: Record<string, FactionStandingState>;
  hubUnlocks?: string[];
  campaignDecisions?: Record<string, string>;
}

export type RpgProfile = RpgProfileV4;

export interface RpgAttributeMeta {
  readonly id: RpgAttributeId;
  readonly name: string;
  readonly shortCode: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly summary: string;
}

export interface FactionRankModifier {
  readonly blacksmithDiscountPct: number;
  readonly healerDiscountPct: number;
  readonly rerollDiscountPct: number;
  readonly physicalDamagePct: number;
  readonly elementalPotencyPct: number;
  readonly secretChanceBonus: number;
  readonly lootRarityBonus: number;
  readonly label: string;
}

export interface RpgFactionMeta {
  readonly id: RpgFactionId;
  readonly name: string;
  readonly shortName: string;
  readonly motto: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly affinityBiomes: readonly string[];
  readonly rankBonuses: Readonly<Record<FactionRankId, FactionRankModifier>>;
}

export const RPG_ATTRIBUTE_IDS: readonly RpgAttributeId[] = [
  'strength',
  'dexterity',
  'intellect',
  'vigor',
  'luck',
];

export const RPG_FACTION_IDS: readonly RpgFactionId[] = [
  'iron_forge',
  'sigil_conclave',
  'abyss_scavengers',
];

export const WEAPON_FAMILY_IDS: readonly WeaponFamilyId[] = [
  'ballistic',
  'heavy_ordnance',
  'arcane_beam',
  'blade_melee',
  'kinetic_thrown',
  'summon_pact',
];

export const RPG_ATTRIBUTE_META: Readonly<Record<RpgAttributeId, RpgAttributeMeta>> = {
  strength: {
    id: 'strength',
    name: 'Fuerza',
    shortCode: 'FUE',
    glyph: '⚒',
    accentColor: '#f97316',
    summary: '+Daño físico/melee, empuje y daño base moderado.',
  },
  dexterity: {
    id: 'dexterity',
    name: 'Destreza',
    shortCode: 'DES',
    glyph: '⚡',
    accentColor: '#38bdf8',
    summary: '+Cadencia, velocidad de movimiento/dash y prob. crítica.',
  },
  intellect: {
    id: 'intellect',
    name: 'Intelecto',
    shortCode: 'INT',
    glyph: '◈',
    accentColor: '#c084fc',
    summary: '+Maná máx., reg. de MP y potencia elemental/reliquias.',
  },
  vigor: {
    id: 'vigor',
    name: 'Vigor',
    shortCode: 'VIG',
    glyph: '✚',
    accentColor: '#2ea893',
    summary: '+HP máximo efectivo, mejor curación y ventanas de resistencia.',
  },
  luck: {
    id: 'luck',
    name: 'Suerte',
    shortCode: 'SUE',
    glyph: '✦',
    accentColor: '#c9973e',
    summary: '+Rareza de armas/reliquias (con tope), crítico leve, oro y secretos.',
  },
};

export const FACTION_RANK_META: Readonly<Record<FactionRankId, { label: string; color: string; minRep: number }>> = {
  hostile: { label: 'Hostil', color: '#d92638', minRep: -100 },
  neutral: { label: 'Neutral', color: '#9b968a', minRep: -25 },
  allied: { label: 'Aliado', color: '#2ea893', minRep: 25 },
  exalted: { label: 'Exaltado', color: '#c9973e', minRep: 70 },
};

const ZERO_MOD: FactionRankModifier = {
  blacksmithDiscountPct: 0,
  healerDiscountPct: 0,
  rerollDiscountPct: 0,
  physicalDamagePct: 0,
  elementalPotencyPct: 0,
  secretChanceBonus: 0,
  lootRarityBonus: 0,
  label: 'Sin bonificador activo',
};

export const RPG_FACTION_META: Readonly<Record<RpgFactionId, RpgFactionMeta>> = {
  iron_forge: {
    id: 'iron_forge',
    name: 'La Forja Férrea',
    shortName: 'FORJA',
    motto: 'Herreros brutalistas: acero templado y descuentos de forja.',
    glyph: '⚒',
    accentColor: '#c26c38',
    affinityBiomes: ['tech', 'lava'],
    rankBonuses: {
      hostile: { ...ZERO_MOD, blacksmithDiscountPct: -0.1, label: 'Forja +10% más cara' },
      neutral: ZERO_MOD,
      allied: {
        ...ZERO_MOD,
        blacksmithDiscountPct: 0.1,
        physicalDamagePct: 0.05,
        label: '-10% coste Herrero · +5% daño físico',
      },
      exalted: {
        ...ZERO_MOD,
        blacksmithDiscountPct: 0.18,
        physicalDamagePct: 0.1,
        label: '-18% coste Herrero · +10% daño físico',
      },
    },
  },
  sigil_conclave: {
    id: 'sigil_conclave',
    name: 'El Cónclave Sigilista',
    shortName: 'CÓNCLAVE',
    motto: 'Arcanistas ocultos: afinidad elemental, reliquias y purga.',
    glyph: '❖',
    accentColor: '#a855f7',
    affinityBiomes: ['ice', 'void'],
    rankBonuses: {
      hostile: { ...ZERO_MOD, healerDiscountPct: -0.1, label: 'Curandero/Purga +10% más caro' },
      neutral: ZERO_MOD,
      allied: {
        ...ZERO_MOD,
        healerDiscountPct: 0.1,
        elementalPotencyPct: 0.07,
        label: '-10% Curandero/Purga · +7% potencia elemental',
      },
      exalted: {
        ...ZERO_MOD,
        healerDiscountPct: 0.18,
        elementalPotencyPct: 0.14,
        label: '-18% Curandero/Purga · +14% potencia elemental',
      },
    },
  },
  abyss_scavengers: {
    id: 'abyss_scavengers',
    name: 'Carroñeros del Abismo',
    shortName: 'ABISMO',
    motto: 'Contrabandistas: salas secretas, rerolls y pactos malditos.',
    glyph: '☠',
    accentColor: '#c9973e',
    affinityBiomes: ['toxic', 'void'],
    rankBonuses: {
      hostile: { ...ZERO_MOD, rerollDiscountPct: -0.1, label: 'Rerolls +10% más caros' },
      neutral: ZERO_MOD,
      allied: {
        ...ZERO_MOD,
        rerollDiscountPct: 0.12,
        secretChanceBonus: 0.08,
        lootRarityBonus: 0.05,
        label: '-12% Reroll · +8% salas secretas · +5% rareza',
      },
      exalted: {
        ...ZERO_MOD,
        rerollDiscountPct: 0.22,
        secretChanceBonus: 0.15,
        lootRarityBonus: 0.1,
        label: '-22% Reroll · +15% salas secretas · +10% rareza',
      },
    },
  },
};

export const RPG_XP_REWARDS = {
  normalKill: 14,
  eliteKill: 48,
  bossKill: 185,
  secretRoom: 75,
  narrativeEvent: 55,
  challengeComplete: 95,
  masteryNormalKill: 12,
  masteryEliteKill: 32,
  masteryBossKill: 85,
} as const;

/** Clean progressive XP curve required to advance from `level` to `level + 1`. */
export function xpRequiredForNextLevel(level: number): number {
  const safeLvl = Math.max(1, Math.min(RPG_BALANCE.maxLevel, Math.floor(level)));
  return Math.round(100 + (safeLvl - 1) * 65 + Math.pow(safeLvl - 1, 1.45) * 28);
}

export function resolveFactionRank(reputation: number): FactionRankId {
  const rep = Number.isFinite(reputation) ? reputation : 0;
  if (rep < -25) return 'hostile';
  if (rep >= 70) return 'exalted';
  if (rep >= 25) return 'allied';
  return 'neutral';
}

export function isRpgAttributeId(val: unknown): val is RpgAttributeId {
  return (
    val === 'strength' ||
    val === 'dexterity' ||
    val === 'intellect' ||
    val === 'vigor' ||
    val === 'luck'
  );
}

export function isRpgFactionId(val: unknown): val is RpgFactionId {
  return val === 'iron_forge' || val === 'sigil_conclave' || val === 'abyss_scavengers';
}

export function isRpgAbilityModId(val: unknown): val is RpgAbilityModId {
  return (
    val === 'pulse_standard' ||
    val === 'pulse_wide_nova' ||
    val === 'pulse_chain_surge' ||
    val === 'pulse_vampiric_siphon' ||
    val === 'pulse_frost_shatter' ||
    val === 'pulse_crit_overclock'
  );
}
