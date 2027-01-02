/**
 * Where the neighbours of Amarra are and what they say to each other, as pure functions of the clock of the hub.
 * Nothing is stored and nothing travels: each machine in a co-op game walks them on its own.
 */
import {
  NEIGHBOUR_DAYS, OVERHEARD_TALKS, ROUTINE_BEAT_SEC, ROUTINE_WALK_SPEED,
  type NeighbourId, type OverheardTalk, type RoutinePlaceId,
} from '../../data/amarraRoutines';
import { matchesStoryFacts } from '../narrative/storyFacts';
import type { NarrativeMemory } from '../narrative/narrativeMemory';

interface Point { readonly x: number; readonly y: number }

/** The lanes between the furniture: a place hangs from one of these crossings. */
const LANES = {
  nw: { x: 410, y: 240 }, n: { x: 660, y: 240 }, ne: { x: 905, y: 240 },
  w: { x: 410, y: 480 }, mid: { x: 740, y: 480 }, e: { x: 905, y: 480 },
  sw: { x: 430, y: 690 }, s: { x: 740, y: 690 }, se: { x: 890, y: 690 },
  far: { x: 1140, y: 480 },
} as const satisfies Record<string, Point>;
type LaneId = keyof typeof LANES;

const LINKS: readonly (readonly [LaneId, LaneId])[] = [
  ['nw', 'n'], ['n', 'ne'], ['nw', 'w'], ['ne', 'e'], ['mid', 'e'], ['w', 'sw'], ['mid', 's'], ['e', 'se'],
  ['sw', 's'], ['s', 'se'], ['e', 'far'],
];

/** `face` is where they look once there, `via` the way out from behind the furniture. The homes of the five are the spots of `HUB_NPCS`. */
export const ROUTINE_PLACES: Readonly<Record<RoutinePlaceId, Point & { readonly lane: LaneId; readonly face: 1 | -1; readonly via?: Point }>> = {
  forge: { x: 203, y: 349, lane: 'w', face: 1, via: { x: 206, y: 436 } },
  forge_guest: { x: 262, y: 430, lane: 'w', face: -1 },
  board: { x: 385, y: 608, lane: 'sw', face: 1 },
  board_guest: { x: 448, y: 612, lane: 'sw', face: -1 },
  map: { x: 935, y: 602, lane: 'se', face: -1 },
  map_guest: { x: 872, y: 606, lane: 'se', face: 1 },
  dummy: { x: 1113, y: 355, lane: 'far', face: -1 },
  dummy_guest: { x: 1052, y: 424, lane: 'far', face: 1 },
  gate: { x: 738, y: 181, lane: 'n', face: -1 },
  bench: { x: 862, y: 198, lane: 'ne', face: -1 },
  east: { x: 1135, y: 520, lane: 'far', face: -1 },
  east_guest: { x: 1072, y: 522, lane: 'far', face: 1 },
  beds: { x: 1102, y: 232, lane: 'ne', face: -1 },
  beds_guest: { x: 1042, y: 236, lane: 'ne', face: 1 },
  wall: { x: 420, y: 185, lane: 'nw', face: 1 },
  wall_guest: { x: 482, y: 192, lane: 'nw', face: -1 },
  kids: { x: 708, y: 581, lane: 'mid', face: -1 },
  kids_guest: { x: 768, y: 584, lane: 'mid', face: -1 },
};

function lanePath(from: LaneId, to: LaneId): LaneId[] {
  const cost = new Map<LaneId, number>([[from, 0]]);
  const back = new Map<LaneId, LaneId>();
  const open: LaneId[] = [from];
  while (open.length > 0) {
    open.sort((a, b) => cost.get(a)! - cost.get(b)!);
    const at = open.shift()!;
    if (at === to) break;
    for (const [a, b] of LINKS) {
      const next = a === at ? b : b === at ? a : null;
      if (!next) continue;
      const total = cost.get(at)! + Math.hypot(LANES[next].x - LANES[at].x, LANES[next].y - LANES[at].y);
      if (total >= (cost.get(next) ?? Infinity)) continue;
      cost.set(next, total);
      back.set(next, at);
      open.push(next);
    }
  }
  const path: LaneId[] = [to];
  while (path[0] !== from) path.unshift(back.get(path[0])!);
  return path;
}

const ways = new Map<string, { points: readonly Point[]; length: number }>();

