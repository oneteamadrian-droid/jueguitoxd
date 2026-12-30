/** [T] held: raises the radio of whoever plays here (`systems/radioDial.ts`), slows them down and makes it sound. */
import type { GameController } from '../GameController';
import { isSceneHoldingRadio } from '../narrative/sceneDirector';
import { DIAL_RULES, VOICE_RULES } from '../../data/radioVoiceRules';
import { getSignalHere, isOnAir, planVoiceSpot } from '../../systems/radioVoices';
import { isStoryTalking } from '../../systems/story/storyLinePlayer';
import { canRaiseRadio, dialStatic, isRadioUp, knockToVoice, stepRadioDial } from '../../systems/radioDial';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { isBlockingSceneActive } from './controllerScenes';
import type { ControllerState } from './controllerState';

/** While the radio can go up, a press only knocks when it is let go. */
export const isKnockHeldBack = (ctrl: GameController): boolean => ctrl.fsm.is('playing') && !isBlockingSceneActive(ctrl.world) && canRaiseRadio(ctrl.world);

/** What was on air is answered first; then, whoever was just heard on the dial. */
function knock(ctrl: GameController): void {
  if (ctrl.knockRadio() || !knockToVoice(ctrl.world)) return;
  ctrl.audio.playRadioKnock('live');
}

/** Before anybody moves in this step. */
export function stepRadioDialInput(ctrl: GameController, state: ControllerState, dt: number): void {
  const { world, input } = ctrl;
  const snap = input.getSnapshot();
  const me = world.getLocalPlayer();
  const aim = snap.virtualAimActive ? snap.virtualAimAngle : snap.pointer.inside ? Math.atan2(snap.pointer.worldY - me.y, snap.pointer.worldX - me.x) : me.aimAngle;
  const { tapped, cues } = stepRadioDial(world, {
    held: Boolean(snap.radioHeld) && isKnockHeldBack(ctrl), aim, dash: snap.dashBuffered,
    busy: Boolean(state.radio.activeCommVisible) || isSceneHoldingRadio(world) || isStoryTalking(world),
  }, dt);
  if (tapped) knock(ctrl);
  if (isRadioUp(world)) input.raiseRadio(DIAL_RULES.moveShare);
  if (cues.length > 0) ctrl.audio.playRadioDial(cues);
}

/** The set by itself, on the floor of this room, hisses a little. */
function hissHere(ctrl: GameController): number {
  const s = getSignalHere(ctrl.world);
  const sector = s && isOnAir(s) ? getActiveWorldRegion(ctrl.world)?.sector : null;
  const at = sector ? planVoiceSpot(sector) : null;
  if (!at) return 0;
  const me = ctrl.world.getLocalPlayer();
  return Math.max(0, 1 - Math.hypot(me.x - at.x, me.y - at.y) / VOICE_RULES.hissPx) * 0.34;
}

const lastLevel = new WeakMap<GameController, number>();

/** Once per frame: the open channel, with the music out of its way. */
export function syncRadioStatic(ctrl: GameController): void {
  const isPlaying = ctrl.fsm.is('playing') && canRaiseRadio(ctrl.world);
  if (isPlaying && isRadioUp(ctrl.world)) ctrl.audio.triggerMusicDuck(260);
  const level = isPlaying ? Math.round(Math.max(dialStatic(ctrl.world), hissHere(ctrl)) * 50) / 50 : 0;
  if (level === lastLevel.get(ctrl)) return;
  lastLevel.set(ctrl, level);
  ctrl.audio.setRadioStatic(level);
}
