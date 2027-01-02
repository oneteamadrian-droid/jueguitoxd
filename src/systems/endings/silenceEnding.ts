/** El Silencio. Three times the hand on the pendulum; the colonies go out from the edges and then there is only you. */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import type { World } from '../../core/World';
import { COLONY_LAMPS, ENDING_SPOTS, FAREWELLS, SILENCE_ENDING, type Farewell } from '../../data/endings';
import { isStoryTalking, queueStoryLines } from '../story/storyLinePlayer';
import { listDoorGuards, type EndingMemory } from './endingRules';
import { nextStep, type EndingState } from './endingState';

export const SILENCE_STEP = { swing: 0, walk: 1, radio: 2 } as const;
const GRABS = 3;
const GRAB_SEC = 1.15;
/** What is left of the walk before the knees give. */
const WALK_SEC = 17;
const REACH_PX = 96;

export function listFarewells(memory: EndingMemory & Pick<NarrativeMemory, 'activeRouteId'>): Farewell[] {
  const alive: readonly string[] = listDoorGuards(memory);
  return FAREWELLS.filter((f) => (f.route ? f.route === memory.activeRouteId : f.alive ? alive.includes(f.alive) : true)).slice(0, GRABS);
}

export function startSilence(world: World, st: EndingState): void {
  st.count = 0;
  st.target = 0;
  st.mem.wait = 0;
  world.enemies.length = 0;
}

/** Colonies that still have light. The net goes out from its edges. */
export const colonyLampsLeft = (st: EndingState): number =>
  st.step > SILENCE_STEP.swing ? 0 : COLONY_LAMPS.length - Math.round(st.count) * 2;

/** How fast you still walk: your heart ran on that current. */
export function silencePace(st: EndingState): number {
  if (st.id !== 'silence' || st.step === SILENCE_STEP.swing) return 1;
  return st.step === SILENCE_STEP.walk ? Math.max(0.12, 0.72 - (st.clock / WALK_SEC) * 0.62) : 0;
}

/** Beats per second of what is left. */
export const heartRate = (st: EndingState): number => (st.step === SILENCE_STEP.walk ? Math.max(0.28, 1.25 - (st.clock / WALK_SEC) * 1) : 0);

export const isBesidePendulum = (world: World): boolean => world.playersInCircle(ENDING_SPOTS.pendulum.x, ENDING_SPOTS.pendulum.y, REACH_PX).length > 0;

export function tickSilence(world: World, st: EndingState, memory: EndingMemory, held: boolean, dt: number): boolean {
  if (st.step === SILENCE_STEP.swing) {
    if (st.mem.wait > 0) {
      st.mem.wait -= dt;
      st.dark = Math.min(0.24 * st.count, st.dark + dt * 0.2);
      st.target = -1;
      if (st.mem.wait > 0) return false;
      if (st.count < GRABS) {
        st.target = 0;
        return false;
      }
      if (isStoryTalking(world)) {
        st.mem.wait = 0.2;
        return false;
      }
      nextStep(st);
      queueStoryLines(world, [SILENCE_ENDING.dark]);
      return false;
    }
    st.hold = held && isBesidePendulum(world) ? st.hold + dt / GRAB_SEC : 0;
    if (st.hold < 1) return false;
    st.hold = 0;
    const said = listFarewells(memory)[Math.round(st.count)];
    st.count += 1;
    st.mem.wait = 3.4;
    if (said) queueStoryLines(world, [said]);
    return false;
  }
  if (st.step === SILENCE_STEP.walk) {
    st.dark = Math.min(1, 0.72 + (st.clock / WALK_SEC) * 0.28);
    if (st.clock < WALK_SEC) return false;
    nextStep(st);
    queueStoryLines(world, [SILENCE_ENDING.last]);
    return false;
  }
  st.dark = 1;
  return st.clock > SILENCE_ENDING.waitSec;
}
