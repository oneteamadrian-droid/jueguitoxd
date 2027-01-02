/**
 * Deterministic Multi-Act Campaign Progression, Faction Standing, Crossroads Decisions,
 * Hostile Act Combat Modifiers, and Campaign Run Context (stored in `world.runtime.campaignCtx`).
 * Re-exports Campaign Map (`campaignMapGenerator.ts`), Sanitizer (`campaignSanitizer.ts`),
 * and Contracts/EventBus Tracker (`contractTracker.ts`).
 */
import {
  CAMPAIGN_ROUTE_STYLES,
  DEFAULT_CAMPAIGN_ACT_ID,
  getCampaignActById,
  getNextCampaignAct,
  resolveCampaignActs,
  type CampaignActDef,
  type CampaignActId,
  type CampaignRouteStyleId,
} from '../../data/campaignActs';
import {
  CAMPAIGN_CROSSROADS_MAP,
  CROSSROADS_OPTION_MAP,
  ENDGAME_MODIFIERS,
  type HubFactionId,
} from '../../data/campaignWorldLore';
import {
  HUB_FACTION_IDS,
  HUB_FACTION_MAP,
  resolveHubFactionTier,
} from '../../data/factionContracts';
import {
  isRpgFactionId,
  type CampaignPersistentState,
  type ExpeditionLogEntry,
  type RpgProfileV4,
} from '../../data/rpgCore';
import type { World } from '../World';
import {
  createDefaultCampaignState,
  createDefaultFactionRanks,
  generateCampaignActMap,
  getFactionStandingRep,
  getUnlockedHubNpcs,
  MAX_ACTIVE_CONTRACTS,
  resolveHubNpcDialogue,
  sanitizeCampaignProfileExtensions,
  validateCampaignActMap,
  type CampaignActMap,
  type CampaignMapNode,
  type CampaignMapValidation,
} from './campaignMapGenerator';
import { cloneRpgProfile } from './rpgCharacter';

export {
  createDefaultCampaignState,
  createDefaultFactionRanks,
  generateCampaignActMap,
  getFactionStandingRep,
  getUnlockedHubNpcs,
  MAX_ACTIVE_CONTRACTS,
  resolveHubNpcDialogue,
  sanitizeCampaignProfileExtensions,
  validateCampaignActMap,
  type CampaignActMap,
  type CampaignMapNode,
  type CampaignMapValidation,
};

export {
  abandonContract,
  acceptContract,
  advanceActiveContracts,
  bindCampaignCombatTracker,
  claimCompletedContract,
  getAvailableContractOffers,
  getMaxContractRerollsPerRotation,
  rerollContractBoard,
} from './contractTracker';

export interface CampaignCombatModifiers {
  readonly actId: CampaignActId;
  readonly actOrder: number;
  readonly enemyHpMult: number;
  readonly bonusAttackTokens: number;
  readonly extraEliteChance: number;
  readonly extraActiveAffixCount: number;
  readonly reinforcementThresholdPct: number;
  readonly bossShieldMult: number;
  readonly extraMaterialDrop: number;
  readonly secretNodeGuaranteed: boolean;
  readonly activeOathCount: number;
}

export interface WorldCampaignRunContext {
  inCampaignExpedition: boolean;
  isHubMode: boolean;
  actId: CampaignActId;
  routeStyle: CampaignRouteStyleId;
  /** The act is walked on a connected map, and not room by room. */
  isOnMap?: boolean;
  heavyHitTakenThisRoom: boolean;
  secretOpenedCount: number;
  roomsClearedInRun: number;
  bossDefeatedInRun: string | null;
  actClearedBannerSent: boolean;
  reflexCritsInRun: number;
}

export function getWorldCampaignContext(world: World): WorldCampaignRunContext {
  let ctx = world.runtime.campaignCtx;
  if (!ctx) {
    ctx = {
      inCampaignExpedition: false,
      isHubMode: false,
      actId: world.rpgProfile.campaignState?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID,
      routeStyle: (world.rpgProfile.campaignState?.selectedRouteStyle as CampaignRouteStyleId) ?? 'balanced_vanguard',
      heavyHitTakenThisRoom: false,
      secretOpenedCount: 0,
      roomsClearedInRun: 0,
      bossDefeatedInRun: null,
      actClearedBannerSent: false,
      reflexCritsInRun: 0,
    };
    world.runtime.campaignCtx = ctx;
  }
  return ctx;
}

