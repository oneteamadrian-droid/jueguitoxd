import type { GameController } from '../GameController';
import { buildHostCampaign } from '../net/hostCampaign';
import { buildNetSnapshot, buildPrivateState, capFxEvents } from '../netSnapshot';
import type { PlayerEntity } from '../types';
import type { RemoteClientAction } from '../../engine/MultiplayerClient';
import { LocalPadInput } from '../../engine/LocalPadInput';
import { RemoteInput } from '../../engine/RemoteInput';
import {
  cycleHubDummyMode,
  forgetPortalReady,
  toggleHubPortalReady,
  updateCityHubSimulation,
  type HubStepOutcome,
} from '../hub/cityHubSimulation';
import { getCityHubState } from '../hub/cityHubState';
import type { PlayerInputSource } from '../../engine/InputManager';
import { updateCollisionSystem } from '../../systems/CollisionSystem';
import { updateEnemyAISystem } from '../../systems/EnemyAISystem';
import { updateMovementSystem } from '../../systems/MovementSystem';
import { updatePetSystem } from '../../systems/PetSystem';
import { updateCompanions } from '../../systems/companions';
import { updateLineSoldiers } from '../../systems/lineSoldiers';
import { updateSquadAllySystem } from '../../systems/squadAllySystem';
import { updateSquadAllyWounds } from '../../systems/squadAllyWounds';
import { beginRelicTick, updateRelicSystem } from '../../systems/RelicSystem';
import { updateWeaponSystem } from '../../systems/WeaponSystem';
import { updateClassSkillRuntime } from '../../systems/skills/classActiveSkills';
import {
  abandonModal,
  autoResolveModal,
  declineWeaponOfferCore,
  replaceWeaponSlotCore,
  rerollUpgradesCore,
  runAsModalOwner,
  selectUpgradeCore,
  skipCursedPactCore,
} from './controllerModals';
import { comeBack, stepAway } from '../world/worldSquad';
import { castDoorVote, createDoorVoteState } from '../world/runDoors';
import { emitTacticalPing } from '../../systems/coopSynergyAndRescue';
import { forgetWindowsOf } from '../../systems/decisionWindows';
import { asPlayer } from './actorFeedback';
import { receiveGuestBuild } from './controllerRpgActions';
import { isLocalCoop } from '../../systems/localCoop';
import { handleGuestDecision, tellLeadDecides } from './guestActions';
import { keepLocalPairTogether } from './localCoop';
import { interactAs } from './interactions';
import { NetSecurityGuard, sanitizeNetPacket } from '../../engine/net/netSecurityGuard';
import { emitHudNow, SNAPSHOT_EVERY_TICKS, type ControllerState } from './controllerState';

const hostSecurityByState = new WeakMap<ControllerState, NetSecurityGuard>();
function getHostSecurity(state: ControllerState): NetSecurityGuard {
  let guard = hostSecurityByState.get(state);
  if (!guard) hostSecurityByState.set(state, (guard = new NetSecurityGuard()));
  return guard;
}

export function coopAfterRunStart(ctrl: GameController, state: ControllerState): void {
  state.netRoomRef = null;
  state.lastSentPhase = '';
  state.lastPrivateSent.clear();
  // The first room has already spawned: drop leftovers of the old run but keep this run's Echo arrival and
  // the radio flush of a defeat that relaunches within the same tick.
  const kept = state.fxBuffer.filter((ev) => ev.type === 'echo_spawn' || ev.type === 'radio_flush');
  state.fxBuffer.splice(0, state.fxBuffer.length, ...kept);
  for (const ri of state.remoteInputs.values()) ri.clear();
  if (!state.suppressAnnounce) {
    ctrl.net.sendRoomEvent({ kind: 'run_start', seed: ctrl.world.seed });
  }
}

// ---------------------------------------------------------------- host: simulate every squad member

