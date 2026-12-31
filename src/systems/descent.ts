/**
 * El Descenso (`docs/design/ENTREGA_DESCENSO.md`): four floors and a room at the bottom, with one rule in all of them.
 * The door down does not open with one of theirs on their feet beside it. Host and solo decide; guests read
 * `world.runtime.descent`. Pure headless TypeScript.
 */
import { recordStoryFact, hasStoryFact } from '../core/narrative/storyFacts';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { ACT2_CRUCIBLE_ACT_ID } from '../core/worldRegion/act2CrucibleLoader';
import { addRegionMark, hasRegionMark, openDoorMark } from '../core/worldRegion/regionMarks';
import { pickDescentPlan } from '../core/worldRegion/descentRegion';
import { routeOfSeed } from '../core/worldRegion/routeSeed';
import type { WorldRegionIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import {
  DESCENT_CHUTES, DESCENT_HATCH_KEY, DESCENT_LINE_LENGTH, DESCENT_LINES, DESCENT_MARKS, DESCENT_QUEUES, DESCENT_ROOM_IDS, DESCENT_ROUTE_VOICES, DESCENT_RULES as RULES,
  FIRE_DOOR_KEY, getDescentFloor, type DescentCell, type DescentRoomId,
} from '../data/descent';
import { CORPSE_RULES } from '../data/levantados';
import { createEnemy } from '../entities/Enemy';
import { isSquadAllyLostInMemory } from './amarraLivingHub';
import { layBodyOnTheFloor, raiseFromTheFloor } from './corpseRising';
import { createDescentState, getDescentDoor, hearingPx, isDoorCrowded, seatOf, type DescentState } from './descentState';
import { ENCOUNTER_COMPOSITION_MAP } from './encounterDirector';
import { assignRoomMareaRanks } from './mareaMorale';
import { isShotNear } from './regionPaths';
import { collectRoomFightSpawns } from './regionRoomFight';
import { sustainSomaticExhaustion, tickSomaticFearSystem } from './somaticFearSystem';
import { queueStoryLines } from './story/storyLinePlayer';
import { findWalkableSectorPosition, getActiveSectorLookup } from './worldRegionCollision';

const say = (world: World, text: string, speaker = 'narrator'): void => queueStoryLines(world, [{ speaker, text }]);
const cellPx = (sector: WorldSectorIR, [col, row]: DescentCell): Vec2 => ({ x: (col + 0.5) * sector.tileSize, y: (row + 0.5) * sector.tileSize });
const isLost = (ally: 'ilsa' | 'teo'): boolean => isSquadAllyLostInMemory(getNarrativeMemory(), ally);
/** Who counts the floors at the other end. */
const guide = (): 'teo' | 'mara' => (isLost('teo') ? 'mara' : 'teo');

// ---------------------------------------------------------------- the doors of the act

/** The fire of this campaign was already decided, or there is nothing to decide here. */
function isFireSettled(world: World, state: WorldRegionRuntimeState, inAct2: boolean): boolean {
  const { facts } = getNarrativeMemory();
  return !inAct2 || world.runtime.act2Story?.fireDecision != null || facts.some((f) => f.startsWith('act2.forge.')) || state.unlockedShortcuts.includes('bastion_lift');
}

/** Marks, and not shortcuts: they last what the outing lasts, and guests already receive them. */
function openActDoors(world: World, state: WorldRegionRuntimeState): void {
  const ctx = getWorldCampaignContext(world);
  const inAct2 = ctx.inCampaignExpedition && ctx.actId === ACT2_CRUCIBLE_ACT_ID;
  if (inAct2) addRegionMark(state, openDoorMark(DESCENT_HATCH_KEY));
  if (isFireSettled(world, state, inAct2)) addRegionMark(state, openDoorMark(FIRE_DOOR_KEY));
}

/** The fire is decided coming out of the shaft. A run without it, or a campaign that already went down, decides as before. */
export function canDecideFire(world: World): boolean {
  const state = world.runtime.worldRegion;
  return !state?.layoutSeed || hasRegionMark(state, DESCENT_MARKS.bottom) || hasStoryFact(getNarrativeMemory(), 'act2.descent.done');
}

// ---------------------------------------------------------------- who is there

function sendCoalShift(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, count: number): void {
  const spots = collectRoomFightSpawns(world, sector, state);
  if (spots.length === 0) return;
  world.room.enemySpawns = spots;
  const comp = ENCOUNTER_COMPOSITION_MAP[world.rngs.ai.pick(RULES.coalSquads)];
  const pool = [...comp.coreArchetypes, ...comp.fillerArchetypes];
  for (let i = 0; i < count + world.playerCount - 1; i++) {
    world.enemies.push(createEnemy(world.allocId(), world.rngs.ai.pick(pool), spots[i % spots.length], Math.max(2, sector.biomeIndex + 2), world.rngs.ai, { noHpBloat: true, playerCount: world.playerCount }));
  }
  assignRoomMareaRanks(world, { isEliteEncounter: false });
}

export const getQueue = (sector: WorldSectorIR): readonly DescentCell[] => DESCENT_QUEUES[pickDescentPlan(sector.id, sector.layoutKey ?? '')];

function fillRoom(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: DescentState): void {
  if (st.floor === 2) sendCoalShift(world, sector, state, RULES.coalFirst);
  else if (st.floor === 3) {
    st.pool = RULES.scalePool + RULES.scalePoolPerPlayer * (world.playerCount - 1);
    st.chuteIn = RULES.scaleEverySec;
    const spots = collectRoomFightSpawns(world, sector, state);
    const pick = () => world.rngs.ai.pick(RULES.scaleCrowd);
    for (let i = 0; i < RULES.scaleStanding && i < spots.length; i++) raiseFromTheFloor(world, pick(), spots[i]);
    for (let i = 0; i < RULES.scaleBeating; i++) layBodyOnTheFloor(world, pick(), spots[RULES.scaleStanding + i] ?? cellPx(sector, DESCENT_CHUTES[i]), i * 0.8);
  } else if (st.floor === 4) {
    const line = getQueue(sector);
    st.pool = RULES.stairsPool + RULES.stairsPoolPerPlayer * (world.playerCount - 1);
    line.forEach((cell, i) => {
      const at = cellPx(sector, cell);
      const e = raiseFromTheFloor(world, RULES.queueCrowd[i % RULES.queueCrowd.length], findWalkableSectorPosition(sector, state, at.x, at.y));
      // The line looks at the back of the one in front. Those by the walls, at the fire.
      const next = i < DESCENT_LINE_LENGTH - 1 ? cellPx(sector, line[i + 1]) : getDescentDoor(sector);
      // Nobody has touched them: they have all the life they had.
      e.hp = e.maxHp = Math.round(e.maxHp / CORPSE_RULES.risenHpFraction);
      st.line.add(e.id);
      e.angle = Math.atan2(next.y - at.y, next.x - at.x);
    });
  } else if (st.floor === 5) {
    world.pickups = [];
    st.alone = isLost('ilsa');
    world.players.forEach((p, i) => {
      const seat = seatOf(sector, i);
      Object.assign(p, { x: seat.x, y: seat.y, prevX: seat.x, prevY: seat.y, vx: 0, vy: 0, dashTimer: 0, weaponCharging: false, aimAngle: 0 });
      st.seated.add(p.slot);
    });
    addRegionMark(state, DESCENT_MARKS.bottom);
    recordStoryFact(world, 'act2.descent.done');
    world.bus.emit('descentCue', { kind: 'door', x: 0 });
  }
}

// ---------------------------------------------------------------- what the player does

export function releaseBrake(world: World, index: number): void {
  const { worldRegion: state } = world.runtime;
  const mark = DESCENT_MARKS.brakes[index];
  if (!state || hasRegionMark(state, mark)) return;
  const first = !DESCENT_MARKS.brakes.some((m) => hasRegionMark(state, m));
  addRegionMark(state, mark);
  const active = getActiveSectorLookup(world);
  if (active) sendCoalShift(world, active.sector, state, RULES.coalPerBrake);
  say(world, DESCENT_LINES.brakes[first ? 0 : 1]);
  world.bus.emit('descentCue', { kind: 'brake', x: world.player.x });
}

export function callCage(world: World): void {
  const st = world.runtime.descent;
  if (!st || st.floor !== 3 || st.cageIn >= 0) return;
  st.cageIn = RULES.cageSec;
  say(world, DESCENT_LINES.cageCalled);
  world.bus.emit('descentCue', { kind: 'cage_called', x: world.player.x });
}

// ---------------------------------------------------------------- floors

function tickCoal(world: World, st: DescentState): void {
  if (st.said === 0 && st.clock > 0.6) {
    st.said = 1;
    say(world, DESCENT_LINES[guide()][1], guide());
  }
  if (st.said === 1 && st.clock > RULES.lineCutSec) {
    st.said = 2;
    world.bus.emit('descentCue', { kind: 'line_cut', x: world.getLocalPlayer().x });
    say(world, DESCENT_LINES.cut);
  }
}

function tickScale(world: World, sector: WorldSectorIR, st: DescentState, dt: number): void {
  if (st.said === 0) {
    st.said = 1;
    say(world, DESCENT_LINES.scale);
  }
  if (st.cageIn > 0) {
    st.cageIn = Math.max(0, st.cageIn - dt);
    if (st.cageIn === 0) {
      say(world, DESCENT_LINES.cageHere);
      world.bus.emit('descentCue', { kind: 'cage_here', x: getDescentDoor(sector).x });
    }
  }
  st.chuteIn -= dt;
  const here = world.livingEnemyCount() + world.runtime.risingCorpses.length;
  if (st.chuteIn > 0 || st.pool <= 0 || here >= RULES.scaleMaxHere + (world.playerCount - 1) * 2) return;
  st.chuteIn = RULES.scaleEverySec;
  // From the mouth furthest from everybody: a body never lands on top of you.
  const alone = (at: Vec2): number => world.livingPlayers().reduce((d, p) => Math.min(d, Math.hypot(p.x - at.x, p.y - at.y)), Infinity);
  const from = DESCENT_CHUTES.map((c) => cellPx(sector, c)).reduce((a, b) => (alone(b) > alone(a) ? b : a));
  const at = { x: from.x + world.rngs.ai.range(-26, 26), y: from.y + world.rngs.ai.range(-26, 26) };
  if (!layBodyOnTheFloor(world, world.rngs.ai.pick(RULES.scaleCrowd), at, 0)) return;
  st.pool -= 1;
  world.bus.emit('descentCue', { kind: 'body', x: at.x });
}

function tickBreath(world: World, st: DescentState, dt: number): void {
  const b = RULES.breath;
  for (const p of world.livingPlayers()) {
    const pace = Math.min(1, Math.hypot(p.vx, p.vy) / Math.max(1, p.stats.moveSpeed));
    let now = st.breath[p.slot] ?? 0;
    if (p.dashTimer > 0) now += (b.perDash * dt) / 0.14;
    now += pace > 0.12 ? pace * b.risePerSec * dt : -b.fallPerSec * dt;
    if (p.meleeCooldownTimer > 0) now += b.perSwing * dt;
    st.breath[p.slot] = Math.max(0, Math.min(1, now));
  }
}

const turnTo = (from: number, to: number, step: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-step, Math.min(step, d));
};

