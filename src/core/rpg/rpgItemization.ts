/**
 * Deterministic RPG Itemization Runtime (Block 8):
 * - Reproducible weapon affix rolling (SeededRng) with incompatibility checks & Luck hard cap
 * - Active Relic Sets (2pc & 3pc thresholds) with bounded stat aggregation
 * - Weapon Evolution (Forge + Mastery / Event ascension) & Healer Curse Purification
 * Pure headless TypeScript (zero DOM dependencies).
 */
import { computeLuckRarityShift, RPG_BALANCE } from '../../data/balance';
import type { RpgProfile } from '../../data/rpgCore';
import {
  ITEM_RARITY_TIER_META,
  RELIC_SET_CATALOG,
  WEAPON_AFFIX_CATALOG,
  WEAPON_AFFIX_MAP,
  WEAPON_EVOLUTION_SPECS,
  type ItemRarityTier,
  type RelicSetDef,
  type RelicSetId,
  type RolledWeaponItem,
  type WeaponAffixDef,
  type WeaponAffixId,
  type WeaponEvolutionSpec,
} from '../../data/rpgItemization';
import { WEAPON_FAMILY_MAP } from '../../data/rpgMasteries';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { PlayerEntity, WeaponId } from '../types';

export interface ActiveRelicSetSummary {
  id: RelicSetId;
  name: string;
  glyph: string;
  accentColor: string;
  ownedPieces: number;
  totalPieces: number;
  unlockedThresholds: Array<2 | 3>;
  activeSummaries: string[];
  specialRules: string[];
}

export interface ItemizationCombatBonuses {
  damageMult: number;
  fireRatePct: number;
  critChance: number;
  critMult: number;
  moveSpeedPct: number;
  goldBonusPct: number;
  extraBounces: number;
  extraPierce: number;
  elementalPotencyPct: number;
  manaCostMult: number;
  extraDamageTaken: number;
  shopDiscountPct: number;
  dashReloadMana: number;
  critExplosionDmg: number;
  critChainArcs: number;
  elementalApply: 'fire' | 'frost' | 'poison' | null;
  specialRules: Set<string>;
}

/** Validates whether a candidate affix is compatible with already-selected affixes. */
export function areAffixesCompatible(
  existing: readonly WeaponAffixId[],
  candidate: WeaponAffixDef,
): boolean {
  if (existing.includes(candidate.id)) return false;
  for (let i = 0; i < existing.length; i++) {
    const other = WEAPON_AFFIX_MAP[existing[i]];
    if (!other) continue;
    if (other.slot === candidate.slot) return false;
    if (other.conflictGroup && candidate.conflictGroup && other.conflictGroup === candidate.conflictGroup) {
      return false;
    }
  }
  return true;
}

