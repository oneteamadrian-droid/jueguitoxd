/**
 * Explicit 4-Layer Combat Damage Pipeline (`resolveCombatDamage`):
 * - Layer 1 (Base): Sanitized weapon/projectile/proc raw damage.
 * - Layer 2 (Additive): Cached core relics + expanded relics + RPG/build additive bonuses
 *   (eliminates incoherent double soft-capping between equipment, build snapshot, and final cap).
 * - Layer 3 (Multiplicative): Itemization multipliers + `computeClassSkillDamageMultiplier`
 *   (evaluated strictly BEFORE the 4.2x player damage soft cap).
 * - Layer 4 (Crit + Caps): Single canonical `applyPlayerDamageSoftCap` (<= 4.2x),
 *   bounded reflex/relic crit multiplier (`capCritMultiplier` <= 3.25x),
 *   `clampIncomingBossDamage` (~14% single-hit + rolling DPS), and extended affix mitigation.
 * Pure headless TypeScript (SeededRng deterministic, zero DOM).
 */
import { applyPlayerDamageSoftCap } from '../../data/balance';
import { getRelicCritChance, getRelicCritMultiplier, getRelicDamageMultiplier } from '../../systems/RelicSystem';
import { getEnemyVerbDamageMultiplier } from '../../systems/enemyAI/verbCounterplayHooks';
import { getArenaBossDamageMultiplier } from '../../systems/enemyAI/arenaBossAI';
import { computeClassSkillDamageMultiplier } from '../../systems/skills/skillCombatHooks';
import { getSquadSacrificeDamageBonusPct } from '../../systems/squadAllySystem';
import { applyExtendedAffixDamageMitigation } from '../rpg/rpgEncounterDirector';
import { computeItemizationCombatBonuses } from '../rpg/rpgItemization';
import type { EnemyEntity, PlayerEntity } from '../types';
import { clampIncomingBossDamage } from '../world/balanceScaling';
import type { World } from '../World';
import { getCachedExpandedRelicStats } from './playerStatCache';

export interface ResolveCombatDamageInput {
  world: World;
  player: PlayerEntity;
  enemy: EnemyEntity;
  rawDamage: number;
  allowReflexCrit: boolean;
  /** Whether to apply boss single-hit / rolling DPS clamp inside Layer 4 (default true). */
  applyBossClamp?: boolean;
  /** Whether to mutate reflex reaction telemetry / `world.reflexCrits` on crit (default true). */
  recordReflexStats?: boolean;
}

export interface CombatDamageLayerBreakdown {
  baseDamage: number;
  additiveMult: number;
  multiplicativeMult: number;
  classSkillMult: number;
  cappedPreCritMult: number;
  critMult: number;
  afterBossClamp: number;
  finalDamage: number;
}

export interface CombatDamageResolution {
  finalDamage: number;
  isReflexCrit: boolean;
  reactionMs?: number;
  layers: CombatDamageLayerBreakdown;
}

/**
 * Computes Layer 2 (additive) and non-enemy Layer 3 (itemization multiplicative) contributions
 * from the player's cached stats without applying any premature soft cap.
 */
export function computePlayerDamageComponents(player: PlayerEntity, extraAdditivePct = 0): {
  additiveMult: number;
  itemizationMult: number;
} {
  const coreRelicBonus = getRelicDamageMultiplier(player) - 1;
  const expandedDamagePct = getCachedExpandedRelicStats(player).damagePct;
  const snap = player.buildSnapshot;
  const buildAdditivePct = snap
    ? (snap.additiveDamagePct ?? Math.max(-0.5, snap.damageMult - 1))
    : (player.rpgBonuses?.baseDamagePct ?? 0);
  const additiveMult = Math.max(0.4, +(1 + coreRelicBonus + expandedDamagePct + buildAdditivePct + extraAdditivePct).toFixed(4));
  const itemizationMult = snap ? snap.itemBonuses.damageMult : computeItemizationCombatBonuses(player).damageMult;
  return { additiveMult, itemizationMult };
}

/**
 * Resolves outgoing player damage against an enemy through the canonical 4-layer pipeline:
 * Layer 1 (Base) -> Layer 2 (Additive) -> Layer 3 (Multiplicative incl. Class Skills)
 * -> Layer 4 (4.2x Soft Cap + Crit + Boss Clamp + Affix Mitigation).
 */