export function runSquadSystems(ctrl: GameController, state: ControllerState, dt: number): void {
  const w = ctrl.world;
  beginRelicTick(w);
  const local = w.getLocalPlayer();
  w.withPlayer(local, () => {
    updateMovementSystem(w, ctrl.input, dt);
    updateWeaponSystem(w, ctrl.input, dt, (combo) => ctrl.audio.playTrackTick(combo));
  });

  if (w.players.length > 1) {
    for (const p of w.players) {
      if (p === local) continue;
      const hands = handsOf(state, p.slot);
      if (!hands) continue;
      hands.tickBuffers(dt);
      w.withPlayer(p, () => {
        updateMovementSystem(w, hands, dt);
        updateWeaponSystem(w, hands, dt, () => undefined);
      });
      changeWeapon(ctrl, p, hands);
      if (takeInteract(hands)) interactAs(ctrl, state, p.slot);
    }
  }
  keepLocalPairTogether(ctrl, dt);

  // The companion pet & Act 1 squad ally follow the first squad member still standing.
  const lead = w.livingPlayers()[0];
  if (lead) {
    w.withPlayer(lead, () => {
      updatePetSystem(w, dt);
      updateSquadAllySystem(w, dt);
    });
  }
  updateCompanions(w, dt);
  updateLineSoldiers(w, dt);
  updateSquadAllyWounds(w, dt);
  updateEnemyAISystem(w, ctrl.input.pointer, dt, false);
  updateRelicSystem(w, dt);
  updateClassSkillRuntime(w, dt);
  updateCollisionSystem(w, dt);
  w.updateRevive(dt);
}

/** Host-side City-Hub simulation step for 1-4 players (agile movement, Training Dummy & Portal vote). */
export function runHubSquadSystems(ctrl: GameController, state: ControllerState, dt: number): HubStepOutcome {
  const w = ctrl.world;
  const inputsBySlot = new Map<number, PlayerInputSource>();
  const local = w.getLocalPlayer();
  inputsBySlot.set(local.slot, ctrl.input);

  if (w.players.length > 1) {
    for (const p of w.players) {
      if (p === local) continue;
      const hands = handsOf(state, p.slot);
      if (!hands) continue;
      hands.tickBuffers(dt);
      inputsBySlot.set(p.slot, hands);
      changeWeapon(ctrl, p, hands);
      if (takeInteract(hands)) {
        const near = getCityHubState(w)?.nearStationBySlot[p.slot];
        if (near === 'training_dummy') cycleHubDummyMode(w);
        else if (near && isLocalCoop(w)) tellLeadDecides(w, p);
        else if (near === 'expedition_portal') toggleHubPortalReady(w, p.slot);
      }
    }
  }
  const outcome = updateCityHubSimulation(w, inputsBySlot, dt);
  if (!outcome.launchExpedition) keepLocalPairTogether(ctrl, dt);
  return outcome;
}

/** Who moves that body: the pad on this machine, or what came over the network, which has a queue to catch up with. */
function handsOf(state: ControllerState, slot: number): LocalPadInput | RemoteInput | null {
  const local = state.localInputs.get(slot);
  if (local) return local;
  const remote = state.remoteInputs.get(slot) ?? null;
  remote?.advanceQueuedInput();
  return remote;
}

const takeInteract = (hands: LocalPadInput | RemoteInput): boolean =>
  hands instanceof LocalPadInput ? hands.takeRequest('interact') : hands.takeInteract();

function changeWeapon(ctrl: GameController, p: PlayerEntity, hands: LocalPadInput | RemoteInput): void {
  const w = ctrl.world;
  const sw = hands instanceof LocalPadInput ? null : hands.takeWeaponSwitch();
  if (sw !== null) w.withPlayer(p, () => w.switchWeaponSlot(sw));
  const cy = hands.takeCycleDelta();
  if (cy === null || p.unlockedWeapons.length <= 1) return;
  w.withPlayer(p, () => w.cycleWeapon(cy));
  if (hands instanceof LocalPadInput) ctrl.audio.playWeaponSwitch();
}

