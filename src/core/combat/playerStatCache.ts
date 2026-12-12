/**
 * Per-Player Dirty-Flag Stat Cache (`PlayerStatCache`):
 * - Caches aggregated `ExpandedRelicAggregates` (Relics 2.0 + Tier 2/3 tag synergies) and
 *   `BuildCombatSnapshot` per `PlayerEntity`, eliminating O(N) `Object.entries(player.relics)`
 *   scans on every hit/tick.
 * - Explicit invalidation via `invalidatePlayerStatCache(player, scope)` whenever relics,
 *   equipment, runes, doctrines, class, attributes, or level change.
 * - Applies explicit caps from `balance.ts` & `combatCaps.ts` directly to `damagePct`,
 *   `critChance`, and `critMult` in the cached aggregate.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { PLAYER_DAMAGE_SOFT_CAP } from '../../data/balance';
import { computeActiveTagSynergies, isRelicId, RELIC_MAP } from '../../data/relics';
import type { RpgProfileV4 } from '../../data/rpgCore';
import type { BuildCombatSnapshot } from '../rpg/rpgBuilds';
import type { PlayerEntity, WeaponId } from '../types';
import { capCritChance, capCritMultiplier, COMBAT_DAMAGE_CAPS } from './combatCaps';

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

export type StatCacheInvalidationScope = 'all' | 'relics' | 'build';

interface PlayerStatCacheEntry {
  relicsDirty: boolean;
  buildDirty: boolean;
  relicsRef: Record<string, number> | null;
  profileRef: RpgProfileV4 | null;
  activeWeapon: WeaponId | null;
  dynamicBuildKey: string;
  expanded: ExpandedRelicAggregates | null;
  buildSnapshot: BuildCombatSnapshot | null;
  expandedComputations: number;
  buildComputations: number;
}

const MAX_AGGREGATE_DAMAGE_PCT = Math.min(PLAYER_DAMAGE_SOFT_CAP.hardMax, COMBAT_DAMAGE_CAPS.hardMax) - 1;

const playerCacheMap = new WeakMap<PlayerEntity, PlayerStatCacheEntry>();

function getOrCreateEntry(player: PlayerEntity): PlayerStatCacheEntry {
  let entry = playerCacheMap.get(player);
  if (!entry) {
    entry = {
      relicsDirty: true,
      buildDirty: true,
      relicsRef: null,
      profileRef: null,
      activeWeapon: null,
      dynamicBuildKey: '',
      expanded: null,
      buildSnapshot: null,
      expandedComputations: 0,
      buildComputations: 0,
    };
    playerCacheMap.set(player, entry);
  }
  return entry;
}

function computeDynamicBuildKey(player: PlayerEntity): string {
  const ratio = player.maxHp > 0 ? player.hp / player.maxHp : 1;
  const low50 = ratio <= 0.5 ? 1 : 0;
  const low60 = ratio <= 0.6 ? 1 : 0;
  const fullHp = player.hp >= player.maxHp ? 1 : 0;
  const stealth = (player.equipmentStealthTimer ?? 0) > 0 ? 1 : 0;
  const predator = (player.predatorBuffTimer ?? 0) > 0 ? 1 : 0;
  const postDash = (player.rpgPostDashCritTimer ?? 0) > 0 ? 1 : 0;
  return `${low50}${low60}${fullHp}${stealth}${predator}${postDash}`;
}

function computeExpandedRelicAggregatesUncached(player: PlayerEntity): ExpandedRelicAggregates {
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

  // Explicit caps sourced from balance.ts & combatCaps.ts
  out.damagePct = Math.max(-0.5, Math.min(MAX_AGGREGATE_DAMAGE_PCT, +out.damagePct.toFixed(4)));
  out.critChance = capCritChance(out.critChance);
  out.critMult = out.critMult > 0 ? Math.max(0, +(capCritMultiplier(1 + out.critMult) - 1).toFixed(4)) : 0;
  out.fireRatePct = Math.min(1.6, Math.max(-0.4, out.fireRatePct));
  out.moveSpeedPct = Math.min(0.65, Math.max(-0.35, out.moveSpeedPct));
  out.dashCdMult = Math.max(0.4, Math.min(1.8, out.dashCdMult));
  out.extraPierce = Math.min(4, out.extraPierce);
  out.extraBounces = Math.min(5, out.extraBounces);
  return out;
}

/** Marks the player's cached relic aggregates and/or build snapshot dirty for lazy recomputation. */
export function invalidatePlayerStatCache(
  player: PlayerEntity,
  scope: StatCacheInvalidationScope = 'all',
): void {
  const entry = getOrCreateEntry(player);
  if (scope === 'all' || scope === 'relics') {
    entry.relicsDirty = true;
  }
  if (scope === 'all' || scope === 'build') {
    entry.buildDirty = true;
  }
}

/**
 * Returns cached `ExpandedRelicAggregates` in O(1) when clean.
 * Recomputes only when explicitly invalidated via `invalidatePlayerStatCache` or when the
 * `player.relics` object reference itself is replaced.
 */
export function getCachedExpandedRelicStats(player: PlayerEntity): ExpandedRelicAggregates {
  const entry = getOrCreateEntry(player);
  if (!entry.relicsDirty && entry.expanded !== null && entry.relicsRef === player.relics) {
    return entry.expanded;
  }
  const computed = computeExpandedRelicAggregatesUncached(player);
  entry.expanded = computed;
  entry.relicsRef = player.relics;
  entry.relicsDirty = false;
  entry.expandedComputations += 1;
  return computed;
}

/**
 * Returns cached `BuildCombatSnapshot` in O(1) when clean and inputs match,
 * recomputing via `computeFn` only when invalidated or profile/weapon/dynamic state changed.
 */
export function getOrComputePlayerBuildSnapshot(
  player: PlayerEntity,
  profile: RpgProfileV4,
  computeFn: (player: PlayerEntity, profile: RpgProfileV4) => BuildCombatSnapshot,
): BuildCombatSnapshot {
  const entry = getOrCreateEntry(player);
  const dynKey = computeDynamicBuildKey(player);
  if (
    !entry.buildDirty &&
    entry.buildSnapshot !== null &&
    entry.profileRef === profile &&
    entry.activeWeapon === player.activeWeapon &&
    entry.relicsRef === player.relics &&
    entry.dynamicBuildKey === dynKey
  ) {
    player.buildSnapshot = entry.buildSnapshot;
    return entry.buildSnapshot;
  }
  const snapshot = computeFn(player, profile);
  entry.buildSnapshot = snapshot;
  entry.profileRef = profile;
  entry.activeWeapon = player.activeWeapon;
  entry.relicsRef = player.relics;
  entry.dynamicBuildKey = dynKey;
  entry.buildDirty = false;
  entry.buildComputations += 1;
  player.buildSnapshot = snapshot;
  return snapshot;
}

/** Diagnostics accessor for headless tests verifying O(1) cache hits and invalidation. */
export function getPlayerStatCacheDiagnostics(player: PlayerEntity): {
  relicsDirty: boolean;
  buildDirty: boolean;
  expandedComputations: number;
  buildComputations: number;
} {
  const entry = getOrCreateEntry(player);
  return {
    relicsDirty: entry.relicsDirty,
    buildDirty: entry.buildDirty,
    expandedComputations: entry.expandedComputations,
    buildComputations: entry.buildComputations,
  };
}
