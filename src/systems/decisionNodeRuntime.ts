/**
 * Decision Node Runtime (Sacrifice Shrines, Wager Altars, Mid-Run Camp Forge,
 * Opt-In Risk Pacts, and Deterministic Co-op Voting):
 * - Plain JSON-serializable state at `world.runtime.decisions` for `RunSuspendSaveV1`.
 * - Sacrifice Shrine: 3 pacts with stage/sector decay & exact penalty reversal on expiry.
 * - Wager Altar: exact reward preview BEFORE activating -> immediate PR #49 Elite ambush
 *   -> < 35s OR 0 T2 hits grants double reward (2 picks or bonus shards).
 * - Mid-Run Camp Forge: max 2 ops per visit, independent per player slot in co-op.
 * - Opt-In Risk Pacts: active full stage/sector, zero "+HP" bloat, x2 rep + Forge/Relic payoff.
 * - Co-op voting: 100% instant or majority after 6.0s, deterministic `world.rngs.props` tie-break.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { WeaponId } from '../core/types';
import type { World } from '../core/World';
import {
  RISK_PACT_MAP,
  SACRIFICE_PACT_MAP,
  WAGER_ALTAR_CONFIG,
  type RiskPactId,
  type SacrificePactId,
  type TacticalModulatorId,
  type WagerRewardPreview,
} from '../data/decisionNodes';
import type { ReactiveEventId } from '../data/reactiveEvents';
import type { GuestDecisionView } from './decisionWindows';
import type { IncursionProfileId } from '../data/incursionProfiles';
import type { SquadAllyId } from '../data/squadAllies';
import { RELIC_CATALOG, type RelicId } from '../data/relics';
import {
  ALL_RUN_FANTASY_IDS,
  resolveRelicFantasyTags,
  RUN_FANTASY_MAP,
  type RunFantasyId,
} from '../data/runFantasies';
import { WEAPON_META_MAP } from '../data/weapons';
import { getCachedWorldSaveV2, hasCodexMilestone } from '../core/save/worldSaveStore';
import { spawnDirectedEncounter } from './encounterDirector';
import { grantRelic } from './RelicSystem';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from './synergyEvaluator';
import { isRoomPacified } from './corpseRising';
import { ensureSystemicState } from './systemicInterconnect';
import { isCrucibleBloodEconomyActive } from './crucibleRuntime';

export interface ActiveSacrificePact {
  pactId: SacrificePactId;
  remainingStages: number;
  targetFantasyId?: RunFantasyId;
  appliedMaxHpPenalty: number;
}

export interface ActiveRiskPactState {
  pactId: RiskPactId;
  stageOrSectorKey: string;
  completed: boolean;
  payoffClaimed: boolean;
}

export interface ActiveWagerAltarState {
  nodeId: string;
  preview: WagerRewardPreview;
  elapsedSec: number;
  t2HitsTaken: number;
  /** Whoever bet. */
  slot?: number;
  active: boolean;
  resolved: boolean;
  doubleRewardEarned: boolean;
}

export interface PlayerForgeState {
  visitId: string;
  usesRemaining: number;
  totalOpsUsed: number;
  weaponTagOverride: Partial<Record<WeaponId, RunFantasyId>>;
  modulator: TacticalModulatorId | null;
  pendingMeltDraft: RelicId[] | null;
  freeRerollAvailable?: boolean;
}

export interface CoopDecisionVoteState {
  nodeId: string;
  optionIds: string[];
  votesBySlot: Record<number, string>;
  timerSec: number;
  maxTimerSec: number;
  resolvedOptionId: string | null;
  tieBrokenByRng: boolean;
  /** Whoever closed the window: it is not waited for. */
  asideSlots?: number[];
}

export interface ActiveDecisionModalState {
  kind: 'shrine' | 'wager' | 'camp_forge' | 'risk_pact' | 'reactive_event' | 'waypoint' | 'squad_breach';
  nodeId: string;
  eventId?: ReactiveEventId;
  incursionProfile?: IncursionProfileId;
  squadAllyId?: SquadAllyId;
  /** Act 1 gate: both battery switches are cut, so the third exit is offered. */
  batteriesExit?: boolean;
  /** Co-op guest read-only mirror of a host-authoritative narrative decision (e.g. La Compuerta). */
  readOnlyForGuest?: boolean;
  /** Live Kael radio line replicated during the Compuerta standoff. */
  kaelLine?: string;
  /** Whoever opened it: what it gives is theirs. */
  ownerSlot?: number;
  vote?: CoopDecisionVoteState | null;
}

