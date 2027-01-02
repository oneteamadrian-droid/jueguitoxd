/**
 * GameController Actions for Decision Nodes, Mid-Run Camp Forge, Reactive Events,
 * Co-op Decision Voting, Faction-Reactive Hub/Sector A interactions, and Crucible Endgame Mutators/Seeds.
 */
import type { GameController } from '../GameController';
import type { WeaponId } from '../types';
import { CRUCIBLE_MUTATOR_MAP, type CrucibleMutatorId } from '../../data/crucibleMutators';
import {
  isRiskPactId,
  isSacrificePactId,
  isTacticalModulatorId,
  type RiskPactId,
  type SacrificePactId,
  type TacticalModulatorId,
} from '../../data/decisionNodes';
import type { ReactiveEventChoiceKind, ReactiveEventId } from '../../data/reactiveEvents';
import type { IncursionProfileId } from '../../data/incursionProfiles';
import type { RelicId } from '../../data/relics';
import type { RunFantasyId } from '../../data/runFantasies';
import { SQUAD_BREACH_DECISION } from '../../data/squadAllies';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { isAct1BatteriesExitOpen } from '../../systems/act1RoomsSystem';
import { emitTacticalPing, type TacticalPingKind } from '../../systems/coopSynergyAndRescue';
import {
  configureCrucibleRun,
  ensureCrucibleState,
  getSelectableCrucibleLimit,
} from '../../systems/crucibleRuntime';
import { resolveReactiveEventChoice, rollNextReactiveEvent } from '../../systems/decisionNodeEffects';
import {
  activateSacrificePact,
  applyForgeFreeReroll,
  applyForgeFundirReliquia,
  applyForgeModuladorTactico,
  applyForgeTemplarIdentidad,
  type ActiveDecisionModalState,
  castDecisionVote,
  type CoopDecisionVoteState,
  createCoopDecisionVote,
  ensureDecisionWorldState,
  openCampForgeForPlayer,
  pickForgeMeltedRelic,
  previewWagerAltar,
  selectRiskPact,
  startWagerAltarAmbush,
  tickDecisionVote,
} from '../../systems/decisionNodeRuntime';
import { askAgain, closeWindowOf, openWindow } from '../../systems/decisionWindows';
import { completeOnboardingCue, resetOnboardingProgress } from '../../systems/diegeticOnboarding';
import { claimDepartureBlessing, claimSectorAFieldSupply } from '../../systems/factionWorldState';
import {
  beginAct1GateStandoff,
  buildGateOrderSceneDef,
  resolveAct1GateChoice,
  type GateChoiceId,
} from '../../systems/gateSceneSystem';
import { getActiveSquadAllyId } from '../../systems/squadAllySystem';
import { purchaseHubSmuggledStash } from '../../systems/systemicInterconnect';
import type { DiegeticCueId } from '../hudTypes';
import {
  activateWorldWaypoint,
  equipMasteredWeaponInHub,
  findWaypointForAnchor,
  getCachedWorldSaveV2,
  setHubAttunementTag,
} from '../save/worldSaveStore';
import { HUB_WAYPOINT_ID } from '../save/worldSaveTypes';
import { formatDailySeedCode, generateCrucibleSeedCode, parseRunSeedCode } from '../seeds/runSeedManager';
import { resolveCrossRegionWaypoint } from '../worldRegion/regionRegistry';
import { asPlayer, forSquad, releaseHands } from './actorFeedback';
import { dispatchAsGuest } from './guestActions';
import { radioOnSquadDecision } from './controllerRadioComms';
import { checkpointCalmRoom } from './controllerSaveActions';
import { skipCurrentScene, startControllerScene } from './controllerScenes';
import { chooseWallName, skipPlate } from '../../systems/endings/endingRunner';
import { blurActiveElement, emitHudNow, notify, type ControllerState } from './controllerState';
import { isLocalCoop, isOnlineSquad } from '../../systems/localCoop';

export type CrucibleDecisionAction =
  | { kind: 'crucible_toggle_mutator'; mutatorId: CrucibleMutatorId }
  | { kind: 'crucible_set_seed'; seedCode: string; mutators?: CrucibleMutatorId[] }
  | { kind: 'crucible_reroll_seed' }
  | { kind: 'crucible_start_daily'; dateUtc?: string };

