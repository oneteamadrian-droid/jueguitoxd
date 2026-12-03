import type { BossArchetypeId, BossPhase } from '../data/bosses';
import type { RoomMutatorId } from '../data/encounters';
import type { ShakeScale } from '../data/feel';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../data/relics';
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
  relicBanner: HudRelicBanner | null;
  heroStats: HudHeroStats;
  skipRewardGold: number;
  canTransmuteCommons: boolean;
  commonRelicStacks: number;
  nearNarrativeEvent: boolean;
  narrativeEventTitle: string | null;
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
}