/** Behind the line there is more line. Once somebody has knocked, those who were still on the stairs come in. */
function sendFromTheStairs(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: DescentState, dt: number): void {
  if (st.knocks.length === 0 || st.pool <= 0) return;
  st.chuteIn -= dt;
  if (st.chuteIn > 0 || world.livingEnemyCount() >= RULES.stairsMaxHere) return;
  st.chuteIn = RULES.stairsEverySec;
  const spots = collectRoomFightSpawns(world, sector, state);
  const { x, y } = sector.spawns[0];
  const near = (p: Vec2): number => Math.hypot(p.x - x, p.y - y);
  if (spots.length === 0) return;
  raiseFromTheFloor(world, world.rngs.ai.pick(RULES.queueCrowd), spots.reduce((a, b) => (near(b) < near(a) ? b : a)));
  st.pool -= 1;
}

function tickQueue(world: World, st: DescentState, dt: number): void {
  tickBreath(world, st, dt);
  const b = RULES.breath;
  const alive = world.livingPlayers();
  for (const e of world.enemies) {
    const loop = e.levantadoLoop;
    if (e.dying || !loop) continue;
    if (!st.line.has(e.id)) loop.interrupted = true;
    if (loop.interrupted) {
      const up = st.up.get(e.id) ?? 0;
      // They have waited long enough: whoever wakes, runs.
      if (up === 0) e.speed = e.baseSpeed *= b.wokenSpeedMult;
      st.up.set(e.id, up + dt);
      // Two knocks on the chest, from where he stood. Cut down before that, he says nothing to the next one.
      if (up < b.knockSec && up + dt >= b.knockSec) {
        st.knocks.push({ x: loop.anchorX, y: loop.anchorY });
        world.bus.emit('descentCue', { kind: 'knock', x: e.x });
      }
      continue;
    }
    if (isShotNear(world, e, b.shotPx, dt)) {
      loop.interrupted = true;
      continue;
    }
    const who = alive.find((p) => Math.hypot(p.x - e.x, p.y - e.y) <= hearingPx(st.breath[p.slot] ?? 0));
    const heard = st.heard.get(e.id) ?? 0;
    const knocked = !who && st.knocks.some((k) => Math.hypot(k.x - e.x, k.y - e.y) <= b.chainPx);
    if (knocked) {
      st.heard.set(e.id, heard + dt / 2);
      if (heard >= b.noticeSec) loop.interrupted = true;
      continue;
    }
    if (!who) {
      if (heard > 0) st.heard.set(e.id, Math.max(0, heard - b.forgetPerSec * dt));
      continue;
    }
    if (heard === 0) world.bus.emit('descentCue', { kind: 'heard', x: e.x });
    e.angle = turnTo(e.angle, Math.atan2(who.y - e.y, who.x - e.x), dt * 5);
    st.heard.set(e.id, heard + dt);
    if (heard + dt >= b.noticeSec) loop.interrupted = true;
  }
}

