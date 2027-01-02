/**
 * Corruption-Proof RpgProfileV4 Campaign Sanitizer & Hub NPC / Standing Helpers.
 * Pure headless TypeScript (zero DOM, zero side effects).
 */
import {
  CAMPAIGN_ACTS,
  CAMPAIGN_ROUTE_STYLES,
  DEFAULT_CAMPAIGN_ACT_ID,
  resolveCampaignActs,
  type CampaignActDef,
} from '../../data/campaignActs';
import {
  CAMPAIGN_CROSSROADS_MAP,
  CROSSROADS_OPTION_MAP,
  ENDGAME_MODIFIERS,
  isRetiredCrossroadsActId,
  type HubFactionId,
} from '../../data/campaignWorldLore';
import { HUB_NPCS, type HubNpcDef } from '../../data/hubNpcs';
import type { FallenAllyId } from '../../data/squadAllies';
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import { doesRestAllow, matchesStoryFacts } from '../narrative/storyFacts';
import {
  HUB_FACTION_IDS,
  HUB_FACTIONS,
  resolveHubFactionTier,
  TACTICAL_CONTRACT_MAP,
} from '../../data/factionContracts';
import type {
  ActiveContractState,
  CampaignPersistentState,
  ExpeditionLogEntry,
  FactionStandingState,
  RpgProfileV4,
} from '../../data/rpgCore';

export const MAX_ACTIVE_CONTRACTS = 2;

const VALID_ROUTE_STYLES = new Set<string>(CAMPAIGN_ROUTE_STYLES.map((r) => r.id));
const VALID_ENDGAME_IDS = new Set<string>(ENDGAME_MODIFIERS.map((m) => m.id));

export function createDefaultCampaignState(): CampaignPersistentState {
  return {
    unlockedActIds: [DEFAULT_CAMPAIGN_ACT_ID],
    completedActIds: [],
    selectedActId: DEFAULT_CAMPAIGN_ACT_ID,
    selectedRouteStyle: 'balanced_vanguard',
    actBossesDefeated: [],
    activeEndgameModifiers: [],
    pendingCrossroadsActId: null,
    contractBoardRotation: 1,
    contractRerollsUsed: 0,
    claimedContractHistory: [],
    completedContractIds: [],
    discoveredRegions: [DEFAULT_CAMPAIGN_ACT_ID],
    discoveredAffixes: [],
    expeditionLog: [],
  };
}

export function createDefaultFactionRanks(
  coreFactions?: Partial<Record<string, number>>,
): Record<string, FactionStandingState> {
  const out: Record<string, FactionStandingState> = {};
  for (const id of HUB_FACTION_IDS) {
    const rep = Math.max(-100, Math.min(100, Math.round(coreFactions?.[id] ?? 0)));
    out[id] = {
      reputation: rep,
      rankTier: resolveHubFactionTier(rep),
      contractsCompleted: 0,
      unlockedMilestones: [],
    };
  }
  return out;
}

function cleanUniqueStrings(raw: unknown, allowed?: ReadonlySet<string>, maxLen = 48): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 64);
    if (!trimmed || seen.has(trimmed)) continue;
    if (allowed && !allowed.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxLen) break;
  }
  return out;
}

function sanitizeExpeditionLog(raw: unknown): ExpeditionLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ExpeditionLogEntry[] = [];
  for (const entry of raw.slice(0, 20)) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.actId !== 'string') continue;
    out.push({
      id: e.id.slice(0, 48),
      actId: e.actId.slice(0, 48),
      actName: typeof e.actName === 'string' ? e.actName.slice(0, 64) : e.actId,
      seed: typeof e.seed === 'string' ? e.seed.slice(0, 16) : 'UNKNOWN',
      outcome: e.outcome === 'victory' ? 'victory' : 'defeat',
      roomsCleared: typeof e.roomsCleared === 'number' && Number.isFinite(e.roomsCleared) ? Math.max(0, Math.floor(e.roomsCleared)) : 0,
      kills: typeof e.kills === 'number' && Number.isFinite(e.kills) ? Math.max(0, Math.floor(e.kills)) : 0,
      score: typeof e.score === 'number' && Number.isFinite(e.score) ? Math.max(0, Math.floor(e.score)) : 0,
      ...(typeof e.bossDefeated === 'string' ? { bossDefeated: e.bossDefeated.slice(0, 48) } : {}),
      ...(typeof e.routeStyle === 'string' ? { routeStyle: e.routeStyle.slice(0, 32) } : {}),
    });
  }
  return out;
}