export function setWorldHubMode(world: World, isHubMode: boolean): void {
  const ctx = getWorldCampaignContext(world);
  ctx.isHubMode = isHubMode;
  if (isHubMode) ctx.inCampaignExpedition = false;
}

export function beginWorldCampaignExpedition(
  world: World,
  actId: CampaignActId,
  routeStyle: CampaignRouteStyleId,
  isOnMap = false,
): void {
  const ctx = getWorldCampaignContext(world);
  ctx.inCampaignExpedition = true;
  ctx.isHubMode = false;
  ctx.actId = actId;
  ctx.routeStyle = routeStyle;
  ctx.isOnMap = isOnMap;
  ctx.heavyHitTakenThisRoom = false;
  ctx.secretOpenedCount = 0;
  ctx.roomsClearedInRun = 0;
  ctx.bossDefeatedInRun = null;
  ctx.actClearedBannerSent = false;
  ctx.reflexCritsInRun = 0;
}

export function ensureCampaignProfile(profile: RpgProfileV4): RpgProfileV4 {
  const next = cloneRpgProfile(profile);
  const clean = sanitizeCampaignProfileExtensions(next as unknown as Record<string, unknown>, next.factions);
  next.campaignState = clean.campaignState;
  next.activeContracts = clean.activeContracts;
  next.factionRanks = clean.factionRanks;
  next.hubUnlocks = clean.hubUnlocks;
  next.campaignDecisions = clean.campaignDecisions;
  return next;
}

export function getCampaignState(profile: RpgProfileV4): CampaignPersistentState {
  return ensureCampaignProfile(profile).campaignState!;
}

export function isCampaignActUnlocked(
  profile: RpgProfileV4,
  actId: CampaignActId,
  extraActs?: readonly CampaignActDef[],
): boolean {
  const acts = resolveCampaignActs(extraActs);
  const act = acts.find((a) => a.id === actId);
  if (!act) return false;
  if (!act.prerequisiteActId) return true;
  const cs = getCampaignState(profile);
  return cs.unlockedActIds.includes(act.id) || cs.completedActIds.includes(act.prerequisiteActId);
}

export function selectCampaignAct(
  profile: RpgProfileV4,
  actId: CampaignActId,
  extraActs?: readonly CampaignActDef[],
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  if (!isCampaignActUnlocked(profile, actId, extraActs)) {
    return { ok: false, profile, reason: 'Acto bloqueado: completa el Acto anterior primero.' };
  }
  const next = ensureCampaignProfile(profile);
  next.campaignState!.selectedActId = actId;
  if (!next.campaignState!.discoveredRegions.includes(actId)) {
    next.campaignState!.discoveredRegions.push(actId);
  }
  return { ok: true, profile: next };
}

export function selectCampaignRouteStyle(
  profile: RpgProfileV4,
  routeStyle: CampaignRouteStyleId,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const def = CAMPAIGN_ROUTE_STYLES.find((r) => r.id === routeStyle);
  if (!def) return { ok: false, profile, reason: 'Ruta desconocida.' };
  const next = ensureCampaignProfile(profile);
  if (def.requiresUnlock && !(next.hubUnlocks ?? []).includes(def.requiresUnlock)) {
    if (getFactionStandingRep(next, 'abyss_scavengers') < 35) {
      return { ok: false, profile, reason: 'Ruta bloqueada: requiere Rango Aliado (Abismo) o Juramento.' };
    }
  }
  next.campaignState!.selectedRouteStyle = routeStyle;
  return { ok: true, profile: next };
}

