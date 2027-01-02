/**
 * The queue of the furnace at the entrance of Act 2 (`data/allianceScenes.ts`): soldiers of both armies wait their turn
 * to burn their own. You can stand in it, walk past it or break it. Host/solo decides and a guest sees it; rounds of
 * either count. Nothing here is saved but its facts: a loaded run finds the queue again. Pure headless TypeScript.
 */
import { crowdFor } from '../core/config';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT2_CRUCIBLE_ACT_ID } from '../core/worldRegion/act2CrucibleLoader';
import type { WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { QUEUE_FACTS, QUEUE_LAST, QUEUE_LATE, QUEUE_LINES as LINES, QUEUE_ORDER, QUEUE_ROOM, QUEUE_RULES as RULES, type QueueVariant } from '../data/allianceScenes';
import { LINE_KIND_MAP, type LineKind } from '../data/lineSoldiers';
import { createEnemy } from '../entities/Enemy';
import type { Floor } from './allyWalk';
import { isFairTarget } from './companions';
import { layBodyOnTheFloor } from './corpseRising';
import { addToLine, dropLineProp, farthestDoor, findStruck, lineSideOf, openLine, sendAway, setLineProp } from './lineSoldiers';
import { getLine, type LineRunState, type LineSoldier } from './lineSoldierTypes';
import { assignRoomMareaRanks } from './mareaMorale';
import { getPlayerMedkitState } from './medkitSystem';
import { queueStoryLines } from './story/storyLinePlayer';

const FIRE_FACTS: readonly StoryFactId[] = ['act2.forge.burning', 'act2.forge.doused', 'act2.forge.rekindled'];
const SOLDIERS: readonly EnemyArchetype[] = ['feinter', 'lancer', 'sniper', 'zigzag'];

type QueuePhase = 'idle' | 'waiting' | 'beat' | 'risen' | 'push' | 'after' | 'broken';

interface QueueState {
  readonly variant: QueueVariant;
  phase: QueuePhase;
  /** Ids from the mouth backwards. Your place is right after them while you wait. */
  order: string[];
  turn: number;
  clock: number;
  awaySec: number;
  saidWater: boolean;
  keptPlace: boolean;
  warnedSec: number;
  isWarned: boolean;
  seenShots: number;
  /** Rounds still in the air when the last one fell are nobody's insult. */
  graceSec: number;
  /** The body that beats in front of you. */
  beatingId: number;
}

/** Of the line it belongs to: another visit to the room is another queue. */
const queues = new WeakMap<LineRunState, QueueState>();

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);

export function readQueueVariant(has: (fact: StoryFactId) => boolean): QueueVariant {
  if (has('act1.truce.teru_shot')) return 'teru';
  if (has('act1.truce.watched')) return 'watched';
  return has('act1.truce.broken') ? 'broken' : 'nobody';
}

/** Place `i` of the queue, from the mouth of the furnace down. */
export const queuePlace = (sector: Pick<WorldSectorIR, 'tileSize'>, i: number): Vec2 =>
  ({ x: RULES.mouthCol * sector.tileSize, y: RULES.firstRow * sector.tileSize + i * RULES.gapPx });

const mouthOf = (sector: Pick<WorldSectorIR, 'tileSize'>): Vec2 => ({ x: RULES.mouthCol * sector.tileSize, y: sector.tileSize + 6 });
const stateOf = (world: World): QueueState | null => {
  const line = getLine(world);
  return (line && queues.get(line)) ?? null;
};

/** The queue moves only for whoever stands in it. */
export const canJoinQueue = (world: World): boolean => stateOf(world)?.phase === 'idle';
export const doesQueueAskMedkit = (world: World): boolean => stateOf(world)?.variant === 'broken';
/** Whoever kneels leaves their own, and if they have none, whoever of the squad still has one. */
const medkitToLeave = (world: World) => [world.player, ...world.livingPlayers()].map((p) => getPlayerMedkitState(world, p)).find((m) => m.charges > 0);
export const canPayQueue = (world: World): boolean => !doesQueueAskMedkit(world) || medkitToLeave(world) !== undefined;

export function joinQueue(world: World): void {
  const q = stateOf(world);
  if (world.netRole === 'client' || q?.phase !== 'idle' || !canPayQueue(world)) return;
  const medkit = q.variant === 'broken' ? medkitToLeave(world) : undefined;
  if (medkit) medkit.charges -= 1;
  Object.assign(q, { phase: 'waiting', clock: 0, awaySec: 0 });
  say(world, LINES.joined);
}

