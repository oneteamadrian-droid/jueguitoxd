import type { Poolable } from '../engine/ObjectPool';
import type { SpatialEntry } from '../engine/SpatialHashGrid';

export type GamePhase = 'title' | 'playing' | 'paused' | 'upgrade' | 'gameover';

export type EnemyArchetype =
  | 'feinter'
  | 'swarmer'
  | 'sniper'
  | 'bulwark'
  | 'zigzag'
  | 'blinker'
  | 'mortar'
  | 'boss';

export type WeaponId = 'flick' | 'sniper' | 'rocket';

export type BiomeId = 'tech' | 'lava' | 'ice' | 'toxic' | 'void';

export type RoomShape = 'octagonal' | 'cross' | 'hourglass' | 'l_wing' | 'cathedral';

export type HazardKind = 'explosive' | 'cryo' | 'poison';

export type ProjectileKind = 'bolt' | 'rocket' | 'enemy' | 'boss_orb';

export interface Vec2 {
  x: number;
  y: number;
}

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

export interface StatusZoneEntity {
  id: number;
  kind: 'cryo' | 'poison';
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface MortarTelegraph {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  damage: number;
  color: string;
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

export interface ShockwaveEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ExitGate {
  x: number;
  y: number;
  width: number;
  height: number;
  unlocked: boolean;
}

export interface RoomLayout {
  roomNumber: number;
  floorNumber: number;
  roomInStage: number;
  isBossRoom: boolean;
  isEliteRoom: boolean;
  biomeIndex: number;
  biomeId: BiomeId;
  shape: RoomShape;
  width: number;
  height: number;
  playerSpawn: Vec2;
  /** Structural perimeter cutouts that form non-square arena geometries. */
  wallBlocks: ObstacleRect[];
  /** Interior tactical cover pillars. */
  obstacles: ObstacleRect[];
  /** Spawn descriptors for interactive destructible elemental hazards. */
  hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }>;
  enemySpawns: Vec2[];
  exitGate: ExitGate;
}

export interface PlayerStats {
  maxHp: number;
  moveSpeed: number;
  flickDamage: number;
  flickCooldown: number;
  flickSpeed: number;
  sniperDamage: number;
  sniperCooldown: number;
  rocketDamage: number;
  rocketCooldown: number;
  rocketSplashRadius: number;
  trackDps: number;
  trackRange: number;
  dashCooldown: number;
  dashSpeed: number;
  reflexCritMultiplier: number;
  pierceCount: number;
}

export interface PlayerEntity {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  trailHp: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  dashCooldownTimer: number;
  dashDirX: number;
  dashDirY: number;
  activeWeapon: WeaponId;
  flickCooldownTimer: number;
  sniperCooldownTimer: number;
  rocketCooldownTimer: number;
  trackingActive: boolean;
  trackingLockedEnemyId: number | null;
  trackingBeamEndX: number;
  trackingBeamEndY: number;
  freezeTimer: number;
  poisonTimer: number;
  poisonExposure: number;
  scaleX: number;
  scaleY: number;
  walkDistance: number;
  stats: PlayerStats;
}

export interface EnemyTrailPoint {
  x: number;
  y: number;
  r: number;
}

export interface EnemyEntity extends SpatialEntry {
  id: number;
  archetype: EnemyArchetype;
  isElite: boolean;
  isBoss: boolean;
  bossName?: string;
  bossPhase: 1 | 2;
  bossPatternIndex: number;
  bossSummonedAdds: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldFlashTimer: number;
  angle: number;
  angVel: number;
  speed: number;
  baseSpeed: number;
  hitFlashTimer: number;
  /** Elemental status effects */
  freezeTimer: number;
  poisonTimer: number;
  poisonTickAccum: number;
  /** Evasive feint / zig-zag / blink AI state */
  maneuverTimer: number;
  evadeCooldown: number;
  feintFlash: number;
  zigzagSign: number;
  blinkTargetX: number;
  blinkTargetY: number;
  /** Window after a feint or blink during which hitting scores a REFLEX CRIT. */
  reflexWindowTimer: number;
  feintTimestampMs: number;
  /** Telegraph & attack cycle (windup -> active -> recovery). */
  attackState: 'idle' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  attackCooldown: number;
  telegraphAngle: number;
  telegraphDuration: number;
  hasAttackToken: boolean;
  /** KO dissolve animation instead of instant disappearance. */
  dying: boolean;
  deathTimer: number;
  maxDeathTimer: number;
  trail: EnemyTrailPoint[];
}

export interface ProjectileEntity extends Poolable {
  id: number;
  owner: 'player' | 'enemy';
  kind: ProjectileKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  splashRadius: number;
  selfDamage: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  hitIds: number[];
  color: string;
}

export interface ParticleEntity extends Poolable {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  drag: number;
}

export interface FloatingTextEntity extends Poolable {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface PickupEntity {
  id: number;
  kind: 'vitality' | 'shard';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  life: number;
  bobPhase: number;
}

export interface UpgradeOption {
  id: string;
  title: string;
  tag: 'Precision' | 'Ordnance' | 'Tracking' | 'Mobility' | 'Vitality';
  summary: string;
  apply: (player: PlayerEntity) => void;
}

export interface GameEvents extends Record<string, unknown> {
  shotFired: { x: number; y: number; angle: number; weapon: WeaponId };
  explosion: { x: number; y: number; radius: number; kind: HazardKind | 'rocket' };
  shieldBroken: { enemyId: number; x: number; y: number };
  enemyFeint: { enemyId: number; x: number; y: number };
  enemyTelegraph: { enemyId: number; archetype: EnemyArchetype; x: number; y: number };
  enemyHit: { enemyId: number; damage: number; x: number; y: number; isReflexCrit: boolean; reactionMs?: number };
  enemyKilled: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; scoreAwarded: number; isBoss: boolean; isElite: boolean };
  playerDashed: { x: number; y: number; dirX: number; dirY: number };
  playerDamaged: { amount: number; remainingHp: number };
  pickupCollected: { kind: 'vitality' | 'shard'; value: number; x: number; y: number };
  roomCleared: { roomNumber: number; floorNumber: number; isBossRoom: boolean };
  phaseChanged: { from: GamePhase; to: GamePhase };
}

export interface BossHudInfo {
  name: string;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  phase: 1 | 2;
}

export interface MinimapSnapshot {
  roomWidth: number;
  roomHeight: number;
  wallBlocks: ObstacleRect[];
  obstacles: ObstacleRect[];
  exitUnlocked: boolean;
  exitX: number;
  exitWidth: number;
  playerX: number;
  playerY: number;
  enemies: Array<{ x: number; y: number; isBoss: boolean; isElite: boolean }>;
  hazards: Array<{ x: number; y: number; kind: HazardKind }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  seed: string;
  hp: number;
  maxHp: number;
  trailHp: number;
  dashReadyPct: number;
  activeWeapon: WeaponId;
  weaponCooldownPct: number;
  playerFrozen: boolean;
  playerPoisoned: boolean;
  score: number;
  bestScore: number;
  shards: number;
  combo: number;
  roomNumber: number;
  floorNumber: number;
  roomInStage: number;
  biomeId: BiomeId;
  biomeName: string;
  roomShape: RoomShape;
  isBossRoom: boolean;
  isEliteRoom: boolean;
  boss: BossHudInfo | null;
  enemiesRemaining: number;
  roomCleared: boolean;
  accuracyPct: number;
  avgReactionMs: number | null;
  reflexCrits: number;
  trackingLocked: boolean;
  muted: boolean;
  fixedHz: number;
  tickCount: number;
  appliedUpgrades: string[];
  upgradeChoices: UpgradeOption[];
  defeatReason: string;
  minimap: MinimapSnapshot;
}
