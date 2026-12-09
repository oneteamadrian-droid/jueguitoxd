import type { BossArchetypeId, BossPhase } from '../data/bosses';
import type { EliteAffixId, RoomMutatorId } from '../data/encounters';
import type { RelicId } from '../data/relics';
import type { ActiveEliteAffixId, PlayerStats, PlayerSynergies, UpgradeOption } from './entityTypes';
import type { NetHubSnapshot } from './hub/cityHubState';
import type {
  BossBeamTelegraph,
  MortarTelegraph,
  NetTacticalPropState,
  StatusZoneEntity,
  TurretPodEntity,
} from './roomTypes';

export type { BossArchetypeId, BossPhase } from '../data/bosses';
export type { EliteAffixId, RoomMutatorId } from '../data/encounters';

export type GamePhase = 'title' | 'hub' | 'boss_intro' | 'playing' | 'paused' | 'upgrade' | 'gameover';

export type MultiplayerMode = 'solo' | 'local' | 'lan' | 'online';

/** A seat in the squad roster (one per connected player). */
export interface SquadSeat {
  slot: number;
  name: string;
  appearance: CharacterAppearance;
}

export interface PlayerInputCommand {
  seq?: number;
  dt?: number;
  moveX: number;
  moveY: number;
  aimAngle: number;
  hasExplicitAim: boolean;
  aimWorldX?: number;
  aimWorldY?: number;
  primaryHeld: boolean;
  primaryJustPressed: boolean;
  secondaryHeld: boolean;
  dashPressed: boolean;
  meleePressed: boolean;
  abilityPressed: boolean;
  classSkillPressed?: boolean;
  interactPressed: boolean;
  weaponSwitchSlot?: 0 | 1;
  cycleWeaponDelta?: 1 | -1;
}

export interface SquadMemberHud {
  slot: number;
  name: string;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  downed: boolean;
  reviveProgress: number;
  activeWeapon: WeaponId;
  accentColor: string;
  isLocal: boolean;
}

export interface LobbyPlayerInfo {
  clientId: string;
  slot: number;
  name: string;
  ready: boolean;
  isHost: boolean;
  appearance: CharacterAppearance;
}

export interface RoomSummary {
  roomCode: string;
  hostName: string;
  mode: 'lan' | 'online';
  seed: string;
  playerCount: number;
  maxPlayers: number;
  inProgress: boolean;
}

export interface NetworkInfo {
  port: number;
  lanAddresses: string[];
  originHint: string;
}

export interface NetFxEvent {
  type:
    | 'shot'
    | 'melee'
    | 'ability'
    | 'explosion'
    | 'hit'
    | 'kill'
    | 'dash'
    | 'hurt'
    | 'pickup'
    | 'clear'
    | 'boss_phase'
    | 'enemy_attack'
    | 'reaction'
    | 'shield_break';
  x?: number;
  y?: number;
  weapon?: WeaponId;
  archetype?: EnemyArchetype;
  isBoss?: boolean;
  isElite?: boolean;
  isReflexCrit?: boolean;
  kind?: string;
  variant?: string;
  angle?: number;
  radius?: number;
  hits?: number;
  deflected?: number;
  amount?: number;
  slot?: number;
  value?: number;
  dirX?: number;
  dirY?: number;
  phase?: number;
  taunt?: string;
  isBossRoom?: boolean;
}

/** Everything a squad member needs privately (never broadcast): stats, upgrade offers, modal ownership. */
export interface NetPrivateState {
  stats: PlayerStats;
  synergies: PlayerSynergies;
  relics?: Record<string, number>;
  relicOrder?: RelicId[];
  appliedUpgrades: string[];
  rerollCost: number;
  modalOwnerSlot: number;
  upgradeMode: UpgradeModalMode;
  upgradeChoices: UpgradeOption[];
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  modalSecondsLeft: number;
}

export interface NetActiveAffixVisual {
  activeWindow: number;
  windupTimer?: number;
  facingAngle: number;
  linkedIds?: number[];
  blinkTargetX?: number;
  blinkTargetY?: number;
}

