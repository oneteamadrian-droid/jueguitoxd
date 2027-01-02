/** What the endings sound like, for solo, host and guest alike: it only reads the state that travels. */
import { currentPlate } from '../../systems/endings/epilogue';
import { answeredLamps, RELIEF_STAYS, RELIEF_STEP } from '../../systems/endings/reliefEnding';
import { heartRate, SILENCE_STEP } from '../../systems/endings/silenceEnding';
import { COLONY_LAMPS, ENDING_SPOTS } from '../../data/endings';
import type { EndingSound } from '../../engine/audio/sfxEndings';
import type { RadioKnockMode } from '../../engine/audio/sfxRadioComms';
import type { World } from '../World';

export interface EndingAudioTarget {
  playEnding(sound: EndingSound, worldX?: number, weight?: number): void;
  playRadioKnock(mode?: RadioKnockMode): void;
  playPageTurn(): void;
  stopRadioAudio?(): void;
}

interface CueRuntime { key: string; count: number; answered: number; step: number; target: number; plate: number; chairs: number; since: number; due: number; knocks: number }
const fresh = (): CueRuntime => ({ key: '', count: 0, answered: 0, step: -1, target: -1, plate: -1, chairs: 0, since: 0, due: 0, knocks: 0 });
const runtimes = new WeakMap<World, CueRuntime>();

const CALL_EVERY_SEC = 1.7;
const WHEEL_EVERY_SEC = 0.55;

export function syncEndingAudioFrame(world: World, audio: EndingAudioTarget, dt: number, isPlaying: boolean): void {
  const st = world.runtime.ending;
  if (!st || !isPlaying) {
    if (!st) runtimes.delete(world);
    return;
  }
  let rt = runtimes.get(world);
  if (!rt) runtimes.set(world, (rt = { ...fresh(), step: st.step }));
  rt.since += dt;
  const count = Math.round(st.count);
  const every = (sec: number): boolean => {
    if (rt.since < sec) return false;
    rt.since = 0;
    return true;
  };

  if (st.plate !== rt.plate) {
    rt.plate = st.plate;
    rt.knocks = 0;
    rt.target = -1;
    if (st.plate > 0) audio.playPageTurn();
  }
  if (st.plate >= 0) {
    const id = currentPlate(st);
    if (id === 'relief_sugar' && st.target !== rt.target) {
      if (rt.target === 0) audio.playEnding('sugar');
      rt.target = st.target;
    }
    const knockAt = id === 'relief_sugar' && st.target === 1 ? 4.2 : id === 'relief_night' ? 6 : Infinity;
    if (rt.knocks === 0 && st.clock > knockAt) {
      rt.knocks = 1;
      audio.playRadioKnock('echo_return');
    }
    return;
  }

  if (st.id === 'table') {
    if (rt.target === 0 && st.target === -1 && st.step === 0) audio.playEnding('salt');
    if (rt.target !== 1 && st.target === 1) audio.playEnding('evening');
    if (st.step === 1 && rt.step === 0) audio.playEnding('chair');
  } else if (st.id === 'silence') {
    if (count > rt.count) {
      audio.playEnding('grip', ENDING_SPOTS.pendulum.x);
      audio.playEnding('colony_out');
    }
    if (st.step === SILENCE_STEP.walk) {
      if (every(1 / heartRate(st))) audio.playEnding('heart', undefined, Math.max(0.35, 1 - st.clock * 0.03));
    } else if (st.step === SILENCE_STEP.radio && rt.step === SILENCE_STEP.walk) audio.stopRadioAudio?.();
  } else if (st.id === 'relief') {
    const answered = answeredLamps(st);
    if (answered > rt.answered) audio.playRadioKnock(st.variant === RELIEF_STAYS ? 'echo_return' : 'live');
    else if (count > rt.count) audio.playEnding('colony_out');
    rt.answered = answered;
    if (st.step === RELIEF_STEP.calls && st.target >= 0 && every(CALL_EVERY_SEC)) audio.playEnding('call', COLONY_LAMPS[st.target].x);
  } else if (st.id === 'lastwatch') {
    if (st.step === 0 && st.target === 1 && every(WHEEL_EVERY_SEC)) audio.playEnding('wheel', ENDING_SPOTS.wheel.x);
    if (st.step === 1 && rt.step === 0) audio.playEnding('bolt', ENDING_SPOTS.door.x);
  } else if (count > rt.count) audio.playEnding('name', st.cast[count - 1]?.x);
  rt.count = count;
  rt.step = st.step;
  rt.target = st.target;
}
