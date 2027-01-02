/**
 * Tactical Contracts Engine: deterministic board rotation (`SeededRng`), max-2 active management,
 * anti-exploit single-claim payouts, and EventBus real-combat progress tracking (strictly ignoring City-Hub).
 * Pure headless TypeScript (zero DOM).
 */
import { ARENA_BOSS_CATALOG } from '../../data/arenaBosses';
import { CAMPAIGN_ACTS, getCampaignActById } from '../../data/campaignActs';
import { EXPEDITION_STAGES_PER_ACT } from '../../data/expeditionStages';
import { CROSSROADS_OPTION_MAP } from '../../data/campaignWorldLore';
import {
  HUB_FACTION_MAP,
  TACTICAL_CONTRACT_MAP,
  TACTICAL_CONTRACTS,
  type TacticalContractDef,
} from '../../data/factionContracts';
import type { RpgProfileV4 } from '../../data/rpgCore';
import { SeededRng } from '../../engine/SeededRng';
import type { World } from '../World';
import { grantCraftMaterials, grantRuneToInventory } from './blacksmithCrafting';
import { MAX_ACTIVE_CONTRACTS, sanitizeCampaignProfileExtensions } from './campaignSanitizer';
import {
  applyFactionStandingDelta,
  ensureCampaignProfile,
  getWorldCampaignContext,
  recordCampaignActCompletion,
} from './campaignAndContracts';
import { updateCachedRpgProfile } from './rpgPersistence';

const boundWorlds = new WeakSet<World>();

export type CampaignProfileReadView = Partial<
  Pick<RpgProfileV4, 'factions' | 'campaignState' | 'activeContracts' | 'factionRanks' | 'hubUnlocks' | 'campaignDecisions'>
>;

export function getAvailableContractOffers(
  profile: CampaignProfileReadView,
  boardSeed = 'CITADEL',
): TacticalContractDef[] {
  const clean = sanitizeCampaignProfileExtensions(
    profile as unknown as Record<string, unknown>,
    profile.factions,
  );
  const cs = clean.campaignState!;
  const unlockedSet = new Set(cs.unlockedActIds);
  const maxActOrder = CAMPAIGN_ACTS.reduce((mx, a) => (unlockedSet.has(a.id) ? Math.max(mx, a.order) : mx), 1);
  const completedIds = new Set(cs.completedContractIds);
  const activeIds = new Set((clean.activeContracts ?? []).map((c) => c.contractId));
  const claimedInRotation = new Set(cs.claimedContractHistory);

  const eligible = TACTICAL_CONTRACTS.filter((c) => {
    if (c.minActOrder > maxActOrder) return false;
    if (c.prerequisiteContractId && !completedIds.has(c.prerequisiteContractId)) return false;
    if (activeIds.has(c.id)) return false;
    if (claimedInRotation.has(`${cs.contractBoardRotation}:${c.id}`)) return false;
    if (c.isReconciliation) {
      const rep = clean.factionRanks?.[c.factionId]?.reputation ?? 0;
      return rep < 10;
    }
    return true;
  });

  const rng = new SeededRng(`${boardSeed}:contracts:rot${cs.contractBoardRotation}:rr${cs.contractRerollsUsed}`);
  const pool = [...eligible];
  rng.shuffle(pool);
  return pool.slice(0, 4);
}

export function getMaxContractRerollsPerRotation(profile: CampaignProfileReadView): number {
  let maxRerolls = 1;
  const unlocks = profile.hubUnlocks ?? [];
  if (unlocks.includes('service_forge_reroll')) maxRerolls += 1;
  if (unlocks.includes('service_abyss_reroll')) maxRerolls += 1;
  for (const decId of Object.values(profile.campaignDecisions ?? {})) {
    maxRerolls += CROSSROADS_OPTION_MAP[decId]?.ruleEffect.extraContractRerolls ?? 0;
  }
  return maxRerolls;
}

export function acceptContract(
  profile: RpgProfileV4,
  contractId: string,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const def = TACTICAL_CONTRACT_MAP[contractId];
  if (!def) return { ok: false, profile, reason: 'Contrato inexistente.' };
  const next = ensureCampaignProfile(profile);
  const cs = next.campaignState!;
  const active = next.activeContracts!;
  if (active.length >= MAX_ACTIVE_CONTRACTS) {
    return { ok: false, profile, reason: `Máximo ${MAX_ACTIVE_CONTRACTS} contratos activos simultáneos.` };
  }
  if (active.some((c) => c.contractId === contractId)) {
    return { ok: false, profile, reason: 'Este contrato ya está activo.' };
  }
  const claimKey = `${cs.contractBoardRotation}:${contractId}`;
  if (cs.claimedContractHistory.includes(claimKey)) {
    return { ok: false, profile, reason: 'Ya cobraste este contrato en la rotación actual.' };
  }
  if (def.prerequisiteContractId && !cs.completedContractIds.includes(def.prerequisiteContractId)) {
    return { ok: false, profile, reason: 'Requiere completar el contrato previo de la cadena.' };
  }
  active.push({
    contractId: def.id,
    factionId: def.factionId,
    progress: 0,
    target: def.targetCount,
    completed: false,
    claimed: false,
    acceptedRotation: cs.contractBoardRotation,
  });
  return { ok: true, profile: next };
}

