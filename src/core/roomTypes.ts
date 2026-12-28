import type { DroppedShield } from '../data/duelRoom';
import type { RoomMutatorId } from '../data/encounters';
import type { NarrativeEventId } from '../data/narrativeEvents';
import type { LampPanelState, RoomLightKind } from '../data/roomLight';
import type { RolledWeaponItem } from '../data/rpgItemization';
import type { HostileOrigin } from '../systems/squadAllyTypes';
import type { PhysicalRouteDoor } from './world/runDoors';
import type {
  BiomeId,
  BiomeTrapKind,
  EnemyArchetype,
  ExitDirection,
  FloorDecalKind,
  HazardKind,
  PetKind,
  ResolvedAesthetic,
  RoomNpcKind,
  RoomShape,
  RuleEliteAffixId,
  TelegraphTier,
  Vec2,
  WeaponId,
} from './types';

export interface ObstacleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HazardEntity {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  detonated: boolean;
}

export interface BiomeTrapEntity {
  id: number;
  kind: BiomeTrapKind;
  x: number;
  y: number;
  radius: number;
  cycleTimer: number;
  active: boolean;
}

export interface FloorDecal {
  x: number;
  y: number;
  radius: number;
  rotation: number;
  kind: FloorDecalKind;
  color: string;
  alpha: number;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

export interface StatusZoneEntity {
  id: number;
  kind: 'cryo' | 'poison' | 'fire';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  dps?: number;
  tickAccum?: number;
  ownerSlot?: number;
}

export interface ChainArcEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface RelicBannerNotice {
  title: string;
  subtitle: string;
  accentColor: string;
  kind: 'relic' | 'synergy';
  life: number;
  maxLife: number;
}

export interface MortarTelegraph extends HostileOrigin {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  damage: number;
  color: string;
  spawnZoneKind?: 'cryo' | 'poison' | 'fire';
  isHeavyTelegraph?: boolean;
  telegraphTier?: TelegraphTier;
  emberDurationSec?: number;
  parryableShell?: boolean;
  sourceEnemyId?: number;
  lockInFired?: boolean;
}

export interface BossBeamTelegraph extends HostileOrigin {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  timer: number;
  maxTimer: number;
  damage: number;
  color: string;
  sweepRate?: number;
  originX?: number;
  originY?: number;
  label?: string;
  isHeavyTelegraph?: boolean;
  telegraphTier?: TelegraphTier;
  lockInFired?: boolean;
  spawnZoneKind?: 'cryo' | 'poison' | 'fire';
}

export interface ClassSkillZoneEntity {
  id: number;
  kind: 'convergence_seal' | 'pyre_seal' | 'blade_echo' | 'alchemist_cloud' | 'stasis_dome';
  ownerSlot: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  color: string;
  secondaryColor: string;
  damage: number;
  flags: string[];
  accumDamage?: number;
  tickAccum?: number;
}

export interface PendingWaveSpawnTelegraph {
  id: number;
  x: number;
  y: number;
  archetype: Exclude<EnemyArchetype, 'boss'>;
  isElite: boolean;
  ruleAffix?: RuleEliteAffixId;
  hasShield?: boolean;
  timer: number;
  maxTimer: number;
  waveIndex: number;
}

export interface RoomEncounterRuntime {
  bossTaunt: string;
  bossTauntTimer: number;
  bossPhaseFlashTimer: number;
  mutatorBannerTimer: number;
  ambushWave: 1 | 2;
  ambushTotalWaves: 1 | 2;
  ambushDelayTimer: number;
  /** Set while the queued/open relic draft is the room's door reward (selects its tier, rerolls included). */
  doorRelicDraftActive?: boolean;
  initialEnemyCount?: number;
  midRoomReinforcementsSpawned?: boolean;
  heavyAttackGlobalCd?: number;
  encounterType?: string;
  currentWave?: number;
  totalWaves?: number;
  wavesSpawned?: number;
  waveLivingBaseline?: number;
  reinforcementThresholdPct?: number;
  pendingWaveTelegraphs?: PendingWaveSpawnTelegraph[];
  pendingWaveIndex?: number;
  waveStageExtraEnemyCount?: number;
  waveIsStage1Room1?: boolean;
}

export interface BeamFlash {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  life: number;
  maxLife: number;
  color: string;
  /** Swung by an enemy: drawn in the danger colour instead of the player's steel. */
  hostile: boolean;
}

export interface ShockwaveEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface MuzzleFlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  weaponId?: WeaponId;
}

