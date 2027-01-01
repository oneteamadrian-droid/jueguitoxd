/**
 * [E] in the field: one list, one order, for the host's key, a guest's, the pad and the finger. The first thing in
 * reach of whoever presses it answers. A new thing to touch is one more line here, and a guest has it from that day.
 */
import { beginWoundedCare } from '../../systems/woundedSystem';
import { isWaveringEchoInReach } from '../../systems/echoWavering';
import { interactWithStoryRoom } from '../../systems/storyRoomSystem';
import { isStoryInteractInReach } from '../../systems/story/storyBeatDriver';
import type { GameController } from '../GameController';
import type { PlayerEntity } from '../types';
import { interactWithNearbyTacticalProp } from '../world/tacticalRoomProps';
import { isNearNarrativeLandmark } from '../world/worldEvents';
import { asPlayer } from './actorFeedback';
import { emitHudNow, type ControllerState } from './controllerState';
import { interactWorldRegionInController } from './regionActs';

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

/** Host and solo. Near an echo or a mark of the story, [E] is held instead (`echoWavering.ts`, `storyBeatDriver.ts`). */
export function interactAs(ctrl: GameController, state: ControllerState, slot: number): boolean {
  const { world } = ctrl;
  const actor = world.getPlayerBySlot(slot);
  if (!actor || actor.hp <= 0 || !ctrl.fsm.is('playing') || isWaveringEchoInReach(world, actor) || isStoryInteractInReach(world, actor)) return false;
  const used = asPlayer(ctrl, state, slot, () => ROOM_THINGS.some((thing) => thing.use(ctrl, state, actor)));
  if (used) emitHudNow(ctrl, state);
  return used;
}
