/** Plays the breath of the local player where nothing else is heard. Presentation only: it reads and never changes anything. */
import type { World } from '../core/World';
import { floorOf, getBreath, isDescentSilent } from './descentState';

export interface DescentAudioTarget {
  playOwnBreath?(note: 'in' | 'out', breath: number): void;
}

interface Lungs { phase: number; note: 'in' | 'out' }
const lungs = new WeakMap<World, Lungs>();

/** Seconds of a whole breath, calm and panting. */
export const BREATH_CYCLE_SEC = { calm: 4.2, pant: 0.92 } as const;
/** At the bottom he still arrives out of breath, and it leaves him slowly. */
const BOTTOM = { from: 0.62, sec: 16 } as const;

export function getHeardBreath(world: World): number {
  if (floorOf(world) !== 5) return getBreath(world, world.localSlot);
  return Math.max(0, BOTTOM.from * (1 - (world.runtime.descent?.clock ?? BOTTOM.sec) / BOTTOM.sec));
}

export function stepDescentSound(world: World, audio: DescentAudioTarget, dt: number, isPlaying: boolean): void {
  if (!isPlaying || dt <= 0) return;
  if (!isDescentSilent(world) || world.getLocalPlayer().hp <= 0) {
    lungs.delete(world);
    return;
  }
  let l = lungs.get(world);
  if (!l) lungs.set(world, l = { phase: 0, note: 'out' });
  const breath = getHeardBreath(world);
  l.phase += dt / (BREATH_CYCLE_SEC.calm + (BREATH_CYCLE_SEC.pant - BREATH_CYCLE_SEC.calm) * Math.sqrt(breath));
  if (l.phase >= 1) l.phase -= 1;
  const note = l.phase < 0.42 ? 'in' : 'out';
  if (note === l.note) return;
  l.note = note;
  audio.playOwnBreath?.(note, breath);
}