export function sanitizeCampaignProfileExtensions(
  raw: Record<string, unknown>,
  coreFactions?: Partial<Record<string, number>>,
): Pick<RpgProfileV4, 'campaignState' | 'activeContracts' | 'factionRanks' | 'hubUnlocks' | 'campaignDecisions'> {
  const validActIds = new Set(CAMPAIGN_ACTS.map((a) => a.id));
  const csRaw = raw.campaignState && typeof raw.campaignState === 'object' ? (raw.campaignState as Record<string, unknown>) : {};
  const defaults = createDefaultCampaignState();

  const completedActIds = cleanUniqueStrings(csRaw.completedActIds, validActIds, 16);
  const unlockedActIds = cleanUniqueStrings(csRaw.unlockedActIds, validActIds, 16);
  if (!unlockedActIds.includes(DEFAULT_CAMPAIGN_ACT_ID)) unlockedActIds.unshift(DEFAULT_CAMPAIGN_ACT_ID);
  for (const act of CAMPAIGN_ACTS) {
    if (act.prerequisiteActId && completedActIds.includes(act.prerequisiteActId) && !unlockedActIds.includes(act.id)) {
      unlockedActIds.push(act.id);
    }
  }

  const rawSelected = typeof csRaw.selectedActId === 'string' ? csRaw.selectedActId : DEFAULT_CAMPAIGN_ACT_ID;
  const selectedActId = unlockedActIds.includes(rawSelected) ? rawSelected : DEFAULT_CAMPAIGN_ACT_ID;
  const rawRoute = typeof csRaw.selectedRouteStyle === 'string' ? csRaw.selectedRouteStyle : 'balanced_vanguard';
  const selectedRouteStyle = VALID_ROUTE_STYLES.has(rawRoute) ? rawRoute : 'balanced_vanguard';
  const pendingCross =
    typeof csRaw.pendingCrossroadsActId === 'string' &&
    validActIds.has(csRaw.pendingCrossroadsActId) &&
    !isRetiredCrossroadsActId(csRaw.pendingCrossroadsActId)
      ? csRaw.pendingCrossroadsActId
      : null;

  const campaignState: CampaignPersistentState = {
    unlockedActIds,
    completedActIds,
    selectedActId,
    selectedRouteStyle,
    actBossesDefeated: cleanUniqueStrings(csRaw.actBossesDefeated, undefined, 24),
    activeEndgameModifiers: cleanUniqueStrings(csRaw.activeEndgameModifiers, VALID_ENDGAME_IDS, 8),
    pendingCrossroadsActId: pendingCross,
    contractBoardRotation:
      typeof csRaw.contractBoardRotation === 'number' && Number.isFinite(csRaw.contractBoardRotation) && csRaw.contractBoardRotation >= 1
        ? Math.floor(csRaw.contractBoardRotation)
        : defaults.contractBoardRotation,
    contractRerollsUsed:
      typeof csRaw.contractRerollsUsed === 'number' && Number.isFinite(csRaw.contractRerollsUsed) && csRaw.contractRerollsUsed >= 0
        ? Math.min(999, Math.floor(csRaw.contractRerollsUsed))
        : 0,
    claimedContractHistory: cleanUniqueStrings(csRaw.claimedContractHistory, undefined, 128),
    completedContractIds: cleanUniqueStrings(csRaw.completedContractIds, undefined, 64),
    discoveredRegions: cleanUniqueStrings(csRaw.discoveredRegions, validActIds, 16),
    discoveredAffixes: cleanUniqueStrings(csRaw.discoveredAffixes, undefined, 32),
    expeditionLog: sanitizeExpeditionLog(csRaw.expeditionLog),
  };
  if (!campaignState.discoveredRegions.includes(DEFAULT_CAMPAIGN_ACT_ID)) {
    campaignState.discoveredRegions.unshift(DEFAULT_CAMPAIGN_ACT_ID);
  }

  const activeContracts: ActiveContractState[] = [];
  const seenContractIds = new Set<string>();
  if (Array.isArray(raw.activeContracts)) {
    for (const item of raw.activeContracts) {
      if (activeContracts.length >= MAX_ACTIVE_CONTRACTS) break;
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const cid = typeof c.contractId === 'string' ? c.contractId : '';
      const def = TACTICAL_CONTRACT_MAP[cid];
      if (!def || seenContractIds.has(cid)) continue;
      seenContractIds.add(cid);
      const rawProg = typeof c.progress === 'number' && Number.isFinite(c.progress) ? Math.max(0, Math.floor(c.progress)) : 0;
      const progress = Math.min(def.targetCount, rawProg);
      const completed = progress >= def.targetCount || Boolean(c.completed && progress >= def.targetCount);
      activeContracts.push({
        contractId: def.id,
        factionId: def.factionId,
        progress,
        target: def.targetCount,
        completed,
        claimed: Boolean(c.claimed) && completed,
        acceptedRotation:
          typeof c.acceptedRotation === 'number' && Number.isFinite(c.acceptedRotation) && c.acceptedRotation >= 1
            ? Math.floor(c.acceptedRotation)
            : campaignState.contractBoardRotation,
      });
    }
  }

  const factionRanks = createDefaultFactionRanks(coreFactions);
  const rawRanks = raw.factionRanks && typeof raw.factionRanks === 'object' ? (raw.factionRanks as Record<string, unknown>) : {};
  for (const faction of HUB_FACTIONS) {
    const entry = rawRanks[faction.id];
    const coreRep = faction.isCoreFaction ? coreFactions?.[faction.id] : undefined;
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const rawRep = typeof rec.reputation === 'number' && Number.isFinite(rec.reputation) ? rec.reputation : coreRep ?? 0;
      const rep = Math.max(-100, Math.min(100, Math.round(rawRep)));
      factionRanks[faction.id] = {
        reputation: rep,
        rankTier: resolveHubFactionTier(rep),
        contractsCompleted:
          typeof rec.contractsCompleted === 'number' && Number.isFinite(rec.contractsCompleted) && rec.contractsCompleted >= 0
            ? Math.min(999, Math.floor(rec.contractsCompleted))
            : 0,
        unlockedMilestones: faction.tacticalUnlocks.filter((u) => rep >= u.minRep).map((u) => u.id),
      };
    } else if (coreRep !== undefined) {
      const rep = Math.max(-100, Math.min(100, Math.round(coreRep)));
      factionRanks[faction.id] = {
        reputation: rep,
        rankTier: resolveHubFactionTier(rep),
        contractsCompleted: 0,
        unlockedMilestones: faction.tacticalUnlocks.filter((u) => rep >= u.minRep).map((u) => u.id),
      };
    }
  }

  const hubUnlocks = cleanUniqueStrings(raw.hubUnlocks, undefined, 64);
  const campaignDecisions: Record<string, string> = {};
  if (raw.campaignDecisions && typeof raw.campaignDecisions === 'object') {
    for (const [k, v] of Object.entries(raw.campaignDecisions as Record<string, unknown>)) {
      if (CAMPAIGN_CROSSROADS_MAP[k] && typeof v === 'string' && CROSSROADS_OPTION_MAP[v]) {
        campaignDecisions[k] = v;
      }
    }
  }

  return { campaignState, activeContracts, factionRanks, hubUnlocks, campaignDecisions };
}

