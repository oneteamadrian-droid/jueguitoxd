import type { BossArchetypeId, BossPhase } from '../data/bosses';
import type { RoomMutatorId } from '../data/encounters';
import type { HitstopScale, ShakeScale } from '../data/feel';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../data/relics';
import type { EquipmentInstance, EquipmentSlot, EquipmentTag } from '../data/equipment';
import type { ActiveContractState, CampaignPersistentState, FactionStandingState, RpgFactionId } from '../data/rpgCore';
import type { RiskPactId, SacrificePactId, WagerRewardPreview } from '../data/decisionNodes';
import type { ReactiveEventId } from '../data/reactiveEvents';
import type { IncursionProfileId } from '../data/incursionProfiles';
import type { HudWorldBackboneSnapshot } from './save/worldSaveTypes';
import type { HudWorldRegionSnapshot } from './worldRegion/worldRegionTypes';
export type { HudWorldRegionSnapshot };
import type { HudCityHubSnapshot } from './hub/cityHubState';
import type { StageMinimapEdge, StageMinimapNode, StageMinimapSnapshot } from '../data/expeditionStages';
export type { StageMinimapEdge, StageMinimapNode, StageMinimapSnapshot };
import type { BuildSynergyMatrix } from './rpg/buildSynergyMatrix';
import type { HudRunSynergySnapshot } from '../systems/synergyEvaluator';
import type { ObstacleRect } from './roomTypes';
import type { UpgradeOption } from './entityTypes';
import type {
  AestheticStyle,
  BiomeId,
  CharacterAppearance,
  ExitDirection,
  GamePhase,
  HazardKind,
  MultiplayerMode,
  PetKind,
  ResolvedAesthetic,
  RoomNpcKind,
  RoomShape,
  SquadMemberHud,
  UpgradeModalMode,
  Vec2,
  WeaponId,
} from './types';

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

export interface HudActRouteNode {
  id: string;
  depth: number;
  lane: number;
  kind: string;
  rewardKind: string;
  riskSkulls: 0 | 1 | 2 | 3;
  label: string;
  nextNodeIds: readonly string[];
  visited: boolean;
  current: boolean;
  reachableNext: boolean;
}

