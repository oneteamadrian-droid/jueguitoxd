/**
 * Rift Pressure P1–P4 combat rules runtime. Rules are cumulative, apply to every combat room
 * (campaign, region, daily), never in the City-Hub, and never touch enemy max HP.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { getActiveCampaignCombatModifiers } from '../core/rpg/campaignAndContracts';
import type { DeathEchoPhantom, EnemyEntity, RuleEliteAffixId } from '../core/types';
import type { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { FEEL } from '../data/feel';
import {
  computeBlacksmithSlag,
  MAX_RULE_AFFIXES_PER_ELITE,
  REINFORCEMENT_THRESHOLD_MAX,
  RIFT_PRESSURE_RULES,
} from '../data/riftPressureRules';
import { SeededRng } from '../engine/SeededRng';
import { cutCorpsesInBlast } from './corpseRising';
import { ensureCrucibleState } from './crucibleRuntime';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { primeVolatileHuskBlast } from './enemyAI/verbSkirmisherArchetypesAI';

/** Worlds currently resolving detonation damage: deaths inside that window never detonate. */
const resolvingDetonation = new WeakSet<World>();

/**
 * Pressure that governs combat right now (0 in the City-Hub). The host creates the Crucible state on
 * first read, because every new run clears it; guests only trust the pressure synced by the host.
 */
export function getActiveRiftPressure(world: World): number {
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return 0;
  if (world.netRole === 'client') return world.runtime.crucible?.riftPressure ?? 0;
  return ensureCrucibleState(world).riftPressure;
}

/** P1: one more enemy may attack at the same time. */
export function getRiftPressureTokenBonus(world: World): number {
  return getActiveRiftPressure(world) >= 1 ? RIFT_PRESSURE_RULES.attackTokenBonus : 0;
}

/** P4: reinforcements arrive while more of the pack is still alive. */
export function applyRiftReinforcementThreshold(world: World, livingFraction: number): number {
  if (getActiveRiftPressure(world) < 4) return livingFraction;
  return Math.min(REINFORCEMENT_THRESHOLD_MAX, +(livingFraction + RIFT_PRESSURE_RULES.reinforcementThresholdBonus).toFixed(3));
}

/** Slag granted by a blacksmith drop after oath / mastery / route points and the P4 bonus. */
export function resolveBlacksmithSlagDrop(world: World, baseSlag: number): number {
  const points = getActiveCampaignCombatModifiers(world)?.extraMaterialDrop ?? 0;
  return computeBlacksmithSlag(baseSlag, points, getActiveRiftPressure(world));
}

/**
 * Stacks the extra unique rule affixes granted by the Act, endgame modifiers and P2 onto a freshly
 * spawned elite (max 3 in total). Uses its own seeded stream, so pack composition and spawn
 * positions stay identical at every pressure.
 */
export function stackExtraEliteAffixes(world: World, enemy: EnemyEntity): void {
  if (!enemy.isElite || enemy.isBoss || world.netRole === 'client') return;
  const fromAct = getActiveCampaignCombatModifiers(world)?.extraActiveAffixCount ?? 0;
  const fromPressure = getActiveRiftPressure(world) >= 2 ? RIFT_PRESSURE_RULES.extraEliteAffixes : 0;
  const owned = enemy.ruleAffixes ?? [];
  const extra = Math.min(fromAct + fromPressure, MAX_RULE_AFFIXES_PER_ELITE - owned.length);
  if (extra <= 0) return;

  const rng = new SeededRng(`${world.seed}:affix_stack:${world.room.roomNumber}:${enemy.id}`);
  const pool: RuleEliteAffixId[] = RULE_ELITE_AFFIX_CATALOG.map((a) => a.id).filter((id) => !owned.includes(id));
  for (let i = 0; i < extra && pool.length > 0; i++) {
    assignRuleEliteAffix(enemy, pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  }
}

/** P3 death hook: elites always, regular enemies 25% of the time, leave a telegraphed detonation. */
export function onRiftPressureEnemyKilled(world: World, enemy: EnemyEntity): void {
  if (enemy.isBoss || world.netRole === 'client' || getActiveRiftPressure(world) < 3) return;
  if (resolvingDetonation.has(world) || enemy.verbState?.killedByDetonation) return;
  const cfg = RIFT_PRESSURE_RULES.detonation;
  if (!enemy.isElite) {
    const rng = new SeededRng(`${world.seed}:rift_detonation:${world.room.roomNumber}:${enemy.id}`);
    if (!rng.chance(cfg.regularDeathChance)) return;
  }

  world.runtime.deathEchoes.push({
    id: world.allocId(),
    kind: 'rift_detonation',
    sourceArchetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    radius: enemy.radius,
    angle: enemy.angle,
    targetX: enemy.x,
    targetY: enemy.y,
    attackKind: 'radial',
    attackRadius: cfg.radiusPx,
    timer: cfg.telegraphSec,
    maxTimer: cfg.telegraphSec,
    lockInFired: false,
    parried: false,
  });
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '✸ DETONACIÓN', '#e879f9', 'warning', 1.0);
}

/** Removes 25% max HP from every non-boss enemy in the blast; those kills never detonate again. */
export function applyRiftDetonationToEnemies(world: World, blast: DeathEchoPhantom): void {
  const nested = resolvingDetonation.has(world);
  resolvingDetonation.add(world);
  try {
    // Deaths can append enemies (splitter children): only the pack present at impact is hit.
    for (const e of [...world.enemies]) {
      if (e.isBoss || e.dying || e.hp <= 0) continue;
      const dx = e.x - blast.x;
      const dy = e.y - blast.y;
      if (Math.hypot(dx, dy) > blast.attackRadius + e.radius) continue;
      const loss = Math.max(1, Math.round(e.maxHp * RIFT_PRESSURE_RULES.detonation.enemyMaxHpFraction));
      e.hp = Math.max(0, e.hp - loss);
      e.hitFlashTimer = FEEL.hitFlash.enemySec;
      world.spawnFloatingText(e.x, e.y - e.radius - 8, `${loss}`, '#e879f9', 'damage', 0.96, loss);
      if (e.hp > 0) continue;
      (e.verbState ??= {}).killedByDetonation = true;
      // Matches damageEnemy: on a lethal hit a husk primes its own readable blast instead of vanishing.
      if (e.archetype === 'volatile_husk' && primeVolatileHuskBlast(world, e)) {
        e.hp = 1;
        continue;
      }
      finalizeEnemyDeath(world, e, loss, dx || 1, dy);
    }
    cutCorpsesInBlast(world, blast.x, blast.y, blast.attackRadius);
  } finally {
    if (!nested) resolvingDetonation.delete(world);
  }
}