export function handleRemoteAction(
  ctrl: GameController,
  state: ControllerState,
  slot: number,
  a: RemoteClientAction,
): void {
  if (ctrl.world.netRole !== 'host' || !a || typeof a.type !== 'string') return;
  const rate = getHostSecurity(state).checkPacket(slot, Date.now());
  if (!rate.allowed) {
    if (rate.shouldDisconnect) handlePlayerLeft(ctrl, state, slot);
    return;
  }
  if (!sanitizeNetPacket(a as unknown as Record<string, unknown>).ok) return;
  // In the window that is open, whoever opened it chooses, hears it and reads it.
  const asModalOwner = (choose: () => void): void => asPlayer(ctrl, state, slot, () => runAsModalOwner(ctrl, slot, choose));
  switch (a.type) {
    case 'interact':
      interactAs(ctrl, state, slot);
      break;
    case 'transmute':
      asPlayer(ctrl, state, slot, () => ctrl.transmuteCommonRelics());
      break;
    case 'loadout':
      receiveGuestBuild(ctrl, state, slot, a.loadout);
      break;
    case 'decision':
      handleGuestDecision(ctrl, state, slot, a.decision);
      break;
    case 'hub_interact':
      if (ctrl.fsm.is('hub')) {
        const near = getCityHubState(ctrl.world)?.nearStationBySlot[slot];
        if (near === 'training_dummy') cycleHubDummyMode(ctrl.world);
        else if (near === 'expedition_portal') toggleHubPortalReady(ctrl.world, slot);
        emitHudNow(ctrl, state);
      }
      break;
    case 'hub_portal_ready':
      if (ctrl.fsm.is('hub')) {
        toggleHubPortalReady(ctrl.world, slot);
        emitHudNow(ctrl, state);
      }
      break;
    case 'vote_door':
      if (typeof a.doorId === 'string' && ctrl.world.room.exitGate.unlocked) {
        const doors = ctrl.world.room.routeDoors ?? [];
        if (doors.some((d) => d.id === a.doorId)) {
          if (!ctrl.world.doorVote || !ctrl.world.doorVote.active) {
            ctrl.world.doorVote = createDoorVoteState(
              doors.map((d) => d.id),
              0,
            );
          }
          const livingSlots = ctrl.world.livingPlayers().map((p) => p.slot);
          const res = castDoorVote(ctrl.world.doorVote, slot, a.doorId, livingSlots);
          if (res.resolvedDoorId) {
            ctrl.world.selectedRouteDoorId = res.resolvedDoorId;
            ctrl.world.doorVote.timeLeftSec = 0;
          }
          emitHudNow(ctrl, state);
        }
      }
      break;
    case 'select_upgrade':
      if (typeof a.upgradeId === 'string') {
        const id = a.upgradeId;
        asModalOwner(() => selectUpgradeCore(ctrl, state, id));
      }
      break;
    case 'reroll_upgrades':
      asModalOwner(() => rerollUpgradesCore(ctrl, state));
      break;
    case 'skip_pact':
      asModalOwner(() => skipCursedPactCore(ctrl, state));
      break;
    case 'replace_weapon':
      if (a.slotIndex === 0 || a.slotIndex === 1) {
        const idx = a.slotIndex;
        asModalOwner(() => replaceWeaponSlotCore(ctrl, state, idx));
      }
      break;
    case 'decline_weapon':
      asModalOwner(() => declineWeaponOfferCore(ctrl, state));
      break;
    case 'tactical_ping': {
      const ping = emitTacticalPing(ctrl.world, slot, a.pingKind, a.pingX, a.pingY);
      if (ping) ctrl.audio.playTacticalPing(ping.kind);
      break;
    }
    default:
      break;
  }
  state.lastPrivateSent.delete(slot);
}