export interface DecisionTemporaryBuffs {
  shieldStagesLeft: number;
  extraMaxMpAmount: number;
  extraMaxMpStagesLeft: number;
  nextRoomMpPenaltyPct: number;
  alliedTurretStagesLeft: number;
  ammoBuffStagesLeft: number;
  guaranteedExtraForgeOps: number;
  pendingTargetedRelicNode: boolean;
}

export interface DecisionWorldState {
  activePacts: ActiveSacrificePact[];
  activeRiskPact: ActiveRiskPactState | null;
  activeWager: ActiveWagerAltarState | null;
  wagerPreviewsByNodeId: Record<string, WagerRewardPreview>;
  forgeStateBySlot: Record<number, PlayerForgeState>;
  resolvedEventIds: ReactiveEventId[];
  activeModal: ActiveDecisionModalState | null;
  /** A forge or a map, for whoever stands there (`decisionWindows.ts`). */
  ownWindows?: Partial<Record<number, ActiveDecisionModalState>>;
  /** Guest only: what the host says this screen shows. */
  guestView?: GuestDecisionView;
  temporaryBuffs: DecisionTemporaryBuffs;
}

export function createDefaultDecisionWorldState(): DecisionWorldState {
  return {
    activePacts: [],
    activeRiskPact: null,
    activeWager: null,
    wagerPreviewsByNodeId: {},
    forgeStateBySlot: {},
    resolvedEventIds: [],
    activeModal: null,
    temporaryBuffs: {
      shieldStagesLeft: 0,
      extraMaxMpAmount: 0,
      extraMaxMpStagesLeft: 0,
      nextRoomMpPenaltyPct: 0,
      alliedTurretStagesLeft: 0,
      ammoBuffStagesLeft: 0,
      guaranteedExtraForgeOps: 0,
      pendingTargetedRelicNode: false,
    },
  };
}

export function ensureDecisionWorldState(world: World): DecisionWorldState {
  if (!world.runtime.decisions) {
    world.runtime.decisions = createDefaultDecisionWorldState();
  }
  return world.runtime.decisions;
}

export function resolvePrimaryFantasyId(world: World, slot: number): RunFantasyId {
  const player = world.getPlayerBySlot(slot) ?? world.getLocalPlayer();
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  let best: RunFantasyId = ALL_RUN_FANTASY_IDS[0];
  let bestCount = -1;
  for (let i = 0; i < ALL_RUN_FANTASY_IDS.length; i++) {
    const id = ALL_RUN_FANTASY_IDS[i];
    if (rt.tagCounts[id] > bestCount) {
      bestCount = rt.tagCounts[id];
      best = id;
    }
  }
  if (bestCount <= 0) {
    const meta = WEAPON_META_MAP[player.activeWeapon];
    if (meta?.fantasyTags[0]) return meta.fantasyTags[0];
  }
  return best;
}

/** Activates one of the 3 Sacrifice Shrine pacts with immediate cost/buff application. */
export function activateSacrificePact(
  world: World,
  pactId: SacrificePactId,
): { ok: boolean; pact: ActiveSacrificePact } {
  const state = ensureDecisionWorldState(world);
  const def = SACRIFICE_PACT_MAP[pactId];
  const existingIdx = state.activePacts.findIndex((p) => p.pactId === pactId);
  if (existingIdx >= 0) {
    const existing = state.activePacts[existingIdx];
    existing.remainingStages = def.durationStages;
    return { ok: true, pact: existing };
  }

  let appliedPenalty = 0;
  let targetFantasyId: RunFantasyId | undefined;
  if (pactId === 'caliz_de_acero') {
    targetFantasyId = resolvePrimaryFantasyId(world, world.player.slot);
    const sys = ensureSystemicState(world);
    const freeSlot =
      (hasCodexMilestone(getCachedWorldSaveV2(), 'shrine_free_pact_slot') || isCrucibleBloodEconomyActive(world)) &&
      !sys.shrineFreePenaltyUsed;
    if (freeSlot) {
      sys.shrineFreePenaltyUsed = true;
      appliedPenalty = 0;
    } else {
      appliedPenalty = def.maxHpPenalty;
      for (const p of world.players) {
        p.stats.maxHp = Math.max(2, p.stats.maxHp - appliedPenalty);
        p.maxHp = p.stats.maxHp;
        p.hp = Math.min(p.hp, p.maxHp);
        p.trailHp = Math.min(p.trailHp, p.maxHp);
      }
    }
  }

  const pact: ActiveSacrificePact = {
    pactId,
    remainingStages: def.durationStages,
    ...(targetFantasyId ? { targetFantasyId } : {}),
    appliedMaxHpPenalty: appliedPenalty,
  };
  state.activePacts.push(pact);
  markPlayerSynergiesDirty(world);
  for (const p of world.players) {
    evaluatePlayerSynergies(world, p, { recordCodex: p.slot === world.localSlot, announceChanges: true, force: true });
  }
  const actor = world.player;
  world.spawnFloatingText(actor.x, actor.y - 42, `${def.glyph} PACTO: ${def.name.toUpperCase()}`, def.accentColor, 'callout', 1.15);
  return { ok: true, pact };
}

