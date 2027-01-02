import type { BossArchetypeId, BossPhase } from '../../data/bosses';
import type { RpgClassId } from '../../data/classes';
import type { EliteAffixId, RoomMutatorId } from '../../data/encounters';
import type { HeroKit } from '../../data/heroKit';
import type { LevantadoInfection } from '../../data/infection';
import type { EquipmentInstance, EquipmentSlot } from '../../data/equipment';
import type { RelicId } from '../../data/relics';
import type { CatalystId, RunFantasyId } from '../../data/runFantasies';
import type { FallenAllyId } from '../../data/squadAllies';
import type { FallenEchoSatchelCharge } from '../../systems/fallenEchoSystem';
import type { NetCompanion } from '../../systems/companionTypes';
import type { NetLine } from '../../systems/lineSoldierTypes';
import type { NetSquadAllyWound, SquadAllyEntity, SquadAllyRunState } from '../../systems/squadAllyTypes';
import type { NetPlayerSynergyState } from '../../systems/synergyEvaluator';
import type { DecisionView } from '../../systems/decisionHudSnapshot';
import type { PlayerMedkitState } from '../../systems/medkitSystem';
import type { FloatingTextCategory } from '../floatingTextTypes';
import type {
  RpgAbilityModId,
  RpgAttributes,
  RpgFactions,
  RpgWeaponMasteryState,
} from '../../data/rpgCore';
import type { BossVariantId, ExtendedEliteAffixId } from '../../data/rpgEncounters';
import type { NetEnemyVerbVisual } from '../enemyVerbTypes';
import type { ActiveEliteAffixId, EnemyEntity, PlayerStats, PlayerSynergies, UpgradeOption } from '../entityTypes';
import type { NetHubSnapshot } from '../hub/cityHubState';
import type { NetPlayerAmmo, NetPlayerReload } from './ammoNetSync';
import type { NetNarrativeSnapshot } from './narrativeNetSync';
import type { NamePlate } from '../narrative/echoNameTypes';
import type { NetRisingCorpse } from '../factionTypes';
import type { NetMareaRankState } from './mareaRankNetCodec';
import type { NetWoundState } from './woundNetCodec';
import type { NetWorldRegionSnapshot } from '../worldRegion/worldRegionTypes';
import type { CoopBossNetPayload } from '../../engine/net/coopBossCodec';
import type {
  BossBeamTelegraph,
  ClassSkillZoneEntity,
  MortarTelegraph,
  NetTacticalPropState,
  PendingWaveSpawnTelegraph,
  RoomNpcEntity,
  StatusZoneEntity,
  TurretPodEntity,
  WeaponDropEntity,
} from '../roomTypes';
import type {
  CharacterAppearance,
  EnemyArchetype,
  ExitDirection,
  GamePhase,
  HazardKind,
  PetKind,
  PickupKind,
  ProjectileKind,
  UpgradeModalMode,
  WeaponId,
} from '../types';

/** Bitmask flags for compact enemy tactical status synchronization. */
export const ENEMY_STATUS_BITS = {
  STUN: 1 << 0,
  FRACTURE: 1 << 1,
  BURN: 1 << 2,
  BLEED: 1 << 3,
  MARK: 1 << 4,
} as const;

/** Bitmask flags for compact projectile wire tuples (retrocompatible: bit 0 = isHeavyTelegraph). */
export const PROJECTILE_FLAG_BITS = {
  HEAVY_TELEGRAPH: 1 << 0,
  PARRY_REFLECTED: 1 << 1,
  OVERCHARGED: 1 << 2,
} as const;

/** Sanitized per-seat combat RPG loadout transferred in the co-op lobby. */
export interface SquadLoadoutSnapshot {
  level: number;
  attributes: RpgAttributes;
  factions: RpgFactions;
  masteries: RpgWeaponMasteryState;
  selectedAbilityMod: RpgAbilityModId;
  selectedClassId: RpgClassId;
  unlockedSkills: Record<string, number>;
  equippedGear: Partial<Record<EquipmentSlot, string>>;
  equippedItems: EquipmentInstance[];
  /** Clothes and weapon parts: the lobby server only knows the five original choices of a look. */
  kit?: HeroKit;
}

