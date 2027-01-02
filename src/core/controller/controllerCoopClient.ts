import type { GameController, MpNotice } from '../GameController';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getActiveReloadState } from '../../systems/activeReload';
import { getAmmoReadout } from '../../systems/ammo';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import { tickRoomMachine } from '../../systems/roomMachines';
import {
  computeHeatScaledManaCost,
  getWeaponCommitmentProfile,
} from '../../systems/weapons/combatCommitmentAndParry';
import { getEffectiveWeaponBaseCooldown, getWeaponCooldown } from '../../systems/weapons/weaponStats';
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
  PlayerEntity,
  PlayerInputCommand,
  RoomLayout,
  SquadLoadoutSnapshot,
  SquadSeat,
} from '../types';
import type { World } from '../World';
import { MultiplayerClient, type MultiplayerLobbyState } from '../../engine/MultiplayerClient';
import { RemoteInput } from '../../engine/RemoteInput';
import { sanitizeHeroKit } from '../heroKit';
import { sanitizeSquadLoadoutSnapshot } from '../rpg/squadLoadout';
import * as coopHost from './controllerCoopHost';
import { receiveRadioFx, stepRadioDialInput } from './controllerRadioComms';
import { enterCityHubInWorld, noteNearStation } from '../hub/cityHubSimulation';
import { getCityHubState } from '../hub/cityHubState';
import { closeHostCampaign, openHostCampaign, showAmarraOf } from '../net/hostCampaign';
import { isStageFreezing } from '../narrative/sceneDirector';
import { receiveFeedback } from './actorFeedback';
import { receiveEarnings } from './controllerRpgActions';
import type { StageGraph } from '../expedition/stageGraphGenerator';
import { pollGamepad, syncSoundtrack } from './controllerFeedback';
import {
  blurActiveElement,
  CLIENT_INPUT_EVERY_TICKS,
  emitHudNow,
  notify,
  recordFinishedRun,
  snapCameraToLocal,
  type ControllerState,
} from './controllerState';
import { removeLocalCoopPartner } from './localCoop';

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
  state.campaignSent.clear();
  state.earned.clear();
  w.awayPlayers = [];
  closeHostCampaign(w);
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
  removeLocalCoopPartner(ctrl, state);
  const w = ctrl.world;
  w.squadRoster = roster;
  w.localSlot = p.mySlot;
  w.multiplayerMode = p.mode;
  w.roomCode = p.roomCode;
  state.remoteInputs.clear();
  state.lastPrivateSent.clear();
  state.campaignSent.clear();
  state.earned.clear();
  w.awayPlayers = [];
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
  showAmarraOf(w);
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
  syncSoundtrack(ctrl);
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
  if (ev.kind === 'feedback') {
    receiveFeedback(ctrl, state, ev);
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
  if (payload.kind === 'feedback') {
    receiveFeedback(ctrl, state, payload);
    return;
  }
  if (payload.kind === 'earned') {
    receiveEarnings(ctrl, state, payload.earned);
    return;
  }
  if (payload.kind === 'campaign') {
    openHostCampaign(ctrl.world, payload.campaign);
    emitHudNow(ctrl, state);
    return;
  }
  if (payload.kind !== 'private') return;
  const st = payload.state as NetPrivateState | undefined;
  if (!st || typeof st !== 'object' || !st.stats) return;
  const hasOpen = (): boolean =>
    ctrl.world.upgradeChoices.length > 0 || Boolean(ctrl.world.pendingWeaponOffer) || Boolean(ctrl.world.runtime.decisions?.guestView?.shown.activeModal);
  const hadModal = hasOpen();
  applyPrivateState(ctrl.world, st, state.mirror);
  state.session.modalSecondsLeft = st.modalSecondsLeft;
  const hasModal = hasOpen();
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
  } else if (next === 'playing' || next === 'hub') {
    syncSoundtrack(ctrl);
  } else if (next === 'upgrade') {
    ctrl.audio.setMusicState('explore', ctrl.world.room.biomeId, false);
  }
  emitHudNow(ctrl, state);
}

// ---------------------------------------------------------------- client: 60 Hz input & prediction

