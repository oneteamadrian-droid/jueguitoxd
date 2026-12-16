/**
 * Legacy Enemy Roster Overhaul:
 * Clean deterministic normalization layer across all 12 legacy enemy archetypes without bloating legacy AI files:
 * 1. Aligns legacy HP to a lean stage-baseline curve (eliminates raw HP sponges like 288-HP bulwark / 256-HP aegis_warden).
 * 2. Guarantees 100% of legacy attacks emit valid T1 (>= 380ms), T2 (>= 650ms), or T3 (>= 1100ms) telegraphs.
 * 3. Attaches >= 1 real counterplay verb per legacy family (parry-reflectable heavy shots, interruptible T3 charges/buffs
 *    granting +12 MP, post-lunge Exposed window, and non-boss pit-execution vulnerability).
 * Pure headless TypeScript (SeededRng deterministic, zero DOM).
 */
import type { EnemyArchetype, EnemyEntity, TelegraphTier } from '../../core/types';
import type { World } from '../../core/World';
import { getStageEnemyHpMultiplier } from '../../data/balance';
import { TELEGRAPH_TIERS } from '../../data/telegraphRules';
import { scheduleFairT2ImpactDelay } from '../telegraphSystem';

export type LegacyEnemyArchetype =
  | 'feinter'
  | 'swarmer'
  | 'sniper'
  | 'bulwark'
  | 'zigzag'
  | 'blinker'
  | 'mortar'
  | 'censor'
  | 'lancer'
  | 'aegis_warden'
  | 'rift_weaver'
  | 'harrier';

export type LegacyCounterplayVerb =
  | 'parry_reflect_heavy'
  | 't3_interrupt_channel'
  | 'post_lunge_exposed'
  | 'pit_execution';

export interface LegacyArchetypeOverhaulSpec {
  readonly archetype: LegacyEnemyArchetype;
  readonly family: 'skirmisher' | 'ranged' | 'heavy_vanguard' | 'specialist';
  /** Lean Stage-1 base HP ceiling (strictly <= 185, matching new high-verb archetypes; zero sponges). */
  readonly leanBaseHp: number;
  readonly defaultTier: TelegraphTier;
  readonly minWindupMs: number;
  readonly counterplayVerbs: readonly LegacyCounterplayVerb[];
  readonly postLungeExposedSec: number;
}

export const LEGACY_LEAN_STAGE1_HP_CAP = 185 as const;

export const LEGACY_ENEMY_ARCHETYPES: readonly LegacyEnemyArchetype[] = [
  'feinter',
  'swarmer',
  'sniper',
  'bulwark',
  'zigzag',
  'blinker',
  'mortar',
  'censor',
  'lancer',
  'aegis_warden',
  'rift_weaver',
  'harrier',
] as const;

