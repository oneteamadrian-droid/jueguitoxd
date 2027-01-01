/**
 * Mid-Run Camp Forge (max 2 ops/visit, independent per player slot in co-op)
 * and Deterministic Co-op Decision Voting (100% instant or majority after 6.0s,
 * deterministic `world.rngs.props` tie-break).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { WeaponId } from '../core/types';
import type { World } from '../core/World';
import {
  CAMP_FORGE_MAX_OPS_PER_VISIT,
  COOP_DECISION_VOTE_TIMEOUT_SEC,
  type TacticalModulatorId,
} from '../data/decisionNodes';
import { isRelicId, RELIC_CATALOG, RELIC_MAP, type RelicDefinition, type RelicId } from '../data/relics';
import { resolveRelicFantasyTags, type RunFantasyId } from '../data/runFantasies';
import { getCachedWorldSaveV2, hasCodexMilestone } from '../core/save/worldSaveStore';
import {
  ensureDecisionWorldState,
  resolvePrimaryFantasyId,
  type CoopDecisionVoteState,
  type PlayerForgeState,
} from './decisionNodeRuntime';
import { grantRelic } from './RelicSystem';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from './synergyEvaluator';
import { getSystemicDraftWeightMultiplier } from './systemicInterconnect';

/** Ensures independent per-player Camp Forge state (max 2 ops per visit + bonus ops). */
export function openCampForgeForPlayer(world: World, slot: number, visitId: string): PlayerForgeState {
  const state = ensureDecisionWorldState(world);
  const existing = state.forgeStateBySlot[slot];
  if (existing && existing.visitId === visitId) return existing;
  const bonus = state.temporaryBuffs.guaranteedExtraForgeOps;
  if (bonus > 0) state.temporaryBuffs.guaranteedExtraForgeOps = 0;
  const fresh: PlayerForgeState = {
    visitId,
    usesRemaining: CAMP_FORGE_MAX_OPS_PER_VISIT + bonus,
    totalOpsUsed: existing?.totalOpsUsed ?? 0,
    weaponTagOverride: existing ? { ...existing.weaponTagOverride } : {},
    modulator: existing?.modulator ?? null,
    pendingMeltDraft: null,
    freeRerollAvailable: hasCodexMilestone(getCachedWorldSaveV2(), 'camp_forge_free_reroll'),
  };
  state.forgeStateBySlot[slot] = fresh;
  return fresh;
}

/** Camp Forge Op 1: Templar Identidad — swaps equipped weapon's 2nd Fantasy tag to complete Catalysts. */
export function applyForgeTemplarIdentidad(
  world: World,
  slot: number,
  weaponId: WeaponId,
  newSecondTag: RunFantasyId,
): { ok: boolean; reason?: string } {
  const state = ensureDecisionWorldState(world);
  const fs = state.forgeStateBySlot[slot];
  if (!fs || fs.usesRemaining <= 0) return { ok: false, reason: 'Sin usos restantes en esta visita a la Forja.' };
  const player = world.getPlayerBySlot(slot);
  if (!player || !player.unlockedWeapons.includes(weaponId)) return { ok: false, reason: 'Arma no equipada.' };

  fs.weaponTagOverride[weaponId] = newSecondTag;
  fs.usesRemaining -= 1;
  fs.totalOpsUsed += 1;
  markPlayerSynergiesDirty(world, slot);
  evaluatePlayerSynergies(world, player, { recordCodex: slot === world.localSlot, announceChanges: true, force: true });
  return { ok: true };
}

/** Camp Forge Op 2: Modulador Táctico — installs 1 explicit build trade-off. */
export function applyForgeModuladorTactico(
  world: World,
  slot: number,
  modulatorId: TacticalModulatorId,
): { ok: boolean; reason?: string } {
  const state = ensureDecisionWorldState(world);
  const fs = state.forgeStateBySlot[slot];
  if (!fs || fs.usesRemaining <= 0) return { ok: false, reason: 'Sin usos restantes en esta visita a la Forja.' };
  fs.modulator = modulatorId;
  fs.usesRemaining -= 1;
  fs.totalOpsUsed += 1;
  return { ok: true };
}

