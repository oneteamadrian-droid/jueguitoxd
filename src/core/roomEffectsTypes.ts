import type { HostileOrigin } from '../systems/squadAllyTypes';
import type {
  EnemyArchetype,
  PetKind,
  RuleEliteAffixId,
  TelegraphTier,
  WeaponId,
} from './types';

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
  kind: 'convergence_seal' | 'pyre_seal' | 'blade_echo' | 'alchemist_cloud' | 'stasis_dome'
    /** What a trade leaves in the room: see `tradeTools.ts`. */
    | 'parapet' | 'beacon' | 'snare' | 'lime' | 'charge';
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
  /** Where a parapet looks. */
  angle?: number;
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
