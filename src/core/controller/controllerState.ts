import type { RadioCommDef } from '../../data/radioCommsCatalog';
import type { GameController } from '../GameController';
import type { HubStationId, AmarraStationInteractionResult } from '../hub/cityHubState';
import type { RunStateMachine } from '../RunStateMachine';
import type { World } from '../World';
import type { AudioEngine } from '../../engine/AudioEngine';
import type { MultiplayerClient } from '../../engine/MultiplayerClient';

export type HudSubscriber = (snapshot: HudSnapshot) => void;

export type MpNotice =
  | { kind: 'toast'; text: string }
  | { kind: 'menu' }
  /** The pad asks for the map or the build; whoever draws them decides, as with [M] and [Tab]. */
  | { kind: 'toggle_map' }
  | { kind: 'toggle_build' }
  | { kind: 'radio'; comm: RadioCommDef }
  | { kind: 'radio_knock'; commId: string }
  | { kind: 'radio_flush' }
  | { kind: 'hub_station'; station: HubStationId }
  | { kind: 'amarra_beat'; beat: AmarraStationInteractionResult };
import { ClientMirrorState } from '../netSnapshot';
import { applyRun, dailyKey, dailySeed, loadProfile, saveProfile, type Profile } from '../profile';
import type { HudSnapshot, NetFxEvent, NetWorldSnapshot, RoomLayout } from '../types';
import { GamepadAdapter } from '../../engine/GamepadAdapter';
import type { MultiplayerLobbyState } from '../../engine/MultiplayerClient';
import { ClientPredictor } from '../../engine/net/netPrediction';
import type { LocalPadInput } from '../../engine/LocalPadInput';
import type { RemoteInput } from '../../engine/RemoteInput';
import { frameLocalPair, isLocalCoop } from '../../systems/localCoop';
import type { LeadMatter } from '../../data/guestLines';
import type { Earning } from '../rpg/earnings';
import type { Hearing } from './actorFeedback';
import type { RendererSelectionResult } from '../../renderer/rendererContract';
import { createRunSessionState, resetRunSessionCounters, type RunSessionState } from '../world/runStateStore';
import type { RunSuspendSaveV1 } from '../save/runSaveTypes';
import type { RadioSessionState } from './controllerRadioComms';

export type { RunSessionState };

export const BOSS_INTRO_DURATION = 1.9;
/** Seconds a squad member has to choose in an upgrade/NPC window before the game auto-resolves it. */
export const MODAL_TIMEOUT_SECONDS = 20;
/** Host sends a compact world snapshot every N fixed ticks (60 Hz / 2 = 30 Hz). */
export const SNAPSHOT_EVERY_TICKS = 2;
/** Clients send sequenced input every fixed tick (60 Hz / 1 = 60 Hz). */
export const CLIENT_INPUT_EVERY_TICKS = 1;
/** React HUD refresh throttle (~10 Hz) decoupled from 30/60 Hz WebSocket traffic. */
export const HUD_THROTTLE_SECONDS = 0.1;

/**
 * Mutable internal state owned by a single GameController instance and shared across
 * the modular helpers in `src/core/controller/` without widening the public class API.
 */
export interface ControllerState {
  canvas: HTMLCanvasElement;
  readonly handleFirstUserGesture: () => void;
  rendererSelection: RendererSelectionResult;
  contextLost: boolean;
  readonly subscribers: Set<HudSubscriber>;
  hudThrottleTimer: number;
  lastHudKey: string;

  // ---- profile / polish ----
  profile: Profile;
  readonly profileListeners: Set<(p: Profile) => void>;
  readonly session: RunSessionState;
  pausedFromPhase: 'playing' | 'upgrade' | 'boss_intro' | 'hub';
  lastSpectacleBossId: number | null;
  roomEntryCheckpoint: RunSuspendSaveV1 | null;
  readonly gamepad: GamepadAdapter;
  readonly radio: RadioSessionState;

  // ---- co-op (LAN / online) ----
  readonly lobbyListeners: Set<(s: MultiplayerLobbyState) => void>;
  readonly noticeListeners: Set<(n: MpNotice) => void>;
  readonly remoteInputs: Map<number, RemoteInput>;