export function applyFactionStandingDelta(
  profile: RpgProfileV4,
  factionId: HubFactionId,
  delta: number,
): RpgProfileV4 {
  const next = ensureCampaignProfile(profile);
  const ranks = next.factionRanks!;
  const cur = ranks[factionId] ?? { reputation: 0, rankTier: 0, contractsCompleted: 0, unlockedMilestones: [] };
  const rep = Math.max(-100, Math.min(100, Math.round(cur.reputation + delta)));
  const tier = resolveHubFactionTier(rep);
  const def = HUB_FACTION_MAP[factionId];
  const unlockedMilestones: string[] = [];
  const recipes = new Set(next.unlockedForgeRecipes ?? []);
  const hubUnlocks = new Set(next.hubUnlocks ?? []);

  for (const unlock of def.tacticalUnlocks) {
    if (rep >= unlock.minRep) {
      unlockedMilestones.push(unlock.id);
      if (unlock.unlockRuneRecipe) recipes.add(unlock.unlockRuneRecipe);
      if (unlock.unlockHubTag) hubUnlocks.add(unlock.unlockHubTag);
    }
  }

  ranks[factionId] = { reputation: rep, rankTier: tier, contractsCompleted: cur.contractsCompleted, unlockedMilestones };
  if (isRpgFactionId(factionId)) next.factions[factionId] = rep;
  next.unlockedForgeRecipes = [...recipes];
  next.hubUnlocks = [...hubUnlocks];
  return next;
}

export function recordCampaignActCompletion(
  profile: RpgProfileV4,
  actId: CampaignActId,
  bossId: string,
  extraActs?: readonly CampaignActDef[],
): { profile: RpgProfileV4; unlockedNextActId: CampaignActId | null; crossroadsQueued: boolean } {
  const act = getCampaignActById(actId, extraActs);
  const next = ensureCampaignProfile(profile);
  const cs = next.campaignState!;
  if (!cs.completedActIds.includes(act.id)) cs.completedActIds.push(act.id);
  if (!cs.unlockedActIds.includes(act.id)) cs.unlockedActIds.push(act.id);
  if (bossId && !cs.actBossesDefeated.includes(bossId)) cs.actBossesDefeated.push(bossId);

  const unlocks = new Set(next.hubUnlocks ?? []);
  for (const tag of act.worldUnlocksOnClear) unlocks.add(tag);
  next.hubUnlocks = [...unlocks];

  let unlockedNextActId: CampaignActId | null = null;
  const successor = getNextCampaignAct(act.id, extraActs);
  if (successor) {
    if (!cs.unlockedActIds.includes(successor.id)) {
      cs.unlockedActIds.push(successor.id);
      unlockedNextActId = successor.id;
    }
    if (!cs.discoveredRegions.includes(successor.id)) cs.discoveredRegions.push(successor.id);
    if (unlockedNextActId || cs.selectedActId === act.id) {
      cs.selectedActId = successor.id;
    }
  } else {
    cs.selectedActId = act.id;
  }

  const cross = CAMPAIGN_CROSSROADS_MAP[act.crossroadsId];
  const crossroadsQueued = Boolean(cross && !cross.retired && !next.campaignDecisions?.[act.crossroadsId]);
  if (crossroadsQueued) cs.pendingCrossroadsActId = act.id;
  return { profile: next, unlockedNextActId, crossroadsQueued };
}

export function commitCrossroadsDecision(
  profile: RpgProfileV4,
  crossroadsId: string,
  optionId: string,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const cross = CAMPAIGN_CROSSROADS_MAP[crossroadsId];
  if (!cross) return { ok: false, profile, reason: 'Encrucijada desconocida.' };
  if (cross.retired) return { ok: false, profile, reason: 'Esta encrucijada genérica ya no se sella en este Acto.' };
  const option = cross.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, profile, reason: 'Juramento inválido.' };

  let next = ensureCampaignProfile(profile);
  if (next.campaignDecisions?.[crossroadsId]) {
    return { ok: false, profile, reason: 'Este juramento ya fue sellado en la campaña.' };
  }
  next.campaignDecisions![crossroadsId] = option.id;
  if (!next.hubUnlocks!.includes(option.unlockTag)) next.hubUnlocks!.push(option.unlockTag);
  next = applyFactionStandingDelta(next, option.favoredFaction, option.repGain);
  if (option.opposedFaction && option.repPenalty) {
    next = applyFactionStandingDelta(next, option.opposedFaction, option.repPenalty);
  }
  if (option.id === 'oath_ashen_truce') {
    for (const fid of HUB_FACTION_IDS) next = applyFactionStandingDelta(next, fid, 12);
  }
  if (next.campaignState!.pendingCrossroadsActId === cross.actId) {
    next.campaignState!.pendingCrossroadsActId = null;
  }
  return { ok: true, profile: next };
}