function pickWeightedAffix(
  pool: readonly WeaponAffixDef[],
  rng: { next(): number },
): WeaponAffixDef | null {
  if (pool.length === 0) return null;
  let total = 0;
  for (let i = 0; i < pool.length; i++) total += pool[i].weight;
  if (total <= 0) return pool[0];
  let roll = rng.next() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= pool[i].weight;
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

const RARITY_LADDER: readonly ItemRarityTier[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/** Raises a tier step by step up to legendary (cursed ranks alongside epic). */
function shiftRarityTier(tier: ItemRarityTier, shift: number): ItemRarityTier {
  if (shift <= 0) return tier;
  const rank = RARITY_LADDER.indexOf(tier === 'cursed' ? 'epic' : tier);
  return RARITY_LADDER[Math.min(RARITY_LADDER.length - 1, rank + shift)];
}

/**
 * Deterministically rolls a weapon's itemization tier and compatible affixes using `SeededRng`.
 * Luck improves tier/affix quality via diminishing returns & hard cap — never guaranteeing legendary.
 */
export function rollWeaponItemInstance(
  rng: { next(): number },
  weaponId: WeaponId,
  stageNumber: number,
  luckPoints = 0,
  factionLootBonus = 0,
  originLabel = 'Botín de Sala',
  rarityTierShift = 0,
): RolledWeaponItem {
  const meta = WEAPON_META_MAP[weaponId];
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const luckShift = computeLuckRarityShift(luckPoints, factionLootBonus);

  // Determine effective item tier (base weapon rarity + bounded chance to elevate to legendary)
  let tier: ItemRarityTier = meta.rarity;
  const legendaryChance = Math.min(0.28, (safeStage >= 3 ? 0.06 : 0.015) + luckShift * 0.25);
  if (meta.rarity === 'epic' && rng.next() < legendaryChance) {
    tier = 'legendary';
  }
  tier = shiftRarityTier(tier, rarityTierShift);

  const maxAffixes = ITEM_RARITY_TIER_META[tier].maxAffixes;
  const affixes: WeaponAffixId[] = [];
  const allowCursed = tier === 'cursed' || (safeStage >= 2 && rng.next() < 0.14);

  const affixRollChance = Math.min(0.88, 0.45 + safeStage * 0.08 + luckShift * 0.35);
  const targetCount = maxAffixes === 0 ? 0 : rng.next() < affixRollChance ? maxAffixes : Math.max(0, maxAffixes - 1);

  for (let slotIdx = 0; slotIdx < targetCount; slotIdx++) {
    const eligible = WEAPON_AFFIX_CATALOG.filter((a) => {
      if (a.minStage > safeStage) return false;
      if (a.isCursed && !allowCursed) return false;
      return areAffixesCompatible(affixes, a);
    });
    const picked = pickWeightedAffix(eligible, rng);
    if (!picked) break;
    affixes.push(picked.id);
  }

  // Cursed weapons always carry at least one visible cursed trade-off affix when stage >= 2
  if (tier === 'cursed' && !affixes.some((id) => WEAPON_AFFIX_MAP[id]?.isCursed)) {
    const cursedPool = WEAPON_AFFIX_CATALOG.filter((a) => a.isCursed && areAffixesCompatible(affixes, a));
    const fallbackCursed = cursedPool[0];
    if (fallbackCursed) {
      affixes.push(fallbackCursed.id);
    }
  }

  return {
    weaponId,
    tier,
    affixes,
    originLabel,
  };
}

/** Evaluates all 6 named Relic Sets against a player's held relics (2pc & 3pc thresholds). */
export function evaluateActiveRelicSets(relics: Record<string, number>): ActiveRelicSetSummary[] {
  const active: ActiveRelicSetSummary[] = [];
  for (let i = 0; i < RELIC_SET_CATALOG.length; i++) {
    const setDef: RelicSetDef = RELIC_SET_CATALOG[i];
    let owned = 0;
    for (let r = 0; r < setDef.relicIds.length; r++) {
      if ((relics[setDef.relicIds[r]] ?? 0) > 0) owned += 1;
    }
    if (owned < 2) continue;
    const unlockedThresholds: Array<2 | 3> = [];
    const activeSummaries: string[] = [];
    const specialRules: string[] = [];
    for (const th of setDef.thresholds) {
      if (owned >= th.pieces) {
        unlockedThresholds.push(th.pieces);
        activeSummaries.push(`(${th.pieces}) ${th.summary}`);
        if (th.specialRule) specialRules.push(th.specialRule);
      }
    }
    active.push({
      id: setDef.id,
      name: setDef.name,
      glyph: setDef.glyph,
      accentColor: setDef.accentColor,
      ownedPieces: owned,
      totalPieces: setDef.relicIds.length,
      unlockedThresholds,
      activeSummaries,
      specialRules,
    });
  }
  return active;
}

/** Aggregates active weapon affixes + active relic sets with strict anti-snowball ceilings. */
export function computeItemizationCombatBonuses(player: PlayerEntity): ItemizationCombatBonuses {
  let damagePct = 0;
  let fireRatePct = 0;
  let critChance = 0;
  let critMult = 0;
  let moveSpeedPct = 0;
  let goldBonusPct = 0;
  let extraBounces = 0;
  let extraPierce = 0;
  let elementalPotencyPct = 0;
  let manaCostMult = 1;
  let extraDamageTaken = 0;
  let shopDiscountPct = 0;
  let dashReloadMana = 0;
  let critExplosionDmg = 0;
  let critChainArcs = 0;
  let elementalApply: 'fire' | 'frost' | 'poison' | null = null;
  const specialRules = new Set<string>();

  const activeItem = player.weaponItems?.[player.activeWeapon];
  if (activeItem) {
    if (activeItem.tier === 'legendary') damagePct += 0.1;
    for (const id of activeItem.affixes) {
      const def = WEAPON_AFFIX_MAP[id];
      if (!def) continue;
      if (def.damagePct) damagePct += def.damagePct;
      if (def.fireRatePct) fireRatePct += def.fireRatePct;
      if (def.critChance) critChance += def.critChance;
      if (def.critMult) critMult += def.critMult;
      if (def.extraBounces) extraBounces += def.extraBounces;
      if (def.extraPierce) extraPierce += def.extraPierce;
      if (def.goldBonusPct) goldBonusPct += def.goldBonusPct;
      if (def.dashReloadMana) dashReloadMana += def.dashReloadMana;
      if (def.critExplosionDmg) critExplosionDmg = Math.max(critExplosionDmg, def.critExplosionDmg);
      if (def.critChainArcs) critChainArcs += def.critChainArcs;
      if (def.elementalApply && !elementalApply) elementalApply = def.elementalApply;
      if (!activeItem.cursePurified) {
        if (def.manaCostMult) manaCostMult *= def.manaCostMult;
        if (def.extraDamageTaken) extraDamageTaken += def.extraDamageTaken;
      }
    }
  }

  for (const setDef of RELIC_SET_CATALOG) {
    let owned = 0;
    for (const rid of setDef.relicIds) {
      if ((player.relics[rid] ?? 0) > 0) owned += 1;
    }
    if (owned < 2) continue;
    for (const th of setDef.thresholds) {
      if (owned < th.pieces) continue;
      if (th.damagePct) damagePct += th.damagePct;
      if (th.fireRatePct) fireRatePct += th.fireRatePct;
      if (th.critChance) critChance += th.critChance;
      if (th.critMult) critMult += th.critMult;
      if (th.moveSpeedPct) moveSpeedPct += th.moveSpeedPct;
      if (th.goldBonusPct) goldBonusPct += th.goldBonusPct;
      if (th.extraBounces) extraBounces += th.extraBounces;
      if (th.extraPierce) extraPierce += th.extraPierce;
      if (th.elementalPotencyPct) elementalPotencyPct += th.elementalPotencyPct;
      if (th.shopDiscountPct) shopDiscountPct += th.shopDiscountPct;
      if (th.specialRule) specialRules.add(th.specialRule);
    }
  }

  return {
    damageMult: Math.min(RPG_BALANCE.maxItemDamageMult, +(1 + damagePct).toFixed(4)),
    fireRatePct: Math.min(RPG_BALANCE.maxItemFireRateBonus, +fireRatePct.toFixed(4)),
    critChance: Math.min(RPG_BALANCE.maxItemCritBonus, +critChance.toFixed(4)),
    critMult: Math.min(0.75, +critMult.toFixed(3)),
    moveSpeedPct: Math.min(0.24, +moveSpeedPct.toFixed(4)),
    goldBonusPct: Math.min(0.45, +goldBonusPct.toFixed(4)),
    extraBounces: Math.min(2, extraBounces),
    extraPierce: Math.min(2, extraPierce),
    elementalPotencyPct: Math.min(0.4, +elementalPotencyPct.toFixed(4)),
    manaCostMult: Math.max(0.75, Math.min(1.4, +manaCostMult.toFixed(3))),
    extraDamageTaken: Math.min(2, extraDamageTaken),
    shopDiscountPct: Math.min(0.25, +shopDiscountPct.toFixed(3)),
    dashReloadMana: Math.min(20, dashReloadMana),
    critExplosionDmg: Math.min(48, critExplosionDmg),
    critChainArcs: Math.min(2, critChainArcs),
    elementalApply,
    specialRules,
  };
}

/** Checks which Weapon Evolution spec is currently available for `weaponId` (if any). */
export function getAvailableWeaponEvolution(
  player: PlayerEntity,
  weaponId: WeaponId,
  profile: RpgProfile,
): WeaponEvolutionSpec | null {
  const existing = player.weaponItems?.[weaponId];
  if (existing?.evolvedId) return null;
  const forgeLvl = player.weaponLevels[weaponId] ?? 0;
  const family = WEAPON_FAMILY_MAP[weaponId];
  const masteryRank = profile.masteries[family]?.rank ?? 0;

  for (const spec of WEAPON_EVOLUTION_SPECS) {
    if (
      spec.families.includes(family) &&
      forgeLvl >= spec.minForgeLevel &&
      masteryRank >= spec.minMasteryRank
    ) {
      return spec;
    }
  }
  return null;
}

/** Evolves a weapon in-place once requirements are met (Forge + Mastery or Narrative Event). */
export function evolveWeaponItem(
  player: PlayerEntity,
  weaponId: WeaponId,
  profile: RpgProfile,
  forcedSpec?: WeaponEvolutionSpec,
): RolledWeaponItem | null {
  const spec = forcedSpec ?? getAvailableWeaponEvolution(player, weaponId, profile);
  if (!spec) return null;

  if (!player.weaponItems) player.weaponItems = {};
  const meta = WEAPON_META_MAP[weaponId];
  const prev = player.weaponItems[weaponId] ?? {
    weaponId,
    tier: meta.rarity,
    affixes: [],
    originLabel: 'Arsenal Base',
  };
  const nextAffixes = [...prev.affixes];
  if (!nextAffixes.includes(spec.bonusAffix)) {
    const bonusDef = WEAPON_AFFIX_MAP[spec.bonusAffix];
    if (bonusDef && areAffixesCompatible(nextAffixes, bonusDef)) {
      nextAffixes.push(spec.bonusAffix);
    } else if (nextAffixes.length < 2) {
      nextAffixes.push(spec.bonusAffix);
    }
  }

  const evolved: RolledWeaponItem = {
    weaponId,
    tier: spec.targetTier,
    affixes: nextAffixes,
    originLabel: `Evolución: ${spec.titlePrefix}`,
    evolvedId: spec.id,
    evolvedTitle: `${meta.shortLabel} · ${spec.titlePrefix}`,
  };
  player.weaponItems[weaponId] = evolved;
  return evolved;
}

/** Purifies cursed downsides on an equipped weapon (e.g. via Healer's Purga service) while keeping its offensive gift. */
export function purifyWeaponCurse(player: PlayerEntity, weaponId: WeaponId): boolean {
  const item = player.weaponItems?.[weaponId];
  if (!item || item.cursePurified) return false;
  const hasCursed = item.affixes.some((id) => Boolean(WEAPON_AFFIX_MAP[id]?.isCursed));
  if (!hasCursed) return false;
  if (!player.weaponItems) return false;
  player.weaponItems[weaponId] = {
    ...item,
    cursePurified: true,
    originLabel: `${item.originLabel} (Purificada)`,
  };
  return true;
}

export function formatWeaponItemTitle(weaponId: WeaponId, item?: RolledWeaponItem): string {
  const meta = WEAPON_META_MAP[weaponId];
  if (!item) return meta.name;
  if (item.evolvedTitle) return item.evolvedTitle;
  const prefix = item.affixes.map((id) => WEAPON_AFFIX_MAP[id]).find((a) => a?.slot === 'prefix');
  const suffix = item.affixes.map((id) => WEAPON_AFFIX_MAP[id]).find((a) => a?.slot === 'suffix');
  const parts: string[] = [];
  if (prefix) parts.push(prefix.label);
  parts.push(meta.shortLabel);
  if (suffix) parts.push(suffix.label);
  return parts.length > 1 ? parts.join(' ') : meta.name;
}
