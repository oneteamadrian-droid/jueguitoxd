import {
  getCachedExpandedRelicStats,
  invalidatePlayerStatCache,
  type ExpandedRelicAggregates,
} from '../core/combat/playerStatCache';
import { runGuardedProc } from '../core/combat/procExecutionContext';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import {
  getActiveAnchorRules,
  isRelicId,
  RELIC_CATALOG,
  RELIC_MAP,
  type AnchorRuleId,
  type RelicDefinition,
} from '../data/relics';
import { SeededRng } from '../engine/SeededRng';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';

export type { ExpandedRelicAggregates };

/**
 * Returns O(1) dirty-flag cached aggregates across all Relics 2.0 expanded relics
 * plus Tier 2 (4-tag) and Tier 3 (6-tag) emergent tag synergies, with explicit caps.
 */
export function getExpandedRelicStats(player: PlayerEntity): ExpandedRelicAggregates {
  return getCachedExpandedRelicStats(player);
}

export function hasAnchorRule(player: PlayerEntity, rule: AnchorRuleId): boolean {
  return getActiveAnchorRules(player.relics).has(rule);
}

export function getExpandedGoldKillBonus(player: PlayerEntity): number {
  return getExpandedRelicStats(player).onKillGoldBonus;
}

/**
 * Applies immediate one-time stat mutations when an expanded relic (HP, Mana, Regen, Anchor) is granted.
 */
export function applyExpandedRelicOnAcquire(player: PlayerEntity, def: RelicDefinition): void {
  const eff = def.effect;
  if (!eff) return;
  if (eff.maxHpDelta) {
    player.stats.maxHp = Math.max(2, player.stats.maxHp + eff.maxHpDelta);
    player.maxHp = player.stats.maxHp;
    if (eff.maxHpDelta > 0) {
      player.hp = Math.min(player.maxHp, player.hp + eff.maxHpDelta);
    } else {
      player.hp = Math.min(player.hp, player.maxHp);
    }
    player.trailHp = Math.min(player.maxHp, Math.max(player.trailHp, player.hp));
  }
  if (eff.maxManaDelta) {
    player.stats.maxMana = Math.max(40, player.stats.maxMana + eff.maxManaDelta);
    player.maxMana = player.stats.maxMana;
    player.mana = Math.min(player.maxMana, player.mana + Math.max(0, eff.maxManaDelta));
  }
  if (eff.manaRegenDelta) {
    player.stats.manaRegen = Math.max(1.0, +(player.stats.manaRegen + eff.manaRegenDelta).toFixed(2));
  }
  if (eff.meleeRangeDelta) {
    player.stats.meleeRange = Math.min(155, player.stats.meleeRange + eff.meleeRangeDelta);
  }
  if (eff.enemySpeedDelta) {
    player.stats.enemySpeedModifier = +(player.stats.enemySpeedModifier + eff.enemySpeedDelta).toFixed(2);
  }
  if (eff.anchorRule === 'glass_overdrive') {
    player.stats.maxHp = 2;
    player.maxHp = 2;
    player.hp = Math.min(2, player.hp);
    player.trailHp = Math.min(2, player.trailHp);
  }
}

/** Counts total stacks of Common relics currently held by the player (for 3-to-1 Sanctuary Transmutation). */
export function countCommonRelicStacks(player: PlayerEntity): number {
  let total = 0;
  for (const [id, rawStacks] of Object.entries(player.relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    if (RELIC_MAP[id].rarity === 'common') {
      total += Math.floor(rawStacks);
    }
  }
  return total;
}

/**
 * Sanctuary Relic Transmutation: combines 3 Common relic stacks into 1 guaranteed Rare relic.
 * Purely deterministic via SeededRng.
 */
export function transmuteThreeCommonsIntoRare(
  world: World,
  player: PlayerEntity,
  grantFn: (world: World, player: PlayerEntity, id: string) => void,
): RelicDefinition | null {
  if (countCommonRelicStacks(player) < 3) return null;

  // Consume 3 common relic stacks in acquisition order
  let remaining = 3;
  const orderSnapshot = [...player.relicOrder];
  for (const id of orderSnapshot) {
    if (remaining <= 0) break;
    if (!isRelicId(id)) continue;
    if (RELIC_MAP[id].rarity !== 'common') continue;
    const held = Math.floor(player.relics[id] ?? 0);
    if (held <= 0) continue;
    const take = Math.min(held, remaining);
    const left = held - take;
    remaining -= take;
    if (left <= 0) {
      delete player.relics[id];
      const idx = player.relicOrder.indexOf(id);
      if (idx >= 0) player.relicOrder.splice(idx, 1);
    } else {
      player.relics[id] = left;
    }
  }
  invalidatePlayerStatCache(player, 'all');

  const rarePool = RELIC_CATALOG.filter(
    (def) => def.rarity === 'rare' && (player.relics[def.id] ?? 0) < def.maxStacks,
  );
  const fallbackPool = RELIC_CATALOG.filter((def) => def.rarity === 'rare');
  const pool = rarePool.length > 0 ? rarePool : fallbackPool;
  const rng = new SeededRng(`${world.seed}:transmute:${world.room.floorNumber}:${player.relicOrder.length}:${world.score}`);
  const reward = rng.pick(pool);
  grantFn(world, player, reward.id);
  world.appliedUpgrades.push(`Transmutación: ${reward.name}`);
  world.spawnShockwave(player.x, player.y, 130, '#38bdf8', 0.4);
  world.spawnFloatingText(player.x, player.y - 46, `3 COMUNES → ${reward.name.toUpperCase()}`, '#38bdf8', 'callout', 1.15);
  return reward;
}

/** Applies expanded relic on-hit effects (freeze, poison, burn) safely via World-scoped ProcExecutionContext. */
export function applyExpandedRelicOnHit(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
): void {
  const agg = getExpandedRelicStats(player);
  if (agg.onHitFreezeSec > 0) {
    enemy.freezeTimer = Math.max(enemy.freezeTimer, agg.onHitFreezeSec);
  }
  if (agg.onHitPoisonSec > 0) {
    enemy.poisonTimer = Math.max(enemy.poisonTimer, agg.onHitPoisonSec);
  }
  if (agg.onHitBurnDps > 0 && !enemy.dying && enemy.hp > 0) {
    const tickDmg = scalePassiveProcDamage(Math.max(2, Math.round(agg.onHitBurnDps * 0.22)), 2);
    runGuardedProc(world.runtime.procContext, () => {
      world.damageEnemy(enemy, tickDmg, 0, 0, false);
    });
  }
}
