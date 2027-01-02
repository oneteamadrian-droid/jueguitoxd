/**
 * Bridges real run events to `NarrativeMemory` and the reactive radio. Lines are chosen here and sent
 * as notices; the overlay calls back `presentRadioComm` when one goes on air, so a line that was
 * dropped from the queue is never marked as heard. The host forwards what goes on air (and flushes) to
 * co-op guests, who only show and play it: they never select lines nor touch their `NarrativeMemory`.
 */
import type { GameController } from '../GameController';
import { getCampaignActById } from '../../data/campaignActs';
import type { EchoNameId } from '../../data/echoNames';
import { RADIO_COMMS_MAP, type RadioCommDef, type RadioSpeakerId, type RadioTrigger } from '../../data/radioCommsCatalog';
import { isSceneRadioCommId, SCENE_RADIO_COMMS_MAP } from '../../data/scenes';
import type { SquadAllyId } from '../../data/squadAllies';
import { commitCopiedHabitOnPlayerDeath } from '../../systems/levantadoBehavior';
import { resolveDeathCause, selectRadioComm, type RadioRunLog } from '../../systems/radioComms';
import { getActiveRiftPressure } from '../../systems/riftPressureRuntime';
import { triggerSomaticFearBeat } from '../../systems/somaticFearSystem';
import { getActiveSquadAllyId } from '../../systems/squadAllySystem';
import { clearMilitarySilence, isRadioSuppressedByMontes } from '../../systems/act1MontesSystem';
import { onCentinelaTwoTapReply } from '../../systems/enemyAI/bosses/centinelaNarrativeAI';
import { abortActiveScene, handleSceneKnock } from '../narrative/sceneDirector';
import { recordStoryFact } from '../narrative/storyFacts';
import { forwardRadioFx } from '../net/netFxPipeline';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { isInterludeRegionId } from '../worldRegion/interludeRegions';
import { getNarrativeMemory, updateNarrativeMemory } from '../save/worldSaveStore';
import type { NetFxEvent } from '../types';
import { bindSceneEvents } from './controllerScenes';
import { emitNotice, type ControllerState } from './controllerState';
import { ENDING_ROOM_ID } from '../../data/endings';
import { onEndingKnock } from '../../systems/endings/endingRunner';

function resolveRadioComm(commId: string): RadioCommDef | undefined {
  const comm = RADIO_COMMS_MAP[commId] ?? SCENE_RADIO_COMMS_MAP[commId];
  return comm && comm.id === commId ? comm : undefined;
}

export interface RadioSessionState extends RadioRunLog {
  echoSignalSent: boolean;
  squadJoinSent?: boolean;
  /** How the last expedition ended, consumed by the next Hub entry. */
  pendingReturn: { readonly trigger: 'hub_return_death' | 'act_cleared'; readonly act: number } | null;
  activeCommId?: string | null;
  activeCommVisible?: boolean;
  activeCommAnswered?: boolean;
}

function currentAct(ctrl: GameController): number {
  const ctx = getWorldCampaignContext(ctrl.world);
  return ctx.inCampaignExpedition ? getCampaignActById(ctx.actId).order : 0;
}

function transmit(
  ctrl: GameController,
  state: ControllerState,
  trigger: RadioTrigger,
  act = currentAct(ctrl),
  ally: SquadAllyId | null = getActiveSquadAllyId(ctrl.world),
  replyTo?: RadioSpeakerId | null,
  echoName?: EchoNameId,
  posesAs: RadioSpeakerId | null = null,
): void {
  // In the last room nobody congratulates anybody.
  if (ctrl.world.netRole === 'client' || ctrl.world.runtime.worldRegion?.activeSectorId === ENDING_ROOM_ID) return;
  // Between acts there is nobody at the other end either.
  if (trigger !== 'hub_return_death' && trigger !== 'act_cleared' && (isRadioSuppressedByMontes(ctrl.world) || isInterludeRegionId(ctrl.world.runtime.worldRegion?.regionId ?? ''))) {
    return;
  }
  const comm = selectRadioComm({
    trigger,
    act,
    riftPressure: getActiveRiftPressure(ctrl.world),
    memory: getNarrativeMemory(),
    log: state.radio,
    ally,
    boss: ctrl.world.getLivingBoss()?.bossArchetype,
    replyTo,
    echoName,
    posesAs,
  });
  if (comm) emitNotice(state, { kind: 'radio', comm });
}

export function radioOnRunStart(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  state.radio.playedThisRun = [];
  state.radio.echoSignalSent = false;
  state.radio.squadJoinSent = false;
  state.radio.pendingReturn = null;
  const pressure = getActiveRiftPressure(ctrl.world);
  if (pressure > getNarrativeMemory().highestRiftPressureSeen) {
    updateNarrativeMemory({ highestRiftPressureSeen: pressure });
  }
  transmit(ctrl, state, 'act_entry');
  transmit(ctrl, state, 'rift_pressure');
}

