/** The way home once the act is over: without it the player had to walk the whole map back. */
import type { World } from '../../core/World';
import type { StoryBeat } from './storyBeatTypes';
import { isStoryTalking } from './storyLinePlayer';

const requested = new WeakSet<World>();

export const requestStoryHubReturn = (world: World): void => void requested.add(world);

/** The controller asks at each step whether to leave for Amarra. */
export function takeStoryHubReturn(world: World): boolean {
  return requested.delete(world);
}

export const returnHomeBeat = (sectorId: string, finalZoneId: string): StoryBeat => ({
  id: 'return_home',
  sectorId,
  at: { fx: 0.5, fy: 0.75 },
  answeredBy: 'road',
  done: ({ cleared }) => !cleared(finalZoneId),
  ready: ({ world }) => !isStoryTalking(world) && world.encounter.bossTauntTimer <= 0,
  choices: [{ id: 'home', label: 'Volver a Amarra', run: requestStoryHubReturn }],
});