export type DecisionActionPayload =
  | { kind: 'close_modal' }
  | { kind: 'open_shrine'; nodeId: string }
  | { kind: 'open_camp_forge'; nodeId: string; slot?: number }
  | { kind: 'open_risk_pact'; nodeId: string; incursionProfile?: IncursionProfileId }
  | { kind: 'open_reactive_event'; nodeId: string; eventId?: ReactiveEventId }
  | { kind: 'vote_or_pick'; optionId: string; slot?: number }
  | { kind: 'activate_shrine_pact'; pactId: SacrificePactId }
  | { kind: 'start_wager'; nodeId: string }
  | { kind: 'forge_templar'; weaponId: WeaponId; newTag: RunFantasyId; slot?: number }
  | { kind: 'forge_modulator'; modulatorId: TacticalModulatorId; slot?: number }
  | { kind: 'forge_melt'; relicId: RelicId; slot?: number }
  | { kind: 'forge_pick_melted'; relicId: RelicId; slot?: number }
  | { kind: 'forge_free_reroll'; slot?: number }
  | { kind: 'select_risk_pact'; pactId: RiskPactId | 'none'; launchAfter?: boolean }
  | { kind: 'resolve_event'; eventId: ReactiveEventId; choice: ReactiveEventChoiceKind }
  | { kind: 'claim_departure_blessing' }
  | { kind: 'claim_sector_a_supply' }
  | { kind: 'open_waypoint'; nodeId: string }
  | { kind: 'fast_travel'; targetId: string }
  | { kind: 'set_hub_attunement'; tag?: RunFantasyId }
  | { kind: 'equip_mastered_weapon'; weaponId: WeaponId }
  | { kind: 'buy_smuggled_stash' }
  | { kind: 'tactical_ping'; pingKind?: TacticalPingKind; x?: number; y?: number }
  | { kind: 'complete_onboarding'; cueId: DiegeticCueId }
  | { kind: 'reset_onboarding' }
  | { kind: 'resolve_squad_breach'; choice: 'preserve' | 'sacrifice' | 'batteries' }
  | { kind: 'skip_scene' }
  | { kind: 'turn_plate' }
  | { kind: 'say_name'; name: string }
  | CrucibleDecisionAction;

export function handleCrucibleDecisionAction(
  ctrl: GameController,
  state: ControllerState,
  action: CrucibleDecisionAction,
): boolean {
  if (!validateHostAuthority(ctrl.world.netRole, 'crucible_mutator_change').allowed) return true;
  const save = getCachedWorldSaveV2();
  const cs = ensureCrucibleState(ctrl.world);

  if (action.kind === 'crucible_toggle_mutator') {
    const exists = cs.activeMutators.includes(action.mutatorId);
    const limit = getSelectableCrucibleLimit(save);
    let nextMutators: CrucibleMutatorId[];
    if (exists) {
      nextMutators = cs.activeMutators.filter((m) => m !== action.mutatorId);
    } else {
      if (cs.activeMutators.length >= limit) {
        notify(
          state,
          limit <= 2
            ? '🔒 Niveles 3–6 requieren conquistar Región 1 o ≥ 14 entradas en el Códice.'
            : 'Máximo 6 Mutadores de Crisol activos.',
        );
        return true;
      }
      nextMutators = [...cs.activeMutators, action.mutatorId];
    }
    configureCrucibleRun(ctrl.world, {
      seedCode: cs.isDaily ? generateCrucibleSeedCode() : cs.seedCode,
      selectedMutators: nextMutators,
      riftPressure: save.riftPressure ?? cs.riftPressure,
      reseedWorldRng: true,
    });
    const def = CRUCIBLE_MUTATOR_MAP[action.mutatorId];
    notify(
      state,
      exists
        ? `◇ Mutador desactivado: ${def.name}`
        : `${def.glyph} Mutador activo (${nextMutators.length}/${limit}): ${def.name}`,
    );
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_set_seed') {
    const parsed = parseRunSeedCode(action.seedCode);
    const nextMutators = action.mutators ?? (parsed.kind === 'daily' ? undefined : cs.activeMutators);
    const configured = configureCrucibleRun(ctrl.world, {
      seedCode: parsed.normalized,
      selectedMutators: nextMutators,
      riftPressure: parsed.kind === 'daily' ? undefined : (save.riftPressure ?? 0),
      reseedWorldRng: true,
    });
    notify(state, `Semilla aplicada: ${configured.seedCode} · Presión ${configured.riftPressure}`);
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_reroll_seed') {
    const nextSeed = generateCrucibleSeedCode();
    configureCrucibleRun(ctrl.world, {
      seedCode: nextSeed,
      selectedMutators: cs.activeMutators,
      riftPressure: save.riftPressure ?? 0,
      reseedWorldRng: true,
    });
    notify(state, `Nueva semilla compartida: ${nextSeed}`);
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_start_daily') {
    const dailyCode = formatDailySeedCode(action.dateUtc);
    configureCrucibleRun(ctrl.world, {
      seedCode: dailyCode,
      reseedWorldRng: true,
      ignoreUnlockCap: true,
    });
    notify(state, `Crisol diario: ${dailyCode} · 2 Mutadores · Presión 3`);
    ctrl.enterWorldRegion();
    return true;
  }

  return false;
}