export function toggleEndgameModifier(
  profile: RpgProfileV4,
  modifierId: string,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  if (!ENDGAME_MODIFIERS.some((m) => m.id === modifierId)) {
    return { ok: false, profile, reason: 'Modificador de maestría inválido.' };
  }
  const next = ensureCampaignProfile(profile);
  const cs = next.campaignState!;
  if (!cs.completedActIds.includes('act_5_throne') && !(next.hubUnlocks ?? []).includes('endgame_mastery_unlocked')) {
    return { ok: false, profile, reason: 'Completa el Acto V para activar Maestría.' };
  }
  const idx = cs.activeEndgameModifiers.indexOf(modifierId);
  if (idx >= 0) cs.activeEndgameModifiers.splice(idx, 1);
  else cs.activeEndgameModifiers.push(modifierId);
  return { ok: true, profile: next };
}

export function recordExpeditionLogEntry(profile: RpgProfileV4, entry: ExpeditionLogEntry): RpgProfileV4 {
  const next = ensureCampaignProfile(profile);
  next.campaignState!.expeditionLog.unshift(entry);
  if (next.campaignState!.expeditionLog.length > 20) next.campaignState!.expeditionLog.length = 20;
  return next;
}

export function computeCampaignActCombatModifiers(
  actId: CampaignActId,
  profile: RpgProfileV4,
  extraActs?: readonly CampaignActDef[],
): CampaignCombatModifiers {
  const act = getCampaignActById(actId, extraActs);
  let bonusAttackTokens = act.hostile.bonusAttackTokens;
  let extraEliteChance = act.hostile.extraEliteChance;
  let extraActiveAffixCount = act.hostile.extraActiveAffixCount;
  let bossShieldMult = 1.0;
  let extraMaterialDrop = 0;
  let secretNodeGuaranteed = false;
  let activeOathCount = 0;

  for (const decId of Object.values(profile.campaignDecisions ?? {})) {
    const opt = CROSSROADS_OPTION_MAP[decId];
    if (!opt) continue;
    activeOathCount += 1;
    bonusAttackTokens += opt.ruleEffect.extraAttackTokens ?? 0;
    extraEliteChance += opt.ruleEffect.extraEliteChance ?? 0;
    extraMaterialDrop += opt.ruleEffect.extraMaterialDrop ?? 0;
    if (opt.ruleEffect.bossShieldMult) bossShieldMult = Math.max(bossShieldMult, opt.ruleEffect.bossShieldMult);
    if (opt.ruleEffect.secretNodeGuaranteed) secretNodeGuaranteed = true;
  }

  for (const modId of profile.campaignState?.activeEndgameModifiers ?? []) {
    const mod = ENDGAME_MODIFIERS.find((m) => m.id === modId);
    if (!mod) continue;
    bonusAttackTokens += mod.bonusAttackTokens;
    if (mod.extraEliteAffix) extraActiveAffixCount += 1;
    extraMaterialDrop += mod.materialBonus;
  }

  const routeStyle = profile.campaignState?.selectedRouteStyle;
  if (routeStyle === 'high_risk_plunder' || routeStyle === 'elite_hunt') {
    extraEliteChance += 0.16;
    extraMaterialDrop += 1;
  } else if (routeStyle === 'secret_breach') {
    secretNodeGuaranteed = true;
  }

  return {
    actId: act.id,
    actOrder: act.order,
    enemyHpMult: act.hostile.enemyHpMult,
    bonusAttackTokens: Math.min(8, bonusAttackTokens),
    extraEliteChance: Math.min(0.85, +extraEliteChance.toFixed(2)),
    extraActiveAffixCount: Math.min(3, extraActiveAffixCount),
    reinforcementThresholdPct: act.hostile.reinforcementThresholdPct,
    bossShieldMult,
    extraMaterialDrop,
    secretNodeGuaranteed,
    activeOathCount,
  };
}

/** Modifiers of the Act being played, or null outside a campaign expedition. */
export function getActiveCampaignCombatModifiers(world: World): CampaignCombatModifiers | null {
  const ctx = world.runtime.campaignCtx;
  const actId = world.runtime.stageGraph?.actId ?? (ctx?.inCampaignExpedition ? ctx.actId : null);
  return actId ? computeCampaignActCombatModifiers(actId, world.rpgProfile) : null;
}

export function computeHubEvolutionTier(profile: RpgProfileV4): number {
  const completed = profile.campaignState?.completedActIds?.length ?? 0;
  return Math.max(0, Math.min(5, completed));
}
