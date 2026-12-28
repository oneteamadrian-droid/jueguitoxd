import type { BossArchetypeId, BossPhase } from '../data/bosses';
import type { EliteAffixId } from '../data/encounters';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../data/relics';
import type { CatalystId, RunFantasyId } from '../data/runFantasies';
import type { RewardSynergyCallout } from '../systems/synergyEvaluator';
import type { RpgClassId } from '../data/classes';
import type { EchoNameId } from '../data/echoNames';
import type { RpgAttributeId, RpgFactionId } from '../data/rpgCore';
import type { BossVariantId, ExtendedEliteAffixId } from '../data/rpgEncounters';
import type { RolledWeaponItem } from '../data/rpgItemization';
import type { Poolable } from '../engine/ObjectPool';
import type { SpatialEntry } from '../engine/SpatialHashGrid';
import type { EnemyFactionState, FactionMember } from './factionTypes';
import type { EchoNameState } from './narrative/echoNameTypes';
import type { BuildCombatSnapshot } from './rpg/rpgBuilds';
import type { RpgDerivedBonuses } from './rpg/rpgCharacter';
import type { ClassSkillModifiers } from './rpg/rpgClasses';
import type { ComputedEquipmentModifiers } from './rpg/rpgEquipment';
import type { RuneDoctrineRuntimeState } from '../systems/rpg/runeAndDoctrineHooks';
import type { UpgradeEffectDescriptor } from '../systems/upgradeDescriptors';
import type { EnemyVerbRuntimeState, RuleEliteAffixId, TelegraphTier } from './enemyVerbTypes';
import type { HostileOrigin, SquadAllyEvents, SquadAllyId } from '../systems/squadAllyTypes';
import type { BiomeId, CharacterAppearance, CombatPresentationFx, EnemyArchetype, GamePhase, HazardKind, PickupKind, ProjectileKind, WeaponId } from './types';

export type ActiveEliteAffixId = 'suppressor' | 'tether' | 'hunter' | 'overcharge_aura';

export interface ActiveAffixRuntimeState {
  timer: number;
  activeWindow: number;
  windupTimer?: number;
  facingAngle: number;
  cooldown: number;
  linkedIds: number[];
  blinkTargetX?: number;
  blinkTargetY?: number;
  lastReflectTime?: number;
}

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
  /** Brief visual warning timer when sacrificial_chalice fires in dry mode at 1 HP. */
  chaliceDryCueTimer?: number;
}

export interface EnemyTrailPoint {
  x: number;
  y: number;
  r: number;
}