function finalizeModalChoice(ctrl: GameController, state: ControllerState, optionId: string): void {
  const ds = ensureDecisionWorldState(ctrl.world);
  const modal = ds.activeModal;
  if (!modal) return;
  // Whoever opened it acts; what comes of it, the whole squad hears.
  asPlayer(ctrl, state, modal.ownerSlot ?? ctrl.world.localSlot, () => forSquad(ctrl, state, () => settleModalChoice(ctrl, state, modal, optionId)));
}

function settleModalChoice(ctrl: GameController, state: ControllerState, modal: ActiveDecisionModalState, optionId: string): void {
  const ds = ensureDecisionWorldState(ctrl.world);
  if (modal.kind === 'shrine') {
    const wp = findWaypointForAnchor(modal.nodeId);
    if (wp) activateWorldWaypoint(ctrl.world, wp.id);
    if (optionId === 'wager_ambush') {
      if (ctrl.world.runtime.worldRegion && !ctrl.world.runtime.worldRegion.usedInteractableIds.includes(modal.nodeId)) {
        ctrl.world.runtime.worldRegion.usedInteractableIds.push(modal.nodeId);
      }
      startWagerAltarAmbush(ctrl.world, modal.nodeId);
      ctrl.audio.playPickup();
      notify(state, 'Altar de Apuesta activado · Limpia en menos de 35 s o sin recibir golpes fuertes');
    } else if (isSacrificePactId(optionId)) {
      if (ctrl.world.runtime.worldRegion && !ctrl.world.runtime.worldRegion.usedInteractableIds.includes(modal.nodeId)) {
        ctrl.world.runtime.worldRegion.usedInteractableIds.push(modal.nodeId);
      }
      activateSacrificePact(ctrl.world, optionId);
      ctrl.audio.playSynergyActivated();
      notify(state, 'Pacto de Sacrificio sellado');
    }
    ds.activeModal = null;
    checkpointCalmRoom(ctrl, state);
  } else if (modal.kind === 'reactive_event' && modal.eventId) {
    const choice: ReactiveEventChoiceKind =
      optionId === 'unlock' || optionId === 'faction' ? optionId : 'base';
    const res = resolveReactiveEventChoice(ctrl.world, modal.eventId, choice);
    if (res.ok) {
      ctrl.audio.playRelicPickup(false);
      notify(state, res.summary);
      ds.activeModal = null;
      checkpointCalmRoom(ctrl, state);
    } else if (res.reason) {
      notify(state, res.reason);
      askAgain(modal);
    }
  } else if (modal.kind === 'risk_pact') {
    if (isRiskPactId(optionId)) {
      selectRiskPact(ctrl.world, optionId);
      ctrl.audio.playSynergyActivated();
    }
    const incProfile = modal.incursionProfile ?? null;
    ds.activeModal = null;
    ctrl.launchExpeditionFromHub(undefined, incProfile);
  } else if (modal.kind === 'squad_breach') {
    const outcome = optionId === SQUAD_BREACH_DECISION.sacrificeOptionId ? 'sacrificed' : 'preserved';
    applySquadBreachChoice(ctrl, state, outcome);
  }
}