function evaluateLocalShotFxGate(
  world: World,
  me: PlayerEntity,
  cmd: PlayerInputCommand,
): { allowed: boolean; interval: number; recoverySlowSec: number } {
  if (me.hp <= 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  const meta = WEAPON_META_MAP[me.activeWeapon];
  // Charge weapons release on trigger-up on the host; never spam muzzle flashes while holding charge.
  if (meta.mechanic === 'charge') return { allowed: false, interval: 0, recoverySlowSec: 0 };

  const wantsFire = cmd.primaryJustPressed || cmd.primaryHeld;
  if (!wantsFire) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  if (getWeaponCooldown(me, me.activeWeapon) > 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };

  if (getActiveReloadState(world, me.slot, me.activeWeapon).active) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  const ammo = getAmmoReadout(world, me, me.activeWeapon);
  if (ammo && ammo.rounds <= 0) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  if (!ammo && meta.manaCost > 0) {
    const heatCost = computeHeatScaledManaCost(me, me.activeWeapon, meta.manaCost);
    const effectiveCost = Math.max(1, Math.round(heatCost * Math.max(0.4, me.stats.manaCostMultiplier)));
    if (me.mana < effectiveCost) return { allowed: false, interval: 0, recoverySlowSec: 0 };
  }

  const baseCd = getEffectiveWeaponBaseCooldown(me, me.activeWeapon);
  const interval = meta.mechanic === 'beam' ? Math.max(0.08, baseCd) : Math.max(0.11, baseCd);
  const recoverySlowSec = getWeaponCommitmentProfile(me.activeWeapon).recoverySlowSec;
  return { allowed: true, interval, recoverySlowSec };
}

/** What a guest sends while nobody moves. */
const STILL: Partial<PlayerInputCommand> = {
  moveX: 0, moveY: 0, hasExplicitAim: false, hasAimWorld: false, primaryHeld: false, primaryJustPressed: false, secondaryHeld: false, dashPressed: false,
  meleePressed: false, abilityPressed: false, classSkillPressed: false, reloadPressed: false, interactHeld: false, medkitHeld: false,
};

/**
 * Captures the guest's local 60 Hz input command (including real world cursor coordinates),
 * runs client-side locomotion prediction, plays gated local dash/shot feedback, and transmits the command.
 */
export function sendCoopClientInput(ctrl: GameController, state: ControllerState, dt: number): void {
  const w = ctrl.world;
  const me = w.getLocalPlayer();
  const snap = ctrl.input.getSnapshot();
  let aim = me.aimAngle;
  let hasAim = false;
  let hasAimWorld = false;
  if (snap.virtualAimActive) {
    aim = snap.virtualAimAngle;
    hasAim = true;
  } else if (snap.pointer.inside) {
    aim = Math.atan2(snap.pointer.worldY - me.y, snap.pointer.worldX - me.x);
    hasAim = true;
    hasAimWorld = true;
  }
  if (hasAim && me.hp > 0 && !isStageFreezing(w)) me.aimAngle = aim;

  const cmd: PlayerInputCommand = {
    moveX: snap.moveX,
    moveY: snap.moveY,
    aimAngle: aim,
    hasExplicitAim: hasAim,
    ...(hasAimWorld
      ? { hasAimWorld: true, aimWorldX: snap.pointer.worldX, aimWorldY: snap.pointer.worldY }
      : {}),
    primaryHeld: snap.primaryHeld,
    primaryJustPressed: ctrl.input.consumeFlickBuffer(),
    secondaryHeld: snap.secondaryHeld,
    dashPressed: ctrl.input.consumeDashBuffer(),
    meleePressed: ctrl.input.consumeMeleeBuffer() && !(snap.meleeFromInteract && isWaveringEchoInReach(w, me)),
    abilityPressed: ctrl.input.consumeAbilityBuffer(),
    classSkillPressed: ctrl.input.consumeClassSkillBuffer(),
    reloadPressed: ctrl.input.consumeReloadBuffer(),
    interactHeld: snap.interactHeld,
    medkitHeld: snap.medkitHeld,
    interactPressed: false,
  };
  // Nobody moves during a cinematic, and a guest that guessed its own steps would.
  if (isStageFreezing(w)) Object.assign(cmd, STILL);
  if (state.pendingWeaponSwitch !== null) {
    cmd.weaponSwitchSlot = state.pendingWeaponSwitch;
    state.pendingWeaponSwitch = null;
  }
  if (state.pendingWeaponCycle !== null) {
    cmd.cycleWeaponDelta = state.pendingWeaponCycle;
    state.pendingWeaponCycle = null;
  }

  // Immediate 60 Hz client-side prediction + local visual/audio responsiveness.
  const pred = state.predictor.recordAndPredict(w, me, cmd, dt);
  if (pred.dashed && me.hp > 0) {
    state.predictor.markLocalDashFx(state.clientClock);
    w.spawnDashGhost(me.x, me.y, me.aimAngle, me.appearance.visorColor);
    w.spawnParticles(me.x, me.y, '#22d3ee', 8, 200, [2, 3.8]);
    w.bus.emit('playerDashed', { x: me.x, y: me.y, dirX: me.dashDirX, dirY: me.dashDirY });
  }

  const shotGate = evaluateLocalShotFxGate(w, me, cmd);
  if (shotGate.allowed && state.predictor.tryTriggerLocalShotFx(state.clientClock, shotGate.interval)) {
    if (shotGate.recoverySlowSec > 0) {
      me.commitmentSlowTimer = Math.max(me.commitmentSlowTimer ?? 0, shotGate.recoverySlowSec);
    }
    w.spawnMuzzleFlash(
      me.x + Math.cos(aim) * 20,
      me.y + Math.sin(aim) * 20,
      aim,
      me.appearance.visorColor,
    );
    w.bus.emit('shotFired', { x: me.x, y: me.y, angle: aim, weapon: me.activeWeapon });
  }

  ctrl.net.sendInput(cmd);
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
  const hub = ctrl.fsm.is('hub') ? getCityHubState(w) : null;
  // The host does not send the hour of the hub: the neighbours of each machine keep their own.
  if (hub) hub.clock += dt;
  if (hub && noteNearStation(hub, w.getLocalPlayer())) emitHudNow(ctrl, state);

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
