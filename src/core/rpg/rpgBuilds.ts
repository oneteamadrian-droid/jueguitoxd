/**
 * RPG Builds, Weapon Family Masteries, Emergent Specializations, and Skill Modifiers (Block 7).
 * - Non-rigid emergent specializations driven by attributes + equipped weapons + relics + masteries
 * - Weapon family mastery progression (Ranks 0..5) with bounded functional unlocks
 * - Active Skill [C] (Pulso de Ruptura) modifier unlock checks and functional combat rules
 * Pure headless TypeScript (zero DOM dependencies).
 */
import { applyPlayerDamageSoftCap, RPG_BALANCE } from '../../data/balance';
import { countRelicTags } from '../../data/relics';
import type { RpgAbilityModId, RpgProfileV4, WeaponFamilyId } from '../../data/rpgCore';
import { capCritChance, capCritMultiplier } from '../combat/combatCaps';
import { getOrComputePlayerBuildSnapshot } from '../combat/playerStatCache';
import {
  ABILITY_MOD_CATALOG,
  ABILITY_MOD_MAP,
  EMERGENT_SPECIALIZATIONS,
  WEAPON_FAMILY_MAP,
  WEAPON_FAMILY_META,
  type AbilityModDef,
  type EmergentSpecializationDef,
} from '../../data/rpgMasteries';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { PlayerEntity, WeaponId } from '../types';
import { cloneRpgProfile, computeRpgDerivedBonuses } from './rpgCharacter';
import { computeClassSkillModifiers } from './rpgClasses';
import { computeEquipmentModifiers } from './rpgEquipment';
import { computeBuildSynergyMatrix, type BuildSynergyMatrix } from './buildSynergyMatrix';
import { computeItemizationCombatBonuses, type ItemizationCombatBonuses } from './rpgItemization';

export interface ActiveSpecializationInfo {
  readonly id: EmergentSpecializationDef['id'];
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly score: number;
  readonly mechanicSummary: string;
  readonly tradeoffSummary: string;
}

export interface BuildCombatSnapshot {
  /** Single-pass soft-capped build damage multiplier (for HUD/inspection). */
  damageMult: number;
  /** Uncapped additive damage percentage fed into CombatDamagePipeline Layer 2 (zero double soft-cap). */
  additiveDamagePct: number;
  meleeDamageMult: number;
  fireRatePct: number;
  moveSpeedPct: number;
  dashCooldownMult: number;
  dashSpeedMult: number;
  critChanceBonus: number;
  critMultBonus: number;
  extraPierce: number;
  extraBounces: number;
  elementalPotencyPct: number;
  abilityCooldownMult: number;
  manaCostMult: number;
  goldBonusPct: number;
  invulnBonusSec: number;
  extraDamageTaken: number;
  critManaRefund: number;
  turretFireRateMult: number;
  turretLifeMult: number;
  activeSpecializations: ActiveSpecializationInfo[];
  activeWeaponFamily: WeaponFamilyId;
  activeFamilyRank: number;
  itemBonuses: ItemizationCombatBonuses;
  synergyMatrix: BuildSynergyMatrix;
}

export function resolveMasteryRank(xp: number): number {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  const thresholds = RPG_BALANCE.masteryXpThresholds;
  let rank = 0;
  for (let i = 1; i < thresholds.length; i++) {
    if (safeXp >= thresholds[i]) rank = i;
  }
  return Math.min(RPG_BALANCE.maxMasteryRank, rank);
}

export function nextMasteryThreshold(rank: number): number | null {
  const nextIdx = Math.max(1, Math.floor(rank) + 1);
  if (nextIdx >= RPG_BALANCE.masteryXpThresholds.length) return null;
  return RPG_BALANCE.masteryXpThresholds[nextIdx];
}