// ---------------------------------------------------------------- setting it up

const clothOf = (kind: LineKind): 'sahri' | 'pact' => (LINE_KIND_MAP[kind].side === 'pacto' ? 'pact' : 'sahri');

function bringBody(line: LineRunState, s: LineSoldier, id: string, side: number, cloth = clothOf(s.kind)): void {
  setLineProp(line, { id, kind: 'body', cloth, x: s.x + side * 34, y: s.y + 12, amount: 0 });
}

function setUp(world: World, floor: Floor, kept: boolean): void {
  const { sector } = floor;
  const line = openLine(world, sector.id);
  const variant = readQueueVariant((fact) => hasStoryFact(getNarrativeMemory(), fact));
  const mouth = mouthOf(sector);
  setLineProp(line, { id: 'mouth', kind: 'fire_mouth', x: mouth.x, y: mouth.y, amount: 0 });
  // Once you have stood in it the others go on as they were, a few less.
  const kinds = kept ? QUEUE_ORDER.slice(0, 5) : [...QUEUE_ORDER.slice(0, RULES.ahead - 1), QUEUE_LAST[variant]];
  const order = kinds.map((kind, i) => {
    const id = `cola_${i}`;
    const s = addToLine(world, floor, line, id, kind, queuePlace(sector, i), { look: mouth, armed: variant === 'broken' && LINE_KIND_MAP[kind].side === 'marea' });
    bringBody(line, s, `${id}:a`, i % 2 === 0 ? 1 : -1);
    if (kind === 'yhara') bringBody(line, s, `${id}:b`, i % 2 === 0 ? -1 : 1);
    return id;
  });
  queues.set(line, {
    variant, order, phase: kept ? 'after' : 'idle', turn: 0, clock: 0, awaySec: 0, saidWater: false, keptPlace: false,
    warnedSec: 0, isWarned: false, seenShots: world.shotsFired, graceSec: 0, beatingId: -1,
  });
  if (!kept) say(world, LINES.sight[variant]);
}

// ---------------------------------------------------------------- it moves

/** Those at the mouth push their dead in and go; the rest take their places, each with whoever they carry. */
function advance(world: World, floor: Floor, line: LineRunState, q: QueueState, count: number): void {
  const { sector } = floor;
  const gone = q.order.splice(0, count);
  const way = farthestDoor(sector, queuePlace(sector, 0));
  for (const id of gone) {
    const s = line.soldiers.find((o) => o.id === id);
    if (s) sendAway(s, way);
    for (const side of ['a', 'b']) dropLineProp(line, `${id}:${side}`);
  }
  // Past you there is room for whoever came later.
  q.order.forEach((id, i) => {
    const s = line.soldiers.find((o) => o.id === id);
    if (s) s.post = queuePlace(sector, i < aheadOf(q) ? i : i + 1);
  });
  world.bus.emit('wallKnock', { x: RULES.mouthCol * sector.tileSize });
}

const LATE = 'tarde_';
const aheadOf = (q: QueueState): number => q.order.filter((id) => !id.startsWith(LATE)).length;

function comeLate(world: World, floor: Floor, line: LineRunState, q: QueueState): void {
  const { sector } = floor;
  const from = sector.spawns.find((p) => p.spawnId === 'from_south') ?? sector.spawns[0];
  QUEUE_LATE.forEach((kind, i) => {
    const id = `${LATE}${i}`;
    addToLine(world, floor, line, id, kind, queuePlace(sector, q.order.length + 1), { from: { x: from.x + i * 30, y: from.y }, look: mouthOf(sector) });
    q.order.push(id);
  });
}

/** Whoever carries a body has it beside them, also while they walk. */
function carryBodies(line: LineRunState): void {
  for (const p of line.props) {
    if (p.kind !== 'body') continue;
    const s = line.soldiers.find((o) => o.id === p.id.slice(0, -2) && !o.leaves);
    if (!s) continue;
    const side = Math.sign(p.x - s.x) || 1;
    p.x += (s.x + side * 34 - p.x) * 0.12;
    p.y += (s.y + 12 - p.y) * 0.12;
  }
}

