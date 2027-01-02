/**
 * La Cuenta. One chair for every Name at peace; the living take turns, and some of the turns are yours. Then Voss asks
 * for his fourteen, Kael calls the roll, and before the wall one word is left to say.
 */
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { listNamesToRead } from '../../core/narrative/peaceLedger';
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { COUNT_ENDING, ENDING_SPOTS, VOSS_SECTION } from '../../data/endings';
import { isStoryTalking, queueStoryLines } from '../story/storyLinePlayer';
import { isSquadLost, listReaders, type EndingMemory } from './endingRules';
import { makeActor, nextStep, walkActor, type EndingState } from './endingState';

export const COUNT_STEP = { read: 0, ask: 1, section: 2, roll: 3, alone: 4, wall: 5 } as const;
export const COUNT_REACH_PX = 82;
const READ_SEC = 0.55;
const FADE_SEC = 1.1;

/** Two rings of chairs around the table, on floor in every plan of the room. Built once. */
export const COUNT_SEATS: readonly (Vec2 & { readonly facing: number })[] = (() => {
  const out: (Vec2 & { readonly facing: number })[] = [];
  const row = (y: number, from: number, to: number, n: number): void => {
    for (let i = 0; i < n; i++) out.push({ x: from + ((to - from) * i) / (n - 1), y, facing: y < 640 ? Math.PI / 2 : -Math.PI / 2 });
  };
  row(556, 736, 1184, 8);
  row(744, 736, 1184, 8);
  row(838, 640, 1280, 10);
  row(504, 640, 1280, 10);
  return out.filter((s) => Math.hypot(s.x - ENDING_SPOTS.pendulum.x, s.y - ENDING_SPOTS.pendulum.y) > 74);
})();

export function startCount(world: World, st: EndingState, memory: EndingMemory & Pick<NarrativeMemory, 'activeRouteId'>): void {
  const names = listNamesToRead(memory).slice(0, COUNT_SEATS.length);
  st.names = names.map((n) => n.name);
  memories.set(st, names.map((n) => n.memory ?? ''));
  const readers = listReaders(memory).slice(0, 6);
  st.cast = [
    ...names.map((_, i) => makeActor(nameActor(names[i].name), COUNT_SEATS[i], { facing: COUNT_SEATS[i].facing, seated: true })),
    makeActor('voss', ENDING_SPOTS.voss, { facing: Math.PI, seated: true }),
    ...readers.map((id, i) => makeActor(id, { x: 470 + (i % 2) * 54, y: 560 + i * 34 }, { facing: 0 })),
  ];
  st.mem.names = names.length;
  st.mem.missingOne = isSquadLost(memory, 'ilsa') ? 1 : 0;
  st.mem.missingTwo = isSquadLost(memory, 'teo') ? 1 : 0;
  st.mem.wait = 3.4;
  queueStoryLines(world, COUNT_ENDING.start);
}

const memories = new WeakMap<EndingState, readonly string[]>();
const nameActor = (name: string): 'lia' | 'name' => (name.startsWith('Lía') ? 'lia' : 'name');

const isYours = (i: number): boolean => i % COUNT_ENDING.yourTurnEvery === COUNT_ENDING.yourTurnEvery - 1;
export const isChairInReach = (world: World, st: EndingState): boolean => {
  const c = st.id === 'count' && st.step === COUNT_STEP.read ? st.cast[st.target] : undefined;
  return Boolean(c && world.playersInCircle(c.x, c.y, COUNT_REACH_PX).length > 0);
};

function fadeRead(st: EndingState, dt: number): void {
  const read = Math.min(Math.round(st.count), st.names.length);
  for (let i = 0; i < read; i++) if (st.cast[i].shown > 0) st.cast[i].shown = Math.max(0, st.cast[i].shown - dt / FADE_SEC);
}

function tickReading(world: World, st: EndingState, held: boolean, dt: number): void {
  const i = Math.round(st.count);
  fadeRead(st, dt);
  st.mem.wait -= dt;
  if (st.mem.wait > 0) return;
  if (i >= st.names.length) {
    if (st.mem.wait > -1.2) return;
    st.word = '';
    nextStep(st);
    queueStoryLines(world, COUNT_ENDING.vossAsks);
    return;
  }
  if (!isYours(i)) {
    st.target = -1;
    st.word = st.names[i];
    st.count = i + 1;
    st.mem.wait = COUNT_ENDING.nameSec;
    return;
  }
  st.target = i;
  st.hold = held && isChairInReach(world, st) ? st.hold + dt / READ_SEC : 0;
  if (st.hold < 1) return;
  st.hold = 0;
  st.word = st.names[i];
  st.count = i + 1;
  st.target = -1;
  st.mem.wait = 2;
  const told = memories.get(st)?.[i];
  if (told) queueStoryLines(world, [{ speaker: 'narrator', text: told, pauseAfterSec: 2.4 }]);
}