/** Pure: grants weapon-family mastery XP on kills/use; caps safely at Rank 5. */
export function grantWeaponMasteryXp(
  prev: RpgProfileV4,
  weaponId: WeaponId,
  xpGain: number,
  killCount = 1,
): { profile: RpgProfileV4; family: WeaponFamilyId; rankedUp: boolean; newRank: number } {
  const family = WEAPON_FAMILY_MAP[weaponId] ?? 'ballistic';
  const next = cloneRpgProfile(prev);
  const entry = next.masteries[family] ?? { xp: 0, rank: 0, kills: 0 };
  const safeXp = Number.isFinite(xpGain) && xpGain > 0 ? Math.floor(xpGain) : 0;
  const oldRank = entry.rank;
  entry.xp = Math.min(100_000, entry.xp + safeXp);
  entry.kills += Math.max(0, Math.floor(killCount));
  entry.rank = resolveMasteryRank(entry.xp);
  next.masteries[family] = entry;
  return {
    profile: next,
    family,
    rankedUp: entry.rank > oldRank,
    newRank: entry.rank,
  };
}

/** Checks whether a Pulso [C] active ability modifier is unlocked by current attributes/masteries. */
export function isAbilityModUnlocked(profile: RpgProfileV4, modId: RpgAbilityModId): boolean {
  const def: AbilityModDef | undefined = ABILITY_MOD_MAP[modId];
  if (!def) return false;
  if (def.unlockAttr && (profile.attributes[def.unlockAttr.attr] ?? 0) < def.unlockAttr.min) {
    return false;
  }
  if (def.unlockFamily && (profile.masteries[def.unlockFamily.family]?.rank ?? 0) < def.unlockFamily.minRank) {
    return false;
  }
  return true;
}

export function getUnlockedAbilityMods(profile: RpgProfileV4): AbilityModDef[] {
  return ABILITY_MOD_CATALOG.filter((m) => isAbilityModUnlocked(profile, m.id));
}

/**
 * Evaluates emergent build specializations (up to 2 active identities) dynamically from
 * attributes, active/equipped weapons, relic tags, and weapon family masteries.
 */
export function evaluateEmergentSpecializations(
  player: PlayerEntity,
  profile: RpgProfileV4,
): ActiveSpecializationInfo[] {
  const tagCounts = countRelicTags(player.relics);
  const families = new Set<WeaponFamilyId>(player.unlockedWeapons.map((w) => WEAPON_FAMILY_MAP[w]));
  const activeFamily = WEAPON_FAMILY_MAP[player.activeWeapon];
  const weaponTags = new Set<string>(WEAPON_META_MAP[player.activeWeapon]?.tags ?? []);
  const out: ActiveSpecializationInfo[] = [];

  for (let i = 0; i < EMERGENT_SPECIALIZATIONS.length; i++) {
    const spec = EMERGENT_SPECIALIZATIONS[i];
    const attrVal = profile.attributes[spec.primaryAttr] ?? 0;
    if (attrVal < spec.minPrimaryAttr) continue;

    let affinityScore = attrVal;
    let hasGearMatch = false;

    if (spec.preferredFamilies.includes(activeFamily)) {
      affinityScore += 4;
      hasGearMatch = true;
    } else if (spec.preferredFamilies.some((f) => families.has(f))) {
      affinityScore += 2;
      hasGearMatch = true;
    }

    for (const tag of spec.preferredTags) {
      const c = tagCounts[tag] ?? 0;
      if (c > 0) {
        affinityScore += Math.min(4, c * 1.5);
        hasGearMatch = true;
      }
      if (weaponTags.has(tag)) {
        affinityScore += 1.5;
        hasGearMatch = true;
      }
    }

    const activeMastery = profile.masteries[activeFamily]?.rank ?? 0;
    if (spec.preferredFamilies.includes(activeFamily) && activeMastery >= 1) {
      affinityScore += activeMastery;
    }

    // Either strong attribute investment (>= min + 3) OR matching weapon/relic synergy activates the identity
    if (hasGearMatch || attrVal >= spec.minPrimaryAttr + 3) {
      out.push({
        id: spec.id,
        name: spec.name,
        glyph: spec.glyph,
        accentColor: spec.accentColor,
        score: +affinityScore.toFixed(1),
        mechanicSummary: spec.mechanicSummary,
        tradeoffSummary: spec.tradeoffSummary,
      });
    }
  }

  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 2);
}

/**
 * Computes the complete, strictly bounded build combat snapshot combining:
 * 5 RPG attributes + 3 faction ranks + active weapon family mastery + class skill tree + emergent specs + itemization + 8-slot equipment.
 */