/** Camp Forge Op 3: Fundir Reliquia — destroys 1 spare relic -> drafts 3 relics matching active Fantasy tag. */
export function applyForgeFundirReliquia(
  world: World,
  slot: number,
  relicIdToDestroy: RelicId,
): { ok: boolean; draft: RelicId[]; reason?: string } {
  const state = ensureDecisionWorldState(world);
  const fs = state.forgeStateBySlot[slot];
  if (!fs || fs.usesRemaining <= 0) return { ok: false, draft: [], reason: 'Sin usos restantes en esta visita a la Forja.' };
  const player = world.getPlayerBySlot(slot);
  if (!player) return { ok: false, draft: [], reason: 'Jugador inválido.' };
  const count = player.relics[relicIdToDestroy] ?? 0;
  if (count <= 0 || !isRelicId(relicIdToDestroy)) return { ok: false, draft: [], reason: 'No posees esa reliquia.' };

  if (count <= 1) {
    delete player.relics[relicIdToDestroy];
    const idx = player.relicOrder.indexOf(relicIdToDestroy);
    if (idx >= 0) player.relicOrder.splice(idx, 1);
  } else {
    player.relics[relicIdToDestroy] = count - 1;
  }

  const primary = resolvePrimaryFantasyId(world, slot);
  const pool = RELIC_CATALOG.filter(
    (r) => r.id !== relicIdToDestroy && resolveRelicFantasyTags(r.id, r.tags).includes(primary),
  );
  const fallbackPool = RELIC_CATALOG.filter((r) => r.id !== relicIdToDestroy);
  const source = pool.length >= 3 ? pool : [...pool, ...fallbackPool.filter((r) => !pool.includes(r))];
  const pickWeightedForgeRelic = (candidates: RelicDefinition[]): RelicDefinition => {
    let total = 0;
    for (let i = 0; i < candidates.length; i++) {
      total += getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(candidates[i].id, candidates[i].tags));
    }
    let roll = world.rngs.loot.next() * total;
    for (let i = 0; i < candidates.length; i++) {
      roll -= getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(candidates[i].id, candidates[i].tags));
      if (roll <= 0) return candidates[i];
    }
    return candidates[candidates.length - 1];
  };
  const draft: RelicId[] = [];
  const used = new Set<RelicId>();
  for (let i = 0; i < 3 && used.size < source.length; i++) {
    const candidates = source.filter((r) => !used.has(r.id));
    if (candidates.length === 0) break;
    const picked = pickWeightedForgeRelic(candidates);
    used.add(picked.id);
    draft.push(picked.id);
  }

  fs.pendingMeltDraft = draft;
  fs.usesRemaining -= 1;
  fs.totalOpsUsed += 1;
  markPlayerSynergiesDirty(world, slot);
  evaluatePlayerSynergies(world, player, { recordCodex: false, force: true });
  return { ok: true, draft };
}

export function pickForgeMeltedRelic(world: World, slot: number, relicId: RelicId): boolean {
  const fs = world.runtime.decisions?.forgeStateBySlot[slot];
  const player = world.getPlayerBySlot(slot);
  if (!fs?.pendingMeltDraft || !player || !fs.pendingMeltDraft.includes(relicId)) return false;
  grantRelic(world, player, relicId);
  fs.pendingMeltDraft = null;
  markPlayerSynergiesDirty(world, slot);
  evaluatePlayerSynergies(world, player, { recordCodex: slot === world.localSlot, announceChanges: true, force: true });
  return true;
}

/** Living Codex Milestone (6 entries): 1 free Camp Forge reroll per visit. */
export function applyForgeFreeReroll(world: World, slot: number): { ok: boolean; draft: RelicId[]; reason?: string } {
  const fs = world.runtime.decisions?.forgeStateBySlot[slot];
  if (!fs || !fs.freeRerollAvailable) return { ok: false, draft: [], reason: 'Sin tirada gratuita disponible.' };
  const exclude = new Set<RelicId>(fs.pendingMeltDraft ?? []);
  const primary = resolvePrimaryFantasyId(world, slot);
  const pool = RELIC_CATALOG.filter((r) => !exclude.has(r.id) && resolveRelicFantasyTags(r.id, r.tags).includes(primary));
  const fallback = RELIC_CATALOG.filter((r) => !exclude.has(r.id));
  const source = pool.length >= 3 ? pool : [...pool, ...fallback.filter((r) => !pool.includes(r))];
  const draft: RelicId[] = [];
  const used = new Set<RelicId>();
  for (let i = 0; i < 3 && used.size < source.length; i++) {
    const cands = source.filter((r) => !used.has(r.id));
    if (cands.length === 0) break;
    let total = 0;
    for (let k = 0; k < cands.length; k++) {
      total += getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(cands[k].id, cands[k].tags));
    }
    let roll = world.rngs.loot.next() * total;
    let picked = cands[cands.length - 1];
    for (let k = 0; k < cands.length; k++) {
      roll -= getSystemicDraftWeightMultiplier(world, resolveRelicFantasyTags(cands[k].id, cands[k].tags));
      if (roll <= 0) { picked = cands[k]; break; }
    }
    used.add(picked.id);
    draft.push(picked.id);
  }
  fs.freeRerollAvailable = false;
  fs.pendingMeltDraft = draft;
  return { ok: true, draft };
}

