/**
 * Pure builders for `HudRpgSnapshot` and `HudActRouteSnapshot` consumed by `worldHudSnapshot.ts`.
 * Matches `src/core/hudTypes.ts` exactly while keeping `worldHudSnapshot.ts` compact.
 */
import { CLASS_MAP, DEFAULT_RPG_CLASS_ID, isRpgClassId } from '../../data/classes';
import {
  FACTION_RANK_META,
  resolveFactionRank,
  RPG_FACTION_IDS,
  RPG_FACTION_META,
  WEAPON_FAMILY_IDS,
  xpRequiredForNextLevel,
} from '../../data/rpgCore';
import { WEAPON_AFFIX_MAP } from '../../data/rpgItemization';
import { WEAPON_FAMILY_META } from '../../data/rpgMasteries';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getHubServiceCostMultiplier } from '../../systems/factionWorldState';
import {
  getEffectiveClassSkillCooldown,
  getEffectiveClassSkillManaCost,
} from '../../systems/skills/skillCombatHooks';
import type {
  HudActRouteNode,
  HudActRouteSnapshot,
  HudRpgFactionEntry,
  HudRpgMasteryEntry,
  HudRpgSnapshot,
  PlayerEntity,
} from '../types';
import { campaignProfileOf } from '../net/hostCampaign';
import type { World } from '../World';
import { findNearRouteDoor } from '../world/runDoors';
import {
  computeBuildCombatSnapshot,
  getUnlockedAbilityMods,
  nextMasteryThreshold,
} from './rpgBuilds';
import { computeRpgDerivedBonuses } from './rpgCharacter';
import { computeAvailableSkillPoints, resolveActiveBranchForClass } from './rpgClasses';
import { sanitizeRuneInventory } from './blacksmithCrafting';
import { ensureCampaignProfile } from './campaignAndContracts';
import { cloneEquipmentState, computeEquipmentModifiers } from './rpgEquipment';
import { evaluateActiveRelicSets, formatWeaponItemTitle } from './rpgItemization';

function describeFactionBonus(id: HudRpgFactionEntry['id'], rank: HudRpgFactionEntry['rank']): string {
  if (id === 'iron_forge') {
    if (rank === 'exalted') return '-20% Forja · +6% daño físico';
    if (rank === 'allied') return '-12% Forja · +3% daño físico';
    if (rank === 'hostile') return 'Hostil (sin descuento de Forja)';
    return 'Neutral (sin modificador)';
  }
  if (id === 'sigil_conclave') {
    if (rank === 'exalted') return '-20% Curandero · +12% poder elemental';
    if (rank === 'allied') return '-12% Curandero · +6% poder elemental';
    if (rank === 'hostile') return 'Hostil (sin descuento de Curandero)';
    return 'Neutral (sin modificador)';
  }
  if (rank === 'exalted') return '-22% Reroll · +12% salas secretas · +6% botín';
  if (rank === 'allied') return '-12% Reroll · +6% salas secretas · +3% botín';
  if (rank === 'hostile') return 'Hostil (sin ventaja de contrabando)';
  return 'Neutral (sin modificador)';
}