export function radioOnBossEntry(ctrl: GameController, state: ControllerState): void {
  transmit(ctrl, state, 'boss_entry');
}

export function radioOnSquadDecision(
  ctrl: GameController,
  state: ControllerState,
  outcome: 'preserved' | 'sacrificed',
  allyId: SquadAllyId,
): void {
  if (ctrl.world.netRole === 'client') return;
  if (outcome === 'preserved') {
    transmit(ctrl, state, 'squad_preserve', currentAct(ctrl), allyId);
    return;
  }
  transmit(ctrl, state, 'squad_sacrifice', currentAct(ctrl), allyId);
  transmit(ctrl, state, 'squad_sacrifice_after', currentAct(ctrl), allyId);
}

export function bindRadioCommEvents(ctrl: GameController, state: ControllerState): void {
  bindSceneEvents(ctrl);
  ctrl.bus.on('fallenEchoSpawned', ({ allyId }) => {
    transmit(ctrl, state, 'fallen_echo_spawn', currentAct(ctrl), allyId);
  });
  ctrl.bus.on('act1RoomCue', ({ cue }) => {
    if (cue === 'act1_story_radio_off' || cue === 'act1_antesala_hush' || cue === 'act1_military_silence') {
      silenceRadio(ctrl, state);
      return;
    }
    if (cue === 'act1_order9_read') return;
    transmit(ctrl, state, cue);
  });
  // In the clean HUD a voice in the room only shows while the radio is quiet: the shout has to be read.
  ctrl.bus.on('reyesFell', () => silenceRadio(ctrl, state));
  ctrl.bus.on('squadAllyWound', ({ allyId, cue }) => transmit(ctrl, state, `squad_${cue}`, currentAct(ctrl), allyId));
  ctrl.bus.on('riftRoomEntered', () => transmit(ctrl, state, 'rift_room_entry'));
  ctrl.bus.on('echoNameRested', ({ nameId }) => {
    transmit(ctrl, state, 'name_rested', currentAct(ctrl), undefined, null, nameId);
  });
  ctrl.bus.on('enemyKilled', ({ isBoss, fallenEchoAllyId, echoNameId }) => {
    if (isBoss) transmit(ctrl, state, 'boss_defeated');
    // A Fallen Echo speaks its own last line; Kael only comments on the other names.
    if (fallenEchoAllyId) transmit(ctrl, state, 'fallen_echo_kill', currentAct(ctrl), fallenEchoAllyId);
    else if (echoNameId) transmit(ctrl, state, 'name_finished');
  });
  // Emit squad_join on the first cleared room (never evicting act_entry / rift_pressure),
  // and one Echo signal per run right after the first cleared room at Rift Pressure >= 2.
  ctrl.bus.on('roomCleared', ({ isBossRoom }) => {
    if (!isBossRoom && !state.radio.squadJoinSent) {
      const allyId = getActiveSquadAllyId(ctrl.world);
      if (allyId) {
        state.radio.squadJoinSent = true;
        transmit(ctrl, state, 'squad_join', currentAct(ctrl), allyId);
      }
    }
    if (isBossRoom || state.radio.echoSignalSent || getActiveRiftPressure(ctrl.world) < 2) return;
    state.radio.echoSignalSent = true;
    transmit(ctrl, state, 'echo_signal');
  });
}

/** Cuts the line on air and drops the ones that wait. */
function silenceRadio(ctrl: GameController, state: ControllerState): void {
  state.radio.activeCommId = null;
  state.radio.activeCommVisible = false;
  state.radio.activeCommAnswered = false;
  ctrl.audio?.stopRadioAudio?.();
  emitNotice(state, { kind: 'radio_flush' });
  forwardRadioFx(ctrl.world, state.fxBuffer, null);
}

/** Aborts any active scene and silences queued/playing radio audio when exiting or aborting a run. */
export function teardownRunRadio(ctrl: GameController, state: ControllerState): void {
  abortActiveScene(ctrl.world);
  silenceRadio(ctrl, state);
}

/** Records the defeat and silences lines about a run that is already over. */
export function radioOnDefeat(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  abortActiveScene(ctrl.world);
  const act = currentAct(ctrl);
  updateNarrativeMemory({ lastDeathCause: resolveDeathCause(ctrl.world), lastDeathAct: act });
  commitCopiedHabitOnPlayerDeath(ctrl.world);
  ctrl.audio?.captureDeathRadioEcho?.();
  state.radio.pendingReturn = { trigger: 'hub_return_death', act };
  silenceRadio(ctrl, state);
}