/** A seat in the squad roster (one per connected player). */
export interface SquadSeat {
  slot: number;
  name: string;
  appearance: CharacterAppearance;
  loadout?: SquadLoadoutSnapshot;
}

export interface PlayerInputCommand {
  seq?: number;
  dt?: number;
  moveX: number;
  moveY: number;
  aimAngle: number;
  hasExplicitAim: boolean;
  hasAimWorld?: boolean;
  aimWorldX?: number;
  aimWorldY?: number;
  primaryHeld: boolean;
  primaryJustPressed: boolean;
  secondaryHeld: boolean;
  dashPressed: boolean;
  meleePressed: boolean;
  abilityPressed: boolean;
  classSkillPressed?: boolean;
  reloadPressed?: boolean;
  /** Interact is held (recognition of a wavering echo). */
  interactHeld?: boolean;
  /** Manual medkit key is held ([H]). */
  medkitHeld?: boolean;
  interactPressed: boolean;
  weaponSwitchSlot?: 0 | 1;
  cycleWeaponDelta?: 1 | -1;
}

export interface LobbyPlayerInfo {
  clientId: string;
  slot: number;
  name: string;
  ready: boolean;
  isHost: boolean;
  appearance: CharacterAppearance;
  loadout?: SquadLoadoutSnapshot;
}

/** Cues replayed on guests by the same code that plays them on the host (`combatPresentationFx.ts`). */
export type CombatPresentationFxType =
  | 'reinforcement'
  | 'reinforcement_spawn'
  | 'breach_preserved'
  | 'breach_sacrificed'
  | 'ally_shield'
  | 'ally_shield_block'
  | 'ally_charge'
  | 'ally_blast'
  | 'ally_hit' | 'ally_wounded' | 'ally_revived' | 'ally_retired'
  | 'echo_shield'
  | 'echo_shield_block'
  | 'echo_charge'
  | 'echo_blast'
  | 'echo_warning' | 'echo_light'
  | 'repetidor_phrase'
  | 'repetidor_blast'
  | 'portavoz_phrase'
  | 'portavoz_reveal'
  | 'echo_waver'
  | 'echo_revive'
  | 'echo_rested'
  | 'name_plate'
  | 'corpse_cut'
  | 'levantado_rise'
  | 'levantado_fall'
  | 'tower_hit' | 'tower_falls' | 'lantern_out'
  | 'boss_piece' | 'body_wound' | 'odd_cue';

export interface CombatPresentationFx
  extends Pick<NetFxEvent, 'archetype' | 'isElite' | 'kind' | 'radius' | 'value' | 'amount'> {
  type: CombatPresentationFxType;
  x: number;
  y: number;
}

export interface NetFxEvent {
  type:
    | CombatPresentationFxType
    | 'echo_spawn'
    | 'text'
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
    | 'shield_break'
    | 'fantasy_tier'
    | 'catalyst'
    | 'peak_moment'
    | 'chalice_dry'
    | 'ammo_dry'
    | 'channel_interrupt'
    | 'shield_clang'
    | 'cue'
    | 'radio'
    | 'radio_flush';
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
  /** Floating text (`type: 'text'`): same category, colour and size the host shows; `amount` merges hits. */
  text?: string;
  scale?: number;
  category?: FloatingTextCategory;
  fantasyId?: RunFantasyId;
  tier?: 2 | 3 | 5;
  catalystId?: CatalystId;
  color?: string;
  durationSec?: number;
  /** `cue` only: an event of the host's bus that is only heard, and what it says. */
  cue?: string;
  said?: Readonly<Record<string, string | number | boolean>>;
  /** `radio` only: catalog id of the line the host put on air. */
  commId?: string;
}

/** Everything a squad member needs privately (never broadcast): stats, upgrade offers, modal ownership. */
export interface NetPrivateState {
  stats: PlayerStats;
  synergies: PlayerSynergies;
  relics?: Record<string, number>;
  relicOrder?: RelicId[];
  synergy?: NetPlayerSynergyState;
  appliedUpgrades: string[];
  rerollCost: number;
  modalOwnerSlot: number;
  upgradeMode: UpgradeModalMode;
  upgradeChoices: UpgradeOption[];
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  modalSecondsLeft: number;
  /** Their windows, their forge and their cures: they live on the host (`systems/decisionHudSnapshot.ts`). */
  decisions: DecisionView;
  medkit: PlayerMedkitState;
}