/** The way from one place to another by the lanes, worked out once. */
export function routineWay(from: RoutinePlaceId, to: RoutinePlaceId): { points: readonly Point[]; length: number } {
  const key = `${from}>${to}`;
  const known = ways.get(key);
  if (known) return known;
  const a = ROUTINE_PLACES[from];
  const b = ROUTINE_PLACES[to];
  const points: Point[] = from === to ? [a] : [a, ...(a.via ? [a.via] : []), ...lanePath(a.lane, b.lane).map((id) => LANES[id]), ...(b.via ? [b.via] : []), b];
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  const way = { points, length };
  ways.set(key, way);
  return way;
}

export interface NeighbourSpot { readonly x: number; readonly y: number; readonly facing: number; readonly walking: boolean }

const beatsOfDay = NEIGHBOUR_DAYS.npc_korvus.length;

/** The visit does not always start at the same hour: what has happened moves it. */
export function routineClock(hubClock: number, factCount: number): number {
  return hubClock + ((factCount * 5) % beatsOfDay) * ROUTINE_BEAT_SEC;
}

export function neighbourSpot(who: NeighbourId, routineSec: number): NeighbourSpot {
  const day = NEIGHBOUR_DAYS[who];
  const beat = Math.floor(routineSec / ROUTINE_BEAT_SEC);
  const into = routineSec - beat * ROUTINE_BEAT_SEC;
  const to = day[beat % day.length];
  const from = day[(beat + day.length - 1) % day.length];
  const way = routineWay(from, to);
  let left = into * ROUTINE_WALK_SPEED;
  // At the very start of a visit everybody is already in their place.
  if (left < way.length && beat > 0) {
    for (let i = 1; i < way.points.length; i++) {
      const a = way.points[i - 1];
      const b = way.points[i];
      const step = Math.hypot(b.x - a.x, b.y - a.y);
      if (left <= step) {
        const t = step > 0 ? left / step : 1;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, facing: b.x >= a.x ? 0 : Math.PI, walking: true };
      }
      left -= step;
    }
  }
  const place = ROUTINE_PLACES[to];
  return { x: place.x, y: place.y, facing: place.face > 0 ? 0 : Math.PI, walking: false };
}

/** Seconds that a line stays, and the breath before the first one. */
const LINE_BASE_SEC = 1.5;
const LINE_PER_CHAR_SEC = 0.045;
const FIRST_BREATH_SEC = 0.8;
export const overheardLineSec = (text: string): number => LINE_BASE_SEC + text.length * LINE_PER_CHAR_SEC;

export interface OverheardNow { readonly id: string; readonly who: NeighbourId; readonly text: string; readonly x: number; readonly y: number; readonly alpha: number }

function talkFor(a: NeighbourId, b: NeighbourId, memory: Pick<NarrativeMemory, 'facts'>): OverheardTalk | null {
  return OVERHEARD_TALKS.find((t) => t.between.includes(a) && t.between.includes(b) && matchesStoryFacts(memory, t.requires, t.forbids)) ?? null;
}

const MEETINGS = [...new Map(OVERHEARD_TALKS.map((t) => [t.between.join(), t.between])).values()];
const MEET_DISTANCE = 120;
const FADE_SEC = 0.25;

/** What can be heard right now: one line for each pair that is together, and only between people who are there. */
export function overheardNow(routineSec: number, present: ReadonlySet<NeighbourId>, memory: Pick<NarrativeMemory, 'facts'>): OverheardNow[] {
  const beat = Math.floor(routineSec / ROUTINE_BEAT_SEC);
  const into = routineSec - beat * ROUTINE_BEAT_SEC;
  const out: OverheardNow[] = [];
  for (const [a, b] of MEETINGS) {
    if (!present.has(a) || !present.has(b)) continue;
    const spots = [neighbourSpot(a, routineSec), neighbourSpot(b, routineSec)];
    if (spots[0].walking || spots[1].walking) continue;
    if (Math.hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y) > MEET_DISTANCE) continue;
    const talk = talkFor(a, b, memory);
    if (!talk) continue;
    const arrival = Math.max(arrivalSec(a, beat), arrivalSec(b, beat));
    let t = into - arrival - FIRST_BREATH_SEC;
    for (const line of talk.lines) {
      const dur = overheardLineSec(line.text);
      if (t >= 0 && t < dur) {
        const who = talk.between[line.who];
        const at = who === a ? spots[0] : spots[1];
        out.push({ id: talk.id, who, text: line.text, x: at.x, y: at.y, alpha: Math.min(1, t / FADE_SEC, (dur - t) / FADE_SEC) });
        break;
      }
      t -= dur;
      if (t < 0) break;
    }
  }
  return out;
}

function arrivalSec(who: NeighbourId, beat: number): number {
  if (beat === 0) return 0;
  const day = NEIGHBOUR_DAYS[who];
  return routineWay(day[(beat + day.length - 1) % day.length], day[beat % day.length]).length / ROUTINE_WALK_SPEED;
}