  // ---- two on this machine (`localCoop.ts`) ----
  readonly localInputs: Map<number, LocalPadInput>;
  partnerPad: GamepadAdapter;
  /** The pad of each one. Null for player 1 is the keyboard; null for the second, that there is nobody. */
  slot0PadIndex: number | null;
  slot1PadIndex: number | null;
  padLost: 'J1' | 'J2' | null;

  // ---- co-op, continued ----
  readonly fxBuffer: NetFxEvent[];
  lastInProgress: boolean;
  netTick: number;
  roomSerial: number;
  netRoomRef: RoomLayout | null;
  lastSentPhase: string;
  readonly lastPrivateSent: Map<number, string>;
  mirror: ClientMirrorState;
  predictor: ClientPredictor;
  pendingSnap: NetWorldSnapshot | null;
  pendingFx: NetFxEvent[];
  clientClock: number;
  clientTick: number;
  cameraSnapPending: boolean;
  pendingWeaponSwitch: 0 | 1 | null;
  pendingWeaponCycle: 1 | -1 | null;
  suppressAnnounce: boolean;
  /** Host: whose hand is moving now, when it is not the one on this machine (`actorFeedback.ts`). */
  hearing: Hearing | null;
  realAudio: AudioEngine | null;
  /** Guest: the last thing that was told to belong to Tres. */
  leadLine: { matter: LeadMatter; at: number } | null;
  /** Host: what each guest was last told of the campaign (`core/net/hostCampaign.ts`). */
  readonly campaignSent: Map<number, string>;
  /** Host: what each guest has earned since it was last sent (`core/rpg/earnings.ts`). */
  readonly earned: Map<number, Earning[]>;
}

export function createControllerState(
  canvas: HTMLCanvasElement,
  handleFirstUserGesture: () => void,
  rendererSelection: RendererSelectionResult = {
    requested: 'canvas',
    active: 'canvas',
    fallbackReason: null,
  },
): ControllerState {
  return {
    canvas,
    handleFirstUserGesture,
    rendererSelection,
    contextLost: false,
    subscribers: new Set<HudSubscriber>(),
    hudThrottleTimer: 0,
    lastHudKey: '',

    profile: loadProfile(),
    profileListeners: new Set<(p: Profile) => void>(),
    session: createRunSessionState(),
    pausedFromPhase: 'playing',
    lastSpectacleBossId: null,
    roomEntryCheckpoint: null,
    gamepad: new GamepadAdapter(),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, squadJoinSent: false, pendingReturn: null },

    lobbyListeners: new Set<(s: MultiplayerLobbyState) => void>(),
    noticeListeners: new Set<(n: MpNotice) => void>(),
    remoteInputs: new Map<number, RemoteInput>(),
    localInputs: new Map<number, LocalPadInput>(),
    partnerPad: new GamepadAdapter({ padIndex: -1 }),
    slot0PadIndex: null,
    slot1PadIndex: null,
    padLost: null,
    fxBuffer: [],
    lastInProgress: false,
    netTick: 0,
    roomSerial: 0,
    netRoomRef: null,
    lastSentPhase: '',
    lastPrivateSent: new Map<number, string>(),
    mirror: new ClientMirrorState(),
    predictor: new ClientPredictor(),
    pendingSnap: null,
    pendingFx: [],
    clientClock: 0,
    clientTick: 0,
    cameraSnapPending: false,
    pendingWeaponSwitch: null,
    pendingWeaponCycle: null,
    suppressAnnounce: false,
    hearing: null,
    realAudio: null,
    leadLine: null,
    campaignSent: new Map<number, string>(),
    earned: new Map<number, Earning[]>(),
  };
}

