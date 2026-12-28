/**
 * Ambient audio & diegetic knocks for Act 1 story rooms (`storyRoomSystem.ts`):
 * - Room A (`teo_rehearsal`): two dry knocks when Tres knocks beside Teo.
 * - Room B (`barred_post`): faint low static tick while the radio is left in `'static'` (silent once `'off'`).
 * - Room C (`wounded_sahri`): slow, out-of-unison single sahri breath while alive (stops immediately if killed),
 *   plus two soft floor knocks when water is shared.
 * Presentation-only: reads state, never mutates simulation.
 */
import { ACT1_STORY_RULES } from '../../data/act1StoryRooms';
import { getActiveStoryRoomInstance, resolveBarredDoorAnchor } from '../../systems/storyRoomSystem';
import type { RoomLayout } from '../types';
import type { World } from '../World';

export interface StoryRoomAudioTarget {
  playRadioKnock?(mode?: 'live' | 'echo_return'): void;
  playCorpseKnock?(worldX: number): void;
  playMareaBreath?(worldX: number, note: 0 | 1, voice: number, mode: 'unison' | 'broken', isMudo?: boolean): void;
  playAmmoDryClick?(): void;
}

interface StoryRoomAudioRuntime {
  room: RoomLayout;
  knockSeq: number;
  breathClock: number;
  breathPlayed: 0 | 1 | 2;
  staticClock: number;
}

const TIMER_EPSILON = 1e-6;
const runtimeByWorld = new WeakMap<World, StoryRoomAudioRuntime>();

export function syncStoryRoomAudioFrame(
  world: World,
  audio: StoryRoomAudioTarget,
  dt: number,
  isPlaying: boolean,
): void {
  if (!isPlaying || dt <= 0) return;
  const inst = getActiveStoryRoomInstance(world);
  if (!inst) {
    runtimeByWorld.delete(world);
    return;
  }

  let rt = runtimeByWorld.get(world);
  if (!rt || rt.room !== world.room) {
    rt = {
      room: world.room,
      knockSeq: inst.knockSeq,
      breathClock: 0,
      breathPlayed: 0,
      staticClock: 0.4,
    };
    runtimeByWorld.set(world, rt);
  }

  if (inst.knockSeq > rt.knockSeq) {
    rt.knockSeq = inst.knockSeq;
    if (inst.roomId === 'teo_rehearsal') {
      audio.playRadioKnock?.('live');
    } else if (inst.roomId === 'barred_post') {
      const door = resolveBarredDoorAnchor(world.room);
      audio.playCorpseKnock?.(door.x);
    } else if (inst.roomId === 'wounded_sahri') {
      audio.playCorpseKnock?.(inst.x);
    }
  }

  if (inst.roomId === 'barred_post' && inst.radioState === 'static') {
    rt.staticClock -= dt;
    if (rt.staticClock <= TIMER_EPSILON) {
      rt.staticClock = ACT1_STORY_RULES.radioStaticIntervalSec;
      audio.playAmmoDryClick?.();
    }
  } else {
    rt.staticClock = 0.4;
  }

  if (inst.roomId === 'wounded_sahri' && inst.sahriOutcome !== 'shot') {
    const cycleSec = inst.secondDone
      ? ACT1_STORY_RULES.sahriSlowBreathCycleSec
      : ACT1_STORY_RULES.sahriBreathCycleSec;
    const exhaleAtSec = inst.secondDone
      ? ACT1_STORY_RULES.sahriSlowExhaleAtSec
      : ACT1_STORY_RULES.sahriExhaleAtSec;
    rt.breathClock += dt;
    if (rt.breathClock >= cycleSec - TIMER_EPSILON) {
      rt.breathClock = Math.max(0, rt.breathClock - cycleSec);
      rt.breathPlayed = 0;
    }
    if (rt.breathPlayed === 0) {
      rt.breathPlayed = 1;
      audio.playMareaBreath?.(inst.x, 0, 0, 'broken', false);
    } else if (rt.breathPlayed === 1 && rt.breathClock >= exhaleAtSec - TIMER_EPSILON) {
      rt.breathPlayed = 2;
      audio.playMareaBreath?.(inst.x, 1, 0, 'broken', false);
    }
  } else if (inst.roomId === 'wounded_sahri') {
    rt.breathClock = 0;
    rt.breathPlayed = 0;
  }
}