function applySquadBreachChoice(ctrl: GameController, state: ControllerState, choice: GateChoiceId): boolean {
  if (ctrl.world.netRole === 'client') return false;
  const ds = ensureDecisionWorldState(ctrl.world);
  const res = resolveAct1GateChoice(ctrl.world, choice);
  // Closed even when nobody is left to choose: a window that cannot be answered would lock the squad in.
  if (ds.activeModal?.kind === 'squad_breach') ds.activeModal = null;
  if (!res.ok || !res.allyId) return false;
  skipCurrentScene(ctrl);
  if (choice === 'sacrificed') ctrl.audio.playBossIntroStinger();
  else ctrl.audio.playSynergyActivated();
  notify(state, res.noticeText);
  checkpointCalmRoom(ctrl, state);
  blurActiveElement();
  emitHudNow(ctrl, state);
  radioOnSquadDecision(ctrl, state, choice === 'sacrificed' ? 'sacrificed' : 'preserved', res.allyId);
  return true;
}

export function openDecisionSquadBreach(ctrl: GameController, state: ControllerState): boolean {
  if (ctrl.world.netRole === 'client') return false;
  const allyId = getActiveSquadAllyId(ctrl.world);
  if (!allyId) return false;
  beginAct1GateStandoff(ctrl.world);
  startControllerScene(ctrl, state, buildGateOrderSceneDef(ctrl.world, allyId));
  const ds = ensureDecisionWorldState(ctrl.world);
  ds.activeModal = {
    kind: 'squad_breach',
    nodeId: SQUAD_BREACH_DECISION.nodeId,
    squadAllyId: allyId,
    batteriesExit: isAct1BatteriesExitOpen(ctrl.world),
    vote: null,
  };
  ctrl.input.clearAll();
  emitHudNow(ctrl, state);
  return true;
}

const voteOn = (ctrl: GameController, nodeId: string, options: readonly string[]): CoopDecisionVoteState | null =>
  (isOnlineSquad(ctrl.world) ? createCoopDecisionVote(nodeId, options) : null);

export function openDecisionShrine(ctrl: GameController, state: ControllerState, nodeId: string): void {
  previewWagerAltar(ctrl.world, nodeId);
  openWindow(ctrl.world, ctrl.world.player.slot, { kind: 'shrine', nodeId, vote: voteOn(ctrl, nodeId, ['caliz_de_acero', 'voto_del_duelista', 'carga_volatil', 'wager_ambush']) });
  releaseHands(ctrl, state);
  emitHudNow(ctrl, state);
}

export function openDecisionCampForge(
  ctrl: GameController,
  state: ControllerState,
  nodeId: string,
  by = ctrl.world.player.slot,
): void {
  const slot = isLocalCoop(ctrl.world) ? ctrl.world.localSlot : by;
  openCampForgeForPlayer(ctrl.world, slot, nodeId);
  openWindow(ctrl.world, slot, { kind: 'camp_forge', nodeId, vote: null });
  releaseHands(ctrl, state);
  emitHudNow(ctrl, state);
}

export function openDecisionRiskPact(
  ctrl: GameController,
  state: ControllerState,
  nodeId: string,
  incursionProfile?: IncursionProfileId,
): void {
  openWindow(ctrl.world, ctrl.world.player.slot, {
    kind: 'risk_pact',
    nodeId,
    ...(incursionProfile ? { incursionProfile } : {}),
    vote: voteOn(ctrl, nodeId, ['suelo_inestable', 'escolta_de_elite', 'marea_de_calor', 'none']),
  });
  releaseHands(ctrl, state);
  emitHudNow(ctrl, state);
}

export function openDecisionWaypoint(ctrl: GameController, state: ControllerState, nodeId: string): void {
  openWindow(ctrl.world, ctrl.world.player.slot, { kind: 'waypoint', nodeId, vote: null });
  releaseHands(ctrl, state);
  emitHudNow(ctrl, state);
}

export function openDecisionReactiveEvent(
  ctrl: GameController,
  state: ControllerState,
  nodeId: string,
  explicitEventId?: ReactiveEventId,
): boolean {
  const eventId = explicitEventId ?? rollNextReactiveEvent(ctrl.world);
  if (!eventId) return false;
  openWindow(ctrl.world, ctrl.world.player.slot, { kind: 'reactive_event', nodeId, eventId, vote: voteOn(ctrl, nodeId, ['base', 'unlock', 'faction']) });
  releaseHands(ctrl, state);
  emitHudNow(ctrl, state);
  return true;
}

