/**
 * Persistent RPG Character Engine (Block 1):
 * - Level & XP progression (+2 Attribute Points per level + level history)
 * - 5 Attributes (strength, dexterity, intellect, vigor, luck) with diminishing-return curves
 * - 3 Factions (iron_forge, sigil_conclave, abyss_scavengers) clamped [-100..+100] with real rank bonuses
 * - Idempotent live stat synchronization onto PlayerEntity
 * Headless-safe and deterministic (zero DOM dependencies).
 */
import { computeAttributeCurve, computeLuckRarityShift, RPG_BALANCE } from '../../data/balance';
import { DEFAULT_RPG_CLASS_ID } from '../../data/classes';
import {
  isRpgAbilityModId,
  isRpgAttributeId,
  isRpgFactionId,
  resolveFactionRank,
  RPG_FACTION_META,
  WEAPON_FAMILY_IDS,
  xpRequiredForNextLevel,
  type FactionRankId,
  type RpgAbilityModId,
  type RpgAttributeId,
  type RpgAttributes,
  type RpgFactionId,
  type RpgFactions,
  type RpgProfileV4,
  type RpgWeaponMasteryState,
} from '../../data/rpgCore';
import type { PlayerEntity } from '../types';
import { invalidatePlayerStatCache } from '../combat/playerStatCache';
import { computeAvailableSkillPoints, computeClassSkillModifiers } from './rpgClasses';
import { sanitizeRuneInventory } from './blacksmithCrafting';
import { createDefaultCampaignState, createDefaultFactionRanks } from './campaignMapGenerator';
import { cloneEquipmentState, computeEquipmentModifiers, createStarterEquipmentLoadout } from './rpgEquipment';

export interface RpgDerivedBonuses {
  baseDamagePct: number;
  meleeDamagePct: number;
  knockbackPct: number;
  fireRatePct: number;
  moveSpeedPct: number;
  dashCooldownMult: number;
  critChanceBonus: number;
  maxManaBonus: number;
  manaRegenBonus: number;
  elementalPotencyPct: number;
  maxHpBonus: number;
  healEfficiencyPct: number;
  invulnBonusSec: number;
  lootRarityShift: number;
  goldBonusPct: number;
  secretChanceBonus: number;
  blacksmithDiscountPct: number;
  healerDiscountPct: number;
  rerollDiscountPct: number;
  factionRanks: Record<RpgFactionId, FactionRankId>;
}

export interface XpGainResult {
  profile: RpgProfileV4;
  xpAdded: number;
  levelsGained: number;
  pointsGained: number;
  skillPointsGained: number;
  newLevel: number;
}

export function createEmptyAttributes(): RpgAttributes {
  return { strength: 0, dexterity: 0, intellect: 0, vigor: 0, luck: 0 };
}

export function createEmptyFactions(): RpgFactions {
  return { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 };
}

export function createEmptyMasteries(): RpgWeaponMasteryState {
  const out = {} as RpgWeaponMasteryState;
  for (let i = 0; i < WEAPON_FAMILY_IDS.length; i++) {
    out[WEAPON_FAMILY_IDS[i]] = { xp: 0, rank: 0, kills: 0 };
  }
  return out;
}

export function createEmptyRpgProfile(): RpgProfileV4 {
  const equip = createStarterEquipmentLoadout();
  return {
    version: 4,
    level: 1,
    xp: 0,
    totalXp: 0,
    unspentPoints: 0,
    attributes: createEmptyAttributes(),
    factions: createEmptyFactions(),
    masteries: createEmptyMasteries(),
    selectedAbilityMod: 'pulse_standard',
    selectedClassId: DEFAULT_RPG_CLASS_ID,
    skillPointsAvailable: 1,
    unlockedSkills: {},
    activeSpecBranchByClass: {},
    levelHistory: [{ level: 1, totalXp: 0 }],
    equippedGear: equip.equippedGear,
    gearInventory: equip.gearInventory,
    craftMaterials: equip.craftMaterials,
    runeInventory: {},
    lockedGearUids: [],
    unlockedForgeRecipes: [],
    campaignState: createDefaultCampaignState(),
    activeContracts: [],
    factionRanks: createDefaultFactionRanks(),
    hubUnlocks: [],
    campaignDecisions: {},
    runs: 0,
    coopRuns: 0,
    bestStage: 0,
    bestRoom: 0,
    kills: 0,
    playSeconds: 0,
    daily: {},
  };
}