export function abandonContract(profile: RpgProfileV4, contractId: string): { ok: boolean; profile: RpgProfileV4 } {
  const next = ensureCampaignProfile(profile);
  const before = next.activeContracts!.length;
  next.activeContracts = next.activeContracts!.filter((c) => c.contractId !== contractId);
  return { ok: next.activeContracts.length < before, profile: next };
}

export function rerollContractBoard(
  profile: RpgProfileV4,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const next = ensureCampaignProfile(profile);
  const cs = next.campaignState!;
  const maxRerolls = getMaxContractRerollsPerRotation(next);
  if (cs.contractRerollsUsed >= maxRerolls) {
    return { ok: false, profile, reason: `Sin rerolls disponibles (${maxRerolls} por rotación).` };
  }
  cs.contractRerollsUsed += 1;
  return { ok: true, profile: next };
}

export function claimCompletedContract(
  profile: RpgProfileV4,
  contractId: string,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const def = TACTICAL_CONTRACT_MAP[contractId];
  if (!def) return { ok: false, profile, reason: 'Contrato inválido.' };
  let next = ensureCampaignProfile(profile);
  const cs = next.campaignState!;
  const idx = next.activeContracts!.findIndex((c) => c.contractId === contractId);
  if (idx < 0) return { ok: false, profile, reason: 'Contrato no activo.' };
  const active = next.activeContracts![idx];
  const claimKey = `${active.acceptedRotation}:${contractId}`;
  if (active.claimed || cs.claimedContractHistory.includes(claimKey)) {
    return { ok: false, profile, reason: 'Recompensa ya cobrada.' };
  }
  if (!active.completed || active.progress < def.targetCount) {
    return { ok: false, profile, reason: 'Contrato aún incompleto.' };
  }

  cs.claimedContractHistory.push(claimKey);
  if (cs.claimedContractHistory.length > 120) cs.claimedContractHistory.shift();
  if (!cs.completedContractIds.includes(contractId)) cs.completedContractIds.push(contractId);
  next.activeContracts!.splice(idx, 1);

  next = applyFactionStandingDelta(next, def.factionId, def.reward.reputation);
  if (def.reward.rivalRepDelta && !def.isReconciliation) {
    const rival = HUB_FACTION_MAP[def.factionId].rivalFactionId;
    next = applyFactionStandingDelta(next, rival, def.reward.rivalRepDelta);
  }
  const rankEntry = next.factionRanks![def.factionId];
  if (rankEntry) rankEntry.contractsCompleted += 1;

  next = grantCraftMaterials(next, { slag_shard: def.reward.slagShard, rune_essence: def.reward.runeEssence });
  if (def.reward.grantRuneId) next = grantRuneToInventory(next, def.reward.grantRuneId, 1);
  if (def.reward.unlockRecipeId && !next.unlockedForgeRecipes!.includes(def.reward.unlockRecipeId)) {
    next.unlockedForgeRecipes!.push(def.reward.unlockRecipeId);
  }
  if (def.reward.unlockHubTag && !next.hubUnlocks!.includes(def.reward.unlockHubTag)) {
    next.hubUnlocks!.push(def.reward.unlockHubTag);
  }
  cs.contractBoardRotation += 1;
  cs.contractRerollsUsed = 0;
  return { ok: true, profile: next };
}

export function advanceActiveContracts(
  profile: RpgProfileV4,
  predicate: (def: TacticalContractDef) => boolean,
  amount = 1,
): { profile: RpgProfileV4; newlyCompletedIds: string[] } {
  if (amount <= 0) return { profile, newlyCompletedIds: [] };
  const next = ensureCampaignProfile(profile);
  const newlyCompletedIds: string[] = [];
  let changed = false;
  for (const active of next.activeContracts!) {
    if (active.completed || active.claimed) continue;
    const def = TACTICAL_CONTRACT_MAP[active.contractId];
    if (!def || !predicate(def)) continue;
    active.progress = Math.min(def.targetCount, active.progress + amount);
    changed = true;
    if (active.progress >= def.targetCount) {
      active.completed = true;
      newlyCompletedIds.push(def.id);
    }
  }
  return { profile: changed ? next : profile, newlyCompletedIds };
}