export function tickDecisionModalVote(ctrl: GameController, state: ControllerState, dt: number): void {
  const vote = ctrl.world.runtime.decisions?.activeModal?.vote;
  if (!vote || vote.resolvedOptionId) return;
  const res = tickDecisionVote(ctrl.world, vote, dt);
  if (res.resolved && res.winner) {
    finalizeModalChoice(ctrl, state, res.winner);
    emitHudNow(ctrl, state);
  }
}

export function dispatchDecisionAction(
  ctrl: GameController,
  state: ControllerState,
  action: DecisionActionPayload,
): { ok: boolean; message?: string } {
  const asGuest = dispatchAsGuest(ctrl, state, action);
  if (asGuest) return asGuest;
  const ds = ensureDecisionWorldState(ctrl.world);
  const slot = 'slot' in action && action.slot !== undefined ? action.slot : ctrl.world.player.slot;

  if (action.kind === 'close_modal') {
    if (!closeWindowOf(ctrl.world, slot)) return { ok: false };
    blurActiveElement();
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'turn_plate') return { ok: skipPlate(ctrl.world) };
  if (action.kind === 'say_name') return { ok: chooseWallName(ctrl.world, action.name) };
  if (action.kind === 'skip_scene') {
    return { ok: skipCurrentScene(ctrl) };
  }
  if (action.kind === 'resolve_squad_breach') {
    const choice: GateChoiceId = action.choice === 'sacrifice' ? 'sacrificed' : action.choice === 'batteries' ? 'batteries' : 'preserved';
    if (choice === 'batteries' && !isAct1BatteriesExitOpen(ctrl.world)) return { ok: false };
    return { ok: applySquadBreachChoice(ctrl, state, choice) };
  }
  if (action.kind === 'open_shrine') {
    openDecisionShrine(ctrl, state, action.nodeId);
    return { ok: true };
  }
  if (action.kind === 'open_camp_forge') {
    openDecisionCampForge(ctrl, state, action.nodeId, slot);
    return { ok: true };
  }
  if (action.kind === 'open_risk_pact') {
    openDecisionRiskPact(ctrl, state, action.nodeId, action.incursionProfile);
    return { ok: true };
  }
  if (action.kind === 'open_reactive_event') {
    const opened = openDecisionReactiveEvent(ctrl, state, action.nodeId, action.eventId);
    return { ok: opened };
  }
  if (action.kind === 'vote_or_pick') {
    const modal = ds.activeModal;
    if (!modal) return { ok: false };
    if (modal.vote && ctrl.world.players.length > 1) {
      const res = castDecisionVote(ctrl.world, modal.vote, slot, action.optionId);
      if (res.resolved && res.winner) finalizeModalChoice(ctrl, state, res.winner);
    } else {
      finalizeModalChoice(ctrl, state, action.optionId);
    }
    blurActiveElement();
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'activate_shrine_pact') {
    activateSacrificePact(ctrl.world, action.pactId);
    ds.activeModal = null;
    checkpointCalmRoom(ctrl, state);
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'start_wager') {
    startWagerAltarAmbush(ctrl.world, action.nodeId);
    ds.activeModal = null;
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'forge_templar') {
    const res = applyForgeTemplarIdentidad(ctrl.world, slot, action.weaponId, action.newTag);
    if (res.ok) { ctrl.audio.playSynergyActivated(); checkpointCalmRoom(ctrl, state); }
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'forge_modulator') {
    if (!isTacticalModulatorId(action.modulatorId)) return { ok: false };
    const res = applyForgeModuladorTactico(ctrl.world, slot, action.modulatorId);
    if (res.ok) { ctrl.audio.playPickup(); checkpointCalmRoom(ctrl, state); }
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'forge_melt') {
    const res = applyForgeFundirReliquia(ctrl.world, slot, action.relicId);
    if (res.ok) { ctrl.audio.playPickup(); checkpointCalmRoom(ctrl, state); }
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'forge_pick_melted') {
    const ok = pickForgeMeltedRelic(ctrl.world, slot, action.relicId);
    if (ok) { ctrl.audio.playRelicPickup(true); checkpointCalmRoom(ctrl, state); }
    emitHudNow(ctrl, state);
    return { ok };
  }
  if (action.kind === 'forge_free_reroll') {
    const res = applyForgeFreeReroll(ctrl.world, slot);
    if (res.ok) ctrl.audio.playReroll();
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'open_waypoint') {
    openDecisionWaypoint(ctrl, state, action.nodeId);
    return { ok: true };
  }
  if (action.kind === 'fast_travel') {
    closeWindowOf(ctrl.world, slot);
    completeOnboardingCue(ctrl.world, 'first_map_waypoint');
    const resolved = resolveCrossRegionWaypoint(action.targetId);
    if (!resolved.ok) {
      if (resolved.reason) notify(state, resolved.reason);
      return { ok: false, message: resolved.reason };
    }
    if (resolved.isHub || action.targetId === HUB_WAYPOINT_ID) {
      ctrl.returnToCityHub();
      return { ok: true };
    }
    const wp = resolved.waypoint!;
    ctrl.enterWorldRegion(wp.regionId, wp.sectorId, wp.spawnId);
    notify(state, `Viaje rápido: ${wp.label}`);
    return { ok: true };
  }
  if (action.kind === 'set_hub_attunement') {
    const res = setHubAttunementTag(action.tag);
    if (res.ok) ctrl.audio.playWeaponSwitch();
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'equip_mastered_weapon') {
    const res = equipMasteredWeaponInHub(ctrl.world, action.weaponId);
    if (res.ok) ctrl.audio.playWeaponSwitch();
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'buy_smuggled_stash') {
    const res = purchaseHubSmuggledStash(ctrl.world);
    if (res.ok && res.relic) { ctrl.audio.playRelicPickup(true); notify(state, res.relic.name); }
    else if (res.reason) notify(state, res.reason);
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason };
  }
  if (action.kind === 'select_risk_pact') {
    const incProfile = ds.activeModal?.incursionProfile ?? null;
    if (action.pactId !== 'none') selectRiskPact(ctrl.world, action.pactId);
    ds.activeModal = null;
    if (action.launchAfter) ctrl.launchExpeditionFromHub(undefined, incProfile);
    else emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'resolve_event') {
    const res = resolveReactiveEventChoice(ctrl.world, action.eventId, action.choice);
    if (res.ok) { ds.activeModal = null; notify(state, res.summary); checkpointCalmRoom(ctrl, state); }
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.reason ?? res.summary };
  }
  if (action.kind === 'claim_departure_blessing') {
    const res = claimDepartureBlessing(ctrl.world);
    if (res.ok && res.label) { ctrl.audio.playSynergyActivated(); notify(state, res.label); }
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.label };
  }
  if (action.kind === 'claim_sector_a_supply') {
    const res = claimSectorAFieldSupply(ctrl.world);
    if (res.ok) { ctrl.audio.playPickup(); checkpointCalmRoom(ctrl, state); }
    notify(state, res.message);
    emitHudNow(ctrl, state);
    return { ok: res.ok, message: res.message };
  }
  if (action.kind === 'tactical_ping') {
    const me = ctrl.world.getLocalPlayer();
    const ptr = ctrl.input.pointer;
    const tx = action.x ?? (ptr.inside ? ptr.worldX : me.x + Math.cos(me.aimAngle) * 110);
    const ty = action.y ?? (ptr.inside ? ptr.worldY : me.y + Math.sin(me.aimAngle) * 110);
    if (ctrl.world.netRole === 'client') {
      ctrl.net.sendAction({ type: 'tactical_ping', pingKind: action.pingKind, pingX: Math.round(tx), pingY: Math.round(ty) });
      ctrl.audio.playTacticalPing(action.pingKind ?? 'target');
      return { ok: true };
    }
    const ping = emitTacticalPing(ctrl.world, me.slot, action.pingKind, tx, ty);
    if (ping) ctrl.audio.playTacticalPing(ping.kind);
    return { ok: Boolean(ping) };
  }
  if (action.kind === 'complete_onboarding') {
    completeOnboardingCue(ctrl.world, action.cueId);
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (action.kind === 'reset_onboarding') {
    resetOnboardingProgress(ctrl.world);
    notify(state, 'Las pistas vuelven a salir');
    emitHudNow(ctrl, state);
    return { ok: true };
  }
  if (
    action.kind === 'crucible_toggle_mutator' ||
    action.kind === 'crucible_set_seed' ||
    action.kind === 'crucible_reroll_seed' ||
    action.kind === 'crucible_start_daily'
  ) {
    return { ok: handleCrucibleDecisionAction(ctrl, state, action) };
  }
  return { ok: false };
}