export function computeBuildCombatSnapshot(
  player: PlayerEntity,
  profile: RpgProfileV4,
): BuildCombatSnapshot {
  return getOrComputePlayerBuildSnapshot(player, profile, computeBuildCombatSnapshotUncached);
}

function computeBuildCombatSnapshotUncached(
  player: PlayerEntity,
  profile: RpgProfileV4,
): BuildCombatSnapshot {
  const rpg = computeRpgDerivedBonuses(profile);
  const cls = computeClassSkillModifiers(profile);
  const item = computeItemizationCombatBonuses(player);
  const gear = computeEquipmentModifiers(profile);
  player.equipmentMods = gear;
  const synergyMatrix = computeBuildSynergyMatrix({
    profile,
    activeWeapon: player.activeWeapon,
    unlockedWeapons: player.unlockedWeapons,
    relics: player.relics,
  });
  const specs = evaluateEmergentSpecializations(player, profile);
  const specIds = new Set(specs.map((s) => s.id));
  const activeFamily = WEAPON_FAMILY_MAP[player.activeWeapon];
  const famRank = profile.masteries[activeFamily]?.rank ?? 0;
  const famMeta = WEAPON_FAMILY_META[activeFamily];

  // Weapon family mastery scales mildly and unlocks functional perks at ranks 1, 3, 5
  const masteryDmgPct = Math.min(0.15, famRank * 0.03);
  const primaryAttrSynergy = Math.min(0.08, (profile.attributes[famMeta.primaryAttr] ?? 0) * 0.008);

  let damageBonus = rpg.baseDamagePct + masteryDmgPct + primaryAttrSynergy + cls.damagePct + gear.rawDamagePct;
  let meleeBonus = rpg.meleeDamagePct + cls.meleeDamagePct + gear.rawDamagePct + (activeFamily === 'blade_melee' ? masteryDmgPct : 0);
  let fireRatePct = rpg.fireRatePct + item.fireRatePct + cls.fireRatePct + gear.fireRatePct;
  let moveSpeedPct = rpg.moveSpeedPct + item.moveSpeedPct + cls.moveSpeedPct + gear.moveSpeedPct;
  let dashCdMult = rpg.dashCooldownMult * (1 - cls.dashCdPct) * (1 - gear.cdrPct * 0.65);
  let dashSpeedMult = 1;
  let critChance = rpg.critChanceBonus + item.critChance + cls.critChanceBonus + gear.rawCritChance;
  let critMult = item.critMult + cls.critMultBonus;
  let extraPierce = item.extraPierce + cls.extraPierce;
  let extraBounces = item.extraBounces + cls.extraBounces;
  let elementalPotencyPct = rpg.elementalPotencyPct + item.elementalPotencyPct + cls.elementalPotencyPct;
  let abilityCdMult = (1 - cls.pulseCdPct) * (1 - gear.cdrPct * 0.5);
  let manaCostMult = item.manaCostMult;
  let invulnBonusSec = rpg.invulnBonusSec;
  let critManaRefund = 0;
  let turretFireRateMult = 1 + cls.turretFireRatePct;
  let turretLifeMult = 1 + cls.turretLifePct;

  // Active equipment Stealth Ambush window
  if ((player.equipmentStealthTimer ?? 0) > 0) {
    critChance += 0.18;
    moveSpeedPct += 0.1;
  }

  // Class passives: Abyss Stalker Predator Step & Hematic Herald low-HP poise
  if (cls.classId === 'abyss_stalker' && (player.predatorBuffTimer ?? 0) > 0) {
    critChance += 0.28;
    moveSpeedPct += 0.14;
  }
  const lowHp = player.maxHp > 0 && player.hp / player.maxHp <= 0.5;
  if (cls.flags.has('stalker_low_hp_power') && player.maxHp > 0 && player.hp / player.maxHp <= 0.6) {
    damageBonus += 0.14;
    critChance += 0.12;
  }

  // Functional Mastery Rank Unlocks (1 / 3 / 5)
  if (activeFamily === 'ballistic') {
    if (famRank >= 1) critChance += 0.04;
    if (famRank >= 3) extraPierce += 1;
    if (famRank >= 5) critManaRefund += 4;
  } else if (activeFamily === 'heavy_ordnance') {
    if (famRank >= 3) damageBonus += 0.08;
  } else if (activeFamily === 'arcane_beam') {
    if (famRank >= 1) elementalPotencyPct += 0.08;
    if (famRank >= 5) elementalPotencyPct += 0.14;
  } else if (activeFamily === 'kinetic_thrown') {
    if (famRank >= 1) extraBounces += 1;
    if (famRank >= 5) critChance += 0.1;
  } else if (activeFamily === 'summon_pact') {
    if (famRank >= 1) turretLifeMult += 0.18;
  }

  // Emergent Specialization Mechanics & Trade-offs
  if (specIds.has('berserker') && lowHp) {
    damageBonus += 0.22;
    meleeBonus += 0.16;
    moveSpeedPct += 0.12;
    invulnBonusSec = Math.max(-0.1, invulnBonusSec - 0.1);
  }
  if (specIds.has('sigil_archon')) {
    elementalPotencyPct += 0.18;
    abilityCdMult *= 0.86;
  }
  if (specIds.has('abyss_predator')) {
    dashSpeedMult += 0.12;
    manaCostMult *= 1.05;
    if ((player.rpgPostDashCritTimer ?? 0) > 0) {
      critChance += 0.24;
    }
  }
  if (specIds.has('critical_executioner')) {
    extraPierce += 1;
    critManaRefund += 5;
    damageBonus -= 0.04;
  }
  if (specIds.has('elementalist')) {
    elementalPotencyPct += 0.2;
    damageBonus -= 0.04;
  }
  if (specIds.has('tactical_summoner')) {
    turretFireRateMult += 0.18;
    turretLifeMult += 0.25;
    fireRatePct -= 0.04;
  }
  if (specIds.has('iron_survivor')) {
    invulnBonusSec += 0.22;
    if (player.hp >= player.maxHp) {
      moveSpeedPct -= 0.04;
    }
  }

  // Single canonical soft-cap / crit-cap bounds from balance.ts & combatCaps.ts (zero double soft-cap)
  const additiveDamagePct = +Math.max(-0.5, damageBonus).toFixed(4);
  const combinedDamageMult = applyPlayerDamageSoftCap(Math.max(0.4, (1 + additiveDamagePct) * item.damageMult));
  return {
    damageMult: combinedDamageMult,
    additiveDamagePct,
    meleeDamageMult: applyPlayerDamageSoftCap(Math.max(0.9, +(1 + meleeBonus).toFixed(4))),
    fireRatePct: Math.min(0.6, Math.max(-0.15, +fireRatePct.toFixed(4))),
    moveSpeedPct: Math.min(0.35, Math.max(-0.1, +moveSpeedPct.toFixed(4))),
    dashCooldownMult: Math.max(0.68, Math.min(1.15, +dashCdMult.toFixed(4))),
    dashSpeedMult: Math.min(1.25, +dashSpeedMult.toFixed(3)),
    critChanceBonus: capCritChance(critChance),
    critMultBonus: critMult > 0 ? Math.max(0, +(capCritMultiplier(1 + critMult) - 1).toFixed(4)) : 0,
    extraPierce: Math.min(3, extraPierce),
    extraBounces: Math.min(3, extraBounces),
    elementalPotencyPct: Math.min(0.75, Math.max(0, +elementalPotencyPct.toFixed(4))),
    abilityCooldownMult: Math.max(0.65, Math.min(1.25, +abilityCdMult.toFixed(3))),
    manaCostMult: Math.max(0.72, Math.min(1.4, +manaCostMult.toFixed(3))),
    goldBonusPct: Math.min(0.65, +(rpg.goldBonusPct + item.goldBonusPct + cls.goldBonusPct).toFixed(4)),
    invulnBonusSec: Math.max(-0.1, Math.min(0.5, +invulnBonusSec.toFixed(3))),
    extraDamageTaken: item.extraDamageTaken,
    critManaRefund: Math.min(10, critManaRefund),
    turretFireRateMult: Math.min(1.4, +turretFireRateMult.toFixed(3)),
    turretLifeMult: Math.min(1.5, +turretLifeMult.toFixed(3)),
    activeSpecializations: specs,
    activeWeaponFamily: activeFamily,
    activeFamilyRank: famRank,
    itemBonuses: item,
    synergyMatrix,
  };
}
