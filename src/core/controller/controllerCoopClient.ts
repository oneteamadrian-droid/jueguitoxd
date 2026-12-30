import type { GameController, MpNotice } from '../GameController';
import { tickRoomMachine } from '../../systems/roomMachines';
import {
  applyNetFx,
  applyNetNarrativeSnapshot,
  applyNetSnapshot,
  applyPrivateState,
  ClientMirrorState,
  stepClientInterpolation,
} from '../netSnapshot';
import type {
  CharacterAppearance,
  HudSnapshot,
  NetPrivateState,
  NetWorldSnapshot,
  RoomLayout,
  SquadLoadoutSnapshot,
  SquadSeat,
} from '../types';
import { MultiplayerClient, type MultiplayerLobbyState } from '../../engine/MultiplayerClient';
import { RemoteInput } from '../../engine/RemoteInput';
import { sanitizeHeroKit } from '../heroKit';
import { sanitizeSquadLoadoutSnapshot } from '../rpg/squadLoadout';
import * as coopHost from './controllerCoopHost';
import { sendCoopClientInput } from './coopClientInput';
import { receiveRadioFx } from './controllerRadioComms';
import { enterCityHubInWorld } from '../hub/cityHubSimulation';
import type { StageGraph } from '../expedition/stageGraphGenerator';
import { pollGamepad, syncSoundtrack } from './controllerFeedback';
import { stepRadioDialInput } from './controllerRadioDial';
import {
  blurActiveElement,
  CLIENT_INPUT_EVERY_TICKS,
  emitHudNow,
  notify,
  recordFinishedRun,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';

// ===============================================================================================
// CO-OP (LAN / online): lobby, run bootstrap and the remote-client mirror.
// ===============================================================================================

export function subscribeLobby(
  ctrl: GameController,
  state: ControllerState,
  listener: (s: MultiplayerLobbyState) => void,
): () => void {
  state.lobbyListeners.add(listener);
  listener(ctrl.net.getState());
  return () => {
    state.lobbyListeners.delete(listener);
  };
}

export function subscribeNotice(state: ControllerState, listener: (n: MpNotice) => void): () => void {
  state.noticeListeners.add(listener);
  return () => {
    state.noticeListeners.delete(listener);
  };
}

export function createCoopNetClient(ctrl: GameController, state: ControllerState): MultiplayerClient {
  return new MultiplayerClient({
    onLobbyChange: (lobby) => handleLobbyChange(ctrl, state, lobby),
    onGameStarted: (payload) => handleGameStarted(ctrl, state, payload),
    onRemoteInput: (slot, command) => state.remoteInputs.get(slot)?.ingest(command),
    onRemoteAction: (slot, action) => coopHost.handleRemoteAction(ctrl, state, slot, action),
    onSnapshot: (snapshot) => handleNetSnapshot(ctrl, state, snapshot),
    onRoomEvent: (event) => handleRoomEvent(ctrl, state, event),
    onDirect: (payload) => handleDirect(ctrl, state, payload),
    onPlayerDisconnected: (slot, graceMs) => coopHost.handlePlayerDisconnected(ctrl, state, slot, graceMs),
    onPlayerReconnected: (slot) => coopHost.handlePlayerReconnected(ctrl, state, slot),
    onPlayerLeft: (slot) => coopHost.handlePlayerLeft(ctrl, state, slot),
    onReconnecting: () => emitHudNow(ctrl, state),
    onReconnected: (payload) => handleClientReconnected(ctrl, state, payload),
    onRoomClosed: (reason) =>
      ctrl.leaveCoop(reason === 'host_left' ? 'El anfitrión salió: la partida terminó.' : 'La sala se cerró.'),
    onDisconnected: (reason) =>
      ctrl.leaveCoop(
        reason === 'window_expired'
          ? 'Se agotó el tiempo de reconexión con la sala.'
          : 'Se perdió la conexión con el servidor.',
      ),
  });
}

export function handleClientReconnected(
  ctrl: GameController,
  state: ControllerState,
  payload: { roomCode: string; mode: 'lan' | 'online'; seed: string; slot: number },
): void {
  const w = ctrl.world;
  w.netRole = 'client';
  w.localSlot = payload.slot;
  w.roomCode = payload.roomCode;
  w.multiplayerMode = payload.mode;
  state.predictor.reset();
  state.lastInProgress = true;
  notify(state, 'Conexión recuperada.');
  emitHudNow(ctrl, state);
}

export function handleLobbyChange(
  ctrl: GameController,
  state: ControllerState,
  lobbyState: MultiplayerLobbyState,
): void {
  for (const l of state.lobbyListeners) l(lobbyState);
  if (lobbyState.status === 'reconnecting') {
    emitHudNow(ctrl, state);
    return;
  }
  const wasInProgress = state.lastInProgress;
  state.lastInProgress = lobbyState.inProgress;
  // The host ended the run (or it ended for everyone): back to the lobby, still in the same room.
  if (wasInProgress && !lobbyState.inProgress && lobbyState.roomCode && ctrl.world.netRole !== 'solo') {
    resetToSoloState(ctrl, state);
    ctrl.returnToTitle();
  }
}

export function resetToSoloState(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  w.netRole = 'solo';
  w.squadRoster = [];
  w.localSlot = 0;
  w.multiplayerMode = 'solo';
  w.roomCode = null;
  w.rerollCostOverride = null;
  w.modalOwnerSlot = 0;
  state.remoteInputs.clear();
  state.lastPrivateSent.clear();
  state.session.draftQueue = [];
  state.session.draftActive = false;
  state.session.draftIsMidRun = false;
  state.mirror = new ClientMirrorState();
  state.predictor.reset();
  state.pendingSnap = null;
  state.pendingFx = [];
  state.fxBuffer.length = 0;
  state.netRoomRef = null;
  state.session.modalSecondsLeft = 0;
  state.lastInProgress = false;
  applyNetNarrativeSnapshot(w, undefined);
}

/** Leaves the squad run and the room, returning to the title screen as a solo player. */
export function leaveCoop(ctrl: GameController, state: ControllerState, notice?: string): void {
  ctrl.net.leaveRoom();
  resetToSoloState(ctrl, state);
  if (ctrl.fsm.phase !== 'title') {
    ctrl.returnToTitle();
  } else {
    emitHudNow(ctrl, state);
  }
  if (notice) notify(state, notice);
}

/** Host only: finish the current run and bring the whole squad back to the lobby. */
export function endCoopRunToLobby(ctrl: GameController): void {
  if (ctrl.world.netRole === 'host') ctrl.net.endGame();
}

export function handleGameStarted(
  ctrl: GameController,
  state: ControllerState,
  p: {
    seed: string;
    players: Array<{ slot: number; name: string; appearance: CharacterAppearance; loadout?: SquadLoadoutSnapshot }>;
    mySlot: number;
    isHost: boolean;
    roomCode: string;
    mode: 'lan' | 'online';
  },
): void {
  const roster: SquadSeat[] = [...p.players]
    .sort((a, b) => a.slot - b.slot)
    .map((pl) => {
      const loadout = pl.loadout ? sanitizeSquadLoadoutSnapshot(pl.loadout) : undefined;
      const kit = sanitizeHeroKit(pl.loadout?.kit, pl.appearance);
      return {
        slot: pl.slot,
        name: (pl.name || `J${pl.slot + 1}`).slice(0, 16),
        appearance: kit ? { ...pl.appearance, kit } : pl.appearance,
        ...(loadout ? { loadout } : {}),
      };
    });
  const w = ctrl.world;
  w.squadRoster = roster;
  w.localSlot = p.mySlot;
  w.multiplayerMode = p.mode;
  w.roomCode = p.roomCode;
  state.remoteInputs.clear();
  state.lastPrivateSent.clear();
  state.netRoomRef = null;
  state.roomSerial = 0;
  state.lastInProgress = true;
  if (p.isHost) {
    w.netRole = 'host';
    for (const seat of roster) {
      if (seat.slot !== p.mySlot) state.remoteInputs.set(seat.slot, new RemoteInput());
    }
    state.suppressAnnounce = true;
    try {
      ctrl.enterCityHub(p.seed, true);
    } finally {
      state.suppressAnnounce = false;
    }
  } else {
    w.netRole = 'client';
    startClientHub(ctrl, state, p.seed);
  }
}

export function startClientHub(ctrl: GameController, state: ControllerState, seed: string): void {
  const w = ctrl.world;
  ctrl.audio.unlock();
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  w.netRole = 'client';
  enterCityHubInWorld(w, seed);
  w.enterClientMirror();
  w.modalOwnerSlot = w.localSlot;
  state.mirror = new ClientMirrorState();
  state.predictor.reset();
  state.pendingSnap = null;
  state.pendingFx = [];
  state.clientClock = 0;
  state.clientTick = 0;
  state.cameraSnapPending = true;
  snapCameraToLocal(ctrl);
  ctrl.fsm.forceSet('hub');
  ctrl.audio.setMusicState('explore', w.room.biomeId, false);
  blurActiveElement();
  emitHudNow(ctrl, state);
}

export function startClientRun(ctrl: GameController, state: ControllerState, seed: string): void {
  const w = ctrl.world;
  ctrl.audio.unlock();
  ctrl.input.clearAll();
  ctrl.loop.resetAccumulator();
  w.netRole = 'client';
  state.session.runKills = 0;
  state.session.runSeconds = 0;
  w.resetRun(seed, false, 1, false, undefined, false);
  w.enterClientMirror();
  w.modalOwnerSlot = w.localSlot;
  state.mirror = new ClientMirrorState();
  state.predictor.reset();
  state.pendingSnap = null;
  state.pendingFx = [];
  state.clientClock = 0;
  state.clientTick = 0;
  state.cameraSnapPending = true;
  snapCameraToLocal(ctrl);
  ctrl.fsm.forceSet('playing');
  syncSoundtrack(ctrl);
  blurActiveElement();
  emitHudNow(ctrl, state);
}

// ---------------------------------------------------------------- client: receive + mirror

export function handleNetSnapshot(ctrl: GameController, state: ControllerState, snap: NetWorldSnapshot): void {
  if (ctrl.world.netRole !== 'client' || !snap || typeof snap.tick !== 'number') return;
  state.pendingSnap = snap;
  if (Array.isArray(snap.fxEvents) && snap.fxEvents.length > 0) {
    // Radio is not tied to a room, so it must not be dropped with the pending FX on a room change.
    for (const ev of snap.fxEvents) if (!receiveRadioFx(state, ev, ctrl.audio)) state.pendingFx.push(ev);
    if (state.pendingFx.length > 150) state.pendingFx.splice(0, state.pendingFx.length - 150);
  }
}

function applySyncedRoomLayout(
  ctrl: GameController,
  state: ControllerState,
  layout: RoomLayout | undefined,
  serial: unknown,
  stageGraph?: StageGraph | null,
): void {
  const valid =
    layout &&
    typeof layout.width === 'number' &&
    typeof layout.height === 'number' &&
    Array.isArray(layout.wallBlocks) &&
    Array.isArray(layout.obstacles) &&
    layout.exitGate &&
    layout.playerSpawn;
  if (!valid) return;
  ctrl.world.applyRemoteRoom(layout);
  if (stageGraph !== undefined) {
    ctrl.world.runtime.stageGraph = stageGraph;
  }
  state.mirror = new ClientMirrorState();
  state.mirror.lastRoomSerial = Number(serial) || 0;
  state.predictor.reset();
  state.pendingSnap = null;
  state.pendingFx = [];
  state.cameraSnapPending = true;
}

export function handleRoomEvent(
  ctrl: GameController,
  state: ControllerState,
  ev: Record<string, unknown>,
): void {
  if (ctrl.world.netRole !== 'client') return;
  if (ev.kind === 'run_start') {
    startClientRun(ctrl, state, typeof ev.seed === 'string' && ev.seed ? ev.seed : ctrl.world.seed);
    return;
  }
  if (ev.kind === 'hub_enter') {
    startClientHub(ctrl, state, typeof ev.seed === 'string' && ev.seed ? ev.seed : ctrl.world.seed);
    return;
  }
  if (ev.kind === 'room') {
    applySyncedRoomLayout(ctrl, state, ev.layout as RoomLayout | undefined, ev.serial, ev.stageGraph as StageGraph | undefined);
  }
}

export function handleDirect(
  ctrl: GameController,
  state: ControllerState,
  payload: Record<string, unknown>,
): void {
  if (ctrl.world.netRole !== 'client') return;
  if (payload.kind === 'room_sync') {
    applySyncedRoomLayout(
      ctrl,
      state,
      payload.layout as RoomLayout | undefined,
      payload.serial,
      payload.stageGraph as StageGraph | undefined,
    );
    return;
  }
  if (payload.kind === 'full_snapshot') {
    const snap = payload.snapshot as NetWorldSnapshot | undefined;
    if (snap && typeof snap === 'object' && typeof snap.tick === 'number') {
      handleNetSnapshot(ctrl, state, snap);
    }
    return;
  }
  if (payload.kind !== 'private') return;
  const st = payload.state as NetPrivateState | undefined;
  if (!st || typeof st !== 'object' || !st.stats) return;
  const hadModal = ctrl.world.upgradeChoices.length > 0 || Boolean(ctrl.world.pendingWeaponOffer);
  applyPrivateState(ctrl.world, st, state.mirror);
  state.session.modalSecondsLeft = st.modalSecondsLeft;
  const hasModal = ctrl.world.upgradeChoices.length > 0 || Boolean(ctrl.world.pendingWeaponOffer);
  if (hadModal !== hasModal || hasModal) {
    emitHudNow(ctrl, state);
  }
}

function clientSetPhase(ctrl: GameController, state: ControllerState, next: HudSnapshot['phase']): void {
  const prev = ctrl.fsm.phase;
  if (prev === next || next === 'title') return;
  ctrl.fsm.forceSet(next);
  ctrl.input.clearAll();
  if (next === 'boss_intro') {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.audio.playBossIntroStinger();
  } else if (next === 'gameover') {
    ctrl.audio.setMusicState('paused', ctrl.world.room.biomeId, false);
    ctrl.audio.playDefeat();
    recordFinishedRun(ctrl, state);
  } else if (next === 'playing') {
    syncSoundtrack(ctrl);
  } else if (next === 'hub') {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  } else if (next === 'upgrade') {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  }
  emitHudNow(ctrl, state);
}

export function clientFixedUpdate(ctrl: GameController, state: ControllerState, dt: number): void {
  const w = ctrl.world;
  ctrl.input.updateWorldPointer(
    ctrl.camera.x,
    ctrl.camera.y,
    ctrl.renderer.viewportWidth,
    ctrl.renderer.viewportHeight,
    ctrl.camera.zoom,
  );
  state.clientClock += dt;
  state.clientTick += 1;

  if (state.pendingSnap) {
    const snap = state.pendingSnap;
    const fx = state.pendingFx;
    state.pendingSnap = null;
    state.pendingFx = [];
    if (snap.roomSerial === state.mirror.lastRoomSerial) {
      try {
        const prevModal = w.runtime.decisions?.activeModal;
        const prevGateKey = prevModal?.kind === 'squad_breach' ? `${prevModal.squadAllyId ?? ''}|${prevModal.kaelLine ?? ''}` : '';
        applyNetSnapshot(w, snap, state.mirror, state.clientClock, state.predictor);
        const nextModal = w.runtime.decisions?.activeModal;
        const nextGateKey = nextModal?.kind === 'squad_breach' ? `${nextModal.squadAllyId ?? ''}|${nextModal.kaelLine ?? ''}` : '';
        state.session.modalSecondsLeft = snap.modalSecondsLeft;
        clientSetPhase(ctrl, state, snap.phase);
        if (nextGateKey !== prevGateKey) emitHudNow(ctrl, state);
        const localSlot = w.localSlot;
        for (const ev of fx) {
          if (ev.slot === localSlot) {
            if (ev.type === 'dash' && state.predictor.shouldSkipHostDashFx(state.clientClock)) continue;
            if (ev.type === 'shot' && state.predictor.shouldSkipHostShotFx(state.clientClock)) continue;
          }
          applyNetFx(w, ev);
        }
        if (state.cameraSnapPending) {
          state.cameraSnapPending = false;
          snapCameraToLocal(ctrl);
        }
      } catch (err) {
        console.warn('[coop] snapshot ignored', err);
      }
    }
  }

  const tel = ctrl.net.getTelemetry();
  stepClientInterpolation(state.mirror, state.clientClock, { rttMs: tel.rttMs, jitterMs: tel.jitterMs });
  ctrl.net.telemetry.setInterpDelayMs(state.mirror.interpolator.getDelayMs());

  // Biome traps are cosmetic on clients (the host applies the damage): keep their animation phase running.
  for (const trap of w.biomeTraps) {
    trap.cycleTimer += dt;
    if (trap.kind === 'spikes' || trap.kind === 'lava_vent' || trap.kind === 'void_rift') {
      const cycle = trap.cycleTimer % 3.6;
      trap.active = cycle >= 2.2 && cycle < 3.2;
    }
  }

  if (ctrl.fsm.is('playing')) tickRoomMachine(w, dt);

  const phase = ctrl.fsm.phase;
  if (phase === 'playing' || phase === 'hub') {
    pollGamepad(ctrl, state);
    if (phase === 'playing') {
      state.session.runSeconds += dt;
      stepRadioDialInput(ctrl, state, dt);
    }
  }
  if ((phase === 'playing' || phase === 'hub') && state.clientTick % CLIENT_INPUT_EVERY_TICKS === 0) {
    sendCoopClientInput(ctrl, state, dt);
  }
  ctrl.input.tickBuffers(dt);
  ctrl.input.endFixedStep();
}
