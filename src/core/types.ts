import type { Poolable } from '../engine/ObjectPool';
import type { SpatialEntry } from '../engine/SpatialHashGrid';

export type GamePhase = 'title' | 'boss_intro' | 'playing' | 'paused' | 'upgrade' | 'gameover';

export type MultiplayerMode = 'solo' | 'local' | 'lan' | 'online';

export interface PlayerInputCommand {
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
}

export interface NetWorldSnapshot {
  tick: number;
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
    appearance: CharacterAppearance;
    walkDistance: number;
    trackingActive: boolean;
    trackingBeamEndX: number;
    trackingBeamEndY: number;
  }>;
  enemies: Array<{
    id: number;
    archetype: EnemyArchetype;
    isElite: boolean;
    isBoss: boolean;
    bossName?: string;
    bossPhase: 1 | 2;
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
  };
  fxEvents: NetFxEvent[];
}

export type MultiplayerMode = 'solo' | 'local' | 'lan' | 'online';

export interface PlayerInputCommand {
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
}

export interface NetWorldSnapshot {
  tick: number;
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
    appearance: CharacterAppearance;
    walkDistance: number;
    trackingActive: boolean;
    trackingBeamEndX: number;
    trackingBeamEndY: number;
  }>;
  enemies: Array<{
    id: number;
    archetype: EnemyArchetype;
    isElite: boolean;
    isBoss: boolean;
    bossName?: string;
    bossPhase: 1 | 2;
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
  };
  fxEvents: NetFxEvent[];
}

export type UpgradeModalMode =
  | 'stage_perk'
  | 'boss_reward'
  | 'cursed_pact'
  | 'blacksmith'
  | 'healer'
  | 'weapon_swap';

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
  | 'boss';

export type WeaponId = 'flick' | 'sniper' | 'rocket' | 'shotgun' | 'plasma';

export type BiomeId = 'tech' | 'lava' | 'ice' | 'toxic' | 'void';

export type RoomShape = 'octagonal' | 'cross' | 'hourglass' | 'l_wing' | 'cathedral';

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
  | 'slash_wave'
  | 'enemy'
  | 'boss_orb'
  | 'pet_bolt'
  | 'pet_frost';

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

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  life: number;
  maxLife: number;
  color: string;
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
}

export interface FloorDetail {
  x: number;
  y: number;
  size: number;
  variant: 'stone' | 'crack' | 'speck';
  rotation: number;
}

export interface ExitGate {
  x: number;
  y: number;
  width: number;
  height: number;
  direction: ExitDirection;
  unlocked: boolean;
}

export interface RoomLayout {
  roomNumber: number;
  floorNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  isBossRoom: boolean;
  isEliteRoom: boolean;
  isBonusRoom: boolean;
  biomeIndex: number;
  biomeId: BiomeId;
  resolvedAesthetic: ResolvedAesthetic;
  shape: RoomShape;
  entryDirection: ExitDirection;
  width: number;
  height: number;
  playerSpawn: Vec2;
  wallBlocks: ObstacleRect[];
  obstacles: ObstacleRect[];
  hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }>;
  biomeTrapSpawns: Array<{ kind: BiomeTrapKind; x: number; y: number; radius: number }>;
  enemySpawns: Vec2[];
  floorDetails: FloorDetail[];
  bonusAltar: BonusAltar | null;
  gashapon: GashaponMachine | null;
  challengeObelisk: ChallengeObelisk | null;
  npc: RoomNpcEntity | null;
  weaponDrop: WeaponDropEntity | null;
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

export interface PlayerSynergies {
  ricochet: number;
  splitOnHit: boolean;
  cryoRounds: boolean;
  venomRounds: boolean;
  chainLightning: boolean;
  phantomSlash: boolean;
  bloodSiphon: boolean;
  volatileKills: boolean;
  killCounter: number;
}

export interface PlayerStats {
  maxHp: number;
  maxMana: number;
  manaRegen: number;
  manaCostMultiplier: number;
  moveSpeed: number;
  flickDamage: number;
  flickCooldown: number;
  flickSpeed: number;
  flickManaBonus: number;
  sniperDamage: number;
  sniperCooldown: number;
  sniperShieldBreak: number;
  rocketDamage: number;
  rocketCooldown: number;
  rocketSplashRadius: number;
  rocketSelfDamage: number;
  shotgunDamage: number;
  shotgunCooldown: number;
  shotgunPellets: number;
  plasmaDamage: number;
  plasmaCooldown: number;
  plasmaChains: number;
  meleeDamage: number;
  meleeRange: number;
  meleeCooldown: number;
  abilityCooldown: number;
  trackDps: number;
  trackRange: number;
  dashCooldown: number;
  dashSpeed: number;
  reflexCritMultiplier: number;
  pierceCount: number;
  enemySpeedModifier: number;
}

