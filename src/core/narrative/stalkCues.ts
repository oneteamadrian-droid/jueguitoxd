/**
 * What the hero hears in the dark room: the steps and the breath of whoever walks around them, each from its own side.
 * The breath stops when somebody goes silent to attack, and then nobody in the room makes a sound.
 */
import { STALK_RULES as RULES } from '../../data/stalkRoom';
import { isStalkHunt } from '../../systems/stalkState';
import type { EnemyEntity, RoomLayout } from '../types';
import type { World } from '../World';

export interface StalkAudioTarget {
  playMareaBreath(worldX: number, note: 0 | 1, voice: number, mode: 'unison' | 'broken', isMudo?: boolean): void;
  cutMudoBreath(): void;
  playStalkStep(worldX: number): void;
}

interface BreathClock {
  sec: number;
  /** Notes already played of this cycle. */
  played: 0 | 1 | 2;
}

interface StalkAudioRuntime {
  room: RoomLayout;
  breaths: Map<number, BreathClock>;
  steps: Map<number, number>;
  hushed: boolean;
}

const TIMER_EPSILON = 1e-6;
const runtimeByWorld = new WeakMap<World, StalkAudioRuntime>();

function tickBreath(rt: StalkAudioRuntime, audio: StalkAudioTarget, e: EnemyEntity, voice: number, dt: number): void {
  const wounded = e.hp <= e.maxHp * RULES.woundedHpFrac;
  const cycle = wounded ? RULES.woundedBreathCycleSec : RULES.breathCycleSec;
  const exhaleAt = wounded ? RULES.woundedExhaleAtSec : RULES.exhaleAtSec;
  let clock = rt.breaths.get(e.id);
  if (!clock) {
    clock = { sec: 0, played: 0 };
    rt.breaths.set(e.id, clock);
  } else {
    clock.sec += dt;
  }
  if (clock.sec >= cycle - TIMER_EPSILON) {
    clock.sec = Math.max(0, clock.sec - cycle) % cycle;
    clock.played = 0;
  }
  if (clock.played === 0) {
    clock.played = 1;
    audio.playMareaBreath(e.x, 0, voice, 'unison', true);
  }
  if (clock.played === 1 && clock.sec >= exhaleAt - TIMER_EPSILON) {
    clock.played = 2;
    audio.playMareaBreath(e.x, 1, voice, 'unison', true);
  }
}

function tickSteps(rt: StalkAudioRuntime, audio: StalkAudioTarget, e: EnemyEntity, dt: number): void {
  if (Math.hypot(e.vx, e.vy) <= RULES.stepMinSpeed) {
    rt.steps.delete(e.id);
    return;
  }
  let sec = (rt.steps.get(e.id) ?? 0) + dt;
  if (sec >= RULES.stepEverySec - TIMER_EPSILON) {
    sec = Math.max(0, sec - RULES.stepEverySec) % RULES.stepEverySec;
    audio.playStalkStep(e.x);
  }
  rt.steps.set(e.id, sec);
}

export function syncStalkAudioFrame(world: World, audio: StalkAudioTarget, dt: number, isPlaying: boolean): void {
  if (!isPlaying || dt <= 0) return;
  if (!isStalkHunt(world)) {
    runtimeByWorld.delete(world);
    return;
  }
  let rt = runtimeByWorld.get(world);
  if (!rt || rt.room !== world.room) {
    rt = { room: world.room, breaths: new Map(), steps: new Map(), hushed: false };
    runtimeByWorld.set(world, rt);
  }

  const stalkers = world.enemies.filter((e) => e.lurk && !e.dying && e.hp > 0);
  const hushed = stalkers.some((e) => e.lurk?.phase === 'hush');
  if (hushed && !rt.hushed) audio.cutMudoBreath();
  rt.hushed = hushed;

  for (let i = 0; i < stalkers.length; i++) {
    const e = stalkers[i];
    if (e.lurk?.phase !== 'prowl') {
      // The next breath he takes starts from the beginning.
      rt.breaths.delete(e.id);
      rt.steps.delete(e.id);
    } else if (!hushed) {
      tickBreath(rt, audio, e, i, dt);
      tickSteps(rt, audio, e, dt);
    }
  }
}