export type HubDialogueMemorySlice = Pick<
  NarrativeMemory,
  'facts' | 'fallenAllies' | 'act1GateSacrificedAllyId'
> & Partial<Pick<NarrativeMemory, 'restedNames'>>;

export function resolveHubNpcDialogue(
  npc: HubNpcDef,
  profile: RpgProfileV4,
  memory?: HubDialogueMemorySlice,
): string {
  if (memory && npc.dialogues.reactiveLines && npc.dialogues.reactiveLines.length > 0) {
    let bestPriority = -Infinity;
    let bestText: string | null = null;
    for (const line of npc.dialogues.reactiveLines) {
      if (!matchesStoryFacts(memory, line.requiresFacts, line.forbidsFacts)) continue;
      const isLost = (allyId: FallenAllyId): boolean =>
        memory.fallenAllies.includes(allyId) || memory.act1GateSacrificedAllyId === allyId;
      if (line.requiresAllyAlive && isLost(line.requiresAllyAlive)) continue;
      if (line.requiresAllyLost && !isLost(line.requiresAllyLost)) continue;
      if (!doesRestAllow(line, memory.restedNames)) continue;
      if (line.priority > bestPriority) {
        bestPriority = line.priority;
        bestText = line.text;
      }
    }
    if (bestText) return bestText;
  }
  const decisions = profile.campaignDecisions ?? {};
  if (npc.dialogues.reactionByDecision) {
    for (const chosenId of Object.values(decisions)) {
      const reaction = npc.dialogues.reactionByDecision[chosenId];
      if (reaction) return reaction;
    }
  }
  const completed = profile.campaignState?.completedActIds ?? [];
  if (completed.includes('act_5_throne')) return npc.dialogues.afterAct5;
  if (completed.includes('act_3_veil')) return npc.dialogues.afterAct3;
  if (completed.includes('act_1_bastion')) return npc.dialogues.afterAct1;
  return npc.dialogues.initial;
}

export function getUnlockedHubNpcs(profile: RpgProfileV4, extraActs?: readonly CampaignActDef[]): HubNpcDef[] {
  const acts = resolveCampaignActs(extraActs);
  const unlocked = new Set(profile.campaignState?.unlockedActIds ?? [DEFAULT_CAMPAIGN_ACT_ID]);
  let maxOrder = 1;
  for (const act of acts) {
    if (unlocked.has(act.id)) maxOrder = Math.max(maxOrder, act.order);
  }
  return HUB_NPCS.filter((npc) => npc.unlockActOrder <= maxOrder);
}

export function getFactionStandingRep(profile: RpgProfileV4, factionId: HubFactionId): number {
  const fromRanks = profile.factionRanks?.[factionId]?.reputation;
  if (typeof fromRanks === 'number' && Number.isFinite(fromRanks)) return fromRanks;
  if (factionId === 'iron_forge' || factionId === 'sigil_conclave' || factionId === 'abyss_scavengers') {
    return profile.factions[factionId] ?? 0;
  }
  return 0;
}
