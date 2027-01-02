/**
 * The ending that is being played: `world.runtime.ending`. The host or solo runs it, guests receive it whole in the
 * region snapshot and only paint it. It is never saved: a game closed in the middle goes back to the choice.
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { ENDING_IDS, ENDING_ROOM_ID, type EndingId } from '../../data/endings';

export const ENDING_PEOPLE = [
  'ilsa', 'teo', 'kael', 'mara', 'brun', 'nadir', 'anhel', 'leal', 'yhara', 'veyra', 'sahri', 'voss', 'echo', 'marga', 'lia', 'reyes', 'candela', 'mila', 'name',
] as const;
export type EndingPersonId = (typeof ENDING_PEOPLE)[number];

export interface EndingActor extends Vec2 {
  readonly id: EndingPersonId;
  facing: number;
  /** Distance walked: it moves the legs. */
  walked: number;
  moving: boolean;
  seated: boolean;
  /** 1 is here, 0 has gone. */
  shown: number;
  /** On the floor, waiting for somebody. */
  down: boolean;
  dead: boolean;
  /** Seconds left of the last shot, and where it went. */
  shot: number;
  toX: number;
  toY: number;
  // Host only.
  hp: number;
  bleed: number;
  cool: number;
  post: Vec2 | null;
}

export interface EndingState {
  readonly id: EndingId;
  /** El Relevo: 0 he wakes up, 1 you do. La Mesa: one bit for each player who has left the chair. */
  variant: number;
  step: number;
  /** Seconds in this step. */
  clock: number;
  /** Laps, grabs, lamps, minutes or names, depending on the ending. */
  count: number;
  /** The lamp, the chair or the place that waits for somebody, or -1. */
  target: number;
  /** 0 to 1 of what is being held. */
  hold: number;
  /** 0 to 1: how much of the room has gone dark. */
  dark: number;
  /** A name in the air: the chair of La Mesa, the one being read, the last word. */
  word: string;
  cast: EndingActor[];
  /** Plates of the epilogue, in order, and the one on screen. -1 before it starts. */
  plates: readonly string[];
  plate: number;
  // Host only: what each ending needs to remember.
  mem: Record<string, number>;
  names: readonly string[];
}


export const createEnding = (id: EndingId, variant = 0): EndingState => ({
  id, variant, step: 0, clock: 0, count: 0, target: -1, hold: 0, dark: 0, word: '', cast: [], plates: [], plate: -1, mem: {}, names: [],
});

export const makeActor = (id: EndingPersonId, at: Vec2, over: Partial<EndingActor> = {}): EndingActor => ({
  id, x: at.x, y: at.y, facing: 0, walked: 0, moving: false, seated: false, shown: 1, down: false, dead: false, shot: 0, toX: 0, toY: 0, hp: 1, bleed: 0, cool: 0, post: null, ...over,
});

export const getEnding = (world: World): EndingState | null => world.runtime.ending;
export const isEndingOn = (world: World): boolean => world.runtime.ending !== null;
/** Nobody shoots at the table. */
export const isEndingUnarmed = (world: World): boolean => world.runtime.ending !== null && world.runtime.ending.id !== 'lastwatch';
export const isEpilogueOn = (world: World): boolean => (world.runtime.ending?.plate ?? -1) >= 0;

export function nextStep(st: EndingState): void {
  st.step += 1;
  st.clock = 0;
  st.hold = 0;
}

/** Walks in a straight line. Returns true once there. */
export function walkActor(a: EndingActor, to: Vec2, speed: number, dt: number): boolean {
  const d = Math.hypot(to.x - a.x, to.y - a.y);
  if (d < 3) {
    a.moving = false;
    return true;
  }
  const step = Math.min(d, speed * dt);
  a.facing = Math.atan2(to.y - a.y, to.x - a.x);
  a.x += ((to.x - a.x) / d) * step;
  a.y += ((to.y - a.y) / d) * step;
  a.walked += step;
  a.moving = true;
  return false;
}

// ---------------------------------------------------------------- guests

const r0 = Math.round;
const r2 = (n: number): number => Math.round(n * 100) / 100;

export type NetEndingActor = [who: number, x: number, y: number, facing: number, bits: number, shown: number, toX: number, toY: number];
export interface NetEnding {
  /** Ending, variant, step, clock, count, target, hold, dark, plate. */
  readonly n: number[];
  readonly a: NetEndingActor[];
  readonly w?: string;
  readonly p?: string[];
}
const NUMBERS = 9;
const MAX_CAST = 48;
const MAX_PLATES = 40;

export const packEnding = (st: EndingState): NetEnding => ({
  n: [ENDING_IDS.indexOf(st.id), st.variant, st.step, r2(st.clock), r2(st.count), st.target, r2(st.hold), r2(st.dark), st.plate],
  a: st.cast.map((a): NetEndingActor => [
    ENDING_PEOPLE.indexOf(a.id), r0(a.x), r0(a.y), r2(a.facing), (a.moving ? 1 : 0) | (a.seated ? 2 : 0) | (a.down ? 4 : 0) | (a.dead ? 8 : 0) | (a.shot > 0 ? 16 : 0), r2(a.shown), r0(a.toX), r0(a.toY),
  ]),
  ...(st.word ? { w: st.word } : {}),
  ...(st.plates.length > 0 ? { p: [...st.plates] } : {}),
});

const isNumbers = (v: unknown, length: number): v is number[] => Array.isArray(v) && v.length === length && v.every(Number.isFinite);

/** Whatever comes from the net is looked at before it is believed. */
export function isNetEnding(v: unknown): v is NetEnding {
  if (typeof v !== 'object' || v === null) return false;
  const { n, a, w, p } = v as Partial<Record<keyof NetEnding, unknown>>;
  return isNumbers(n, NUMBERS) && ENDING_IDS[n[0]] !== undefined
    && Array.isArray(a) && a.length <= MAX_CAST && a.every((x) => isNumbers(x, 8) && ENDING_PEOPLE[x[0]] !== undefined)
    && (w === undefined || (typeof w === 'string' && w.length <= 80))
    && (p === undefined || (Array.isArray(p) && p.length <= MAX_PLATES && p.every((id) => typeof id === 'string' && id.length <= 32)));
}

export function unpackEnding(wire: NetEnding, sectorId: string, before: EndingState | null): EndingState | null {
  if (sectorId !== ENDING_ROOM_ID) return null;
  const [id, variant, step, clock, count, target, hold, dark, plate] = wire.n;
  const known = before?.id === ENDING_IDS[id] ? before.cast : [];
  return {
    id: ENDING_IDS[id], variant, step, clock, count, target, hold, dark, plate, word: wire.w ?? '', plates: wire.p ?? [], mem: {}, names: [],
    cast: wire.a.map(([who, x, y, facing, bits, shown, toX, toY], i): EndingActor => {
      const old = known[i]?.id === ENDING_PEOPLE[who] ? known[i] : makeActor(ENDING_PEOPLE[who], { x, y });
      const walked = old.walked + Math.hypot(x - old.x, y - old.y);
      return Object.assign(old, { x, y, facing, walked, moving: (bits & 1) > 0, seated: (bits & 2) > 0, down: (bits & 4) > 0, dead: (bits & 8) > 0, shot: bits & 16 ? 0.05 : 0, shown, toX, toY });
    }),
  };
}
