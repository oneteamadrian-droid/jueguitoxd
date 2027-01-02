import type { BossArchetypeId, BossPhase } from '../data/bosses';
import type { EchoNameId } from '../data/echoNames';
import type { EliteAffixId } from '../data/encounters';
import type { RpgFactionId } from '../data/rpgCore';
import type { BossVariantId, ExtendedEliteAffixId } from '../data/rpgEncounters';
import type { SpatialEntry } from '../engine/SpatialHashGrid';
import type { FallenAllyId } from '../data/squadAllies';
import type { EnemyVerbRuntimeState, RuleEliteAffixId, TelegraphTier } from './enemyVerbTypes';
import type { EnemyFactionState } from './factionTypes';
import type { EchoNameState } from './narrative/echoNameTypes';
import type { BiomeId, EnemyArchetype } from './types';
import type { OddRuntimeState } from './oddTypes';
import type { EnemyWoundState } from './woundTypes';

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

export interface EnemyTrailPoint {
  x: number;
  y: number;
  r: number;
}

/** Clock of somebody of yours who came back. Guests only get the three first, which are what is drawn. */
export interface FallenEchoState {
  cooldown: number;
  shieldTimer: number;
  shieldAngle: number;
  /** Where Nadir stands. She does not leave it. */
  postX?: number;
  postY?: number;
  /** Shots of this volley, or names of this list, already out. */
  step?: number;
  clock?: number;
  /** Lists already said: in a squad, the third name goes around. */
  lists?: number;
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
  fallenEchoAllyId?: FallenAllyId;
  fallenEchoState?: FallenEchoState;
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
  /** What it has lost in this fight: absent while it is whole. */
  wounds?: EnemyWoundState;
  /** State an odd enemy shows (`oddArchetypesAI.ts`): crust of a Vertido, stillness of a Quieto, anger of a Comensal. */
  oddStage?: number;
  odd?: OddRuntimeState;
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

export type { EchoNameId };