export interface NetActiveAffixVisual {
  activeWindow: number;
  windupTimer?: number;
  facingAngle: number;
  linkedIds?: number[];
  blinkTargetX?: number;
  blinkTargetY?: number;
}

/** Host-authoritative squad ally state (movement velocity and prompt flags stay on the host). */
export interface NetSquadAllyState extends Omit<SquadAllyRunState, 'activeAlly' | 'decisionPromptPending' | 'wound'> {
  wound: NetSquadAllyWound;
  activeAlly: Pick<
    SquadAllyEntity,
    'id' | 'x' | 'y' | 'facing' | 'bobPhase' | 'actionCooldown' | 'shieldPulseTimer' | 'shieldPulseAngle'
  > | null;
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
    /** Only whole notches, so that it changes seldom. */
    weaponKills?: Partial<Record<WeaponId, number>>;
    weaponCooldowns?: Partial<Record<WeaponId, number>>;
    appearance: CharacterAppearance;
    walkDistance: number;
    trackingActive: boolean;
    trackingBeamEndX: number;
    trackingBeamEndY: number;
    weaponCharge?: number;
    beamHeat?: number;
    classId?: RpgClassId;
    classSkillCooldownTimer?: number;
    classShieldCharges?: number;
    pressureLevel?: number;
    lockOnProgress?: number;
    parryWindowTimer?: number;
    parryCooldown?: number;
    triggerHeat?: number;
    manaSpendPauseSec?: number;
    lowManaFlashTimer?: number;
    commitmentSlowTimer?: number;
    peakFantasyId?: RunFantasyId;
    peakRemainingSec?: number;
    peakDurationSec?: number;
    ammo?: NetPlayerAmmo;
    reload?: NetPlayerReload;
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
    statusMask?: number;
    stingerStacks?: number;
    rpgAffix?: ExtendedEliteAffixId;
    bossVariantId?: BossVariantId;
    verbVisual?: NetEnemyVerbVisual;
    fallenEchoAllyId?: FallenAllyId;
    fallenEchoState?: EnemyEntity['fallenEchoState'];
    echoName?: EnemyEntity['echoName'];
    risenFromCorpseId?: number;
    infection?: LevantadoInfection;
    marea?: NetMareaRankState;
    wounds?: NetWoundState;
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
    parryReflected?: boolean;
    overcharged?: boolean;
    relicTint?: string;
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
    kind: PickupKind;
    x: number;
    y: number;
    radius: number;
    value: number;
  }>;
  statusZones: StatusZoneEntity[];
  classSkillZones?: ClassSkillZoneEntity[];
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
    /** Full entities (not just counters): both can appear mid-room, after the layout was sent. */
    npc?: RoomNpcEntity;
    weaponDrop?: WeaponDropEntity;
    weaponDropCollected?: boolean;
    doorRewardClaimed?: boolean;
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
  worldRegion?: NetWorldRegionSnapshot;
  tacticalProps?: NetTacticalPropState[];
  nullRings?: Array<{ id: number; x: number; y: number; radius: number; maxRadius: number; thickness: number }>;
  deathEchoes?: Array<{
    id: number;
    sourceArchetype: EnemyArchetype;
    x: number;
    y: number;
    radius: number;
    angle: number;
    attackRadius: number;
    timer: number;
    maxTimer: number;
  }>;
  coopBoss?: CoopBossNetPayload;
  pendingWaveTelegraphs?: PendingWaveSpawnTelegraph[];
  squadAlly?: NetSquadAllyState;
  companions?: NetCompanion[];
  /** Whoever stands at your side in this room, and what lies on the floor with them. */
  line?: NetLine;
  fallenEchoCharges?: FallenEchoSatchelCharge[];
  namePlate?: NamePlate;
  risingCorpses?: NetRisingCorpse[];
  narrative?: NetNarrativeSnapshot;
  fxEvents: NetFxEvent[];
}