/** The section comes in and sits where the others were. */
function seatSection(st: EndingState): void {
  const voss = st.cast.find((a) => a.id === 'voss')!;
  const living = st.cast.filter((a) => a.id !== 'voss' && !['name', 'lia'].includes(a.id));
  const section = VOSS_SECTION.map((name, i) => (name === 'Marga Soler'
    ? makeActor('marga', { x: ENDING_SPOTS.door.x + 60, y: ENDING_SPOTS.door.y }, { facing: 0 })
    : makeActor('name', COUNT_SEATS[i], { facing: COUNT_SEATS[i].facing, seated: true, shown: 0 })));
  st.cast = [...section, voss, ...living];
  st.names = VOSS_SECTION;
  st.count = 0;
  st.word = '';
  st.mem.wait = 2.2;
}

function tickSection(world: World, st: EndingState, dt: number): void {
  const i = Math.round(st.count);
  const last = VOSS_SECTION.length - 1;
  if (st.clock < 2) for (let k = 0; k < last; k++) st.cast[k].shown = Math.min(1, st.clock / 1.4);
  else fadeRead(st, dt);
  st.mem.wait -= dt;
  if (st.mem.wait > 0) return;
  if (i > last) {
    if (isStoryTalking(world) || st.cast[last].shown > 0) return;
    st.word = '';
    nextStep(st);
    st.mem.wait = 1;
    st.mem.next = 0;
    st.mem.knocked = 0;
    return;
  }
  if (i === last) {
    // She walks in at last, to be read.
    const marga = st.cast[last];
    if (!st.mem.margaSaid) {
      st.mem.margaSaid = 1;
      queueStoryLines(world, [COUNT_ENDING.marga]);
    }
    if (!walkActor(marga, { x: 1204, y: 770 }, 200, dt)) return;
  }
  st.word = st.names[i];
  st.count = i + 1;
  st.mem.wait = i === last ? 2.6 : 0.95;
}

function tickRoll(world: World, st: EndingState, dt: number): void {
  st.mem.wait -= dt;
  const n = Math.round(st.mem.next);
  st.target = n === 3 && st.mem.wait <= 0 ? 0 : -1;
  if (n === 3 && st.mem.wait <= 0) {
    if (!st.mem.knocked && st.mem.wait > -9) return;
    st.mem.wait = 2.2;
    st.mem.next = 4;
    return;
  }
  if (st.mem.wait > 0) return;
  const beats = [
    [COUNT_ENDING.number, 3.2], [COUNT_ENDING.oneLine(st.mem.missingOne ? 'mara' : 'ilsa'), 2.8], [COUNT_ENDING.twoLine(st.mem.missingTwo ? 'mara' : 'teo'), 2.8], null,
    // After the four, as much silence as the first time.
    [COUNT_ENDING.four, 3 + COUNT_ENDING.silenceSec], [COUNT_ENDING.fourPresent, 3.2], [COUNT_ENDING.present, 4],
  ] as const;
  const beat = beats[n];
  if (!beat) {
    nextStep(st);
    queueStoryLines(world, [COUNT_ENDING.alone]);
    return;
  }
  queueStoryLines(world, [beat[0]]);
  st.mem.wait = beat[1];
  st.mem.next = n + 1;
}

export function tickCount(world: World, st: EndingState, held: boolean, dt: number): boolean {
  switch (st.step) {
    case COUNT_STEP.read:
      tickReading(world, st, held, dt);
      return false;
    case COUNT_STEP.ask:
      fadeRead(st, dt);
      if (st.clock < 2 || isStoryTalking(world)) return false;
      nextStep(st);
      seatSection(st);
      return false;
    case COUNT_STEP.section:
      tickSection(world, st, dt);
      return false;
    case COUNT_STEP.roll:
      tickRoll(world, st, dt);
      return false;
    default: {
      // Everybody leaves. He stays, with the table cleared.
      let i = 0;
      for (const a of st.cast) {
        if (a.id === 'voss' || a.shown <= 0) continue;
        if (walkActor(a, { x: ENDING_SPOTS.door.x + 20, y: ENDING_SPOTS.door.y + ((i++ % 3) - 1) * 20 }, 150, dt)) a.shown = Math.max(0, a.shown - dt * 2);
      }
      st.dark = Math.max(0, Math.min(1, (st.clock - 5) / 2.5));
      return st.clock > 8.5;
    }
  }
}
