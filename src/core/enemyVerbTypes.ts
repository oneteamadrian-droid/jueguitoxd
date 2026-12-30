/**
 * Core headless types for the Enemy Craft & Encounter Clarity vertical slice:
 * - 3-tier Unified Telegraph System (T1 / T2 / T3)
 * - 6 High-Verb Enemy Archetypes
 * - 6 Rule-Altering Elite Affixes
 * - Runtime transient entities (Null Sentinel rings, Death Echo phantoms)
 * - Compact co-op synchronization payloads
 * Pure TypeScript (zero DOM, zero runtime side effects).
 */
import type { EnemyArchetype } from './types';

export type TelegraphTier = 'T1' | 'T2' | 'T3';

export type TelegraphShape = 'line' | 'cone' | 'circle' | 'ring' | 'arc' | 'trail';

export type NewEnemyArchetypeId =
  | 'aegis_lancer'
  | 'rift_siphon'
  | 'cinder_mortar'
  | 'phase_stalker'
  | 'null_sentinel'
  | 'volatile_husk'
  | 'arc_weaver'
  | 'chrono_bulwark'
  | 'resonante_repetidor'
  | 'resonante_portavoz'
  | 'camillero'
  | 'vertido'
  | 'zurdo'
  | 'quieto'
  | 'comensal';

export type RuleEliteAffixId =
  | 'prismatic_link'
  | 'gravity_anchor'
  | 'rotating_aegis'
  | 'thermal_seal'
  | 'death_echo'
  | 'coordinated_vanguard';

export interface PrismaticReflectionPreview {
  x1: number;
  y1: number;
  bx: number;
  by: number;
  x2: number;
  y2: number;
}

export interface RecordedT2Attack {
  kind: 'charge' | 'slash' | 'mortar' | 'radial';
  angle: number;
  targetX: number;
  targetY: number;
  radius: number;
}

/** Host-only bookkeeping of the Resonantes (never serialized: guests only need the replicated timers). */
export interface ResonanteRuntimeState {
  /** HP + shield seen on the previous AI tick; a drop means the enemy took damage. */
  vitality: number;
  channeling: boolean;
  /** Damage accumulated since the current channel started. */
  channelDamage: number;
  /** Seconds until the Portavoz may lure again. */
  lureCooldown: number;
  phraseTimer: number;
  phraseCount: number;
}

export interface EnemyVerbRuntimeState {
  /** Aegis Lancer directional frontal shield facing (rad) & broken downtime (s). */
  shieldFacingAngle?: number;
  shieldBrokenTimer?: number;
  /** Rift Siphon T3 interruptible channel countdown & duration (s) + up to 2 tethered ally IDs. */
  channelTimer?: number;
  channelDuration?: number;
  tetherTargetIds?: number[];
  /** Buff timers applied to allies by Rift Siphon (haste + DR) or Coordinated Vanguard (+25% cadence). */
  siphonBuffTimer?: number;
  siphonSourceId?: number;
  commandAuraBuffTimer?: number;
  /** Portavoz: `phasedTimer > 0` marks its lure state (see `resonantesAI.ts`). Phase Stalker 0.55s phase-out, readable floor trail, T1->T2 combo step, and 2.0s exposed (+50% dmg) timer. */
  phasedTimer?: number;
  phaseTrail?: Array<{ x: number; y: number }>;
  comboStep?: 0 | 1 | 2;
  exposedTimer?: number;
  /** Volatile Husk 0.75s primed T2 blast countdown with friendly fire. */
  primedBlastTimer?: number;
  primedBlastMax?: number;
  /** Gravity Anchor periodic 5.0s -> 1.2s pull & culminating T2 radial slash. */
  gravityPullCooldown?: number;
  gravityPullTimer?: number;
  gravitySlashTimer?: number;
  /** Rotating Aegis constant angular velocity orbiting plate angle (rad). */
  aegisOrbitAngle?: number;
  /** Thermal Seal movement fire-trail accumulator & close-range hit T1 radial vent state. */
  thermalTrailAccum?: number;
  thermalVentCd?: number;
  thermalVentWindup?: number;
  /** Prismatic Link pre-telegraphed T1 bounce reflection ray. */
  reflectionPreview?: PrismaticReflectionPreview;
  /** Death Echo memory of the elite's most recent T2 attack. */
  lastT2Attack?: RecordedT2Attack;
  /** Killed by a P3 Rift detonation: its (possibly delayed) death never detonates again. */
  killedByDetonation?: boolean;
  /** Guards single-fire T2 metallic lock-in audio cue 150ms before impact. */
  lockInFired?: boolean;
  resonante?: ResonanteRuntimeState;
}

/** Expanding energy ring emitted by Null Sentinel: 0 HP damage, dash-throughable, drains MP & adds +25% heat. */
export interface ExpandingNullRing {
  id: number;
  enemyId: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  thickness: number;
  hitSlots: number[];
}

/**
 * Translucent phantom spawned on death by Death Echo elites; repeats last T2 attack once after 0.9s (parryable).
 * P3 Rift Pressure corpses reuse the same telegraph and parry with `kind: 'rift_detonation'` (host-only damage rule).
 */
export interface DeathEchoPhantom {
  id: number;
  kind?: 'rift_detonation';
  sourceArchetype: EnemyArchetype;
  x: number;
  y: number;
  radius: number;
  angle: number;
  targetX: number;
  targetY: number;
  attackKind: 'charge' | 'slash' | 'mortar' | 'radial';
  attackRadius: number;
  timer: number;
  maxTimer: number;
  lockInFired?: boolean;
  parried?: boolean;
}

/** Compact co-op synchronization view of per-enemy unified telegraph, shield, channel, tether & rule-affix state. */
export interface NetEnemyVerbVisual {
  telegraphTier?: TelegraphTier;
  ruleAffixes?: RuleEliteAffixId[];
  shieldFacingAngle?: number;
  shieldBrokenTimer?: number;
  channelTimer?: number;
  channelDuration?: number;
  tetherTargetIds?: number[];
  phasedTimer?: number;
  exposedTimer?: number;
  primedBlastTimer?: number;
  aegisOrbitAngle?: number;
  gravityPullTimer?: number;
  gravitySlashTimer?: number;
  thermalVentWindup?: number;
  reflectionPreview?: PrismaticReflectionPreview;
}
