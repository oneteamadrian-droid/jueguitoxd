/** [T] held: raises the radio of whoever plays here (`systems/radioDial.ts`), slows them down and makes it sound. */
import type { GameController } from '../GameController';
import { isSceneHoldingRadio } from '../narrative/sceneDirector';
import { DIAL_RULES, VOICE_RULES } from '../../data/radioVoiceRules';
import type { VoiceId } from '../../data/radioVoices';
import type { RadioSetEnd } from '../../engine/audio/sfxRadioDial';
import { airOf, getSignalHere, getVoiceSignals, isOnAir, planVoiceSpot, type VoiceEnd } from '../../systems/radioVoices';
import { buildStoryVoiceHud, isStoryTalking } from '../../systems/story/storyLinePlayer';
import { canRaiseRadio, dialStatic, isRadioUp, knockToVoice, stepRadioDial } from '../../systems/radioDial';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { isBlockingSceneActive } from './controllerScenes';
import type { ControllerState } from './controllerState';

/** While the radio can go up, its own step (`stepRadioDialInput`) decides what a press does. */
export const isKnockHeldBack = (ctrl: GameController): boolean => ctrl.fsm.is('playing') && !isBlockingSceneActive(ctrl.world) && canRaiseRadio(ctrl.world);

/** Somebody else has the channel or the screen: a line of the radio, a scene, or a boss talking. */
const isChannelBusy = (ctrl: GameController, state: ControllerState): boolean =>
  Boolean(state.radio.activeCommVisible) || isSceneHoldingRadio(ctrl.world) || isStoryTalking(ctrl.world) || buildStoryVoiceHud(ctrl.world, null) !== null;

/** Before anybody moves in this step. */
export function stepRadioDialInput(ctrl: GameController, state: ControllerState, dt: number): void {
  const { world, input } = ctrl;
  const snap = input.getSnapshot();
  const me = world.getLocalPlayer();
  const aim = snap.virtualAimActive ? snap.virtualAimAngle : snap.pointer.inside ? Math.atan2(snap.pointer.worldY - me.y, snap.pointer.worldX - me.x) : me.aimAngle;
  const { tapped, cues } = stepRadioDial(world, {
    held: Boolean(snap.radioHeld), free: isKnockHeldBack(ctrl), aim, dash: snap.dashBuffered,
    busy: isChannelBusy(ctrl, state),
    // Whatever waits for an answer gets it on the press, as always, however long the key is held.
    knock: () => ctrl.knockRadio(),
  }, dt);
  if (tapped && knockToVoice(world)) ctrl.audio.playRadioKnock('live');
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

const END_SOUND: Readonly<Partial<Record<VoiceEnd, RadioSetEnd>>> = { sprung: 'trap', silenced: 'broken', rested: 'rested', saved: 'freed' };
const heardEnds = new WeakMap<GameController, { readonly air: string | null; readonly ends: Map<VoiceId, VoiceEnd | null> }>();

/** The host hears it from the simulation; a guest, when the mark arrives. What was over before joining makes no sound. */
function soundEndsForGuest(ctrl: GameController): void {
  const air = airOf(ctrl.world);
  let known = heardEnds.get(ctrl);
  const isNew = known?.air !== air;
  if (!known || isNew) heardEnds.set(ctrl, (known = { air, ends: new Map() }));
  for (const s of getVoiceSignals(ctrl.world)) {
    if (known.ends.get(s.voice.id) === s.end) continue;
    known.ends.set(s.voice.id, s.end);
    const sound = isNew || !s.end ? undefined : END_SOUND[s.end];
    const at = sound && getSignalHere(ctrl.world) === s ? planVoiceSpot(getActiveWorldRegion(ctrl.world)!.sector) : null;
    if (sound && at) ctrl.audio.playRadioSet(sound, at.x);
  }
}

const lastLevel = new WeakMap<GameController, number>();

/** Once per frame: the open channel, with the music out of its way. */
export function syncRadioStatic(ctrl: GameController): void {
  const isPlaying = ctrl.fsm.is('playing') && canRaiseRadio(ctrl.world);
  if (isPlaying && isRadioUp(ctrl.world)) ctrl.audio.triggerMusicDuck(260);
  const level = isPlaying ? Math.round(Math.max(dialStatic(ctrl.world), hissHere(ctrl)) * 50) / 50 : 0;
  // While it is heard it is asked for every frame, so it comes back after muting.
  if (level > 0 || lastLevel.get(ctrl) !== 0) ctrl.audio.setRadioStatic(level);
  lastLevel.set(ctrl, level);
  if (ctrl.world.netRole === 'client') soundEndsForGuest(ctrl);
}
