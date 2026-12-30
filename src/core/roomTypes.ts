import type { DroppedShield } from '../data/duelRoom';
import type { RoomMutatorId } from '../data/encounters';
import type { NarrativeEventId } from '../data/narrativeEvents';
import type { LampPanelState, RoomLightKind } from '../data/roomLight';
import type { RolledWeaponItem } from '../data/rpgItemization';
import type { PhysicalRouteDoor } from './world/runDoors';
import type {
  BiomeId,
  BiomeTrapKind,
  ExitDirection,
  FloorDecalKind,
  HazardKind,
  ResolvedAesthetic,
  RoomNpcKind,
  RoomShape,
  Vec2,
  WeaponId,
} from './types';

export type {
  BeamFlash,
  BossBeamTelegraph,
  ChainArcEffect,
  ClassSkillZoneEntity,
  DashGhostEffect,
  MortarTelegraph,
  MuzzleFlashEffect,
  PendingWaveSpawnTelegraph,
  PetEntity,
  RelicBannerNotice,
  RoomEncounterRuntime,
  ShockwaveEffect,
  SlashEffect,
  StatusZoneEntity,
  TurretPodEntity,
} from './roomEffectsTypes';

export interface ObstacleRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Stops feet but not sight nor shots, like a pit. */
  low?: boolean;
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
  /** Booked as a duel by the climax plan of the act. */
  isDuel?: boolean;
  lampPanel?: LampPanelState | null;
  droppedShield?: DroppedShield;
  exitGate: ExitGate;
}