export interface DashGhostEffect {
  x: number;
  y: number;
  aimAngle: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface BonusAltar {
  x: number;
  y: number;
  radius: number;
  used: boolean;
}

export interface GashaponMachine {
  x: number;
  y: number;
  radius: number;
  cost: number;
  usesLeft: number;
  exploded: boolean;
  shakeTimer: number;
  lastOutcome: 'none' | 'jackpot' | 'consumable' | 'junk' | 'explode';
}

export interface ChallengeObelisk {
  x: number;
  y: number;
  radius: number;
  state: 'idle' | 'active' | 'completed';
  currentWave: number;
  totalWaves: number;
  waveDelayTimer: number;
}

export interface RoomNpcEntity {
  kind: RoomNpcKind;
  x: number;
  y: number;
  radius: number;
  usesLeft: number;
}

export interface WeaponDropEntity {
  weaponId: WeaponId;
  x: number;
  y: number;
  radius: number;
  collected: boolean;
  rolledItem?: RolledWeaponItem;
}

export interface FloorDetail {
  x: number;
  y: number;
  size: number;
  variant: 'stone' | 'crack' | 'speck';
  rotation: number;
}

export interface SecretWallEntity {
  x: number;
  y: number;
  w: number;
  h: number;
  side: ExitDirection;
  opened: boolean;
  rewardClaimed: boolean;
}

export interface NarrativeLandmark {
  eventId: NarrativeEventId;
  x: number;
  y: number;
  radius: number;
  used: boolean;
}

export interface ExitGate {
  x: number;
  y: number;
  width: number;
  height: number;
  direction: ExitDirection;
  unlocked: boolean;
}

export type RoomVisualTheme =
  | 'tech_server_vault'
  | 'tech_maintenance_bay'
  | 'tech_reactor_gallery'
  | 'tech_outskirts_gate'
  | 'lava_basalt_bridge'
  | 'lava_sunken_forge'
  | 'lava_magma_chamber'
  | 'lava_slag_foundry'
  | 'ice_fractured_glacier'
  | 'ice_prismatic_gallery'
  | 'ice_frozen_vault'
  | 'ice_cryo_observatory'
  | 'toxic_spore_nursery'
  | 'toxic_corrosive_drain'
  | 'toxic_fallen_greenhouse'
  | 'toxic_sludge_cistern'
  | 'void_astral_observatory'
  | 'void_suspended_rift'
  | 'void_monolith_threshold'
  | 'void_eclipse_nave'
  | 'sanctuary_courtyard';

export type TacticalPropKind =
  | 'collapsible_pillar'
  | 'elemental_relay'
  | 'conduit_switch'
  | 'risk_altar'
  | 'destructible_barricade';

export type TacticalPropState = 'intact' | 'telegraph' | 'collapsed' | 'cooldown' | 'consumed';

export interface TacticalPropSpawn {
  id: number;
  kind: TacticalPropKind;
  biomeId: BiomeId;
  x: number;
  y: number;
  radius: number;
  facingAngle: number;
}

export interface NetTacticalPropState {
  id: number;
  kind: TacticalPropKind;
  biomeId: BiomeId;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: TacticalPropState;
  telegraphTimer: number;
  cooldownTimer: number;
  dirAngle: number;
}

export interface RoomLayout {
  roomNumber: number;
  floorNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  isBossRoom: boolean;
  isEliteRoom: boolean;
  isBonusRoom: boolean;
  mutator: RoomMutatorId;
  /** Risk rating (0-3 skulls) from deterministic runMap generator. */
  riskSkulls?: 0 | 1 | 2 | 3;
  biomeIndex: number;
  biomeId: BiomeId;
  resolvedAesthetic: ResolvedAesthetic;
  /** Deterministic architectural sub-theme for room-to-room visual diversity. */
  roomVisualTheme?: RoomVisualTheme;
  shape: RoomShape;
  entryDirection: ExitDirection;
  width: number;
  height: number;
  playerSpawn: Vec2;
  wallBlocks: ObstacleRect[];
  obstacles: ObstacleRect[];
  hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }>;
  biomeTrapSpawns: Array<{ kind: BiomeTrapKind; x: number; y: number; radius: number }>;
  /** Deterministic tactical interactable props generated with BFS safety checks. */
  tacticalPropSpawns?: TacticalPropSpawn[];
  enemySpawns: Vec2[];
  floorDetails: FloorDetail[];
  bonusAltar: BonusAltar | null;
  gashapon: GashaponMachine | null;
  challengeObelisk: ChallengeObelisk | null;
  npc: RoomNpcEntity | null;
  weaponDrop: WeaponDropEntity | null;
  secretWall?: SecretWallEntity | null;
  narrativeLandmark?: NarrativeLandmark | null;
  routeDoors?: PhysicalRouteDoor[];
  routeNodeId?: string;
  encounterSynergyName?: string;
  lightKind?: RoomLightKind;
  lampPanel?: LampPanelState | null;
  droppedShield?: DroppedShield;
  exitGate: ExitGate;
}

export interface PetEntity {
  kind: PetKind;
  name: string;
  abilityLabel: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  actionCooldown: number;
  manaTickTimer: number;
  healUsedThisStage: boolean;
  bobPhase: number;
}

export interface TurretPodEntity {
  id: number;
  ownerSlot: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  aimAngle: number;
  life: number;
  maxLife: number;
  fireCooldown: number;
  fireInterval: number;
  /** Remaining duration (s) of Red de Despliegue (+25% fire rate, 1.5s refreshable, non-stacking). */
  overdriveTimer?: number;
  damage: number;
  color: string;
}
