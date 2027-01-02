/**
 * Runs whatever ending was chosen in La Mesa: what is on offer once Voss has fallen, the scene, its plates and the way
 * back to Amarra. Host and solo; guests only read the state that arrives.
 */
import { cleanSoldierName, type NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { recordStoryFact } from '../../core/narrative/storyFacts';
import { getNarrativeMemory, updateNarrativeMemory } from '../../core/save/worldSaveStore';
import type { PlayerEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { addRegionMark, hasRegionMark } from '../../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import {
  COUNT_ENDING, ENDING_CELL_PX, ENDING_FACTS, ENDING_MARKS, ENDING_OPENING, ENDING_ROOM_ID, ENDING_SPOTS, ENDING_TABLE, ENDING_VOSS_ZONE, LAST_WATCH, RELIEF_ENDING,
  SILENCE_ENDING, TABLE_ENDING, type EndingFactId, type EndingId,
} from '../../data/endings';
import { requestStoryHubReturn } from '../story/storyHubReturn';
import { clearStoryLines, queueStoryLines } from '../story/storyLinePlayer';
import { COUNT_STEP, isChairInReach, startCount, tickCount } from './countEnding';
import { listOpenEndings } from './endingRules';
import { createEnding, type EndingState } from './endingState';
import { askNextPlate, beginEpilogue, sayWallName, tickEpilogue } from './epilogue';
import { fallenInReach, isAtWheel, listDoorDead, startLastWatch, tickLastWatch, WATCH_STEP } from './lastWatchEnding';
import { isPlayerListening, lampSide, nearestLampToDim, RELIEF_REACH_PX, RELIEF_STEP, RELIEF_WAKES, startRelief, tickRelief } from './reliefEnding';
import { isBesidePendulum, silencePace, SILENCE_STEP, startSilence, tickSilence } from './silenceEnding';
import { isSeatedAt, SEAT, startTable, TABLE_STEP, tickTable } from './tableEnding';

/** The name of the locker, the one of the lobby, or the number. */
export function getSoldierName(world: World, memory: Pick<NarrativeMemory, 'soldierName'> = getNarrativeMemory()): string {
  const given = cleanSoldierName(memory.soldierName);
  if (given) return given;
  const lobby = world.netRole === 'solo' ? '' : cleanSoldierName(world.player.name);
  return /^J\d$/.test(lobby) || !lobby ? 'Tres' : lobby;
}

// ---------------------------------------------------------------- what is on offer

const isTimeToChoose = (sector: WorldSectorIR, state: WorldRegionRuntimeState): boolean =>
  sector.id === ENDING_ROOM_ID && state.clearedZoneIds.includes(ENDING_VOSS_ZONE) && state.activeEncounterZoneId === null;

/** The dinner is laid again: the fight broke the table and nobody mentions it. */
function layTable(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  delete state.brokenCoverBySector[sector.id];
  const { col, row, cols, rows } = ENDING_TABLE;
  const c = ENDING_CELL_PX;
  for (const p of world.players) {
    if (p.x < col * c - p.radius || p.x > (col + cols) * c + p.radius || p.y < row * c - p.radius || p.y > (row + rows) * c + p.radius) continue;
    p.y = p.prevY = (row + rows) * c + p.radius + 12;
  }
}

function tickOffers(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  if (!isTimeToChoose(sector, state)) return;
  const open = listOpenEndings(getNarrativeMemory());
  const first = !hasRegionMark(state, ENDING_MARKS.open);
  if (first) {
    addRegionMark(state, ENDING_MARKS.open);
    layTable(world, sector, state);
    queueStoryLines(world, [ENDING_OPENING.room]);
  }
  for (const [id, line] of [['relief', null], ['lastwatch', ENDING_OPENING.squad], ['count', ENDING_OPENING.list]] as const) {
    if (!open.includes(id) || hasRegionMark(state, ENDING_MARKS[id])) continue;
    addRegionMark(state, ENDING_MARKS[id]);
    if (line) queueStoryLines(world, [line]);
  }
}

/** Is this one waiting in the room? Reads the marks, so a guest answers the same. */
export function isEndingOffered(world: World, id: EndingId): boolean {
  const state = world.runtime.worldRegion;
  if (!state || state.activeSectorId !== ENDING_ROOM_ID || world.runtime.ending || !hasRegionMark(state, ENDING_MARKS.open)) return false;
  return id === 'table' || id === 'silence' || hasRegionMark(state, ENDING_MARKS[id]);
}

/** Everybody can be seen around the table: no shadow of the cloth, and the lamps reach further. */
export function isDinnerLaid(world: World): boolean {
  const state = world.runtime.worldRegion;
  return state?.activeSectorId === ENDING_ROOM_ID && hasRegionMark(state, ENDING_MARKS.open);
}

// ---------------------------------------------------------------- the scene

export function startEnding(world: World, id: EndingId, variant = 0): void {
  if (world.netRole === 'client' || !isEndingOffered(world, id)) return;
  const memory = getNarrativeMemory();
  clearStoryLines(world);
  world.enemies.length = 0;
  world.projectiles.clear();
  const st = createEnding(id, variant);
  world.runtime.ending = st;
  world.runtime.follower = null;
  for (const p of world.players) if (p.hp <= 0) p.hp = Math.ceil(p.maxHp / 2);
  if (id === 'table') startTable(world, st, memory);
  else if (id === 'silence') startSilence(world, st);
  else if (id === 'relief') startRelief(world, st, memory, getSoldierName(world, memory));
  else if (id === 'lastwatch') startLastWatch(world, st, memory);
  else startCount(world, st, memory);
}

export function endingFactOf(st: Pick<EndingState, 'id' | 'variant'>): EndingFactId {
  if (st.id === 'relief') return st.variant === RELIEF_WAKES ? 'end.relief.echo_wakes' : 'end.relief.echo_stays';
  return ({ table: 'end.table.taken', silence: 'end.silence.chosen', lastwatch: 'end.lastwatch.held', count: 'end.count.finished' } as const)[st.id];
}

function finish(world: World, st: EndingState): void {
  const fact = endingFactOf(st);
  const memory = getNarrativeMemory();
  // The last one lived is the one that counts. The rest stay on Mara's table.
  updateNarrativeMemory({
    facts: memory.facts.filter((f) => !(ENDING_FACTS as readonly string[]).includes(f)),
    endingsSeen: [...new Set([...(memory.endingsSeen ?? []), fact])],
  });
  recordStoryFact(world, fact);
  world.runtime.ending = null;
  clearStoryLines(world);
  requestStoryHubReturn(world);
}

const heldBy = new WeakMap<World, boolean>();

export function tickEnding(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client') return;
  const st = world.runtime.ending;
  const held = heldBy.get(world) ?? false;
  heldBy.delete(world);
  if (!st) {
    tickOffers(world, sector, state);
    return;
  }
  if (dt <= 0) return;
  st.clock += dt;
  if (st.plate >= 0) {
    if (tickEpilogue(world, st, held, dt)) finish(world, st);
    return;
  }
  const memory = getNarrativeMemory();
  let over: boolean;
  if (st.id === 'table') over = tickTable(world, st, held, dt);
  else if (st.id === 'silence') over = tickSilence(world, st, memory, held, dt);
  else if (st.id === 'relief') over = tickRelief(world, st, held, dt);
  else if (st.id === 'lastwatch') over = tickLastWatch(world, st, held, dt);
  else over = tickCount(world, st, held, dt);
  if (st.id === 'table' && st.step === TABLE_STEP.last) st.word = getSoldierName(world, memory);
  if (!over) return;
  const dead = st.id === 'lastwatch' ? listDoorDead(st) : [];
  if (st.id === 'lastwatch') updateNarrativeMemory({ lastWatchFallen: dead });
  beginEpilogue(world, st, memory, dead);
}

// ---------------------------------------------------------------- hands

/** Somebody has [E] down during an ending. True while the ending owns the key. */
export function trackEndingInput(world: World, _player: PlayerEntity, held: boolean): boolean {
  const st = world.runtime.ending;
  if (!st) return false;
  if (held) heldBy.set(world, true);
  return st.id !== 'lastwatch' || getEndingPrompt(world)?.near === true;
}

/** Two knocks on the radio. In El Silencio nobody hears them. */
export function onEndingKnock(world: World): 'none' | 'heard' | 'dead' {
  const st = world.runtime.ending;
  if (!st) return 'none';
  if (st.id === 'silence' && st.step >= SILENCE_STEP.walk) return 'dead';
  if (st.plate >= 0) return 'dead';
  if (world.netRole !== 'client' && isKnockAwaited(st)) st.mem.knocked = 1;
  return 'heard';
}

const isKnockAwaited = (st: EndingState): boolean =>
  st.target === 0 && ((st.id === 'lastwatch' && st.step === WATCH_STEP.call) || (st.id === 'count' && st.step === COUNT_STEP.roll));

/** Turns the plate. Host and solo. */
export function skipPlate(world: World): boolean {
  const st = world.runtime.ending;
  if (!st || st.plate < 0 || world.netRole === 'client') return false;
  askNextPlate(st);
  return true;
}

export function chooseWallName(world: World, name: string): boolean {
  const st = world.runtime.ending;
  if (!st || world.netRole === 'client') return false;
  const memory = getNarrativeMemory();
  if (!sayWallName(st, name, memory)) return false;
  updateNarrativeMemory({ rememberedName: name });
  return true;
}

export interface EndingPrompt extends Vec2 {
  readonly label: string;
  readonly near: boolean;
  readonly progress: number;
  /** The radio key instead of [E]. */
  readonly knock?: boolean;
}

const REACH_PX = 96;

/** The one thing that asks for a hand right now. From the replicated state only: guests see it too. */
export function getEndingPrompt(world: World, me: Vec2 = world.getLocalPlayer()): EndingPrompt | null {
  const st = world.runtime.ending;
  if (!st || st.plate >= 0) return null;
  const at = (p: Vec2, label: string, reach = REACH_PX): EndingPrompt => ({ x: p.x, y: p.y, label, near: Math.hypot(me.x - p.x, me.y - p.y) <= reach, progress: st.hold });
  switch (st.id) {
    case 'table':
      return st.step === TABLE_STEP.dinner && st.target === 0 && st.count < 2 ? { ...SEAT, label: TABLE_ENDING.prompt, near: true, progress: st.hold } : null;
    case 'silence':
      return st.step === SILENCE_STEP.swing && st.target === 0 ? at(ENDING_SPOTS.pendulum, SILENCE_ENDING.prompts[Math.min(2, Math.round(st.count))]) : null;
    case 'relief': {
      if (st.step === RELIEF_STEP.seat) return st.variant === RELIEF_WAKES ? at(ENDING_SPOTS.echo, RELIEF_ENDING.wakes.sit, RELIEF_REACH_PX) : at(ENDING_SPOTS.door, RELIEF_ENDING.stays.door, RELIEF_REACH_PX);
      if (st.step !== RELIEF_STEP.calls) return null;
      if (st.variant === RELIEF_WAKES) return st.target >= 0 ? at(lampSide(st.target), RELIEF_ENDING.answer, RELIEF_REACH_PX) : null;
      const lamp = nearestLampToDim(st, me);
      return lamp ? at(lamp, RELIEF_ENDING.dim, RELIEF_REACH_PX) : null;
    }
    case 'lastwatch': {
      if (st.step === WATCH_STEP.call) return st.target === 0 ? { x: me.x, y: me.y, label: LAST_WATCH.knock, near: true, progress: 0, knock: true } : null;
      if (st.step !== WATCH_STEP.hold) return null;
      const down = st.cast.find((g) => g.down && !g.dead);
      const near = fallenInReach(world, st);
      if (near) return at(near, LAST_WATCH.lift);
      if (isAtWheel(world)) return { ...at(ENDING_SPOTS.wheel, LAST_WATCH.wheel, 130), progress: st.count / 11 };
      return down ? at(down, LAST_WATCH.lift) : at(ENDING_SPOTS.wheel, LAST_WATCH.wheel);
    }
    default: {
      if (st.step === COUNT_STEP.roll) return st.target === 0 ? { x: me.x, y: me.y, label: COUNT_ENDING.knock, near: true, progress: 0, knock: true } : null;
      const seat = st.step === COUNT_STEP.read ? st.cast[st.target] : undefined;
      return seat ? { ...at(seat, COUNT_ENDING.read), near: isChairInReach(world, st) } : null;
    }
  }
}

/** [E] belongs to the ending. In the plates too: nobody opens a chest behind them. */
export function isEndingHandNeeded(world: World, me: Vec2): boolean {
  const st = world.runtime.ending;
  if (!st) return false;
  if (st.plate >= 0 || st.id !== 'lastwatch') return true;
  const prompt = getEndingPrompt(world, me);
  return Boolean(prompt?.near && !prompt.knock);
}

// ---------------------------------------------------------------- feet

const lastSpot = new WeakMap<PlayerEntity, { x: number; y: number }>();

/** Last word on where a player is: seated, listening, or with the legs failing. Runs on guests too. */
export function holdAtEnding(world: World, p: PlayerEntity): void {
  const st = world.runtime.ending;
  if (!st) return;
  const before = lastSpot.get(p) ?? { x: p.x, y: p.y };
  const stay = (at: Vec2): void => {
    p.x = at.x;
    p.y = at.y;
    p.dashTimer = 0;
  };
  if (st.plate >= 0) stay(before);
  else if (isSeatedAt(st, p.slot)) stay({ x: SEAT.x + (p.slot === world.localSlot || world.players.length < 2 ? 0 : p.slot + 1) * 62, y: SEAT.y });
  else if (isPlayerListening(st)) {
    if (p.slot === world.localSlot) stay(ENDING_SPOTS.echo);
  } else if (st.id === 'silence') {
    const pace = silencePace(st);
    if (pace < 1) stay({ x: before.x + (p.x - before.x) * pace, y: before.y + (p.y - before.y) * pace });
  }
  lastSpot.set(p, { x: p.x, y: p.y });
}

// ---------------------------------------------------------------- eyes

export interface EndingCamera {
  readonly targetX: number;
  readonly targetY: number;
  readonly zoom: number;
  readonly weight: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

export function getEndingCamera(world: World, zoom: number): EndingCamera | null {
  const st = world.runtime.ending;
  if (!st || st.plate >= 0) return null;
  if (st.id === 'table') {
    if (st.step === TABLE_STEP.last) {
      const k = smooth(Math.min(1, st.clock / 7));
      return { targetX: 960, targetY: 640, zoom: zoom * (1.12 - 0.5 * k), weight: 0.35 + 0.65 * k };
    }
    return isSeatedAt(st, world.localSlot) ? { targetX: 940, targetY: 640, zoom: zoom * 1.12, weight: 0.75 } : null;
  }
  if (st.id === 'count') return { targetX: 960, targetY: 660, zoom: zoom * (st.step >= COUNT_STEP.alone ? 1.1 : 0.94), weight: st.step >= COUNT_STEP.alone ? 0.9 : 0.55 };
  if (st.id === 'silence' && st.step === SILENCE_STEP.walk) return { targetX: world.getLocalPlayer().x, targetY: world.getLocalPlayer().y, zoom: zoom * (1 + Math.min(0.25, st.clock * 0.015)), weight: 1 };
  if (isPlayerListening(st)) return { targetX: 760, targetY: 760, zoom: zoom * 0.92, weight: 0.7 };
  return null;
}