/** A guest's machine hears the same fight, and the contracts are of whoever leads the campaign. */
export function bindCampaignCombatTracker(world: World): void {
  if (boundWorlds.has(world)) return;
  boundWorlds.add(world);

  const commitProgress = (predicate: (def: TacticalContractDef) => boolean, amount = 1): void => {
    const ctx = getWorldCampaignContext(world);
    if (ctx.isHubMode) return;
    const res = advanceActiveContracts(world.rpgProfile, predicate, amount);
    if (res.profile !== world.rpgProfile) {
      world.rpgProfile = updateCachedRpgProfile(res.profile);
      for (const cid of res.newlyCompletedIds) {
        const title = TACTICAL_CONTRACT_MAP[cid]?.title ?? 'Contrato';
        world.spawnLocalFloatingText(world.player.x, world.player.y - 46, `✓ CONTRATO: ${title.toUpperCase()}`, '#fbbf24', 'callout', 1.12);
      }
    }
  };

  world.bus.on('playerDamaged', ({ amount }) => {
    if (world.netRole === 'client') return;
    const ctx = getWorldCampaignContext(world);
    if (!ctx.isHubMode && amount >= 2) ctx.heavyHitTakenThisRoom = true;
  });

  world.bus.on('enemyHit', ({ isReflexCrit }) => {
    if (world.netRole === 'client') return;
    const ctx = getWorldCampaignContext(world);
    if (ctx.isHubMode || !isReflexCrit) return;
    ctx.reflexCritsInRun += 1;
    commitProgress((def) => def.conditionKind === 'defeat_enemies_reflex_crit', 1);
  });

  world.bus.on('enemyKilled', ({ isElite, isBoss, enemyId }) => {
    if (world.netRole === 'client') return;
    const ctx = getWorldCampaignContext(world);
    if (ctx.isHubMode) return;
    const killed = world.enemies.find((e) => e.id === enemyId);
    if (isElite && killed?.activeAffix) {
      const next = ensureCampaignProfile(world.rpgProfile);
      if (!next.campaignState!.discoveredAffixes.includes(killed.activeAffix)) {
        next.campaignState!.discoveredAffixes.push(killed.activeAffix);
        world.rpgProfile = updateCachedRpgProfile(next);
      }
      commitProgress((def) => def.conditionKind === 'kill_elites_active_affix', 1);
    }
    if (isBoss) {
      ctx.bossDefeatedInRun = killed?.bossArchetype ?? 'boss';
      const healsUsed = world.player.roomCombatHealsUsed ?? 0;
      const act = getCampaignActById(ctx.actId);
      const curActOrder = act.order;
      // The connected acts also have bosses halfway. Only one of them closes the act.
      const closesAct = !world.runtime.worldRegion || (killed?.bossArchetype === act.bossId && !ARENA_BOSS_CATALOG.some((b) => b.name === killed.bossName));
      commitProgress((def) => {
        if (def.conditionKind === 'defeat_boss_max_one_heal') return healsUsed <= 1;
        if (def.conditionKind === 'defeat_act_boss') {
          return closesAct && (!def.targetActId || getCampaignActById(def.targetActId).order <= curActOrder);
        }
        return false;
      }, 1);
    }
  });

  world.bus.on('roomCleared', ({ isBossRoom }) => {
    if (world.netRole === 'client') return;
    const ctx = getWorldCampaignContext(world);
    if (ctx.isHubMode) return;
    ctx.roomsClearedInRun += 1;
    const pressure = world.player.pressureLevel ?? 0;
    const wasElite = world.room.isEliteRoom;
    const hadNoHeavy = !ctx.heavyHitTakenThisRoom;
    const secretOpened = Boolean(world.room.secretWall?.opened);
    const isChallengeOrGuardian =
      world.room.isBonusRoom ||
      world.room.mutator === 'ambush_waves' ||
      world.room.encounterSynergyName === 'Guardián del Sector';

    commitProgress((def) => {
      if (def.conditionKind === 'clear_rooms_low_pressure') return !world.room.isBonusRoom && pressure < 0.35;
      if (def.conditionKind === 'reconciliation_purge') return !world.room.isBonusRoom && pressure < 0.45;
      if (def.conditionKind === 'clear_act_rooms') return !world.room.isBonusRoom && (!def.targetActId || def.targetActId === ctx.actId);
      if (def.conditionKind === 'clear_elite_no_heavy_hit') return wasElite && hadNoHeavy;
      if (def.conditionKind === 'complete_challenge_or_guardian') return isChallengeOrGuardian;
      return false;
    }, 1);

    if (secretOpened && ctx.secretOpenedCount === 0) {
      ctx.secretOpenedCount += 1;
      commitProgress((def) => def.conditionKind === 'open_secret_rooms', 1);
    }
    ctx.heavyHitTakenThisRoom = false;

    if (isBossRoom && ctx.inCampaignExpedition && !ctx.actClearedBannerSent) {
      const act = getCampaignActById(ctx.actId);
      const sg = world.runtime.stageGraph;
      // A connected act has one boss room, its last, whatever stage its sector projects.
      const isRegionFinale = Boolean(act.worldRegionId && world.runtime.worldRegion);
      const isActFinale = isRegionFinale || (sg
        ? sg.stageIndex === EXPEDITION_STAGES_PER_ACT && sg.nodes[sg.currentNodeId]?.kind === 'boss'
        : world.room.floorNumber >= act.startingStage);
      if (isActFinale) {
        ctx.actClearedBannerSent = true;
        const comp = recordCampaignActCompletion(world.rpgProfile, ctx.actId, isRegionFinale ? act.bossId : ctx.bossDefeatedInRun ?? act.bossId);
        world.rpgProfile = updateCachedRpgProfile(comp.profile);
      }
    }
  });
}