export interface EnemyEntity extends SpatialEntry, EnemyFactionState {
  id: number;
  archetype: EnemyArchetype;
  isElite: boolean;
  eliteAffix?: EliteAffixId;
  rpgAffix?: ExtendedEliteAffixId;
  biomeTag?: BiomeId;
  bossVariantId?: BossVariantId;
  rpgHealedTotal?: number;
  rpgSummonTimer?: number;
  eliteTriggered?: boolean;
  eliteRegenTimer: number;
  isBoss: boolean;
  bossArchetype?: BossArchetypeId;
  bossName?: string;
  bossPhase: BossPhase;
  phaseTransitionTimer: number;
  bossPatternIndex: number;
  bossSubStep: number;
  bossTelegraphKind?: string;
  bossSummonedAdds: boolean;
  /** Rolling 1-second accumulated boss damage for soft extreme-DPS dampening. */
  bossRecentDamage: number;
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
  /** Class & reaction status timers (stun, armor fracture, burn, bleed, mark). */
  stunTimer?: number;
  fractureTimer?: number;
  burnTimer?: number;
  burnTickAccum?: number;
  bleedTimer?: number;
  bleedTickAccum?: number;
  markTimer?: number;
  classHeavyHits?: number;
  shatterCdTimer?: number;
  /** Embedded stinger needles awaiting supercombine detonation. */
  stingerStacks: number;
  stingerTimer: number;
  maneuverTimer: number;
  evadeCooldown: number;
  feintFlash: number;
  zigzagSign: number;
  blinkTargetX: number;
  blinkTargetY: number;
  reflexWindowTimer: number;
  feintTimestampMs: number;
  feinterEnrageTimer?: number;
  feinterEnraged?: boolean;
  /** Hostile combat & active elite affix runtime fields. */
  damageAmount: 1 | 2;
  isHeavyTelegraph: boolean;
  telegraphTier?: TelegraphTier;
  /** Rule-altering elite affixes (unique, max 3); every combat, render and net hook reads this list. */
  ruleAffixes?: RuleEliteAffixId[];
  rivalFactionId?: RpgFactionId;
  fallenEchoAllyId?: SquadAllyId;
  fallenEchoState?: { cooldown: number; shieldTimer: number; shieldAngle: number };
  /** Set on a named Resonante from its spawn and on a Fallen Echo once it wavers. */
  echoName?: EchoNameState;
  verbState?: EnemyVerbRuntimeState;
  activeAffix?: ActiveEliteAffixId;
  activeAffixState?: ActiveAffixRuntimeState;
  stageBurstStep?: number;
  tetherBuffTimer?: number;
  tetherSourceId?: number;
  riftNodeX?: number;
  riftNodeY?: number;
  contactDamageGraceTimer?: number;
  attackState: 'idle' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  attackCooldown: number;
  telegraphAngle: number;
  telegraphDuration: number;
  hasAttackToken: boolean;
  dying: boolean;
  deathTimer: number;
  maxDeathTimer: number;
  /** Strictly visual elastic deformation & lateral impact kick (never serialized in net snapshots). */
  squashX: number;
  squashY: number;
  recoilKick: number;
  lastHitDirX?: number;
  lastHitDirY?: number;
  trail: EnemyTrailPoint[];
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

export type { FloatingTextCategory, FloatingTextEntity, FloatingTextFx } from './floatingTextTypes';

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

export interface UpgradeOption {
  id: string;
  title: string;
  tag:
    | 'Sinergia' | 'Elemental' | 'Espada' | 'Balística' | 'Sangre' | 'Pacto Oscuro'
    | 'Forja' | 'Curación' | 'Reliquia' | 'Ancla' | 'Evento' | 'Ruta';
  summary: string;
  reactionHint?: string;
  buffText?: string;
  nerfText?: string;
  isCursed?: boolean;
  isAnchor?: boolean;
  curseCost?: number;
  goldCost?: number;
  minHp?: number;
  targetWeapon?: WeaponId;
  serviceKey?: 'heal_hp' | 'purify_curse' | 'max_hp' | 'mana_tonic' | 'sealed_relic' | 'evolve_weapon';
  relicId?: RelicId;
  rarity?: RelicRarity;
  relicTags?: readonly RelicTag[];
  currentStacks?: number;
  activatesSynergies?: string[];
  synergyCallout?: RewardSynergyCallout;
  attributeCheck?: { attr: RpgAttributeId; min: number; current: number; passed: boolean };
  factionDeltas?: Readonly<Partial<Record<RpgFactionId, number>>>;
  disabledReason?: string;
  glyph?: string;
  accentColor?: string;
  effect: UpgradeEffectDescriptor;
}

export interface GameEvents extends Record<string, unknown>, SquadAllyEvents {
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
  enemyTelegraph: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; isHeavy?: boolean; tier?: TelegraphTier; lockIn?: boolean };
  enemyChannelInterrupted: { enemyId: number; x: number; y: number; stunnedAllies: number; manaRefund: number };
  shieldClanged: { enemyId: number; x: number; y: number };
  enemyAttack: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; variant?: string };
  bossPhaseChanged: { x: number; y: number; phase: number; taunt?: string };
  enemyHit: { enemyId: number; damage: number; x: number; y: number; isReflexCrit: boolean; reactionMs?: number };
  enemyKilled: {
    enemyId: number;
    archetype: EnemyArchetype;
    x: number;
    y: number;
    scoreAwarded: number;
    isBoss: boolean;
    isElite: boolean;
    fallenEchoAllyId?: SquadAllyId;
    echoNameId?: EchoNameId;
  };
  echoNameRested: { nameId: EchoNameId; x: number; y: number };
  combatPresentation: CombatPresentationFx;
  fallenEchoSpawned: { enemyId: number; allyId: SquadAllyId; name: string; x: number; y: number };
  act1RoomCue: { cue: 'act1_battery_seen' | 'act1_batteries_chosen' | 'act1_brun_call' | 'act1_brun_call_lure' | 'act1_truce_rise' | 'act1_truce_together' | 'act1_reyes_lesson' | 'act1_reyes_warning' | 'act1_reyes_intro' | 'act1_reyes_down' | 'act1_reyes_knocks' | 'act1_lamps_out' | 'act1_stalk_entry' | 'act1_duel_entry' | 'act1_duel_pair_entry' | 'act1_story_teo_note' | 'act1_story_barred_radio' | 'act1_story_radio_off' | 'act1_story_shared_water' };
  riftRoomEntered: { roomNumber: number };
  playerDashed: { x: number; y: number; dirX: number; dirY: number };
  playerDamaged: { amount: number; remainingHp: number; slot?: number };
  playerDowned: { slot: number; x: number; y: number };
  playerRevived: { slot: number; x: number; y: number };
  pickupCollected: { kind: PickupKind; value: number; x: number; y: number };
  roomCleared: { roomNumber: number; floorNumber: number; isBossRoom: boolean };
  relicAcquired: { relicId: RelicId; name: string; rarity: RelicRarity; stacks: number; slot: number };
  synergyActivated: { synergyId: TagSynergyId; name: string; slot: number };
  fantasyTierUnlocked: { slot: number; fantasyId: RunFantasyId; tier: 2 | 3 | 5; name: string; color: string; x: number; y: number };
  catalystTriggered: { slot: number; catalystId: CatalystId; name: string; color: string; x: number; y: number };
  peakMomentTriggered: { slot: number; fantasyId: RunFantasyId; name: string; color: string; x: number; y: number; durationSec: number };
  chaliceDryFire: { slot: number; x: number; y: number };
  ammoDryFire: { slot: number; x: number; y: number };
  tacticalPropTriggered: { propId: number; kind: string; action: string; x: number; y: number; biomeId: BiomeId };
  phaseChanged: { from: GamePhase; to: GamePhase };
}