export interface NetWorldSnapshot {
  tick: number;
  roomSerial: number;
  modalOwnerSlot: number;
  modalSecondsLeft: number;
  phase: GamePhase;
  seed: string;
  roomNumber: number;
  floorNumber: number;
  isBonusRoom: boolean;
  entryDirection: ExitDirection;
  exitUnlocked: boolean;
  score: number;
  gold: number;
  curses: number;
  combo: number;
  bossIntroTimer: number;
  gashaponMessage: string;
  upgradeMode: UpgradeModalMode;
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  upgradeChoiceIds: string[];
  defeatReason: string;
  players: Array<{
    slot: number;
    name: string;
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    dashDirX?: number;
    dashDirY?: number;
    lastProcessedSeq?: number;
    aimAngle: number;
    hp: number;
    maxHp: number;
    mana: number;
    maxMana: number;
    downed: boolean;
    reviveProgress: number;
    invulnTimer: number;
    hitFlashTimer: number;
    dashTimer: number;
    dashCooldownTimer: number;
    meleeCooldownTimer: number;
    abilityCooldownTimer: number;
    hyperReflexTimer: number;
    freezeTimer: number;
    poisonTimer: number;
    activeWeapon: WeaponId;
    unlockedWeapons: WeaponId[];
    weaponLevels: Record<WeaponId, number>;
    weaponCooldowns?: Partial<Record<WeaponId, number>>;
    appearance: CharacterAppearance;
    walkDistance: number;
    trackingActive: boolean;
    trackingBeamEndX: number;
    trackingBeamEndY: number;
    weaponCharge?: number;
    beamHeat?: number;
    classId?: 'iron_vanguard' | 'sigil_acolyte' | 'abyss_stalker' | 'plague_alchemist' | 'chrono_warden';
    classSkillCooldownTimer?: number;
    classShieldCharges?: number;
    pressureLevel?: number;
    lockOnProgress?: number;
  }>;
  enemies: Array<{
    id: number;
    archetype: EnemyArchetype;
    isElite: boolean;
    eliteAffix?: EliteAffixId;
    eliteTriggered?: boolean;
    isBoss: boolean;
    bossArchetype?: BossArchetypeId;
    bossName?: string;
    bossPhase: BossPhase;
    phaseTransitionTimer?: number;
    bossTelegraphKind?: string;
    x: number;
    y: number;
    radius: number;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    angle: number;
    hitFlashTimer: number;
    freezeTimer: number;
    poisonTimer: number;
    feintFlash: number;
    attackState: 'idle' | 'windup' | 'active' | 'recovery';
    attackTimer: number;
    telegraphAngle: number;
    telegraphDuration: number;
    blinkTargetX: number;
    blinkTargetY: number;
    dying: boolean;
    deathTimer: number;
    maxDeathTimer: number;
    isHeavyTelegraph?: boolean;
    activeAffix?: ActiveEliteAffixId;
    activeAffixVisual?: NetActiveAffixVisual;
  }>;
  projectiles: Array<{
    id: number;
    owner: 'player' | 'enemy';
    kind: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    isHeavyTelegraph?: boolean;
  }>;
  hazards: Array<{
    id: number;
    kind: HazardKind;
    x: number;
    y: number;
    radius: number;
    hp: number;
    maxHp: number;
    hitFlashTimer: number;
  }>;
  pickups: Array<{
    id: number;
    kind: 'vitality' | 'shard' | 'mana';
    x: number;
    y: number;
    radius: number;
    value: number;
  }>;
  statusZones: StatusZoneEntity[];
  mortarTelegraphs: MortarTelegraph[];
  bossBeams?: BossBeamTelegraph[];
  turrets?: TurretPodEntity[];
  bossTaunt?: string;
  roomMutator?: RoomMutatorId;
  ambushWave?: number;
  pet: {
    kind: PetKind;
    name: string;
    abilityLabel: string;
    x: number;
    y: number;
    facing: number;
    bobPhase: number;
  } | null;
  sanctuaryState?: {
    altarUsed?: boolean;
    gashaponUses?: number;
    gashaponExploded?: boolean;
    obeliskState?: 'idle' | 'active' | 'completed';
    obeliskWave?: number;
    npcUses?: number;
    weaponDropCollected?: boolean;
    secretWallOpened?: boolean;
    narrativeUsed?: boolean;
  };
  routeNodeId?: string;
  visitedNodeIds?: string[];
  doorVote?: {
    active: boolean;
    timeLeftSec: number;
    votesBySlot: Record<number, string>;
    hostSlot: number;
    options: string[];
  } | null;
  hubState?: NetHubSnapshot;
  tacticalProps?: NetTacticalPropState[];
  fxEvents: NetFxEvent[];
}