/** Call before the Hub replaces the campaign context. */
export function radioOnActCleared(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  updateNarrativeMemory({ runsCompleted: getNarrativeMemory().runsCompleted + 1 });
  const act = currentAct(ctrl);
  if (act === 1) recordStoryFact(ctrl.world, 'act1.boss.defeated');
  state.radio.pendingReturn = { trigger: 'act_cleared', act };
}

export function radioOnHubEntered(ctrl: GameController, state: ControllerState): void {
  clearMilitarySilence(ctrl.world);
  const ret = state.radio.pendingReturn;
  state.radio.pendingReturn = null;
  if (ret) transmit(ctrl, state, ret.trigger, ret.act);
}

export function radioOnOathTaken(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  updateNarrativeMemory({ oathsTakenCount: getNarrativeMemory().oathsTakenCount + 1 });
  transmit(ctrl, state, 'oath_taken');
}

/** Guest side: hands a host radio event to the local overlay. Returns false for any other FX. */
export function receiveRadioFx(
  state: ControllerState,
  ev: NetFxEvent,
  audio?: { stopRadioAudio?: () => void },
): boolean {
  if (ev.type === 'radio_flush') {
    state.radio.activeCommId = null;
    state.radio.activeCommVisible = false;
    state.radio.activeCommAnswered = false;
    audio?.stopRadioAudio?.();
    emitNotice(state, { kind: 'radio_flush' });
    return true;
  }
  if (ev.type !== 'radio') return false;
  const comm = resolveRadioComm(ev.commId ?? '');
  if (comm) emitNotice(state, { kind: 'radio', comm });
  return true;
}

/** Tracks whether the overlay card is currently on screen so knocks only fire with a visible card. */
export function setRadioCardVisible(state: ControllerState, commId: string | null): void {
  if (!commId) {
    state.radio.activeCommVisible = false;
    return;
  }
  state.radio.activeCommVisible = state.radio.activeCommId === commId;
}

/** The overlay put this line on air: play it and, unless it is the host's line, remember it. */
export function presentRadioComm(ctrl: GameController, state: ControllerState, commId: string): void {
  const comm = resolveRadioComm(commId);
  if (!comm) return;
  state.radio.activeCommId = comm.id;
  state.radio.activeCommVisible = true;
  state.radio.activeCommAnswered = false;
  if (comm.speaker === 'echo' && comm.posesAs) {
    triggerSomaticFearBeat(ctrl.world, 'fake_ilsa_radio', 3.2);
  }
  if (ctrl.world.netRole === 'client' || isSceneRadioCommId(comm.id)) {
    ctrl.audio.playRadioComm(comm.speaker, comm.posesAs);
    return;
  }
  state.radio.lastCommId = comm.id;
  if (!state.radio.playedThisRun.includes(comm.id)) state.radio.playedThisRun.push(comm.id);
  const { seenCommsIds } = getNarrativeMemory();
  if (!seenCommsIds.includes(comm.id)) updateNarrativeMemory({ seenCommsIds: [...seenCommsIds, comm.id] });
  forwardRadioFx(ctrl.world, state.fxBuffer, comm.id);
  ctrl.audio.playRadioComm(comm.speaker, comm.posesAs);
}

/**
 * Answers the currently visible radio card with two dry mic knocks (at most once per line).
 * Co-op guests play the local sound and card marks only: no facts, no replies, no network traffic.
 */
export function answerRadioComm(ctrl: GameController, state: ControllerState): boolean {
  if (handleSceneKnock(ctrl.world)) return true;
  const inEnding = onEndingKnock(ctrl.world);
  if (inEnding !== 'none') {
    // With the net gone there is nobody at the other side, not even noise.
    if (inEnding === 'heard') ctrl.audio.playRadioKnock('live');
    return true;
  }
  if (onCentinelaTwoTapReply(ctrl.world)) {
    ctrl.audio.playRadioKnock('live');
    return true;
  }
  const commId = state.radio.activeCommId;
  if (!commId || !state.radio.activeCommVisible || state.radio.activeCommAnswered) return false;
  const comm = resolveRadioComm(commId);
  if (!comm) return false;
  state.radio.activeCommAnswered = true;
  ctrl.audio.playRadioKnock('live');
  emitNotice(state, { kind: 'radio_knock', commId: comm.id });
  if (ctrl.world.netRole === 'client' || isSceneRadioCommId(comm.id)) return true;
  if (comm.speaker === 'echo') {
    ctrl.audio.playRadioKnock('echo_return');
    recordStoryFact(ctrl.world, 'echo.answered');
  }
  // A line that borrows someone's voice is answered as that someone; only its missing breath gives it away.
  transmit(ctrl, state, 'knock_reply', currentAct(ctrl), getActiveSquadAllyId(ctrl.world), comm.posesAs ?? comm.speaker, undefined, comm.posesAs ?? null);
  return true;
}
