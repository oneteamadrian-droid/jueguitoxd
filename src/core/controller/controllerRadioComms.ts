/**
 * Bridges real run events to `NarrativeMemory` and the reactive radio. Lines are chosen here and sent
 * as notices; the overlay calls back `presentRadioComm` when one goes on air, so a line that was
 * dropped from the queue is never marked as heard. Guests skip it (comms are not networked).
 */
import type { GameController } from '../GameController';
import { getCampaignActById } from '../../data/campaignActs';
import { RADIO_COMMS_MAP, type RadioTrigger } from '../../data/radioCommsCatalog';
import type { SquadAllyId } from '../../data/squadAllies';
import { resolveDeathCause, selectRadioComm, type RadioRunLog } from '../../systems/radioComms';
import { getActiveRiftPressure } from '../../systems/riftPressureRuntime';
import { getActiveSquadAllyId } from '../../systems/squadAllySystem';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { getNarrativeMemory, updateNarrativeMemory } from '../save/worldSaveStore';
import { emitNotice, type ControllerState } from './controllerState';

export interface RadioSessionState extends RadioRunLog {
  echoSignalSent: boolean;
  squadJoinSent?: boolean;
  /** How the last expedition ended, consumed by the next Hub entry. */
  pendingReturn: { readonly trigger: 'hub_return_death' | 'act_cleared'; readonly act: number } | null;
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
): void {
  if (ctrl.world.netRole === 'client') return;
  const comm = selectRadioComm({
    trigger,
    act,
    riftPressure: getActiveRiftPressure(ctrl.world),
    memory: getNarrativeMemory(),
    log: state.radio,
    ally,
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
  ctrl.bus.on('fallenEchoSpawned', ({ allyId }) => {
    transmit(ctrl, state, 'fallen_echo_spawn', currentAct(ctrl), allyId);
  });
  ctrl.bus.on('enemyKilled', ({ isBoss, fallenEchoAllyId }) => {
    if (isBoss) transmit(ctrl, state, 'boss_defeated');
    if (fallenEchoAllyId) transmit(ctrl, state, 'fallen_echo_kill', currentAct(ctrl), fallenEchoAllyId);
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

/** Records the defeat and silences lines about a run that is already over. */
export function radioOnDefeat(ctrl: GameController, state: ControllerState): void {
  if (ctrl.world.netRole === 'client') return;
  const act = currentAct(ctrl);
  updateNarrativeMemory({ lastDeathCause: resolveDeathCause(ctrl.world), lastDeathAct: act });
  state.radio.pendingReturn = { trigger: 'hub_return_death', act };
  emitNotice(state, { kind: 'radio_flush' });
}

/** Call before the Hub replaces the campaign context. */
export function radioOnActCleared(ctrl: GameController, state: ControllerState): void {
  updateNarrativeMemory({ runsCompleted: getNarrativeMemory().runsCompleted + 1 });
  state.radio.pendingReturn = { trigger: 'act_cleared', act: currentAct(ctrl) };
}

export function radioOnHubEntered(ctrl: GameController, state: ControllerState): void {
  const ret = state.radio.pendingReturn;
  state.radio.pendingReturn = null;
  if (ret) transmit(ctrl, state, ret.trigger, ret.act);
}

export function radioOnOathTaken(ctrl: GameController, state: ControllerState): void {
  updateNarrativeMemory({ oathsTakenCount: getNarrativeMemory().oathsTakenCount + 1 });
  transmit(ctrl, state, 'oath_taken');
}

/** The overlay put this line on air: play it and remember it. */
export function presentRadioComm(ctrl: GameController, state: ControllerState, commId: string): void {
  const comm = RADIO_COMMS_MAP[commId];
  if (!comm) return;
  state.radio.lastCommId = comm.id;
  if (!state.radio.playedThisRun.includes(comm.id)) state.radio.playedThisRun.push(comm.id);
  const { seenCommsIds } = getNarrativeMemory();
  if (!seenCommsIds.includes(comm.id)) updateNarrativeMemory({ seenCommsIds: [...seenCommsIds, comm.id] });
  ctrl.audio.playRadioComm(comm.speaker);
}