function tickBottom(world: World, st: DescentState): void {
  const speaker = st.alone ? 'mara' : 'ilsa';
  if (st.said === 0 && st.clock >= RULES.firstLineSec) {
    st.said = 1;
    say(world, DESCENT_LINES.silence, speaker);
  }
  if (st.said === 1 && st.clock >= RULES.secondLineSec) {
    st.said = 2;
    say(world, DESCENT_LINES.joke, speaker);
  }
}

function tickFirst(world: World, state: WorldRegionRuntimeState, st: DescentState): void {
  if (st.said > 0) return;
  st.said = 1;
  say(world, DESCENT_LINES[guide()][0], guide());
  const route = DESCENT_ROUTE_VOICES[routeOfSeed(state.layoutSeed) ?? 'la_linea'];
  say(world, route.text, route.speaker);
  if (!isLost('ilsa')) say(world, DESCENT_LINES.ilsaGoesDown, 'ilsa');
}

/** Once per tick in the region of Act 2, before its doors are looked at. */
export function tickDescent(world: World, region: WorldRegionIR, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (world.netRole === 'client') return;
  if (!region.sectorById[DESCENT_ROOM_IDS[0]]) {
    world.runtime.descent = null;
    return;
  }
  openActDoors(world, state);
  if (getDescentFloor(sector.id) === null) {
    world.runtime.descent = null;
    return;
  }
  let st = world.runtime.descent;
  if (st?.sectorId !== sector.id) {
    st = world.runtime.descent = createDescentState(sector.id as DescentRoomId);
    fillRoom(world, sector, state, st);
  }
  if (dt <= 0) return;
  st.clock += dt;
  if (st.floor === 1) tickFirst(world, state, st);
  else if (st.floor === 2) tickCoal(world, st);
  else if (st.floor === 3) tickScale(world, sector, st, dt);
  else if (st.floor === 4) {
    sendFromTheStairs(world, sector, state, st, dt);
    tickQueue(world, st, dt);
  } else tickBottom(world, st);
  if (st.floor >= 4) {
    sustainSomaticExhaustion(world, 2.5);
    tickSomaticFearSystem(world, dt);
  }
  // The stone of the last door only moves with somebody of yours at it, and stops when one of them comes.
  const pushed = st.floor !== 4 || world.livingPlayers().some((p) => Math.hypot(p.x - getDescentDoor(sector).x, p.y - getDescentDoor(sector).y) < RULES.doorReachPx);
  st.doorClear = isDoorCrowded(world, sector) || !pushed ? 0 : st.doorClear + dt;
}