const isInPlace = (world: World, at: Vec2): boolean => world.livingPlayers().some((p) => Math.hypot(p.x - at.x, p.y - at.y) <= RULES.placePx);

/** The body of whoever goes before you starts to beat. It is the real thing: it gets up like any other. */
function startBeating(world: World, line: LineRunState, q: QueueState): boolean {
  // What Ithe carries will not get up again: you saw to that. It is the one before, and wears your cloth.
  const carrier = line.soldiers.find((s) => s.id === q.order[aheadOf(q) - (q.variant === 'teru' ? 2 : 1)]);
  const body = carrier && line.props.find((p) => p.id === `${carrier.id}:a`);
  if (!carrier || !body || !layBodyOnTheFloor(world, 'feinter', body, RULES.beatFromSec)) return false;
  q.beatingId = world.runtime.risingCorpses[world.runtime.risingCorpses.length - 1].id;
  dropLineProp(line, body.id);
  carrier.post = { x: carrier.x + (carrier.x >= body.x ? 46 : -46), y: carrier.y };
  for (const s of line.soldiers) if (!s.leaves) s.look = { x: body.x, y: body.y };
  say(world, LINES.beats[q.variant]);
  return true;
}

function calmDown(world: World, floor: Floor, line: LineRunState, q: QueueState): void {
  const mouth = mouthOf(floor.sector);
  for (const s of line.soldiers) if (!s.leaves) s.look = mouth;
  advance(world, floor, line, q, 0);
  Object.assign(q, { phase: 'waiting', clock: RULES.turnSec * 0.4, beatingId: -1 });
}

function tickWaiting(world: World, floor: Floor, line: LineRunState, q: QueueState, dt: number): void {
  const place = queuePlace(floor.sector, aheadOf(q));
  setLineProp(line, { id: 'place', kind: 'place', x: place.x, y: place.y, amount: Math.min(1, q.clock / RULES.turnSec) });
  if (!isInPlace(world, place)) {
    q.awaySec += dt;
    if (q.awaySec >= RULES.awaySec && !q.keptPlace) {
      q.keptPlace = true;
      say(world, LINES.keptPlace);
    }
    return;
  }
  q.awaySec = 0;
  q.clock += dt;
  if (q.turn === 0 && !q.saidWater && q.clock >= RULES.waterAtSec) {
    q.saidWater = true;
    say(world, LINES.water[q.variant]);
  }
  if (q.turn === 1 && q.beatingId < 0 && q.clock >= RULES.beatAtSec && q.clock < RULES.turnSec * 0.4) {
    if (startBeating(world, line, q)) q.phase = 'beat';
    return;
  }
  if (q.clock < RULES.turnSec) return;
  q.clock = 0;
  q.turn += 1;
  if (aheadOf(q) > 0) advance(world, floor, line, q, Math.min(RULES.atOnce, aheadOf(q)));
  if (q.turn === 1) comeLate(world, floor, line, q);
  if (aheadOf(q) > 0) return;
  q.phase = 'push';
}

function tickBeat(world: World, floor: Floor, line: LineRunState, q: QueueState): void {
  if (world.runtime.risingCorpses.some((c) => c.id === q.beatingId)) return;
  const risen = world.enemies.find((e) => e.risenFromCorpseId === q.beatingId);
  if (risen) {
    if (risen.levantadoLoop) risen.levantadoLoop.interrupted = true;
    q.phase = 'risen';
    say(world, LINES.rose);
    return;
  }
  for (const s of line.soldiers) s.armed = false;
  say(world, LINES.cut[q.variant], q.variant === 'watched' ? 'yhara' : 'narrator');
  calmDown(world, floor, line, q);
}

function tickPush(world: World, floor: Floor, line: LineRunState, q: QueueState, dt: number): void {
  const place = queuePlace(floor.sector, 0);
  setLineProp(line, { id: 'place', kind: 'place', x: place.x, y: place.y, amount: Math.min(1, q.clock / RULES.pushSec) });
  if (!isInPlace(world, place)) return;
  if (q.clock === 0) say(world, LINES.mouth);
  q.clock += dt;
  if (q.clock < RULES.pushSec) return;
  dropLineProp(line, 'place');
  q.phase = 'after';
  recordStoryFact(world, QUEUE_FACTS.kept);
  say(world, LINES.farewell[q.variant], q.variant === 'watched' ? 'yhara' : 'narrator');
}

// ---------------------------------------------------------------- it breaks