export function blurActiveElement(): void {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export function snapCameraToLocal(ctrl: GameController): void {
  const me = ctrl.world.getLocalPlayer();
  const { width, height } = ctrl.renderer.getViewportMetrics();
  const ownZoom = ctrl.camera.computeTargetZoom(width, height, ctrl.world.room.isBossRoom);
  const pair = frameLocalPair(ctrl.world, { width, height }, ownZoom);
  const at = pair ?? me;
  ctrl.camera.setZoom(pair?.maxZoom ?? ownZoom);
  ctrl.camera.snapToClamped(at.x, at.y, ctrl.world.room.width, ctrl.world.room.height, width, height);
}

/** What one hand says, and nobody else has to read. The rest of the notices travel on their own. */
export const NOTICES_OF_A_HAND: ReadonlySet<MpNotice['kind']> = new Set<MpNotice['kind']>(['toast', 'hub_station', 'amarra_beat']);

export function emitNotice(state: ControllerState, n: MpNotice): void {
  if (state.hearing && NOTICES_OF_A_HAND.has(n.kind)) {
    state.hearing.notices.push(n);
    if (state.hearing.to !== 'squad') return;
  }
  for (const l of state.noticeListeners) l(n);
}

export function notify(state: ControllerState, text: string): void {
  emitNotice(state, { kind: 'toast', text });
}

import { heroKitKey } from '../heroKit';
import { mergeLegacyRunCounters, updateCachedRpgProfile } from '../rpg/rpgPersistence';

export function buildHudKey(snap: HudSnapshot): string {
  const bossKey = snap.boss
    ? `${snap.boss.hp}:${snap.boss.shield}:${snap.boss.phase}:${snap.boss.phaseTransitioning ? 1 : 0}:${snap.boss.phaseFlash ? 1 : 0}:${snap.boss.taunt ?? ''}`
    : 'none';
  const mutatorKey = snap.roomMutator
    ? `${snap.roomMutator.id}:${snap.roomMutator.showBanner ? 1 : 0}:${snap.roomMutator.wave ?? 0}`
    : 'none';
  const px = Math.round(snap.minimap.playerX / 16);
  const py = Math.round(snap.minimap.playerY / 16);
  const app = snap.appearance;
  const appKey = `${app.armorColor}:${app.visorColor}:${heroKitKey(app)}`;
  const relicKey = `${snap.relics.map((r) => `${r.id}${r.stacks}`).join(',')}|${snap.tagSynergies.length}|${snap.relicBanner?.title ?? ''}|${snap.canTransmuteCommons ? 1 : 0}|${snap.nearNarrativeEvent ? 1 : 0}${snap.nearWaveringEcho ? 'w' : ''}${snap.nearStoryPrompt ?? ''}${snap.storyVoice?.name ?? ''}${snap.storyVoice?.text ?? ''}|${snap.riskSkulls}|${snap.secretWallFound ? 1 : 0}`;
  const eqKey = snap.rpg?.equipment
    ? `${Object.entries(snap.rpg.equipment.equippedGear).map(([k, v]) => `${k}=${v ?? ''}`).join(',')}:${snap.rpg.equipment.gearInventory.length}`
    : 'noeq';
  const rpgKey = snap.rpg
    ? `${snap.rpg.level}:${snap.rpg.xp}:${snap.rpg.unspentPoints}:${snap.rpg.selectedClassId}:${snap.rpg.skillPointsAvailable}:${Math.round(snap.rpg.classSkillReadyPct * 20)}:${snap.rpg.classShieldCharges}:${snap.rpg.classBuffReadyLabel ?? ''}:${Object.entries(snap.rpg.unlockedSkills).map(([k, v]) => `${k}${v}`).join(',')}:${Object.values(snap.rpg.attributes).join(',')}:${snap.rpg.levelUpBanner?.level ?? 0}:${snap.rpg.factions.map((f) => f.reputation).join(',')}:${snap.rpg.selectedAbilityMod}:${eqKey}`
    : 'norpg';
  const routeKey = snap.actRoute
    ? `${snap.actRoute.currentNodeId}:${snap.actRoute.nearDoor?.id ?? ''}:${snap.actRoute.doorVote ? `${snap.actRoute.doorVote.timeLeftSec}:${Object.values(snap.actRoute.doorVote.votesBySlot).join(',')}` : 'nv'}`
    : 'noroute';
  const netKey = snap.netTelemetry
    ? `${Math.round(snap.netTelemetry.rttMs / 2)}:${Math.round(snap.netTelemetry.jitterMs / 2)}:${snap.netTelemetry.quality}:${snap.netReconnect ? `${snap.netReconnect.attempt}:${snap.netReconnect.remainingSec}` : 'ok'}`
    : 'solo';
  const hubKey = snap.hub
    ? `${snap.hub.selectedActId}:${snap.hub.selectedRouteStyle}:${snap.hub.nearStation?.id ?? 'none'}:${snap.hub.dummy.mode}:${snap.hub.dummy.dps}:${snap.hub.dummy.lastHit}:${snap.hub.dummy.shield}:${snap.hub.dummy.activeStatuses.join(',')}:${snap.hub.portal.readySlots.join(',')}:${snap.hub.portal.countdownSec}:${snap.hub.activeContractsCount}:${snap.hub.claimableContractsCount}:${snap.hub.pendingCrossroadsActId ?? 'none'}:${snap.hub.bed7Active ? 1 : 0}:${snap.hub.brunState}:${snap.hub.activeRouteId ?? 'none'}:${snap.hub.hasReyesNotebook ? 1 : 0}`
    : 'nohub';
  const stageKey = snap.stageMinimap
    ? `${snap.stageMinimap.actId}:${snap.stageMinimap.stageIndex}:${snap.stageMinimap.currentNodeId}:${snap.stageMinimap.clearedCount}:${snap.stageMinimap.stageExitUnlocked ? 1 : 0}`
    : 'nostage';
  const decKey = snap.decisions
    ? `${snap.decisions.activePacts.map((p) => `${p.pactId}:${p.remainingStages}`).join(',')}|${snap.decisions.activeRiskPact?.pactId ?? 'nr'}|${snap.decisions.activeWager ? `${Math.floor(snap.decisions.activeWager.elapsedSec)}:${snap.decisions.activeWager.t2HitsTaken}` : 'nw'}|${snap.decisions.forgeUsesRemaining}|${snap.decisions.activeModal?.kind ?? 'nm'}:${snap.decisions.activeModal?.vote?.castCount ?? 0}|${snap.decisions.squadAlly ? `${snap.decisions.squadAlly.id}:${snap.decisions.squadAlly.decision}` : 'nsa'}|${snap.decisions.departureBlessingAvailable ? 1 : 0}|${snap.decisions.rivalAlertText ?? ''}|${Math.round((snap.decisions.triggerHeatRatio ?? 0) * 20)}|${snap.decisions.activeModulatorLabel ?? ''}|${snap.decisions.bossStatus ? `${snap.decisions.bossStatus.fractured ? 1 : 0}${snap.decisions.bossStatus.exposed ? 1 : 0}${snap.decisions.bossStatus.t3Channeling ? 1 : 0}` : 'nb'}|${snap.decisions.onboardingCue?.id ?? 'no'}`
    : 'nd';
  const act1Key = snap.act1Letter ? `L:${Math.ceil(snap.act1Letter.remainingSec)}` : 'nL';
  const renKey = snap.rendererDiagnostics
    ? `${snap.rendererDiagnostics.requested}:${snap.rendererDiagnostics.active}:${snap.rendererDiagnostics.fallbackReason ?? 'ok'}`
    : 'nr';
  const medKey = snap.medkits
    ? `${snap.medkits.charges}/${snap.medkits.maxCharges}:${snap.medkits.channeling ? Math.round(snap.medkits.channelPct * 12) : 0}`
    : 'nm';
  return `${snap.phase}|${snap.upgradeMode}|${snap.pendingWeaponOffer ?? 'none'}|${snap.aestheticMode}|${snap.activeAesthetic}|${appKey}|${snap.hp}|${Math.ceil(snap.trailHp)}|${snap.mana}|${snap.lowManaFlash}|${Math.round(snap.dashReadyPct * 20)}|${Math.round(snap.meleeReadyPct * 12)}|${Math.round(snap.abilityReadyPct * 12)}|${snap.hyperReflexActive}|${snap.activeWeapon}|${snap.unlockedWeapons.join(',')}|${Object.values(snap.weaponLevels).join(',')}|${Object.values(snap.weaponAmmo).map((a) => `${a.rounds}/${a.reserve}`).join(',')}|${Math.round(snap.weaponCooldownPct * 12)}|${Math.round((snap.weaponChargePct ?? 0) * 20)}|${snap.activeSynergies.length}|${relicKey}|${rpgKey}|${routeKey}|${hubKey}|${stageKey}|${decKey}|${snap.playerFrozen}|${snap.playerPoisoned}|${snap.nearBonusAltar}|${snap.nearGashapon}|${snap.gashaponUsesLeft}|${snap.nearChallengeObelisk}|${snap.challengeState}:${snap.challengeWave}|${snap.nearNpc ?? 'none'}:${snap.npcUsesLeft}|${snap.nearWeaponDrop ?? 'none'}|${snap.gashaponMessage}|${snap.pet?.kind ?? 'none'}|${snap.score}|${snap.gold}|${snap.curses}|${snap.rerollCost}|${snap.combo.toFixed(1)}|${snap.roomNumber}|${snap.isBonusRoom}|${snap.enemiesRemaining}|${snap.roomCleared}|${snap.trackingLocked}|${snap.avgReactionMs}|${snap.muted}|${snap.musicMuted}|${snap.masterVolume}|${snap.musicVolume}|${snap.sfxVolume}|${snap.shakeScale}|${snap.hitstopScale}|${snap.lowQualityLighting ? 1 : 0}|${snap.bloomQuality}|${snap.graphicsQuality}|${snap.difficultyMode ?? 'asedio'}|${medKey}|${snap.somaticFear?.state ?? 'calm'}|${bossKey}|${mutatorKey}|${px},${py}|${snap.minimap.hazards.length}|${snap.modalOwnerSlot}:${snap.modalSecondsLeft}|${snap.squad.map((m) => `${m.hp}${m.downed ? 'd' : ''}${Math.round(m.reviveProgress * 8)}${m.ammo ? `a${m.ammo.rounds}/${m.ammo.reserve}` : ''}${m.medkits === undefined ? '' : `k${m.medkits}`}`).join(',')}:${snap.multiplayerMode}:${snap.padLost ?? ''}|${netKey}|${act1Key}|${snap.contextLost ? 1 : 0}|${renKey}`;
}

export interface ControllerSnapshotHost {
  getSnapshot(): HudSnapshot;
}

export interface ControllerRpgHost extends ControllerSnapshotHost {
  readonly audio: AudioEngine;
  readonly fsm: RunStateMachine;
  readonly net: MultiplayerClient;
  readonly world: World;
}

export function emitHudNow(ctrl: ControllerSnapshotHost, state: ControllerState): void {
  state.hudThrottleTimer = 0;
  const snap = ctrl.getSnapshot();
  state.lastHudKey = buildHudKey(snap);
  for (const listener of state.subscribers) {
    listener(snap);
  }
}

/** Records a finished run in the persistent profile and announces new personal records. */
export function recordFinishedRun(ctrl: GameController, state: ControllerState): void {
  const w = ctrl.world;
  const coop = ctrl.isMultiplayerRun() || isLocalCoop(w);
  const key = !coop && w.seed === dailySeed() ? dailyKey() : null;
  const { profile, records } = applyRun(state.profile, {
    stage: w.room.floorNumber,
    roomInStage: w.room.roomInStage,
    kills: state.session.runKills,
    seconds: state.session.runSeconds,
    coop,
    score: w.score,
    dailyKey: key,
  });
  state.profile = profile;
  saveProfile(profile);
  w.rpgProfile = updateCachedRpgProfile(mergeLegacyRunCounters(w.rpgProfile, profile));
  for (const l of state.profileListeners) l(profile);
  if (records.length > 0) notify(state, `${records.join(' · ')}`);
  resetRunSessionCounters(state.session);
}