/** Decays pact counters, reverses expired penalties/buffs cleanly, and completes active Risk Pacts. */
export function decayDecisionsOnStageOrSectorAdvance(world: World): {
  expiredPacts: SacrificePactId[];
  completedRiskPact: RiskPactId | null;
} {
  const state = ensureDecisionWorldState(world);
  const expiredPacts: SacrificePactId[] = [];
  const remaining: ActiveSacrificePact[] = [];

  for (let i = 0; i < state.activePacts.length; i++) {
    const p = state.activePacts[i];
    p.remainingStages -= 1;
    if (p.remainingStages <= 0) {
      expiredPacts.push(p.pactId);
      if (p.appliedMaxHpPenalty > 0) {
        for (const pl of world.players) {
          pl.stats.maxHp += p.appliedMaxHpPenalty;
          pl.maxHp = pl.stats.maxHp;
          pl.hp = Math.min(pl.maxHp, pl.hp + p.appliedMaxHpPenalty);
          pl.trailHp = Math.max(pl.trailHp, pl.hp);
        }
      }
    } else {
      remaining.push(p);
    }
  }
  state.activePacts = remaining;
  if (expiredPacts.length > 0) {
    markPlayerSynergiesDirty(world);
    for (const pl of world.players) {
      evaluatePlayerSynergies(world, pl, { recordCodex: false, force: true });
    }
  }

  // Decay temporary event buffs
  const tb = state.temporaryBuffs;
  if (tb.shieldStagesLeft > 0) tb.shieldStagesLeft -= 1;
  if (tb.alliedTurretStagesLeft > 0) tb.alliedTurretStagesLeft -= 1;
  if (tb.ammoBuffStagesLeft > 0) tb.ammoBuffStagesLeft -= 1;
  if (tb.extraMaxMpStagesLeft > 0) {
    tb.extraMaxMpStagesLeft -= 1;
    if (tb.extraMaxMpStagesLeft <= 0 && tb.extraMaxMpAmount > 0) {
      for (const pl of world.players) {
        pl.stats.maxMana = Math.max(40, pl.stats.maxMana - tb.extraMaxMpAmount);
        pl.maxMana = pl.stats.maxMana;
        pl.mana = Math.min(pl.mana, pl.maxMana);
      }
      tb.extraMaxMpAmount = 0;
    }
  }

  // Complete active Risk Pact and award payoff
  let completedRiskPact: RiskPactId | null = null;
  if (state.activeRiskPact && !state.activeRiskPact.payoffClaimed) {
    const rp = RISK_PACT_MAP[state.activeRiskPact.pactId];
    state.activeRiskPact.completed = true;
    state.activeRiskPact.payoffClaimed = true;
    completedRiskPact = rp.id;
    if (rp.payoffKind === 'extra_forge') {
      tb.guaranteedExtraForgeOps += 1;
    } else {
      tb.pendingTargetedRelicNode = true;
      world.pendingRelicDraft = true;
    }
    state.activeRiskPact = null;
  }

  return { expiredPacts, completedRiskPact };
}

/** Deterministically builds & caches a Wager Altar exact reward preview BEFORE activating. */
export function previewWagerAltar(world: World, nodeId: string): WagerRewardPreview {
  const state = ensureDecisionWorldState(world);
  const existing = state.wagerPreviewsByNodeId[nodeId];
  if (existing) return existing;

  const fantasyId = resolvePrimaryFantasyId(world, world.player.slot);
  const fDef = RUN_FANTASY_MAP[fantasyId];
  const matchingRelics = RELIC_CATALOG.filter((r) => resolveRelicFantasyTags(r.id, r.tags).includes(fantasyId));
  const useRelic = matchingRelics.length > 0 && world.rngs.loot.chance(0.68);

  const preview: WagerRewardPreview = useRelic
    ? (() => {
        const relic = world.rngs.loot.pick(matchingRelics);
        return {
          kind: 'fantasy_relic',
          title: `Reliquia: ${relic.name}`,
          subtitle: `Etiqueta ${fDef.name} · Doble premio si limpias en < 35 s o con 0 golpes T2`,
          fantasyId,
          relicId: relic.id,
        };
      })()
    : {
        kind: 'rune_upgrade',
        title: `Mejora de Runa (${fDef.name})`,
        subtitle: `Nivel +1 de Runa · Doble premio si limpias en < 35 s o con 0 golpes T2`,
        fantasyId,
        runeId: `rune_${fantasyId}`,
      };

  state.wagerPreviewsByNodeId[nodeId] = preview;
  return preview;
}