export function resolveCombatDamage(input: ResolveCombatDamageInput): CombatDamageResolution {
  const {
    world,
    player,
    enemy,
    rawDamage,
    allowReflexCrit,
    applyBossClamp = true,
    recordReflexStats = true,
  } = input;

  if (!Number.isFinite(rawDamage) || rawDamage <= 0) {
    return {
      finalDamage: 0,
      isReflexCrit: false,
      layers: {
        baseDamage: 0,
        additiveMult: 1,
        multiplicativeMult: 1,
        classSkillMult: 1,
        cappedPreCritMult: 1,
        critMult: 1,
        afterBossClamp: 0,
        finalDamage: 0,
      },
    };
  }

  // Layer 1: Base damage
  const baseDamage = rawDamage;

  // Deterministic reflex/relic crit trigger check (multiplier is applied in Layer 4)
  let isReflexCrit = false;
  let reactionMs: number | undefined;
  if (allowReflexCrit) {
    const windowCrit = enemy.reflexWindowTimer > 0 || player.hyperReflexTimer > 0;
    const relicCritChance = windowCrit ? 0 : getRelicCritChance(player);
    const rollCrit = !windowCrit && relicCritChance > 0 && world.rngs.combat.chance(relicCritChance);
    if (windowCrit || rollCrit) {
      isReflexCrit = true;
      if (recordReflexStats && enemy.reflexWindowTimer > 0) {
        enemy.reflexWindowTimer = 0;
        const elapsed = Math.round(world.roomElapsedTime * 1000 - enemy.feintTimestampMs);
        if (elapsed >= 70 && elapsed <= 1200) {
          reactionMs = elapsed;
          world.reactionSamples.push(elapsed);
          if (world.reactionSamples.length > 32) world.reactionSamples.shift();
        }
      }
      if (recordReflexStats) {
        world.reflexCrits += 1;
      }
    }
  }

  // Layer 2: Additive damage bonuses (O(1) cached relics + RPG/equipment/build + Act 1 sacrifice buff)
  const { additiveMult, itemizationMult } = computePlayerDamageComponents(
    player,
    getSquadSacrificeDamageBonusPct(world),
  );

  // Layer 3: Multiplicative modifiers (itemization * class skill statuses/keystones BEFORE 4.2x cap)
  const classSkillMult = computeClassSkillDamageMultiplier(world, player, enemy, isReflexCrit);
  const multiplicativeMult = Math.max(0.4, +(itemizationMult * classSkillMult).toFixed(4));
  const rawCombinedMult = Math.max(0.4, additiveMult * multiplicativeMult);

  // Layer 4: Single canonical soft cap (<= 4.2x) + Crit + Boss Clamp + Affix Mitigation
  const cappedPreCritMult = applyPlayerDamageSoftCap(rawCombinedMult);
  const preCritDamage = Math.max(1, Math.round(baseDamage * cappedPreCritMult));
  const critMult = isReflexCrit ? getRelicCritMultiplier(player, enemy) : 1;
  const postCritDamage = isReflexCrit ? Math.max(1, Math.round(preCritDamage * critMult)) : preCritDamage;
  const afterBossClamp = applyBossClamp && enemy.isBoss ? clampIncomingBossDamage(enemy, postCritDamage) : postCritDamage;
  let finalDamage = applyExtendedAffixDamageMitigation(enemy, afterBossClamp, isReflexCrit);
  const verbMult = getEnemyVerbDamageMultiplier(enemy) * getArenaBossDamageMultiplier(world, enemy);
  if (verbMult !== 1) {
    finalDamage = Math.max(1, Math.round(finalDamage * verbMult));
  }
  if (!Number.isFinite(finalDamage) || finalDamage <= 0) {
    finalDamage = 1;
  }

  return {
    finalDamage,
    isReflexCrit,
    reactionMs,
    layers: {
      baseDamage,
      additiveMult,
      multiplicativeMult,
      classSkillMult,
      cappedPreCritMult,
      critMult,
      afterBossClamp,
      finalDamage,
    },
  };
}
