/** What can be touched in La Mesa once Voss has fallen. The labels say what the hands do, never what comes after. */
import type { World } from '../../core/World';
import type { Vec2 } from '../../core/types';
import { ENDING_OFFERS, ENDING_ROOM_ID, ENDING_SPOTS, type EndingId } from '../../data/endings';
import { isEndingOffered, startEnding } from '../endings/endingRunner';
import type { StoryBeat, StoryChoice } from './storyBeatTypes';
import { isStoryTalking } from './storyLinePlayer';

const offer = (id: EndingId, at: Vec2, choice: string, label: string, variant = 0): StoryBeat => ({
  id: `ending_${choice}`,
  sectorId: ENDING_ROOM_ID,
  answeredBy: 'answer',
  at: { exact: () => at },
  done: ({ world }) => !isEndingOffered(world, id),
  ready: ({ world }: { world: World }) => !isStoryTalking(world) && world.encounter.bossTauntTimer <= 0,
  choices: [{ id: choice, label, run: (world: World) => startEnding(world, id, variant) } satisfies StoryChoice],
});

const { chair, pendulum, echo, wheel, list } = ENDING_SPOTS;

export const ENDING_BEATS: readonly StoryBeat[] = [
  // Under the chair: over it the words would fall on the plates.
  offer('table', { x: chair.x, y: chair.y + 90 }, 'sit', ENDING_OFFERS.table),
  offer('silence', { x: pendulum.x, y: pendulum.y + 18 }, 'stop', ENDING_OFFERS.silence),
  offer('relief', { x: echo.x - 92, y: echo.y + 16 }, 'stay', ENDING_OFFERS.reliefWakes, 0),
  offer('relief', { x: echo.x + 92, y: echo.y + 16 }, 'let_stay', ENDING_OFFERS.reliefStays, 1),
  offer('lastwatch', { x: wheel.x + 50, y: wheel.y + 40 }, 'door', ENDING_OFFERS.lastwatch),
  offer('count', list, 'read', ENDING_OFFERS.count),
];
