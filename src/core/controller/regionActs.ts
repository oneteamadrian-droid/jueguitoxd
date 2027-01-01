/**
 * What [E] does with the things of a connected map, whoever presses it. The simulation says what was touched
 * (`interactWorldRegionNearby`) and this table what comes of it. A new thing has to be written here, with what a guest
 * gets when it is theirs the hand that touches it.
 */
import { asksForHome, asksToGoOn } from '../../data/guestLines';
import { examineOrder9Plaque } from '../../systems/act1MontesSystem';
import { startAct3NineMinutes, triggerHundredBodiesBeat } from '../../systems/act3NineMinutesSystem';
import { isStoryOwnedNode } from '../../systems/story/storyBeatDriver';
import { interactWorldRegionNearby, type WorldRegionInteractResult } from '../../systems/worldRegionRuntime';
import type { GameController } from '../GameController';
import type { PlayerEntity } from '../types';
import { getWorldCampaignContext } from '../rpg/campaignAndContracts';
import { activateWorldWaypoint } from '../save/worldSaveStore';
import { ACT3_CITADEL_ACT_ID, isAct3CitadelRegionId } from '../worldRegion/act3CitadelLoader';
import { getWorldRegionById } from '../worldRegion/ldtkLoader';
import { forSquad } from './actorFeedback';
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
import { askLead } from './guestActions';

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
      notify(state, swDef ? `✦ Atajo permanente abierto · ${swDef.label}` : '✦ Atajo permanente abierto · Portón Oeste desbloqueado');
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
        forSquad(ctrl, state, () => notify(state, '◈ EL GESTO · CIEN CUERPOS AL UNÍSONO'));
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
        forSquad(ctrl, state, () => notify(state, '❖ LOS NUEVE MINUTOS · CLAUSTRO DEL SILENCIO'));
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
  if (act.by === 'lead' && actor.slot !== ctrl.world.localSlot) askLead(ctrl, state, act.asks!(actor.name));
  else act.run(ctrl, state, res, actor);
  if (ctrl.fsm.is('playing')) emitHudNow(ctrl, state);
  return true;
}