export function cloneRpgProfile(p: RpgProfileV4): RpgProfileV4 {
  const masteries = createEmptyMasteries();
  for (const fam of WEAPON_FAMILY_IDS) {
    const entry = p.masteries?.[fam];
    if (entry) {
      masteries[fam] = { xp: entry.xp, rank: entry.rank, kills: entry.kills };
    }
  }
  const equip = cloneEquipmentState(p);
  return {
    ...p,
    attributes: { ...(p.attributes ?? createEmptyAttributes()) },
    factions: { ...(p.factions ?? createEmptyFactions()) },
    masteries,
    unlockedSkills: { ...(p.unlockedSkills ?? {}) },
    activeSpecBranchByClass: { ...(p.activeSpecBranchByClass ?? {}) },
    levelHistory: (p.levelHistory ?? []).map((m) => ({ ...m })),
    equippedGear: equip.equippedGear,
    gearInventory: equip.gearInventory,
    craftMaterials: equip.craftMaterials,
    runeInventory: sanitizeRuneInventory(p.runeInventory),
    lockedGearUids: [...(p.lockedGearUids ?? [])],
    unlockedForgeRecipes: [...(p.unlockedForgeRecipes ?? [])],
    ...(p.campaignState
      ? {
          campaignState: {
            ...p.campaignState,
            unlockedActIds: [...p.campaignState.unlockedActIds],
            completedActIds: [...p.campaignState.completedActIds],
            actBossesDefeated: [...p.campaignState.actBossesDefeated],
            activeEndgameModifiers: [...p.campaignState.activeEndgameModifiers],
            claimedContractHistory: [...p.campaignState.claimedContractHistory],
            completedContractIds: [...p.campaignState.completedContractIds],
            discoveredRegions: [...p.campaignState.discoveredRegions],
            discoveredAffixes: [...p.campaignState.discoveredAffixes],
            expeditionLog: p.campaignState.expeditionLog.map((e) => ({ ...e })),
          },
        }
      : {}),
    ...(p.activeContracts ? { activeContracts: p.activeContracts.map((c) => ({ ...c })) } : {}),
    ...(p.factionRanks
      ? {
          factionRanks: Object.fromEntries(
            Object.entries(p.factionRanks).map(([k, v]) => [
              k,
              { ...v, unlockedMilestones: [...v.unlockedMilestones] },
            ]),
          ),
        }
      : {}),
    ...(p.hubUnlocks ? { hubUnlocks: [...p.hubUnlocks] } : {}),
    ...(p.campaignDecisions ? { campaignDecisions: { ...p.campaignDecisions } } : {}),
    daily: { ...(p.daily ?? {}) },
  };
}

/** Pure: grants RPG XP, triggers level-ups (+2 Attribute Points and +1 Skill Point each), and records level history. */
export function grantRpgXp(prev: RpgProfileV4, amount: number): XpGainResult {
  const safeXp = Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
  const next = cloneRpgProfile(prev);
  if (safeXp <= 0) {
    return {
      profile: next,
      xpAdded: 0,
      levelsGained: 0,
      pointsGained: 0,
      skillPointsGained: 0,
      newLevel: next.level,
    };
  }

  next.totalXp += safeXp;
  next.xp += safeXp;

  let levelsGained = 0;
  while (next.level < RPG_BALANCE.maxLevel) {
    const req = xpRequiredForNextLevel(next.level);
    if (next.xp < req) break;
    next.xp -= req;
    next.level += 1;
    levelsGained += 1;
    next.unspentPoints += RPG_BALANCE.attributePointsPerLevel;
    next.levelHistory.push({ level: next.level, totalXp: next.totalXp });
  }
  if (next.level >= RPG_BALANCE.maxLevel) {
    next.xp = 0;
  }
  next.skillPointsAvailable = computeAvailableSkillPoints(next.level, next.unlockedSkills, next.selectedClassId);

  return {
    profile: next,
    xpAdded: safeXp,
    levelsGained,
    pointsGained: levelsGained * RPG_BALANCE.attributePointsPerLevel,
    skillPointsGained: levelsGained,
    newLevel: next.level,
  };
}

/** Pure: safely allocates unspent points into one of the 5 RPG attributes. Never overspends or goes negative. */
export function allocateAttributePoint(
  prev: RpgProfileV4,
  attr: RpgAttributeId,
  count = 1,
): { ok: boolean; profile: RpgProfileV4 } {
  if (!isRpgAttributeId(attr)) return { ok: false, profile: prev };
  const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
  if (safeCount <= 0 || prev.unspentPoints < safeCount) {
    return { ok: false, profile: prev };
  }
  const current = prev.attributes[attr] ?? 0;
  if (current + safeCount > RPG_BALANCE.maxAttributePointsPerStat) {
    return { ok: false, profile: prev };
  }
  const next = cloneRpgProfile(prev);
  next.unspentPoints -= safeCount;
  next.attributes[attr] = current + safeCount;
  return { ok: true, profile: next };
}