/** Somebody fired in here, and there was nobody standing who had to be fired at. */
function isOffended(world: World, line: LineRunState, q: QueueState, dt: number): 'no' | 'shot' | 'struck' {
  const fired = world.shotsFired > q.seenShots;
  q.seenShots = world.shotsFired;
  q.graceSec = world.enemies.some(isFairTarget) ? RULES.graceSec : q.graceSec - dt;
  if (q.graceSec > 0) return 'no';
  if (findStruck(world, line, dt)) return 'struck';
  return fired ? 'shot' : 'no';
}

function breakQueue(world: World, floor: Floor, line: LineRunState, q: QueueState): void {
  const { sector } = floor;
  q.phase = 'broken';
  recordStoryFact(world, QUEUE_FACTS.broken);
  say(world, LINES.broke);
  dropLineProp(line, 'place');
  const at = world.livingPlayers()[0] ?? world.player;
  const near = (s: LineSoldier): number => Math.hypot(s.x - at.x, s.y - at.y);
  // Nobody with a name dies in a corridor: they go, and they remember.
  const turn = line.soldiers.filter((s) => !s.leaves && lineSideOf(s) === 'marea' && !LINE_KIND_MAP[s.kind].callsign).sort((a, b) => near(a) - near(b));
  const wanted = crowdFor(RULES.turnOnYou, world.playerCount);
  for (let i = 0; i < wanted; i++) {
    const from = turn[i] ?? queuePlace(sector, i);
    world.enemies.push(createEnemy(world.allocId(), SOLDIERS[i % SOLDIERS.length], { x: from.x, y: from.y }, Math.max(2, sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  }
  assignRoomMareaRanks(world, { isEliteEncounter: false });
  const gone = new Set(turn.slice(0, wanted));
  line.soldiers = line.soldiers.filter((s) => !gone.has(s));
  for (const s of line.soldiers) sendAway(s, farthestDoor(sector, at), true);
  line.props.filter((p) => p.kind === 'body').slice(-RULES.leftBeating).forEach((p, i) => {
    if (layBodyOnTheFloor(world, 'feinter', p, i * 0.7)) dropLineProp(line, p.id);
  });
}

// ---------------------------------------------------------------- each step

function isQueueTime(world: World, sector: WorldSectorIR): boolean {
  if (sector.id !== QUEUE_ROOM) return false;
  const ctx = getWorldCampaignContext(world);
  if (!ctx.inCampaignExpedition || ctx.actId !== ACT2_CRUCIBLE_ACT_ID) return false;
  const memory = getNarrativeMemory();
  return !hasStoryFact(memory, QUEUE_FACTS.broken) && !FIRE_FACTS.some((f) => hasStoryFact(memory, f));
}

export function tickFurnaceQueue(world: World, sector: WorldSectorIR, state: Floor['state'], dt: number): void {
  if (world.netRole === 'client' || dt <= 0 || sector.id !== QUEUE_ROOM) return;
  const floor: Floor = { sector, state };
  const line = getLine(world);
  const q = line && queues.get(line);
  if (!line || !q) {
    if (isQueueTime(world, sector)) setUp(world, floor, hasStoryFact(getNarrativeMemory(), QUEUE_FACTS.kept));
    return;
  }
  carryBodies(line);
  if (q.phase === 'broken') return;
  q.warnedSec = Math.max(0, q.warnedSec - dt);
  const offence = isOffended(world, line, q, dt);
  if (offence === 'struck' || (offence === 'shot' && q.warnedSec <= 0)) {
    if (offence === 'struck' || q.isWarned) {
      breakQueue(world, floor, line, q);
      return;
    }
    q.isWarned = true;
    q.warnedSec = RULES.warnSec;
    const at = world.livingPlayers()[0] ?? world.player;
    for (const s of line.soldiers) if (!s.leaves) s.look = { x: at.x, y: at.y };
    say(world, LINES.warned);
  }
  if (q.phase === 'waiting') tickWaiting(world, floor, line, q, dt);
  else if (q.phase === 'beat') tickBeat(world, floor, line, q);
  else if (q.phase === 'push') tickPush(world, floor, line, q, dt);
  else if (q.phase === 'risen' && !world.enemies.some((e) => !e.dying && e.hp > 0)) {
    say(world, LINES.fell);
    calmDown(world, floor, line, q);
  }
}
