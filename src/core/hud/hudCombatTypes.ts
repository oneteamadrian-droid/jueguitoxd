import type { BossArchetypeId, BossPhase } from '../../data/bosses';
import type { RoomMutatorId } from '../../data/encounters';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../../data/relics';
import type { EquipmentInstance, EquipmentSlot, EquipmentTag } from '../../data/equipment';
import type { ActiveContractState, CampaignPersistentState, FactionStandingState } from '../../data/rpgCore';
import type { BuildSynergyMatrix } from '../rpg/buildSynergyMatrix';
import type { ObstacleRect } from '../roomTypes';
import type {
  BiomeId,
  ExitDirection,
  HazardKind,
  PetKind,
  RoomNpcKind,
  Vec2,
} from '../types';

export interface HudRelicEntry {
  id: RelicId;
  name: string;
  shortDesc: string;
  rarity: RelicRarity;
  tags: readonly [RelicTag, RelicTag];
  glyph: string;
  accentColor: string;
  stacks: number;
  isAnchor?: boolean;
}

export interface HudTagSynergyEntry {
  id: TagSynergyId;
  name: string;
  requirementLabel: string;
  shortDesc: string;
  glyph: string;
  accentColor: string;
  tier?: 1 | 2 | 3;
}

export interface HudRelicBanner {
  title: string;
  subtitle: string;
  accentColor: string;
  kind: 'relic' | 'synergy';
}

export interface BossHudInfo {
  archetype?: BossArchetypeId;
  name: string;
  subtitle: string;
  biomeId: BiomeId;
  accentColor: string;
  sigilColor: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  phase: BossPhase;
  phaseTransitioning: boolean;
  phaseFlash: boolean;
  taunt: string | null;
}

export interface RoomMutatorHudInfo {
  id: RoomMutatorId;
  name: string;
  shortDesc: string;
  rewardLabel: string;
  accentColor: string;
  icon: string;
  showBanner: boolean;
  wave?: number;
  totalWaves?: number;
}

export interface PetHudInfo {
  kind: PetKind;
  name: string;
  abilityLabel: string;
}

export interface MinimapSnapshot {
  roomWidth: number;
  roomHeight: number;
  wallBlocks: ObstacleRect[];
  obstacles: ObstacleRect[];
  exitUnlocked: boolean;
  exitDirection: ExitDirection;
  exitX: number;
  exitY: number;
  exitWidth: number;
  exitHeight: number;
  playerX: number;
  playerY: number;
  players: Array<{ slot: number; x: number; y: number; color: string; downed: boolean }>;
  enemies: Array<{ x: number; y: number; isBoss: boolean; isElite: boolean }>;
  hazards: Array<{ x: number; y: number; kind: HazardKind }>;
  bonusAltarPos: Vec2 | null;
  gashaponPos: Vec2 | null;
  challengeObeliskPos: Vec2 | null;
  npc: { x: number; y: number; kind: RoomNpcKind } | null;
  weaponDrop: Vec2 | null;
  routeDoors?: Array<{ x: number; y: number; width: number; height: number; accentColor: string; glyph: string }>;
  secretWallOpened?: boolean;
}

export interface HudHeroStats {
  damageMultPct: number;
  critChancePct: number;
  critMult: number;
  moveSpeed: number;
  fireRatePct: number;
  dashCooldownSec: number;
  abilityCooldownSec: number;
  pierceCount: number;
  ricochetCount: number;
  manaRegen: number;
  extraDamageTaken: number;
  hasManaShield: boolean;
  tagCounts: Record<RelicTag, number>;
}

export interface HudRpgFactionEntry {
  id: 'iron_forge' | 'sigil_conclave' | 'abyss_scavengers';
  name: string;
  shortName: string;
  glyph: string;
  accentColor: string;
  reputation: number;
  rank: 'hostile' | 'neutral' | 'allied' | 'exalted';
  rankLabel: string;
  rankColor: string;
  bonusLabel: string;
}

export interface HudRpgMasteryEntry {
  family: 'ballistic' | 'heavy_ordnance' | 'arcane_beam' | 'blade_melee' | 'kinetic_thrown' | 'summon_pact';
  name: string;
  glyph: string;
  accentColor: string;
  xp: number;
  nextXp: number | null;
  rank: number;
  kills: number;
  activePerk: string;
}

export interface HudEquipmentSnapshot {
  equippedGear: Partial<Record<EquipmentSlot, string>>;
  gearInventory: EquipmentInstance[];
  craftMaterials: Record<string, number>;
  runeInventory?: Record<string, number>;
  lockedGearUids?: string[];
  blacksmithDiscountPct?: number;
  modifiers: {
    damagePct: number;
    fireRatePct: number;
    critChanceBonus: number;
    cdrPct: number;
    mitigationPct: number;
    moveSpeedPct: number;
    tagCounts: Partial<Record<EquipmentTag, number>>;
    equippedCount: number;
  };
}

export interface HudRpgSnapshot {
  level: number;
  xp: number;
  xpToNext: number;
  totalXp: number;
  unspentPoints: number;
  attributes: Record<'strength' | 'dexterity' | 'intellect' | 'vigor' | 'luck', number>;
  bonuses: {
    baseDamagePct: number;
    meleeDamagePct: number;
    knockbackPct: number;
    fireRatePct: number;
    moveSpeedPct: number;
    critChancePct: number;
    maxManaBonus: number;
    manaRegenBonus: number;
    elementalPotencyPct: number;
    maxHpBonus: number;
    goldBonusPct: number;
    lootRarityPct: number;
    secretChancePct: number;
    blacksmithDiscountPct: number;
    healerDiscountPct: number;
    rerollDiscountPct: number;
  };
  factions: HudRpgFactionEntry[];
  masteries: HudRpgMasteryEntry[];
  selectedAbilityMod: string;
  unlockedAbilityMods: string[];
  activeSpecializations: Array<{
    id: string;
    name: string;
    glyph: string;
    accentColor: string;
    mechanicSummary: string;
    tradeoffSummary: string;
  }>;
  activeRelicSets: Array<{
    id: string;
    name: string;
    glyph: string;
    accentColor: string;
    ownedPieces: number;
    totalPieces: number;
    unlockedThresholds: Array<2 | 3>;
    activeSummaries: string[];
  }>;
  weaponItems: Record<
    string,
    {
      displayTitle: string;
      tier: string;
      affixLabels: string[];
      curseNote?: string;
      originLabel: string;
      evolvedTitle?: string;
    }
  >;
  levelUpBanner: { level: number; pointsGained: number } | null;
  selectedClassId: 'iron_vanguard' | 'sigil_acolyte' | 'abyss_stalker' | 'plague_alchemist' | 'chrono_warden';
  className: string;
  classGlyph: string;
  classAccentColor: string;
  classActiveSkillName: string;
  classActiveSkillShort: string;
  classActiveSkillManaCost: number;
  classSkillReadyPct: number;
  classSkillCooldownSec: number;
  classShieldCharges: number;
  classBuffReadyLabel: string | null;
  skillPointsAvailable: number;
  unlockedSkills: Record<string, number>;
  activeSpecBranchId: string | null;
  equipment?: HudEquipmentSnapshot;
  synergyMatrix?: BuildSynergyMatrix;
  campaignState?: CampaignPersistentState;
  activeContracts?: ActiveContractState[];
  factionRanks?: Record<string, FactionStandingState>;
  hubUnlocks?: string[];
  campaignDecisions?: Record<string, string>;
  unlockedForgeRecipes?: string[];
}