export function buildHudRpgSnapshot(world: World, player: PlayerEntity): HudRpgSnapshot {
  const profile = world.rpgProfile;
  const bonuses = computeRpgDerivedBonuses(profile);
  const build = player.buildSnapshot ?? computeBuildCombatSnapshot(player, profile);
  const selectedClassId = isRpgClassId(profile.selectedClassId) ? profile.selectedClassId : DEFAULT_RPG_CLASS_ID;
  const classDef = CLASS_MAP[selectedClassId];
  const classCdMax = getEffectiveClassSkillCooldown(world, player);
  const classCdRem = Math.max(0, player.classSkillCooldownTimer ?? 0);
  const classSkillReadyPct = classCdMax > 0 ? Math.max(0, Math.min(1, 1 - classCdRem / classCdMax)) : 1;
  const classBuffReadyLabel =
    (player.aegisReflectTimer ?? 0) > 0
      ? 'ÉGIDA'
      : (player.predatorBuffTimer ?? 0) > 0
        ? 'EMBOSCADA'
        : (player.classOrbitalTimer ?? 0) > 0
          ? 'ÓRBITA'
          : (player.classShieldCharges ?? 0) > 0
            ? `ESC×${player.classShieldCharges}`
            : null;

  const campaign = campaignProfileOf(world);
  const factions: HudRpgFactionEntry[] = RPG_FACTION_IDS.map((id) => {
    const rep = campaign.factions[id] ?? 0;
    const rank = resolveFactionRank(rep);
    const meta = RPG_FACTION_META[id];
    const rankMeta = FACTION_RANK_META[rank];
    return {
      id,
      name: meta.name,
      shortName: meta.shortName,
      glyph: meta.glyph,
      accentColor: meta.accentColor,
      reputation: rep,
      rank,
      rankLabel: rankMeta.label,
      rankColor: rankMeta.color,
      bonusLabel: describeFactionBonus(id, rank),
    };
  });

  const masteries: HudRpgMasteryEntry[] = WEAPON_FAMILY_IDS.map((family) => {
    const entry = profile.masteries[family] ?? { xp: 0, rank: 0, kills: 0 };
    const meta = WEAPON_FAMILY_META[family];
    const nextXp = nextMasteryThreshold(entry.rank);
    const activePerk =
      entry.rank >= 5
        ? meta.rankPerks[5]
        : entry.rank >= 3
          ? meta.rankPerks[3]
          : entry.rank >= 1
            ? meta.rankPerks[1]
            : `Rango 1 (${nextXp ?? 60} XP): ${meta.rankPerks[1]}`;
    return {
      family,
      name: meta.name,
      glyph: meta.glyph,
      accentColor: meta.accentColor,
      xp: entry.xp,
      nextXp,
      rank: entry.rank,
      kills: entry.kills,
      activePerk,
    };
  });

  const activeRelicSets = evaluateActiveRelicSets(player.relics).map((s) => ({
    id: s.id,
    name: s.name,
    glyph: s.glyph,
    accentColor: s.accentColor,
    ownedPieces: s.ownedPieces,
    totalPieces: s.totalPieces,
    unlockedThresholds: [...s.unlockedThresholds],
    activeSummaries: [...s.activeSummaries],
  }));

  const weaponItems: HudRpgSnapshot['weaponItems'] = {};
  for (const wId of player.unlockedWeapons) {
    const item = player.weaponItems?.[wId];
    const baseName = WEAPON_META_MAP[wId].label;
    if (!item) {
      weaponItems[wId] = {
        displayTitle: baseName,
        tier: 'common',
        affixLabels: [],
        originLabel: 'Estándar',
      };
      continue;
    }
    const affixLabels: string[] = [];
    let curseNote: string | undefined;
    for (const afId of item.affixes) {
      const def = WEAPON_AFFIX_MAP[afId];
      if (!def) continue;
      affixLabels.push(`${def.label} (${def.shortDesc})`);
      if (def.curseCostDesc && !item.cursePurified) {
        curseNote = def.curseCostDesc;
      }
    }
    weaponItems[wId] = {
      displayTitle: formatWeaponItemTitle(wId, item),
      tier: item.tier,
      affixLabels,
      curseNote,
      originLabel: item.originLabel,
      evolvedTitle: item.evolvedTitle,
    };
  }

  const gearState = cloneEquipmentState(profile);
  const gearMods = computeEquipmentModifiers(profile);
  const cleanCamp = ensureCampaignProfile(campaign);
  return {
    level: profile.level,
    xp: profile.xp,
    xpToNext: xpRequiredForNextLevel(profile.level),
    totalXp: profile.totalXp,
    unspentPoints: profile.unspentPoints,
    attributes: { ...profile.attributes },
    bonuses: {
      baseDamagePct: Math.round(bonuses.baseDamagePct * 100),
      meleeDamagePct: Math.round(bonuses.meleeDamagePct * 100),
      knockbackPct: Math.round(bonuses.knockbackPct * 100),
      fireRatePct: Math.round(bonuses.fireRatePct * 100),
      moveSpeedPct: Math.round(bonuses.moveSpeedPct * 100),
      critChancePct: Math.round(bonuses.critChanceBonus * 100),
      maxManaBonus: bonuses.maxManaBonus,
      manaRegenBonus: bonuses.manaRegenBonus,
      elementalPotencyPct: Math.round(bonuses.elementalPotencyPct * 100),
      maxHpBonus: bonuses.maxHpBonus,
      goldBonusPct: Math.round(bonuses.goldBonusPct * 100),
      lootRarityPct: Math.round(bonuses.lootRarityShift * 100),
      secretChancePct: Math.round(bonuses.secretChanceBonus * 100),
      blacksmithDiscountPct: Math.round(bonuses.blacksmithDiscountPct * 100),
      healerDiscountPct: Math.round(bonuses.healerDiscountPct * 100),
      rerollDiscountPct: Math.round(bonuses.rerollDiscountPct * 100),
    },
    factions,
    masteries,
    selectedAbilityMod: profile.selectedAbilityMod,
    unlockedAbilityMods: getUnlockedAbilityMods(profile).map((m) => m.id),
    activeSpecializations: build.activeSpecializations.map((spec) => ({
      id: spec.id,
      name: spec.name,
      glyph: spec.glyph,
      accentColor: spec.accentColor,
      mechanicSummary: spec.mechanicSummary,
      tradeoffSummary: spec.tradeoffSummary,
    })),
    activeRelicSets,
    weaponItems,
    levelUpBanner: world.rpgLevelUpBanner
      ? { level: world.rpgLevelUpBanner.level, pointsGained: world.rpgLevelUpBanner.pointsGained }
      : null,
    selectedClassId,
    className: classDef.name,
    classGlyph: classDef.glyph,
    classAccentColor: classDef.accentColor,
    classActiveSkillName: classDef.activeSkill.name,
    classActiveSkillShort: classDef.activeSkill.shortLabel,
    classActiveSkillManaCost: getEffectiveClassSkillManaCost(world, player),
    classSkillReadyPct,
    classSkillCooldownSec: +classCdRem.toFixed(1),
    classShieldCharges: player.classShieldCharges ?? 0,
    classBuffReadyLabel,
    skillPointsAvailable: computeAvailableSkillPoints(profile.level, profile.unlockedSkills, selectedClassId),
    unlockedSkills: { ...profile.unlockedSkills },
    activeSpecBranchId: resolveActiveBranchForClass(profile.unlockedSkills, selectedClassId),
    equipment: {
      equippedGear: gearState.equippedGear,
      gearInventory: gearState.gearInventory,
      craftMaterials: gearState.craftMaterials,
      runeInventory: sanitizeRuneInventory(profile.runeInventory),
      lockedGearUids: [...(profile.lockedGearUids ?? [])],
      blacksmithDiscountPct: (() => {
        const allyDiscount = +(1 - getHubServiceCostMultiplier(profile, 'iron_forge')).toFixed(2);
        return allyDiscount > 0 ? Math.max(bonuses.blacksmithDiscountPct, allyDiscount) : bonuses.blacksmithDiscountPct;
      })(),
      modifiers: {
        damagePct: gearMods.damagePct,
        fireRatePct: gearMods.fireRatePct,
        critChanceBonus: gearMods.critChanceBonus,
        cdrPct: gearMods.cdrPct,
        mitigationPct: gearMods.mitigationPct,
        moveSpeedPct: gearMods.moveSpeedPct,
        tagCounts: gearMods.tagCounts,
        equippedCount: gearMods.equippedCount,
      },
    },
    synergyMatrix: build.synergyMatrix,
    campaignState: cleanCamp.campaignState,
    activeContracts: cleanCamp.activeContracts,
    factionRanks: cleanCamp.factionRanks,
    hubUnlocks: cleanCamp.hubUnlocks,
    campaignDecisions: cleanCamp.campaignDecisions,
    unlockedForgeRecipes: [...(ensureCampaignProfile(profile).unlockedForgeRecipes ?? [])],
  };
}

