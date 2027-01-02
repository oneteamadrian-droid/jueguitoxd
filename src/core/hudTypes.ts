import type { DifficultyModeId } from '../data/difficultyModes';
import type { HitstopScale, ShakeScale } from '../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../data/visualPalette';
import type { RendererSelectionResult } from '../renderer/rendererContract';
import type { Act1LetterOverlayState } from '../systems/act1RoomsSystem';
import type { SomaticFearSignals } from '../systems/somaticFearSystem';
import type { HudWorldRegionSnapshot } from './worldRegion/worldRegionTypes';
export type { HudWorldRegionSnapshot };
import type { HudCityHubSnapshot } from './hub/cityHubState';
import type { StageMinimapEdge, StageMinimapNode, StageMinimapSnapshot } from '../data/expeditionStages';
export type { StageMinimapEdge, StageMinimapNode, StageMinimapSnapshot };
import type { AmmoReadout } from '../systems/ammo';
import type { HudRunSynergySnapshot } from '../systems/synergyEvaluator';
import type { UpgradeOption } from './entityTypes';
import type {
  AestheticStyle,
  BiomeId,
  CharacterAppearance,
  ExitDirection,
  GamePhase,
  MultiplayerMode,
  ResolvedAesthetic,
  RoomNpcKind,
  RoomShape,
  SquadMemberHud,
  UpgradeModalMode,
  WeaponId,
} from './types';
import type {
  BossHudInfo,
  HudEquipmentSnapshot,
  HudHeroStats,
  HudRelicBanner,
  HudRelicEntry,
  HudRpgFactionEntry,
  HudRpgMasteryEntry,
  HudRpgSnapshot,
  HudTagSynergyEntry,
  MinimapSnapshot,
  PetHudInfo,
  RoomMutatorHudInfo,
} from './hud/hudCombatTypes';
import type {
  DiegeticCueId,
  HudActRouteNode,
  HudActRouteSnapshot,
  HudBossStatusChips,
  HudDecisionSnapshot,
  HudNetReconnect,
  HudNetTelemetry,
  HudOnboardingCueSnapshot,
} from './hud/hudWorldTypes';
import type { StoryVoiceHud } from '../systems/story/storyLinePlayer';

export type {
  BossHudInfo,
  DiegeticCueId,
  HudActRouteNode,
  HudActRouteSnapshot,
  HudBossStatusChips,
  HudDecisionSnapshot,
  HudEquipmentSnapshot,
  HudHeroStats,
  HudNetReconnect,
  HudNetTelemetry,
  HudOnboardingCueSnapshot,
  HudRelicBanner,
  HudRelicEntry,
  HudRpgFactionEntry,
  HudRpgMasteryEntry,
  HudRpgSnapshot,
  HudTagSynergyEntry,
  MinimapSnapshot,
  PetHudInfo,
  RoomMutatorHudInfo,
};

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
  /** Magazine and reserve of the carried weapons that use ammunition. */
  weaponAmmo: Partial<Record<WeaponId, AmmoReadout>>;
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
  /** True when the sanctuary dispenser is Act 1's diegetic locked supply footlocker. */
  act1Footlocker?: boolean;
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
  /** A wavering echo is within recognition reach (shows the touch hold button). */
  nearWaveringEcho?: boolean;
  /** Who is talking in the scene and what they say, with or without a boss alive. */
  storyVoice?: StoryVoiceHud | null;
  /** Short diegetic `[E]` label when standing beside an Act 1 story room interactable. */
  nearStoryPrompt?: string | null;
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
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  shakeScale: ShakeScale;
  hitstopScale: HitstopScale;
  lowQualityLighting: boolean;
  bloomQuality: BloomQuality;
  graphicsQuality: GraphicsQualitySetting;
  /** Canonical campaign difficulty mode (`relevo` | `asedio` | `sin_relevo`). */
  difficultyMode?: DifficultyModeId;
  /** Manual slow medkit status for local player. */
  medkits?: { charges: number; maxCharges: number; channeling: boolean; channelPct: number };
  /** Tres somatic fear presentation cues (read-only; never reduces combat aim). */
  somaticFear?: SomaticFearSignals;
  fixedHz: number;
  tickCount: number;
  appliedUpgrades: string[];
  upgradeChoices: UpgradeOption[];
  defeatReason: string;
  multiplayerMode: MultiplayerMode;
  /** Two on this machine: whose pad went quiet. The game waits for it. */
  padLost?: 'J1' | 'J2' | null;
  localPlayerSlot: number;
  playerCount: number;
  difficultyLabel: string;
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
  /** Non-blocking Act 1 letter reading state (Ilsa's letter, paused when game is paused). */
  act1Letter?: Act1LetterOverlayState | null;
  /** True while WebGL context is lost and recovering / switching to canvas fallback. */
  contextLost?: boolean;
  /** Live renderer backend & fallback diagnostics for settings/debug inspection. */
  rendererDiagnostics?: RendererSelectionResult;
}
