import type { RpgClassId } from '../data/classes';
import type { RelicId } from '../data/relics';
import type { RolledWeaponItem } from '../data/rpgItemization';
import type { Poolable } from '../engine/ObjectPool';
import type { RuneDoctrineRuntimeState } from '../systems/rpg/runeAndDoctrineHooks';
import type { HostileOrigin } from '../systems/squadAllyTypes';
import type { FactionMember } from './factionTypes';
import type { BuildCombatSnapshot } from './rpg/rpgBuilds';
import type { RpgDerivedBonuses } from './rpg/rpgCharacter';
import type { ClassSkillModifiers } from './rpg/rpgClasses';
import type { ComputedEquipmentModifiers } from './rpg/rpgEquipment';
import type { CharacterAppearance, PickupKind, ProjectileKind, WeaponId } from './types';

export type {
  ActiveAffixRuntimeState,
  ActiveEliteAffixId,
  EnemyEntity,
  EnemyTrailPoint,
} from './enemyEntityTypes';
export type { FloatingTextCategory, FloatingTextEntity, FloatingTextFx } from './floatingTextTypes';
export type { GameEvents, UpgradeOption } from './gameEventTypes';

export interface PlayerDisplacementSample {
  t: number;
  x: number;
  y: number;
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
  stingerDamage: number;
  stingerCooldown: number;
  stingerThreshold: number;
  stingerDetonationDamage: number;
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
  exoticDamageMult?: number;
  exoticCooldownMult?: number;
}

export interface PlayerEntity extends FactionMember {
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
  /** Unified per-weapon cooldown timers (seconds remaining, sparse map). */
  weaponCooldowns: Partial<Record<WeaponId, number>>;
  weaponCharge: number;
  weaponCharging: boolean;
  beamHeat: number;
  beamTickAccum: number;
  meleeComboStep: 0 | 1 | 2;
  meleeComboResetTimer: number;
  bloodStrain: number;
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
  /** Strictly visual elastic deformation & recoil kick (never serialized in net snapshots). */
  squashX: number;
  squashY: number;
  recoilKick: number;
  walkDistance: number;
  stats: PlayerStats;
  synergies: PlayerSynergies;
  /** Data-driven relic inventory (RelicId -> stack count) and ordered acquisition list. */
  relics: Record<string, number>;
  relicOrder: RelicId[];
  relicKills: number;
  relicShots: number;
  relicFrenzyTimer: number;
  relicEchoPending: boolean;
  relicTempCritTimer: number;
  relicOrbAngle: number;
  relicOrbHitTimers: Record<number, number>;
  relicProcCooldowns: Record<string, number>;
  /** RPG runtime caches (idempotent deltas, active build snapshot, rolled weapon affixes). */
  rpgApplied?: { maxHp: number; maxMana: number; manaRegen: number };
  rpgBonuses?: RpgDerivedBonuses;
  buildSnapshot?: BuildCombatSnapshot;
  weaponItems?: Partial<Record<WeaponId, RolledWeaponItem>>;
  rpgPostDashCritTimer?: number;
  /** Playable Class & Skill Tree runtime state (Phase 4.5). */
  classId?: RpgClassId;
  classSkillCooldownTimer?: number;
  classShieldCharges?: number;
  aegisReflectTimer?: number;
  predatorBuffTimer?: number;
  bloodReapCdTimer?: number;
  classOrbitalTimer?: number;
  classOrbitalAngle?: number;
  classProcCounter?: number;
  classReactionCdTimer?: number;
  classSkillMods?: ClassSkillModifiers;
  /** Persistent 8-slot equipment runtime state (Phase 4.6A). */
  equipmentMods?: ComputedEquipmentModifiers;
  equipmentShieldCharges?: number;
  equipmentShieldRegenTimer?: number;
  equipmentStealthTimer?: number;
  equipmentHitCounter?: number;
  equipmentShotCounter?: number;
  runeDoctrineState?: RuneDoctrineRuntimeState;
  /** Anti-snowball & anti-static tactical runtime fields. */
  roomCombatHealsUsed: number;
  displacementHistory: PlayerDisplacementSample[];
  pressureLevel: number;
  lockOnProgress: number;
  shieldRegenBlockedTimer: number;
  sustainedFireSec?: number;
  critManaRefundIcdTimer?: number;
  antiStaticStrikeCd?: number;
  coverLingerSec?: number;
  lastShotOriginX?: number;
  lastShotOriginY?: number;
  sameSpotShotCount?: number; lastHeavyHitTime?: number;
  parryWindowTimer?: number; parryCooldown?: number;
  triggerHeat?: number; manaSpendPauseSec?: number; commitmentSlowTimer?: number; standaloneClockSec?: number;
  /** Deaths with each weapon: they are cut on it. */
  weaponKills?: Partial<Record<WeaponId, number>>;
  /** Seconds without walking, for the bipod, and which of the two taped magazines goes next. */
  stillSec?: number; tapedSpent?: boolean;
  /** Brief visual warning timer when sacrificial_chalice fires in dry mode at 1 HP. */
  chaliceDryCueTimer?: number;
}

export interface ProjectileEntity extends Poolable, HostileOrigin {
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
  initialDamage: number;
  damageAmount: 1 | 2;
  isHeavyTelegraph: boolean;
  shotManaCost?: number;
  manaRefund: number;
  splashRadius: number;
  selfDamage: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  bouncesLeft: number;
  isSplitChild: boolean;
  /** Marks split/derived projectiles so they cannot be re-split and map to ObjectPool recycle priority 0. */
  derived: boolean;
  /** Prevents double-granting zone_deployable Tier 2 network +1 pierce to the same projectile. */
  zoneNetworkPierced?: boolean;
  /** Generation depth for split/derived projectiles (0 = primary, 1 = derived). */
  relicGen: number;
  overcharged: boolean;
  explosiveOnHit: boolean;
  relicTint: string | null;
  chainLeft: number;
  hitIds: number[];
  color: string;
  parryReflected?: boolean;
  cinderShell?: { targetX: number; targetY: number; radius: number; embersSec: number; mortarId?: number };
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

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  life: number;
  bobPhase: number;
}