export function handlePlayerDisconnected(
  ctrl: GameController,
  state: ControllerState,
  slot: number,
  graceMs: number,
): void {
  const w = ctrl.world;
  if (w.netRole !== 'host' || slot === w.localSlot) return;
  // Their window is answered for them, as when its time runs out.
  if (ctrl.fsm.is('upgrade') && w.modalOwnerSlot === slot) autoResolveModal(ctrl, state);
  if (ctrl.fsm.is('upgrade') && w.modalOwnerSlot === slot) abandonModal(ctrl, state);
  const p = stepAway(w, slot);
  if (!p) return;
  state.remoteInputs.delete(slot);
  forgetWindowsOf(w, slot);
  forgetPortalReady(w, slot);
  const sec = Math.max(1, Math.round(graceMs / 1000));
  w.spawnFloatingText(p.x, p.y - 30, `${p.name} reconectando… (${sec}s)`, '#c9973e', 'callout', 1.0);
  emitHudNow(ctrl, state);
}

export function handlePlayerReconnected(ctrl: GameController, state: ControllerState, slot: number): void {
  const w = ctrl.world;
  if (w.netRole !== 'host' || slot === w.localSlot) return;
  const p = comeBack(w, slot) ?? w.getPlayerBySlot(slot);
  if (!p) return;
  state.remoteInputs.set(slot, new RemoteInput());

  // Immediately push room geometry + full keyframe snapshot + private state to the reconnected guest.
  ctrl.net.resetSnapshotEncoder();
  ctrl.net.sendDirect(slot, {
    kind: 'room_sync',
    serial: state.roomSerial,
    layout: w.room,
    ...(w.runtime.stageGraph ? { stageGraph: w.runtime.stageGraph } : {}),
    seed: w.seed,
    phase: ctrl.fsm.phase,
  });

  const ackSeqBySlot = new Map<number, number>();
  for (const [s, ri] of state.remoteInputs) {
    const ack = ri.getLastProcessedSeq();
    if (ack > 0) ackSeqBySlot.set(s, ack);
  }
  const fullSnap = buildNetSnapshot(w, {
    tick: state.netTick,
    phase: ctrl.fsm.phase,
    roomSerial: state.roomSerial,
    modalSecondsLeft: state.session.modalSecondsLeft,
    fx: [],
    ackSeqBySlot,
  });
  ctrl.net.sendDirect(slot, { kind: 'full_snapshot', snapshot: fullSnap });

  state.lastPrivateSent.delete(slot);
  sendPrivateStateForSlot(ctrl, state, slot);
  state.campaignSent.delete(slot);
  sendCampaign(ctrl, state);

  w.spawnFloatingText(p.x, p.y - 30, `${p.name} recupera la conexión`, '#2ea893', 'callout', 1.0);
  emitHudNow(ctrl, state);
}

export function handlePlayerLeft(ctrl: GameController, state: ControllerState, slot: number): void {
  const w = ctrl.world;
  if (w.netRole !== 'host') return;
  if (slot === w.localSlot) return; // the host can never "leave" this way
  const gone = w.getPlayerBySlot(slot) ?? w.awayPlayers.find((p) => p.slot === slot);
  if (!gone) return;
  w.players = w.players.filter((p) => p !== gone);
  w.awayPlayers = w.awayPlayers.filter((p) => p !== gone);
  // Nor do they come back as a body without hands in the next outing.
  w.squadRoster = w.squadRoster.filter((seat) => seat.slot !== slot);
  state.earned.delete(slot);
  state.remoteInputs.delete(slot);
  state.lastPrivateSent.delete(slot);
  state.campaignSent.delete(slot);
  forgetWindowsOf(w, slot);
  forgetPortalReady(w, slot);
  getHostSecurity(state).clearClient(slot);
  state.session.draftQueue = state.session.draftQueue.filter((s) => s !== slot);
  w.spawnFloatingText(gone.x, gone.y - 30, `${gone.name} se desconectó`, '#94a3b8', 'callout', 1.0);
  if (ctrl.fsm.is('upgrade') && w.modalOwnerSlot === slot) abandonModal(ctrl, state);
  emitHudNow(ctrl, state);
}