/** Pure: adjusts reputation for one of the 3 factions, clamping strictly to [-100, +100]. */
export function adjustFactionReputation(
  prev: RpgProfileV4,
  factionId: RpgFactionId,
  delta: number,
): {
  profile: RpgProfileV4;
  previousRank: FactionRankId;
  newRank: FactionRankId;
  value: number;
} {
  const next = cloneRpgProfile(prev);
  if (!isRpgFactionId(factionId) || !Number.isFinite(delta)) {
    const cur = next.factions.iron_forge;
    const rank = resolveFactionRank(cur);
    return { profile: next, previousRank: rank, newRank: rank, value: cur };
  }
  const oldVal = next.factions[factionId] ?? 0;
  const previousRank = resolveFactionRank(oldVal);
  const clamped = Math.max(
    RPG_BALANCE.factionMin,
    Math.min(RPG_BALANCE.factionMax, Math.round(oldVal + delta)),
  );
  next.factions[factionId] = clamped;
  const newRank = resolveFactionRank(clamped);
  return { profile: next, previousRank, newRank, value: clamped };
}

/** Pure: switches selected active ability modifier if valid. */
export function setSelectedAbilityMod(prev: RpgProfileV4, modId: RpgAbilityModId): RpgProfileV4 {
  if (!isRpgAbilityModId(modId)) return prev;
  const next = cloneRpgProfile(prev);
  next.selectedAbilityMod = modId;
  return next;
}

/**
 * Pure: computes bounded mechanical RPG bonuses from all 5 attributes (diminishing returns)
 * combined with the active rank modifiers of the 3 factions.
 */
export function computeRpgDerivedBonuses(profile: RpgProfileV4): RpgDerivedBonuses {
  const a = profile.attributes;
  const cfg = RPG_BALANCE.attributes;

  const forgeRank = resolveFactionRank(profile.factions.iron_forge);
  const conclaveRank = resolveFactionRank(profile.factions.sigil_conclave);
  const abyssRank = resolveFactionRank(profile.factions.abyss_scavengers);

  const forgeBonus = RPG_FACTION_META.iron_forge.rankBonuses[forgeRank];
  const conclaveBonus = RPG_FACTION_META.sigil_conclave.rankBonuses[conclaveRank];
  const abyssBonus = RPG_FACTION_META.abyss_scavengers.rankBonuses[abyssRank];

  const strBaseDmg = computeAttributeCurve(
    a.strength,
    cfg.strength.baseDamagePerPt,
    cfg.strength.baseDamageSoftPt,
    cfg.strength.baseDamageCap,
  );
  const strMeleeDmg = computeAttributeCurve(
    a.strength,
    cfg.strength.meleeDamagePerPt,
    cfg.strength.meleeDamageSoftPt,
    cfg.strength.meleeDamageCap,
  );
  const strKnock = computeAttributeCurve(
    a.strength,
    cfg.strength.knockbackPerPt,
    cfg.strength.knockbackSoftPt,
    cfg.strength.knockbackCap,
  );

  const dexFireRate = computeAttributeCurve(
    a.dexterity,
    cfg.dexterity.fireRatePerPt,
    cfg.dexterity.fireRateSoftPt,
    cfg.dexterity.fireRateCap,
  );
  const dexMove = computeAttributeCurve(
    a.dexterity,
    cfg.dexterity.moveSpeedPerPt,
    cfg.dexterity.moveSpeedSoftPt,
    cfg.dexterity.moveSpeedCap,
  );
  const dexDashCd = computeAttributeCurve(
    a.dexterity,
    cfg.dexterity.dashCdPerPt,
    cfg.dexterity.dashCdSoftPt,
    cfg.dexterity.dashCdCap,
  );
  const dexCrit = computeAttributeCurve(
    a.dexterity,
    cfg.dexterity.critChancePerPt,
    cfg.dexterity.critChanceSoftPt,
    cfg.dexterity.critChanceCap,
  );

  const intMana = Math.round(
    computeAttributeCurve(a.intellect, cfg.intellect.maxManaPerPt, cfg.intellect.maxManaSoftPt, cfg.intellect.maxManaCap),
  );
  const intRegen = computeAttributeCurve(
    a.intellect,
    cfg.intellect.manaRegenPerPt,
    cfg.intellect.manaRegenSoftPt,
    cfg.intellect.manaRegenCap,
  );
  const intElemental = computeAttributeCurve(
    a.intellect,
    cfg.intellect.elementalPotencyPerPt,
    cfg.intellect.elementalPotencySoftPt,
    cfg.intellect.elementalPotencyCap,
  );

  const vigHp = Math.floor(
    computeAttributeCurve(a.vigor, cfg.vigor.maxHpPerPt, cfg.vigor.maxHpSoftPt, cfg.vigor.maxHpCap),
  );
  const vigHeal = computeAttributeCurve(
    a.vigor,
    cfg.vigor.healEfficiencyPerPt,
    cfg.vigor.healEfficiencySoftPt,
    cfg.vigor.healEfficiencyCap,
  );
  const vigInvuln = computeAttributeCurve(
    a.vigor,
    cfg.vigor.invulnSecPerPt,
    cfg.vigor.invulnSecSoftPt,
    cfg.vigor.invulnSecCap,
  );

  const luckCrit = computeAttributeCurve(
    a.luck,
    cfg.luck.critChancePerPt,
    cfg.luck.critChanceSoftPt,
    cfg.luck.critChanceCap,
  );
  const luckGold = computeAttributeCurve(
    a.luck,
    cfg.luck.goldBonusPerPt,
    cfg.luck.goldBonusSoftPt,
    cfg.luck.goldBonusCap,
  );
  const luckSecret = computeAttributeCurve(
    a.luck,
    cfg.luck.secretChancePerPt,
    cfg.luck.secretChanceSoftPt,
    cfg.luck.secretChanceCap,
  );

  return {
    baseDamagePct: +(strBaseDmg + forgeBonus.physicalDamagePct).toFixed(4),
    meleeDamagePct: +(strMeleeDmg + forgeBonus.physicalDamagePct).toFixed(4),
    knockbackPct: strKnock,
    fireRatePct: dexFireRate,
    moveSpeedPct: dexMove,
    dashCooldownMult: +(1 - dexDashCd).toFixed(4),
    critChanceBonus: +(dexCrit + luckCrit).toFixed(4),
    maxManaBonus: intMana,
    manaRegenBonus: +intRegen.toFixed(2),
    elementalPotencyPct: +(intElemental + conclaveBonus.elementalPotencyPct).toFixed(4),
    maxHpBonus: vigHp,
    healEfficiencyPct: vigHeal,
    invulnBonusSec: +vigInvuln.toFixed(3),
    lootRarityShift: computeLuckRarityShift(a.luck, abyssBonus.lootRarityBonus),
    goldBonusPct: luckGold,
    secretChanceBonus: +(luckSecret + abyssBonus.secretChanceBonus).toFixed(4),
    blacksmithDiscountPct: forgeBonus.blacksmithDiscountPct,
    healerDiscountPct: conclaveBonus.healerDiscountPct,
    rerollDiscountPct: abyssBonus.rerollDiscountPct,
    factionRanks: {
      iron_forge: forgeRank,
      sigil_conclave: conclaveRank,
      abyss_scavengers: abyssRank,
    },
  };
}