export function buildHudActRouteSnapshot(world: World, player: PlayerEntity): HudActRouteSnapshot | undefined {
  const graph = world.route.actGraph;
  if (!graph) return undefined;
  const doors = world.room.routeDoors ?? [];
  const near = world.room.exitGate.unlocked ? findNearRouteDoor(player, doors) : null;
  const visitedSet = new Set(world.route.visitedNodeIds);
  const reachableNextIds = new Set(doors.map((d) => d.targetNodeId));

  const nodes: HudActRouteNode[] = graph.nodes.map((n) => ({
    id: n.id,
    depth: n.depth,
    lane: n.lane,
    kind: n.kind,
    rewardKind: n.rewardKind,
    riskSkulls: n.riskSkulls,
    label: n.label,
    nextNodeIds: n.nextNodeIds,
    visited: visitedSet.has(n.id),
    current: n.id === world.route.currentNodeId,
    reachableNext: reachableNextIds.has(n.id),
  }));

  let doorVote: HudActRouteSnapshot['doorVote'] = null;
  if (world.doorVote?.active) {
    const counts: Record<string, number> = {};
    for (const votedId of Object.values(world.doorVote.votesBySlot)) {
      counts[votedId] = (counts[votedId] ?? 0) + 1;
    }
    doorVote = {
      active: true,
      timeLeftSec: Number(world.doorVote.timeLeftSec.toFixed(1)),
      votesBySlot: { ...world.doorVote.votesBySlot },
      hostSlot: world.doorVote.hostSlot,
      options: doors.map((d) => ({
        id: d.id,
        label: d.label,
        glyph: d.glyph,
        accentColor: d.accentColor,
        votes: counts[d.id] ?? 0,
      })),
    };
  }

  return {
    stageNumber: graph.stageNumber,
    biomeName: graph.biomeName,
    bossName: graph.bossName,
    currentNodeId: world.route.currentNodeId,
    nodes,
    biomeHistory: world.route.biomeHistory.map((b) => ({
      stage: b.stage,
      biomeId: b.biomeId,
      biomeName: b.biomeName,
      factionAffinity: b.factionAffinity,
    })),
    nearDoor: near
      ? {
          id: near.id,
          label: near.label,
          sublabel: near.sublabel,
          glyph: near.glyph,
          accentColor: near.accentColor,
          riskSkulls: near.riskSkulls,
          direction: near.direction,
        }
      : null,
    doorVote,
  };
}
