/**
 * [E] in the field, for the host's key, a guest's, the pad and the finger: one list (`ROOM_THINGS`), one order, and the
 * first thing in reach of whoever presses it answers. What is touched in a connected map goes on to `REGION_ACTS`.
 * A new thing to touch is one more line in one of the two, and a guest has it from that day.
 */
import { asksForHome, asksToGoOn } from '../../data/guestLines';
import { examineOrder9Plaque } from '../../systems/act1MontesSystem';
import { startAct3NineMinutes, triggerHundredBodiesBeat } from '../../systems/act3NineMinutesSystem';
import { beginWoundedCare } from '../../systems/woundedSystem';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import { interactWithStoryRoom } from '../../systems/storyRoomSystem';
import { isEndingHandNeeded } from '../../systems/endings/endingRunner';
import { getStoryMarkInReach, isStoryOwnedNode, mayAnswerStory } from '../../systems/story/storyBeatDriver';
import type { StoryMarker } from '../../systems/story/storyBeatTypes';
import { interactWorldRegionNearby, type WorldRegionInteractResult } from '../../systems/worldRegionRuntime';
import type { GameController } from '../GameController';
import type { PlayerEntity } from '../types';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { activateWorldWaypoint } from '../save/worldSaveStore';
import { ACT3_CITADEL_ACT_ID, isAct3CitadelRegionId } from '../worldRegion/act3CitadelLoader';
import { getWorldRegionById } from '../worldRegion/ldtkLoader';
import { interactWithNearbyTacticalProp } from '../world/tacticalRoomProps';
import { isNearNarrativeLandmark } from '../world/worldEvents';
import { asPlayer, forSquad } from './actorFeedback';
import {
  dispatchDecisionAction,
  openDecisionCampForge,
  openDecisionReactiveEvent,
  openDecisionRiskPact,
  openDecisionShrine,
  openDecisionWaypoint,
} from './controllerDecisions';
import { checkpointCalmRoom } from './controllerSaveActions';
import { emitHudNow, notify, type ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';
import { isLocalCoop } from '../../systems/localCoop';
import { askLead, tellLeadDecides } from './guestActions';

type Touched = Exclude<WorldRegionInteractResult, { kind: 'none' }>;
export type RegionActKind = Touched['kind'];

interface RegionAct<K extends RegionActKind> {
  /** `anyone` does it. `lead`: it moves the whole squad, so a guest asks Tres for it. */
  readonly by: 'anyone' | 'lead';
  readonly asks?: (name: string) => string;
  readonly run: (ctrl: GameController, state: ControllerState, res: Extract<Touched, { kind: K }>, actor: PlayerEntity) => void;
}

const isInAct3 = (ctrl: GameController): boolean =>
  isAct3CitadelRegionId(ctrl.world.runtime.worldRegion?.regionId) && getWorldCampaignContext(ctrl.world).actId === ACT3_CITADEL_ACT_ID;

export const REGION_ACTS: { readonly [K in RegionActKind]: RegionAct<K> } = {
  shortcut_unlocked: {
    by: 'anyone',
    run: (ctrl, state, res) => forSquad(ctrl, state, () => {
      ctrl.audio.playSynergyActivated();
      checkpointCalmRoom(ctrl, state);
      const wr = ctrl.world.runtime.worldRegion;
      const swDef = wr ? getWorldRegionById(wr.regionId)?.sectorById[wr.activeSectorId]?.switches.find((s) => s.shortcutId === res.shortcutId) : null;
      notify(state, swDef ? `Atajo permanente abierto · ${swDef.label}` : 'Atajo permanente abierto · Portón Oeste desbloqueado');
    }),
  },
  // Its own cue says it: the same one a guest hears.
  room_machine: { by: 'anyone', run: () => undefined },
  wagon_lever: { by: 'anyone', run: (ctrl, state, res) => forSquad(ctrl, state, () => ctrl.audio.playLampLever(res.x)) },
  enter_region: {
    by: 'lead', asks: asksToGoOn,
    run: (ctrl, state, res) => {
      ctrl.audio.playSynergyActivated();
      enterWorldRegionInController(ctrl, state, res.regionId);
    },
  },
  return_hub: {
    by: 'lead', asks: asksForHome,
    run: (ctrl) => {
      ctrl.audio.playPickup();
      ctrl.returnToCityHub();
    },
  },
  launch_expedition: {
    by: 'anyone',
    run: (ctrl, state, res) => {
      if (res.nodeId === 'vs2_v6_clockwork_portal' && isInAct3(ctrl)) {
        triggerHundredBodiesBeat(ctrl.world);
        forSquad(ctrl, state, () => notify(state, 'El Gesto · Cien cuerpos a la vez'));
        return;
      }
      forSquad(ctrl, state, () => ctrl.audio.playPickup());
      openDecisionRiskPact(ctrl, state, res.nodeId, res.incursionProfile);
    },
  },
  order9_plaque: { by: 'anyone', run: (ctrl) => void examineOrder9Plaque(ctrl.world) },
  reactive_event: {
    by: 'anyone',
    run: (ctrl, state, res) => {
      const { act3NineMinutes } = ctrl.world.runtime;
      if (res.nodeId === 'vs2_v3_event' && isInAct3(ctrl) && (!act3NineMinutes || act3NineMinutes.phase === 'inactive')) {
        startAct3NineMinutes(ctrl.world);
        forSquad(ctrl, state, () => notify(state, 'Los nueve minutos · Claustro del Silencio'));
        return;
      }
      forSquad(ctrl, state, () => ctrl.audio.playPickup());
      openDecisionReactiveEvent(ctrl, state, res.nodeId);
    },
  },
  faction_field_npc: { by: 'anyone', run: (ctrl, state) => void dispatchDecisionAction(ctrl, state, { kind: 'claim_sector_a_supply' }) },
  decision_shrine: {
    by: 'anyone',
    run: (ctrl, state, res) => {
      forSquad(ctrl, state, () => ctrl.audio.playPickup());
      openDecisionShrine(ctrl, state, res.nodeId);
    },
  },
  shrine_claimed: {
    by: 'anyone',
    run: (ctrl, state) => {
      ctrl.audio.playRelicPickup(true);
      checkpointCalmRoom(ctrl, state);
    },
  },
  camp_forge: {
    by: 'anyone',
    run: (ctrl, state, res, actor) => {
      ctrl.audio.playPickup();
      openDecisionCampForge(ctrl, state, res.nodeId, actor.slot);
    },
  },
  waypoint: {
    by: 'anyone',
    run: (ctrl, state, res) => {
      const wpRes = activateWorldWaypoint(ctrl.world, res.waypointId);
      forSquad(ctrl, state, () => {
        ctrl.audio.playSynergyActivated();
        if (!wpRes.waypoint) return;
        notify(state, wpRes.securedNow > 0
          ? `✦ ${wpRes.waypoint.label} · +${wpRes.securedNow} AU asegurados`
          : `✦ Punto de Viaje activo: ${wpRes.waypoint.label}`);
      });
      openDecisionWaypoint(ctrl, state, res.nodeId);
    },
  },
};

/** Host and solo. True when there was something there for this hand. */
export function interactWorldRegionInController(ctrl: GameController, state: ControllerState, actor: PlayerEntity = ctrl.world.player): boolean {
  if (!ctrl.world.runtime.worldRegion || !ctrl.fsm.is('playing')) return false;
  const res = interactWorldRegionNearby(ctrl.world, actor);
  if (res.kind === 'none' || ('nodeId' in res && isStoryOwnedNode(ctrl.world, res.nodeId))) return false;
  const act = REGION_ACTS[res.kind] as RegionAct<RegionActKind>;
  if (act.by === 'lead' && actor.slot !== ctrl.world.localSlot) {
    if (isLocalCoop(ctrl.world)) tellLeadDecides(ctrl.world, actor);
    else askLead(ctrl, state, act.asks!(actor.name));
  }
  else act.run(ctrl, state, res, actor);
  if (ctrl.fsm.is('playing')) emitHudNow(ctrl, state);
  return true;
}

export interface RoomThing {
  readonly id: string;
  /** True when it was in reach and answered. */
  readonly use: (ctrl: GameController, state: ControllerState, actor: PlayerEntity) => boolean;
}

const when = (near: (ctrl: GameController) => boolean, act: (ctrl: GameController) => void): RoomThing['use'] => (ctrl) => {
  if (!near(ctrl)) return false;
  act(ctrl);
  return true;
};

export const ROOM_THINGS: readonly RoomThing[] = [
  { id: 'altar', use: when((c) => c.world.isNearBonusAltar(), (c) => c.openBonusAltar()) },
  { id: 'gashapon', use: when((c) => c.world.isNearGashapon(), (c) => c.spinGashapon()) },
  { id: 'obelisk', use: when((c) => c.world.isNearChallengeObelisk(), (c) => c.startChallengeWaves()) },
  { id: 'npc', use: when((c) => c.world.isNearNpc(), (c) => c.openRoomNpc()) },
  { id: 'weapon', use: when((c) => c.world.isNearWeaponDrop(), (c) => c.interactWeaponDrop()) },
  { id: 'prop', use: (ctrl, _state, actor) => interactWithNearbyTacticalProp(ctrl.world, actor) },
  { id: 'story_room', use: (ctrl) => interactWithStoryRoom(ctrl.world) },
  { id: 'wounded', use: (ctrl) => beginWoundedCare(ctrl.world) },
  { id: 'region', use: interactWorldRegionInController },
  { id: 'landmark', use: when((c) => isNearNarrativeLandmark(c.world), (c) => c.openNarrativeEvent()) },
];

/** The mark is for Tres. If it is the road, Tres hears that somebody wants to take it. */
function turnDown(ctrl: GameController, state: ControllerState, mark: StoryMarker, name: string): void {
  if (mark.answeredBy === 'road') askLead(ctrl, state, mark.beatId === 'return_home' ? asksForHome(name) : asksToGoOn(name));
  else if (state.hearing) state.hearing.refused = 'answer';
}

/** Host and solo. Near an echo or a mark of the story, [E] is held instead (`echoWavering.ts`, `storyBeatDriver.ts`). */
export function interactAs(ctrl: GameController, state: ControllerState, slot: number): boolean {
  const { world } = ctrl;
  const actor = world.getPlayerBySlot(slot);
  if (!actor || actor.hp <= 0 || !ctrl.fsm.is('playing') || isWaveringEchoInReach(world, actor) || isEndingHandNeeded(world, actor)) return false;
  const mark = getStoryMarkInReach(world, actor);
  if (mark) {
    if (mayAnswerStory(world, mark, slot)) return false;
    if (isLocalCoop(world)) tellLeadDecides(world, actor);
    else asPlayer(ctrl, state, slot, () => turnDown(ctrl, state, mark, actor.name));
    return false;
  }
  const used = asPlayer(ctrl, state, slot, () => ROOM_THINGS.some((thing) => thing.use(ctrl, state, actor)));
  if (used) {
    state.remoteInputs.get(slot)?.spendInteract();
    emitHudNow(ctrl, state);
  }
  return used;
}