/**
 * Idempotently syncs persistent RPG stat bonuses (HP, Mana, Mana Regen, Dash Speed) onto a PlayerEntity
 * by diffing against previously applied deltas so live mid-run attribute allocation never double-stacks.
 */
export function syncRpgBonusesToPlayer(player: PlayerEntity, profile: RpgProfileV4): RpgDerivedBonuses {
  const bonuses = computeRpgDerivedBonuses(profile);
  const classMods = computeClassSkillModifiers(profile);
  const prev = player.rpgApplied ?? { maxHp: 0, maxMana: 0, manaRegen: 0 };

  const targetMaxHpBonus = bonuses.maxHpBonus + classMods.maxHpBonus;
  const dHp = targetMaxHpBonus - prev.maxHp;
  if (dHp !== 0) {
    player.stats.maxHp = Math.max(2, player.stats.maxHp + dHp);
    player.maxHp = player.stats.maxHp;
    if (dHp > 0) {
      player.hp = Math.min(player.maxHp, player.hp + dHp);
    } else {
      player.hp = Math.min(player.hp, player.maxHp);
    }
    player.trailHp = Math.min(player.maxHp, Math.max(player.trailHp, player.hp));
  }

  const dMana = bonuses.maxManaBonus - prev.maxMana;
  if (dMana !== 0) {
    player.stats.maxMana = Math.max(40, player.stats.maxMana + dMana);
    player.maxMana = player.stats.maxMana;
    if (dMana > 0) {
      player.mana = Math.min(player.maxMana, player.mana + dMana);
    } else {
      player.mana = Math.min(player.mana, player.maxMana);
    }
  }

  const targetRegenBonus = +(bonuses.manaRegenBonus + classMods.manaRegenBonus).toFixed(3);
  const dRegen = +(targetRegenBonus - prev.manaRegen).toFixed(3);
  if (dRegen !== 0) {
    player.stats.manaRegen = Math.max(1.0, +(player.stats.manaRegen + dRegen).toFixed(2));
  }

  player.rpgApplied = {
    maxHp: targetMaxHpBonus,
    maxMana: bonuses.maxManaBonus,
    manaRegen: targetRegenBonus,
  };
  player.rpgBonuses = bonuses;
  player.classId = classMods.classId;
  player.classSkillMods = classMods;
  player.equipmentMods = computeEquipmentModifiers(profile);
  invalidatePlayerStatCache(player, 'build');
  return bonuses;
}
