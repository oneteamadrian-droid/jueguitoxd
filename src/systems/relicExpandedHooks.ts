import { computeCappedHitManaRefund } from '../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import {
  computeActiveTagSynergies,
  getActiveAnchorRules,
  isRelicId,
  RELIC_CATALOG,
  RELIC_MAP,
  type AnchorRuleId,
  type RelicDefinition,
} from '../data/relics';
import { SeededRng } from '../engine/SeededRng';

export interface ExpandedRelicAggregates {
  damagePct: number;
  fireRatePct: number;
  critChance: number;
  critMult: number;
  moveSpeedPct: number;
  goldBonusPct: number;
  extraPierce: number;
  extraBounces: number;
  dashCdMult: number;
  damageTakenDelta: number;
  enemySpeedDelta: number;
  manaCostMult: number;
  meleeDamagePct: number;
  onHitFreezeSec: number;
  onHitPoisonSec: number;
  onHitBurnDps: number;
  onHitManaGain: number;
  onHitChainTargets: number;
  onKillExplodeDmg: number;
  onKillGoldBonus: number;
  onDashShockDmg: number;
  stingerBonusStacks: number;
}

/**
 * Aggregates passive and proc modifiers across all Relics 2.0 expanded relics
 * plus Tier 2 (4-tag) and Tier 3 (6-tag) emergent tag synergies.
 */
export function getExpandedRelicStats(player: PlayerEntity): ExpandedRelicAggregates {
  const out: ExpandedRelicAggregates = {
    damagePct: 0,
    fireRatePct: 0,
    critChance: 0,
    critMult: 0,
    moveSpeedPct: 0,
    goldBonusPct: 0,
    extraPierce: 0,
    extraBounces: 0,
    dashCdMult: 1,
    damageTakenDelta: 0,
    enemySpeedDelta: 0,
    manaCostMult: 1,
    meleeDamagePct: 0,
    onHitFreezeSec: 0,
    onHitPoisonSec: 0,
    onHitBurnDps: 0,
    onHitManaGain: 0,
    onHitChainTargets: 0,
    onKillExplodeDmg: 0,
    onKillGoldBonus: 0,
    onDashShockDmg: 0,
    stingerBonusStacks: 0,
  };

  for (const [id, rawStacks] of Object.entries(player.relics)) {
    if (!isRelicId(id) || rawStacks <= 0) continue;
    const eff = RELIC_MAP[id].effect;
    if (!eff) continue;
    const s = Math.floor(rawStacks);
    if (eff.damagePct) out.damagePct += eff.damagePct * s;
    if (eff.fireRatePct) out.fireRatePct += eff.fireRatePct * s;
    if (eff.critChance) out.critChance += eff.critChance * s;
    if (eff.critMult) out.critMult += eff.critMult * s;
    if (eff.moveSpeedPct) out.moveSpeedPct += eff.moveSpeedPct * s;
    if (eff.goldBonusPct) out.goldBonusPct += eff.goldBonusPct * s;
    if (eff.extraPierce) out.extraPierce += eff.extraPierce * s;
    if (eff.extraBounces) out.extraBounces += eff.extraBounces * s;
    if (eff.dashCdMult && eff.dashCdMult > 0) out.dashCdMult *= Math.pow(eff.dashCdMult, s);
    if (eff.damageTakenDelta) out.damageTakenDelta += eff.damageTakenDelta * s;
    if (eff.enemySpeedDelta) out.enemySpeedDelta += eff.enemySpeedDelta * s;
    if (eff.manaCostMult && eff.manaCostMult > 0) out.manaCostMult *= Math.pow(eff.manaCostMult, s);
    if (eff.meleeDamagePct) out.meleeDamagePct += eff.meleeDamagePct * s;
    if (eff.onHitFreezeSec) out.onHitFreezeSec = Math.max(out.onHitFreezeSec, eff.onHitFreezeSec);
    if (eff.onHitPoisonSec) out.onHitPoisonSec = Math.max(out.onHitPoisonSec, eff.onHitPoisonSec);
    if (eff.onHitBurnDps) out.onHitBurnDps += eff.onHitBurnDps * s;
    if (eff.onHitManaGain) out.onHitManaGain += eff.onHitManaGain * s;
    if (eff.onHitChainTargets) out.onHitChainTargets += eff.onHitChainTargets * s;
    if (eff.onKillExplodeDmg) out.onKillExplodeDmg += eff.onKillExplodeDmg * s;
    if (eff.onKillGoldBonus) out.onKillGoldBonus += eff.onKillGoldBonus * s;
    if (eff.onDashShockDmg) out.onDashShockDmg += eff.onDashShockDmg * s;
    if (eff.stingerBonusStacks) out.stingerBonusStacks += eff.stingerBonusStacks * s;
  }

  // Tier 2 (4-tag) & Tier 3 (6-tag) Synergy bonuses
  const synergies = computeActiveTagSynergies(player.relics);
  for (let i = 0; i < synergies.length; i++) {
    const syn = synergies[i];
    if (syn.tier < 2) continue;
    const p = syn.params;
    if (p.damageBonus) out.damagePct += p.damageBonus;
    if (p.fireRateBonus) out.fireRatePct += p.fireRateBonus;
    if (p.critChanceBonus) out.critChance += p.critChanceBonus;
    if (p.critMultBonus) out.critMult += p.critMultBonus;
    if (p.moveSpeedBonus) out.moveSpeedPct += p.moveSpeedBonus;
    if (p.goldBonus) out.goldBonusPct += p.goldBonus;
    if (p.extraBounces) out.extraBounces += p.extraBounces;
    if (p.extraPierce) out.extraPierce += p.extraPierce;
    if (p.dashCooldownMult) out.dashCdMult *= p.dashCooldownMult;
    if (p.extraChainTargets) out.onHitChainTargets += p.extraChainTargets;
  }

  out.fireRatePct = Math.min(1.6, Math.max(-0.4, out.fireRatePct));
  out.moveSpeedPct = Math.min(0.65, Math.max(-0.35, out.moveSpeedPct));
  out.dashCdMult = Math.max(0.4, Math.min(1.8, out.dashCdMult));
  out.extraPierce = Math.min(4, out.extraPierce);
  out.extraBounces = Math.min(5, out.extraBounces);
  return out;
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
  world.spawnFloatingText(player.x, player.y - 46, `3 COMUNES → ${reward.name.toUpperCase()}`, '#38bdf8', 1.15);
  return reward;
}

let inExpandedOnHitBurn = false;

/** Applies expanded relic on-hit effects (freeze, poison, burn, mana siphon) safely via damageEnemy. */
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
  if (agg.onHitManaGain > 0) {
    const capped = computeCappedHitManaRefund(player, agg.onHitManaGain, 8, false);
    if (capped > 0) world.restoreMana(capped, false);
  }
  if (agg.onHitBurnDps > 0 && !enemy.dying && enemy.hp > 0 && !inExpandedOnHitBurn) {
    const tickDmg = Math.max(2, Math.round(agg.onHitBurnDps * 0.22));
    inExpandedOnHitBurn = true;
    try {
      world.damageEnemy(enemy, tickDmg, 0, 0, false);
    } finally {
      inExpandedOnHitBurn = false;
    }
  }
}