export interface PlayerEntity {
  slot: number;
  name: string;
  appearance: CharacterAppearance;
  downed: boolean;
  reviveProgress: number;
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
  mana: number;
  maxMana: number;
  lowManaFlashTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  dashCooldownTimer: number;
  dashDirX: number;
  dashDirY: number;
  /** Strictly capped at 2 equipped weapons (MAX_EQUIPPED_WEAPONS = 2) */
  unlockedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  /** Blacksmith forge level per weapon */
  weaponLevels: Record<WeaponId, number>;
  flickCooldownTimer: number;
  sniperCooldownTimer: number;
  rocketCooldownTimer: number;
  shotgunCooldownTimer: number;
  plasmaCooldownTimer: number;
  meleeCooldownTimer: number;
  abilityCooldownTimer: number;
  hyperReflexTimer: number;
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
  synergies: PlayerSynergies;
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
  freezeTimer: number;
  poisonTimer: number;
  poisonTickAccum: number;
  maneuverTimer: number;
  evadeCooldown: number;
  feintFlash: number;
  zigzagSign: number;
  blinkTargetX: number;
  blinkTargetY: number;
  reflexWindowTimer: number;
  feintTimestampMs: number;
  attackState: 'idle' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  attackCooldown: number;
  telegraphAngle: number;
  telegraphDuration: number;
  hasAttackToken: boolean;
  dying: boolean;
  deathTimer: number;
  maxDeathTimer: number;
  trail: EnemyTrailPoint[];
}

export interface ProjectileEntity extends Poolable {
  id: number;
  owner: 'player' | 'enemy';
  ownerSlot: number;
  kind: ProjectileKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  manaRefund: number;
  splashRadius: number;
  selfDamage: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  bouncesLeft: number;
  isSplitChild: boolean;
  chainLeft: number;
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
  kind: 'vitality' | 'shard' | 'mana';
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
  tag: 'Sinergia' | 'Elemental' | 'Espada' | 'Balística' | 'Sangre' | 'Pacto Oscuro' | 'Forja' | 'Curación';
  summary: string;
  reactionHint?: string;
  buffText?: string;
  nerfText?: string;
  isCursed?: boolean;
  curseCost?: number;
  goldCost?: number;
  targetWeapon?: WeaponId;
  serviceKey?: 'heal_hp' | 'purify_curse' | 'max_hp' | 'mana_tonic';
  apply: (player: PlayerEntity) => void;
}

export interface GameEvents extends Record<string, unknown> {
  shotFired: { x: number; y: number; angle: number; weapon: WeaponId };
  meleeSwung: { x: number; y: number; angle: number; hits: number; deflected: number };
  abilityUsed: { x: number; y: number; converted: number };
  elementalReaction: { x: number; y: number; kind: 'thermal_shock' | 'acid_burst' };
  gashaponSpun: { outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'; label: string };
  rerollUsed: { cost: number };
  lowMana: { x: number; y: number };
  explosion: { x: number; y: number; radius: number; kind: HazardKind | 'rocket' };
  shieldBroken: { enemyId: number; x: number; y: number };
  enemyFeint: { enemyId: number; archetype: EnemyArchetype; x: number; y: number };
  enemyTelegraph: { enemyId: number; archetype: EnemyArchetype; x: number; y: number };
  enemyAttack: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; variant?: string };
  bossPhaseChanged: { x: number; y: number; phase: number };
  enemyHit: { enemyId: number; damage: number; x: number; y: number; isReflexCrit: boolean; reactionMs?: number };
  enemyKilled: {
    enemyId: number;
    archetype: EnemyArchetype;
    x: number;
    y: number;
    scoreAwarded: number;
    isBoss: boolean;
    isElite: boolean;
  };
  playerDashed: { x: number; y: number; dirX: number; dirY: number };
  playerDamaged: { amount: number; remainingHp: number };
  pickupCollected: { kind: 'vitality' | 'shard' | 'mana'; value: number; x: number; y: number };
  roomCleared: { roomNumber: number; floorNumber: number; isBossRoom: boolean };
  phaseChanged: { from: GamePhase; to: GamePhase };
}

export interface BossHudInfo {
  name: string;
  subtitle: string;
  biomeId: BiomeId;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  phase: 1 | 2;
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
  activeSynergies: string[];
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
  minimap: MinimapSnapshot;
}