export interface HudActRouteSnapshot {
  stageNumber: number;
  biomeName: string;
  bossName: string;
  currentNodeId: string;
  nodes: HudActRouteNode[];
  biomeHistory: Array<{ stage: number; biomeId: BiomeId; biomeName: string; factionAffinity: string }>;
  nearDoor: {
    id: string;
    label: string;
    sublabel: string;
    glyph: string;
    accentColor: string;
    riskSkulls: 0 | 1 | 2 | 3;
    direction: ExitDirection;
  } | null;
  doorVote: {
    active: boolean;
    timeLeftSec: number;
    votesBySlot: Record<number, string>;
    hostSlot: number;
    options: Array<{ id: string; label: string; glyph: string; accentColor: string; votes: number }>;
  } | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  upgradeMode: UpgradeModalMode;
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  seed: string;
  aestheticMode: AestheticStyle;
  activeAesthetic: ResolvedAesthetic;
  activeAestheticLabel: string;
  appearance: CharacterAppearance;
  hp: number;
  maxHp: number;
  trailHp: number;
  mana: number;
  maxMana: number;
  lowManaFlash: boolean;
  dashReadyPct: number;
  meleeReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
  unlockedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  weaponLevels: Record<WeaponId, number>;
  weaponCooldownPct: number;
  weaponChargePct?: number;
  activeSynergies: string[];
  relics: HudRelicEntry[];
  tagSynergies: HudTagSynergyEntry[];
  runSynergies?: HudRunSynergySnapshot;
  relicBanner: HudRelicBanner | null;
  heroStats: HudHeroStats;
  skipRewardGold: number;
  canTransmuteCommons: boolean;
  commonRelicStacks: number;
  nearNarrativeEvent: boolean;
  narrativeEventTitle: string | null;
  activeNarrativeEvent?: {
    id: string;
    title: string;
    eyebrow: string;
    prompt: string;
    glyph: string;
    accentColor: string;
  } | null;
  riskSkulls: 0 | 1 | 2 | 3;
  secretWallFound: boolean;
  playerFrozen: boolean;
  playerPoisoned: boolean;
  pet: PetHudInfo | null;
  nearBonusAltar: boolean;
  nearGashapon: boolean;
  gashaponCost: number;
  gashaponUsesLeft: number;
  nearChallengeObelisk: boolean;
  challengeState: 'none' | 'idle' | 'active' | 'completed';
  challengeWave: number;
  challengeTotalWaves: number;
  sanctuaryStations: string[];
  nearNpc: RoomNpcKind | null;
  npcUsesLeft: number;
  nearWeaponDrop: WeaponId | null;
  gashaponMessage: string;
  score: number;
  bestScore: number;
  shards: number;
  gold: number;
  curses: number;
  rerollCost: number;
  combo: number;
  roomNumber: number;
  floorNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  biomeId: BiomeId;
  biomeName: string;
  biomeFusionLabel: string;
  roomShape: RoomShape;
  exitDirection: ExitDirection;
  isBossRoom: boolean;
  isEliteRoom: boolean;
  isBonusRoom: boolean;
  roomMutator: RoomMutatorHudInfo | null;
  boss: BossHudInfo | null;
  bossIntroTimer: number;
  enemiesRemaining: number;
  roomCleared: boolean;
  accuracyPct: number;
  avgReactionMs: number | null;
  reflexCrits: number;
  trackingLocked: boolean;
  muted: boolean;
  musicMuted: boolean;
  shakeScale: ShakeScale;
  hitstopScale: HitstopScale;
  lowQualityLighting: boolean;
  fixedHz: number;
  tickCount: number;
  appliedUpgrades: string[];
  upgradeChoices: UpgradeOption[];
  defeatReason: string;
  multiplayerMode: MultiplayerMode;
  localPlayerSlot: number;
  playerCount: number;
  difficultyLabel: string;
  difficultyHpPct: number;
  roomCode: string | null;
  isRemoteClient: boolean;
  squad: SquadMemberHud[];
  /** Slot of the squad member whose upgrade/NPC window is open (only that player sees the choices). */
  modalOwnerSlot: number;
  modalOwnerName: string;
  /** Seconds left before the open window auto-resolves (co-op only; 0 in solo). */
  modalSecondsLeft: number;
  minimap: MinimapSnapshot;
  stageMinimap?: StageMinimapSnapshot | null;
  rpg?: HudRpgSnapshot;
  actRoute?: HudActRouteSnapshot;
  worldRegion?: HudWorldRegionSnapshot;
  hub?: HudCityHubSnapshot;
  decisions?: HudDecisionSnapshot;
  netTelemetry?: HudNetTelemetry;
  netReconnect?: HudNetReconnect;
}

export interface HudDecisionSnapshot {
  activePacts: { pactId: SacrificePactId; name: string; glyph: string; accentColor: string; remainingStages: number }[];
  activeRiskPact: { pactId: RiskPactId; name: string; glyph: string; accentColor: string } | null;
  activeWager: { title: string; elapsedSec: number; t2HitsTaken: number } | null;
  forgeUsesRemaining: number;
  pendingMeltDraft: RelicId[] | null;
  spareRelicIds: RelicId[];
  activeModal: {
    kind: 'shrine' | 'wager' | 'camp_forge' | 'risk_pact' | 'reactive_event' | 'waypoint';
    nodeId: string;
    eventId?: ReactiveEventId;
    incursionProfile?: IncursionProfileId;
    wagerPreview?: WagerRewardPreview;
    eventView?: { unlockAvailable: boolean; unlockLabel: string };
    vote: { timerSec: number; castCount: number } | null;
  } | null;
  departureBlessingAvailable: boolean;
  hubDialogueLine: string | null;
  dominantFactionId: RpgFactionId | null;
  rivalAlertText: string | null;
  worldBackbone?: HudWorldBackboneSnapshot;
}

export interface HudNetReconnect {
  attempt: number;
  remainingSec: number;
  roomCode: string;
}

export interface HudNetTelemetry {
  rttMs: number;
  jitterMs: number;
  interpDelayMs: number;
  quality: 'lan' | 'good' | 'fair' | 'poor';
}