export const LEGACY_ROSTER_OVERHAUL_MAP: Readonly<Record<LegacyEnemyArchetype, LegacyArchetypeOverhaulSpec>> = {
  feinter: {
    archetype: 'feinter',
    family: 'skirmisher',
    leanBaseHp: 136,
    defaultTier: 'T1',
    minWindupMs: TELEGRAPH_TIERS.T1.windupMinMs,
    counterplayVerbs: ['post_lunge_exposed', 'pit_execution'],
    postLungeExposedSec: 1.5,
  },
  swarmer: {
    archetype: 'swarmer',
    family: 'skirmisher',
    leanBaseHp: 92,
    defaultTier: 'T1',
    minWindupMs: TELEGRAPH_TIERS.T1.windupMinMs,
    counterplayVerbs: ['post_lunge_exposed', 'pit_execution'],
    postLungeExposedSec: 1.2,
  },
  zigzag: {
    archetype: 'zigzag',
    family: 'skirmisher',
    leanBaseHp: 116,
    defaultTier: 'T1',
    minWindupMs: TELEGRAPH_TIERS.T1.windupMinMs,
    counterplayVerbs: ['post_lunge_exposed', 'pit_execution'],
    postLungeExposedSec: 1.4,
  },
  harrier: {
    archetype: 'harrier',
    family: 'skirmisher',
    leanBaseHp: 130,
    defaultTier: 'T1',
    minWindupMs: TELEGRAPH_TIERS.T1.windupMinMs,
    counterplayVerbs: ['post_lunge_exposed', 'pit_execution'],
    postLungeExposedSec: 1.5,
  },
  sniper: {
    archetype: 'sniper',
    family: 'ranged',
    leanBaseHp: 126,
    defaultTier: 'T2',
    minWindupMs: TELEGRAPH_TIERS.T2.windupMinMs,
    counterplayVerbs: ['parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 0,
  },
  mortar: {
    archetype: 'mortar',
    family: 'ranged',
    leanBaseHp: 164,
    defaultTier: 'T2',
    minWindupMs: TELEGRAPH_TIERS.T2.windupMinMs,
    counterplayVerbs: ['parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 0,
  },
  blinker: {
    archetype: 'blinker',
    family: 'ranged',
    leanBaseHp: 152,
    defaultTier: 'T3',
    minWindupMs: TELEGRAPH_TIERS.T3.windupMinMs,
    counterplayVerbs: ['t3_interrupt_channel', 'pit_execution'],
    postLungeExposedSec: 0,
  },
  bulwark: {
    archetype: 'bulwark',
    family: 'heavy_vanguard',
    leanBaseHp: 185,
    defaultTier: 'T2',
    minWindupMs: TELEGRAPH_TIERS.T2.windupMinMs,
    counterplayVerbs: ['parry_reflect_heavy', 'post_lunge_exposed', 'pit_execution'],
    postLungeExposedSec: 1.6,
  },
  aegis_warden: {
    archetype: 'aegis_warden',
    family: 'heavy_vanguard',
    leanBaseHp: 180,
    defaultTier: 'T3',
    minWindupMs: TELEGRAPH_TIERS.T3.windupMinMs,
    counterplayVerbs: ['t3_interrupt_channel', 'parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 0,
  },
  lancer: {
    archetype: 'lancer',
    family: 'specialist',
    leanBaseHp: 170,
    defaultTier: 'T2',
    minWindupMs: TELEGRAPH_TIERS.T2.windupMinMs,
    counterplayVerbs: ['post_lunge_exposed', 'parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 1.6,
  },
  censor: {
    archetype: 'censor',
    family: 'specialist',
    leanBaseHp: 162,
    defaultTier: 'T3',
    minWindupMs: TELEGRAPH_TIERS.T3.windupMinMs,
    counterplayVerbs: ['t3_interrupt_channel', 'parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 0,
  },
  rift_weaver: {
    archetype: 'rift_weaver',
    family: 'specialist',
    leanBaseHp: 156,
    defaultTier: 'T3',
    minWindupMs: TELEGRAPH_TIERS.T3.windupMinMs,
    counterplayVerbs: ['t3_interrupt_channel', 'parry_reflect_heavy', 'pit_execution'],
    postLungeExposedSec: 0,
  },
};

export function isLegacyEnemyArchetype(archetype: EnemyArchetype): archetype is LegacyEnemyArchetype {
  return archetype in LEGACY_ROSTER_OVERHAUL_MAP;
}

/** Computes the lean maximum HP allowed for a legacy enemy at the given stage & room. */
export function computeLeanLegacyHpCap(
  archetype: LegacyEnemyArchetype,
  stageNumber: number,
  roomInStage = 1,
  roomNumber = 1,
  eliteMult = 1,
): number {
  const spec = LEGACY_ROSTER_OVERHAUL_MAP[archetype];
  const stageMult = getStageEnemyHpMultiplier(Math.max(1, stageNumber), Math.max(1, roomInStage));
  const roomMult = 1 + (Math.max(1, roomNumber) - 1) * 0.025;
  return Math.max(40, Math.round(spec.leanBaseHp * stageMult * roomMult * eliteMult));
}

/**
 * Applied inside `createEnemy` to align every legacy archetype to the lean stage-baseline curve
 * and ensure its default telegraph wind-up complies with T1/T2/T3 readability floors.
 */
export function normalizeLegacyEnemyOnCreate(
  enemy: EnemyEntity,
  stageNumber: number,
  roomInStage = 1,
  roomNumber = 1,
  eliteMult = 1,
): void {
  if (enemy.isBoss || !isLegacyEnemyArchetype(enemy.archetype)) return;
  const spec = LEGACY_ROSTER_OVERHAUL_MAP[enemy.archetype];
  const leanCap = computeLeanLegacyHpCap(enemy.archetype, stageNumber, roomInStage, roomNumber, eliteMult);
  if (enemy.maxHp > leanCap) {
    enemy.maxHp = leanCap;
    enemy.hp = leanCap;
  }
  if (enemy.eliteAffix !== 'bastion' && enemy.maxShield > Math.round(leanCap * 0.55)) {
    enemy.maxShield = Math.round(leanCap * 0.55);
    enemy.shield = Math.min(enemy.shield, enemy.maxShield);
  }
  const minWindupSec = spec.minWindupMs / 1000;
  if (enemy.telegraphDuration < minWindupSec) {
    enemy.telegraphDuration = minWindupSec;
  }
}

/**
 * Per-tick normalization layer invoked after legacy enemy AI updates:
 * - Enforces valid T1 (>= 380ms), T2 (>= 650ms with fair stagger), or T3 (>= 1100ms interruptible channel) wind-ups.
 * - Grants post-lunge Exposed windows for melee/rush legacy families during recovery.
 */
export function enforceLegacyEnemyTickOverhaul(world: World, enemy: EnemyEntity): void {
  if (enemy.dying || enemy.isBoss || !isLegacyEnemyArchetype(enemy.archetype)) return;
  const spec = LEGACY_ROSTER_OVERHAUL_MAP[enemy.archetype];

  if (enemy.attackState === 'windup') {
    const resolvedTier: TelegraphTier =
      enemy.telegraphTier ??
      (spec.defaultTier === 'T3' && !enemy.isHeavyTelegraph
        ? 'T3'
        : enemy.isHeavyTelegraph || spec.defaultTier === 'T2'
          ? 'T2'
          : 'T1');
    const minSec = TELEGRAPH_TIERS[resolvedTier].windupMinSec;
    if (enemy.telegraphDuration < minSec) {
      const targetSec =
        resolvedTier === 'T2'
          ? scheduleFairT2ImpactDelay(world, minSec, enemy.id)
          : minSec;
      const delta = targetSec - enemy.telegraphDuration;
      enemy.telegraphDuration = targetSec;
      enemy.attackTimer = Math.max(enemy.attackTimer + delta, targetSec * 0.85);
    }
    enemy.telegraphTier = resolvedTier;
    if (resolvedTier === 'T2') {
      enemy.isHeavyTelegraph = true;
      enemy.damageAmount = 2;
    } else if (resolvedTier === 'T3') {
      const vs = (enemy.verbState ??= {});
      if ((vs.channelDuration ?? 0) <= 0) {
        vs.channelDuration = enemy.telegraphDuration;
        vs.channelTimer = Math.max(enemy.attackTimer, enemy.telegraphDuration);
      } else {
        vs.channelTimer = Math.max(0, enemy.attackTimer);
      }
    }
  } else if (enemy.attackState === 'recovery' && spec.postLungeExposedSec > 0) {
    const vs = (enemy.verbState ??= {});
    if ((vs.exposedTimer ?? 0) <= 0 && enemy.attackTimer >= 0.2) {
      vs.exposedTimer = spec.postLungeExposedSec;
    }
  }
}

/** Deterministic audit report across all 12 legacy archetypes for tests and balance checks. */
export function inspectLegacyRosterOverhaul(stageNumber = 1): Array<{
  archetype: LegacyEnemyArchetype;
  leanHpCap: number;
  tier: TelegraphTier;
  minWindupMs: number;
  verbs: readonly LegacyCounterplayVerb[];
}> {
  return LEGACY_ENEMY_ARCHETYPES.map((arch) => {
    const spec = LEGACY_ROSTER_OVERHAUL_MAP[arch];
    return {
      archetype: arch,
      leanHpCap: computeLeanLegacyHpCap(arch, stageNumber, 1),
      tier: spec.defaultTier,
      minWindupMs: spec.minWindupMs,
      verbs: spec.counterplayVerbs,
    };
  });
}