export type UpgradeModalMode =
  | 'relic_draft'
  | 'stage_perk'
  | 'boss_reward'
  | 'cursed_pact'
  | 'blacksmith'
  | 'healer'
  | 'weapon_swap'
  | 'narrative_event'
  | 'biome_choice';

export type RoomNpcKind = 'blacksmith' | 'healer';

export type AestheticStyle =
  | 'auto'
  | 'y2k'
  | 'gothic'
  | 'brutalism'
  | 'cyberpunk'
  | 'steampunk'
  | 'nanopunk'
  | 'futurism'
  | 'normal';

export type ResolvedAesthetic = Exclude<AestheticStyle, 'auto'>;

export type HelmetStyle = 'spartan' | 'reaper' | 'cyber' | 'knight' | 'oni';
export type BackGearStyle = 'jetpack' | 'cape' | 'katana' | 'halo_ring' | 'core';
export type ShoulderStyle = 'heavy' | 'scarf' | 'spiked' | 'sleek';

export interface CharacterAppearance {
  helmet: HelmetStyle;
  backGear: BackGearStyle;
  shoulderStyle: ShoulderStyle;
  armorColor: string;
  visorColor: string;
}

export type EnemyArchetype =
  | 'feinter'
  | 'swarmer'
  | 'sniper'
  | 'bulwark'
  | 'zigzag'
  | 'blinker'
  | 'mortar'
  | 'censor'
  | 'lancer'
  | 'aegis_warden'
  | 'rift_weaver'
  | 'harrier'
  | 'boss';

export type WeaponRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'cursed';

export type WeaponCommitmentFamily = 'rapid' | 'heavy' | 'precision' | 'melee';

export type WeaponMechanic =
  | 'standard'
  | 'charge'
  | 'beam'
  | 'boomerang'
  | 'lob'
  | 'melee_wave'
  | 'summon'
  | 'blood';

export type WeaponId =
  | 'flick'
  | 'sniper'
  | 'rocket'
  | 'shotgun'
  | 'plasma'
  | 'stinger'
  | 'sawblade'
  | 'flamethrower'
  | 'cryo_bow'
  | 'acid_lobber'
  | 'chakram'
  | 'tesla_staff'
  | 'beam_laser'
  | 'railgun'
  | 'reaper_scythe'
  | 'singularity'
  | 'turret_pod'
  | 'blood_siphon'
  | 'brimstone_eye'
  | 'prism_matrix'
  | 'hive_launcher'
  | 'clockwork_bomb'
  | 'void_harvester'
  | 'gauss_repeater'
  | 'sacrificial_chalice'
  | 'rust_cleaver'
  | 'voltaic_katana'
  | 'furnace_hammer'
  | 'cryo_halberd'
  | 'plague_claws'
  | 'astral_lance'
  | 'abyssal_whip';

export type BiomeId = 'tech' | 'lava' | 'ice' | 'toxic' | 'void';

export type RoomShape = 'l_wing' | 't_hall' | 'cross' | 'gallery' | 'octagonal' | 'cathedral' | 'hourglass';

export type ExitDirection = 'north' | 'south' | 'east' | 'west';

export type HazardKind = 'explosive' | 'cryo' | 'poison' | 'crate';

export type BiomeTrapKind = 'spikes' | 'lava_vent' | 'ice_patch' | 'acid_pool' | 'void_rift';

export type FloorDecalKind = 'scorch' | 'splatter' | 'slash' | 'crack';

export type PetKind = 'hound' | 'owl' | 'frost_slime';

export type ProjectileKind =
  | 'bolt'
  | 'rocket'
  | 'pellet'
  | 'plasma'
  | 'stinger'
  | 'slash_wave'
  | 'sawblade'
  | 'flame'
  | 'cryo_arrow'
  | 'acid_flask'
  | 'chakram'
  | 'singularity_orb'
  | 'blood_bolt'
  | 'enemy'
  | 'boss_orb'
  | 'pet_bolt'
  | 'pet_frost';

export interface Vec2 {
  x: number;
  y: number;
}

export * from './roomTypes';
export * from './entityTypes';
export * from './hudTypes';