export function listSpareRelicsForMelt(world: World, slot: number): RelicId[] {
  const player = world.getPlayerBySlot(slot);
  if (!player) return [];
  const out: RelicId[] = [];
  for (const id of player.relicOrder) {
    if (isRelicId(id) && (player.relics[id] ?? 0) > 0 && RELIC_MAP[id]) out.push(id);
  }
  return out;
}

/** Starts or updates a Co-op group decision vote (100% instant or majority after 6.0s, deterministic `world.rngs.props` tie-break). */
export function createCoopDecisionVote(nodeId: string, optionIds: readonly string[]): CoopDecisionVoteState {
  return {
    nodeId,
    optionIds: [...optionIds],
    votesBySlot: {},
    timerSec: COOP_DECISION_VOTE_TIMEOUT_SEC,
    maxTimerSec: COOP_DECISION_VOTE_TIMEOUT_SEC,
    resolvedOptionId: null,
    tieBrokenByRng: false,
  };
}

function resolveVoteTally(world: World, vote: CoopDecisionVoteState): { winner: string; tieBroken: boolean } {
  const counts = new Map<string, number>();
  for (const opt of Object.values(vote.votesBySlot)) {
    counts.set(opt, (counts.get(opt) ?? 0) + 1);
  }
  if (counts.size === 0) return { winner: vote.optionIds[0] ?? '', tieBroken: false };
  let maxVotes = 0;
  for (const c of counts.values()) if (c > maxVotes) maxVotes = c;
  const tied = [...counts.entries()].filter(([, c]) => c === maxVotes).map(([id]) => id).sort();
  if (tied.length === 1) return { winner: tied[0], tieBroken: false };
  return { winner: world.rngs.props.pick(tied), tieBroken: true };
}

export function castDecisionVote(
  world: World,
  vote: CoopDecisionVoteState,
  slot: number,
  optionId: string,
): { resolved: boolean; winner: string | null; tieBrokenByRng: boolean } {
  if (vote.resolvedOptionId) {
    return { resolved: true, winner: vote.resolvedOptionId, tieBrokenByRng: vote.tieBrokenByRng };
  }
  if (!vote.optionIds.includes(optionId)) {
    return { resolved: false, winner: null, tieBrokenByRng: false };
  }
  vote.votesBySlot[slot] = optionId;
  const voterCount = Math.max(1, world.players.filter((p) => !vote.asideSlots?.includes(p.slot)).length);
  if (Object.keys(vote.votesBySlot).length >= voterCount) {
    const res = resolveVoteTally(world, vote);
    vote.resolvedOptionId = res.winner;
    vote.tieBrokenByRng = res.tieBroken;
    vote.timerSec = 0;
    return { resolved: true, winner: res.winner, tieBrokenByRng: res.tieBroken };
  }
  return { resolved: false, winner: null, tieBrokenByRng: false };
}

export function tickDecisionVote(
  world: World,
  vote: CoopDecisionVoteState,
  dt: number,
): { resolved: boolean; winner: string | null; tieBrokenByRng: boolean } {
  if (vote.resolvedOptionId) {
    return { resolved: true, winner: vote.resolvedOptionId, tieBrokenByRng: vote.tieBrokenByRng };
  }
  if (Object.keys(vote.votesBySlot).length === 0) {
    return { resolved: false, winner: null, tieBrokenByRng: false };
  }
  vote.timerSec = Math.max(0, +(vote.timerSec - dt).toFixed(3));
  if (vote.timerSec <= 0) {
    const res = resolveVoteTally(world, vote);
    vote.resolvedOptionId = res.winner;
    vote.tieBrokenByRng = res.tieBroken;
    return { resolved: true, winner: res.winner, tieBrokenByRng: res.tieBroken };
  }
  return { resolved: false, winner: null, tieBrokenByRng: false };
}