/** Spawns an immediate PR #49 Encounter Director ambush with 1 guaranteed Elite for the Wager Altar. */
export function startWagerAltarAmbush(world: World, nodeId: string): ActiveWagerAltarState {
  const state = ensureDecisionWorldState(world);
  const preview = previewWagerAltar(world, nodeId);
  const wager: ActiveWagerAltarState = {
    nodeId,
    preview,
    elapsedSec: 0,
    t2HitsTaken: 0,
    slot: world.player.slot,
    active: true,
    resolved: false,
    doubleRewardEarned: false,
  };
  state.activeWager = wager;
  spawnDirectedEncounter(world, Math.max(2, world.room.floorNumber + 1), { extraElites: 1 });
  const actor = world.player;
  world.spawnFloatingText(actor.x, actor.y - 44, `⚔ APUESTA ACTIVA: ${preview.title.toUpperCase()}`, '#fbbf24', 'callout', 1.18);
  return wager;
}

export function recordWagerT2Hit(world: World): void {
  const wager = world.runtime.decisions?.activeWager;
  if (wager?.active) wager.t2HitsTaken += 1;
}

export function tickWagerAltar(world: World, dt: number): { resolved: boolean; doubleReward: boolean } {
  const wager = world.runtime.decisions?.activeWager;
  if (!wager || !wager.active) return { resolved: false, doubleReward: false };
  wager.elapsedSec = +(wager.elapsedSec + dt).toFixed(3);
  if (!isRoomPacified(world)) return { resolved: false, doubleReward: false };

  wager.active = false;
  wager.resolved = true;
  const underTime = wager.elapsedSec < WAGER_ALTAR_CONFIG.timeLimitSec;
  const zeroT2 = wager.t2HitsTaken <= WAGER_ALTAR_CONFIG.maxT2HitsForDouble;
  wager.doubleRewardEarned = underTime || zeroT2;

  const player = world.getPlayerBySlot(wager.slot ?? world.localSlot) ?? world.getLocalPlayer();
  if (wager.preview.kind === 'fantasy_relic' && wager.preview.relicId) {
    grantRelic(world, player, wager.preview.relicId);
    if (wager.doubleRewardEarned) {
      world.shards += WAGER_ALTAR_CONFIG.bonusShardsOnDouble;
      world.pendingRelicDraft = true;
    } else {
      world.shards += WAGER_ALTAR_CONFIG.baseShardsOnClear;
    }
  } else {
    const runeKey = wager.preview.runeId ?? 'rune_sigil';
    const inv = (world.rpgProfile.runeInventory ??= {});
    inv[runeKey] = (inv[runeKey] ?? 0) + (wager.doubleRewardEarned ? 2 : 1);
    world.shards += wager.doubleRewardEarned ? WAGER_ALTAR_CONFIG.bonusShardsOnDouble : WAGER_ALTAR_CONFIG.baseShardsOnClear;
  }
  world.spawnFloatingText(
    player.x,
    player.y - 44,
    wager.doubleRewardEarned ? '★ APUESTA DOBLE GANADA ★' : '✓ APUESTA COMPLETADA',
    '#fde047',
    'callout',
    1.22,
  );
  return { resolved: true, doubleReward: wager.doubleRewardEarned };
}

/** Activates an Opt-In Risk Pact for the full stage/sector (zero "+HP" bloat). */
export function selectRiskPact(world: World, pactId: RiskPactId, stageOrSectorKey?: string): ActiveRiskPactState {
  const state = ensureDecisionWorldState(world);
  const key =
    stageOrSectorKey ??
    (world.runtime.worldRegion
      ? `region:${world.runtime.worldRegion.activeSectorId}`
      : `stage:${world.runtime.stageGraph?.stageIndex ?? world.room.floorNumber}`);
  const active: ActiveRiskPactState = { pactId, stageOrSectorKey: key, completed: false, payoffClaimed: false };
  state.activeRiskPact = active;
  const def = RISK_PACT_MAP[pactId];
  const actor = world.player;
  world.spawnFloatingText(actor.x, actor.y - 44, `${def.glyph} PACTO DE RIESGO: ${def.name.toUpperCase()}`, def.accentColor, 'callout', 1.16);
  return active;
}

export {
  applyForgeFreeReroll,
  applyForgeFundirReliquia,
  applyForgeModuladorTactico,
  applyForgeTemplarIdentidad,
  castDecisionVote,
  createCoopDecisionVote,
  listSpareRelicsForMelt,
  openCampForgeForPlayer,
  pickForgeMeltedRelic,
  tickDecisionVote,
} from './campForgeAndVote';