// ---------------------------------------------------------------- host: network output

export function coopHostAfterTick(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  if (!ctrl.net.isConnected()) return;
  state.netTick += 1;

  if (w.room !== state.netRoomRef) {
    state.netRoomRef = w.room;
    state.roomSerial += 1;
    ctrl.net.sendRoomEvent({
      kind: 'room',
      serial: state.roomSerial,
      layout: w.room,
      ...(w.runtime.stageGraph ? { stageGraph: w.runtime.stageGraph } : {}),
    });
    state.lastSentPhase = '';
  }

  const phase = ctrl.fsm.phase;
  const phaseChanged = phase !== state.lastSentPhase;
  if (phaseChanged || state.netTick % SNAPSHOT_EVERY_TICKS === 0) {
    const fx = capFxEvents(state.fxBuffer.splice(0));
    const ackSeqBySlot = new Map<number, number>();
    for (const [slot, ri] of state.remoteInputs) {
      const ack = ri.getLastProcessedSeq();
      if (ack > 0) ackSeqBySlot.set(slot, ack);
    }
    ctrl.net.sendSnapshot(
      buildNetSnapshot(w, {
        tick: state.netTick,
        phase,
        roomSerial: state.roomSerial,
        modalSecondsLeft: state.session.modalSecondsLeft,
        fx,
        ackSeqBySlot,
      }),
    );
    state.lastSentPhase = phase;
  }
  if (phaseChanged || state.netTick % 6 === 0) sendPrivateStates(ctrl, state);
  if (phaseChanged || state.netTick % CAMPAIGN_EVERY_TICKS === 0) sendCampaign(ctrl, state);
  if (phaseChanged || state.netTick % EARNINGS_EVERY_TICKS === 0) sendEarnings(ctrl, state);
}

const EARNINGS_EVERY_TICKS = 20;

/** What each guest has earned goes to their own save. Whoever is away finds it on coming back. */
function sendEarnings(ctrl: GameController, state: ControllerState): void {
  for (const [slot, earned] of state.earned) {
    if (earned.length === 0 || !state.remoteInputs.has(slot)) continue;
    ctrl.net.sendDirect(slot, { kind: 'earned', earned });
    state.earned.set(slot, []);
  }
}

const CAMPAIGN_EVERY_TICKS = 60;

/** What the campaign looks like to who visits it. It changes a few times in an outing, and only then it travels. */
function sendCampaign(ctrl: GameController, state: ControllerState): void {
  if (state.remoteInputs.size === 0) return;
  const campaign = buildHostCampaign(ctrl.world);
  const key = JSON.stringify(campaign);
  for (const slot of state.remoteInputs.keys()) {
    if (state.campaignSent.get(slot) === key) continue;
    state.campaignSent.set(slot, key);
    ctrl.net.sendDirect(slot, { kind: 'campaign', campaign });
  }
}

function sendPrivateStateForSlot(ctrl: GameController, state: ControllerState, slot: number): void {
  const st = buildPrivateState(ctrl.world, slot, Math.ceil(Math.max(0, state.session.modalSecondsLeft)));
  if (!st) return;
  const key = JSON.stringify(st);
  if (state.lastPrivateSent.get(slot) === key) return;
  state.lastPrivateSent.set(slot, key);
  ctrl.net.sendDirect(slot, { kind: 'private', state: st });
}

function sendPrivateStates(ctrl: GameController, state: ControllerState): void {
  for (const slot of state.remoteInputs.keys()) {
    sendPrivateStateForSlot(ctrl, state, slot);
  }
}
