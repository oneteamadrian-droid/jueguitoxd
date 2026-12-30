/**
 * The flight of Los Diques: the water comes in from the west and what follows you comes with it. It lives in
 * `world.runtime.brine`, runs in the host or solo, and guests only paint it. Pure headless TypeScript.
 */
import { hasStoryFact } from '../core/narrative/storyFacts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { addRegionMark, hasRegionMark } from '../core/worldRegion/interludeRegions';
import type { NetWorldRegionSnapshot, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { BRINE_LINES, BRINE_ROOM_ID, BRINE_RULES as RULES } from '../data/brineFlight';
import { SLUICE_COLS } from '../data/interludes';
import { canStand, cellOf, centreOf, isShotNear, reachFrom, WALKABLE } from './regionPaths';
import { queueStoryLines } from './story/storyLinePlayer';

export type BrinePhase = 'idle' | 'warning' | 'running' | 'over';

export interface BrineState {
  readonly sectorId: string;
  phase: BrinePhase;
  clock: number;
  /** Everything to the west of this is under water. */
  waterX: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  walkDistance: number;
  /** It cannot hurt while this lasts: it has just touched somebody, or a shot made it stop. */
  restSec: number;
  staggerGap: number;
  dashIn: number;
  tellSec: number;
  dashSec: number;
  /** Sluice that holds it now, or -1, and for how long. */
  shut: number;
  holdSec: number;
  knockIn: number;
  /** Sluices already used, one bit each: they do not come up again. */
  used: number;
  route: readonly Vec2[];
  routeIn: number;
  burnIn: Map<number, number>;
}

export const BRINE_OVER_MARK = 'diques:cerrado';
const OVER_BIT = 128;

const create = (sectorId: string): BrineState => ({
  sectorId, phase: 'idle', clock: 0, waterX: 0, x: 0, y: 0, vx: 0, vy: 0, facing: 0, walkDistance: 0, restSec: 0, staggerGap: 0, dashIn: RULES.dashEverySec,
  tellSec: 0, dashSec: 0, shut: -1, holdSec: 0, knockIn: 0, used: 0, route: [], routeIn: 0, burnIn: new Map(),
});

// ---------------------------------------------------------------- sluices

export interface Sluice {
  /** West side of its wall, in px. */
  readonly x: number;
  /** Opening, in px. */
  readonly top: number;
  readonly bottom: number;
  /** Where the winch stands, already past it. */
  readonly winch: Vec2;
}

const sluicesBySector = new WeakMap<WorldSectorIR, readonly Sluice[]>();

/** The three walls across the channel, with the opening each plan left in them. */
export function getSluices(sector: WorldSectorIR): readonly Sluice[] {
  const known = sluicesBySector.get(sector);
  if (known) return known;
  const ts = sector.tileSize;
  const out = SLUICE_COLS.map((col): Sluice => {
    const open: number[] = [];
    for (let row = 1; row < sector.rows - 1; row++) if (WALKABLE.has(sector.collisionGrid[row * sector.cols + col])) open.push(row);
    const top = open[0] * ts;
    const bottom = (open[open.length - 1] + 1) * ts;
    return { x: col * ts, top, bottom, winch: { x: (col + 2.5) * ts, y: (top + bottom) / 2 } };
  });
  sluicesBySector.set(sector, out);
  return out;
}

export const isBrineRoom = (sectorId: string | null | undefined): boolean => sectorId === BRINE_ROOM_ID;
export const isBrineRunning = (world: World): boolean => world.runtime.brine?.phase === 'running' || world.runtime.brine?.phase === 'warning';

/** A winch can be worked once everybody is past its sluice and nothing is. */
export function canShutSluice(world: World, sector: WorldSectorIR, index: number): boolean {
  const st = world.runtime.brine;
  if (st?.phase !== 'running' || st.used & (1 << index) || st.shut >= 0) return false;
  const pastX = getSluices(sector)[index].x + sector.tileSize;
  return st.x < pastX && world.livingPlayers().every((p) => p.x > pastX);
}

export function shutSluice(world: World, sector: WorldSectorIR, index: number): void {
  const st = world.runtime.brine;
  if (!st || !canShutSluice(world, sector, index)) return;
  const last = index === SLUICE_COLS.length - 1;
  // The water that had already got past runs off to the sea.
  st.waterX = Math.min(st.waterX, getSluices(sector)[index].x);
  st.shut = index;
  st.used |= 1 << index;
  st.holdSec = last ? Infinity : RULES.sluiceHoldSec;
  st.knockIn = 0.5;
  world.bus.emit('sluiceDrop', { x: getSluices(sector)[index].x });
  queueStoryLines(world, [{ speaker: 'narrator', text: BRINE_LINES.shut[index] }]);
  if (!last) return;
  st.phase = 'over';
  addRegionMark(world.runtime.worldRegion, BRINE_OVER_MARK);
  queueStoryLines(world, [{ speaker: 'narrator', text: BRINE_LINES.over }]);
}

/** A shut sluice stops people as well. Called after every move, also in the machine of a guest. */
export function holdAtSluice(world: World, p: PlayerEntity): void {
  const st = world.runtime.brine;
  if (!st || st.shut < 0) return;
  const x = (SLUICE_COLS[st.shut] + 1) * 64 + p.radius;
  if (p.x < x) p.x = x;
}

export function getBrineWadeFactor(world: World, p: Vec2): number {
  const st = world.runtime.brine;
  return st && st.phase !== 'idle' && p.x < st.waterX ? RULES.wadeSpeed : 1;
}

// ---------------------------------------------------------------- what comes with the water

function nearestPlayer(world: World, st: BrineState): PlayerEntity | null {
  let best: PlayerEntity | null = null;
  for (const p of world.livingPlayers()) if (!best || Math.hypot(p.x - st.x, p.y - st.y) < Math.hypot(best.x - st.x, best.y - st.y)) best = p;
  return best;
}

function advance(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: BrineState, speed: number, angle: number, dt: number): void {
  st.vx = Math.cos(angle) * speed;
  st.vy = Math.sin(angle) * speed;
  const wall = st.shut >= 0 ? getSluices(sector)[st.shut].x - world.player.radius : Infinity;
  const nx = Math.min(wall, st.x + st.vx * dt);
  if (canStand(world, sector, state, nx, st.y)) st.x = nx;
  if (canStand(world, sector, state, st.x, st.y + st.vy * dt)) st.y += st.vy * dt;
  st.walkDistance += speed * dt;
}

function walk(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: BrineState, to: Vec2, dt: number): void {
  st.routeIn -= dt;
  if (st.routeIn <= 0) {
    st.routeIn = RULES.repathSec;
    const reach = reachFrom(sector, state, cellOf(sector, to));
    const route: Vec2[] = [];
    for (let c = reach.from[cellOf(sector, st)]; c >= 0 && route.length < 6; c = reach.from[c]) route.push(centreOf(sector, c));
    st.route = route;
  }
  while (st.route.length > 0 && Math.hypot(st.route[0].x - st.x, st.route[0].y - st.y) < 12) st.route = st.route.slice(1);
  // On the last stretch, straight to you.
  const next = st.route.length > 1 ? st.route[0] : to;
  const angle = Math.atan2(next.y - st.y, next.x - st.x);
  st.facing = angle;
  advance(world, sector, state, st, RULES.chaserSpeed, angle, dt);
}

const seesStraight = (world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, a: Vec2, b: Vec2): boolean => {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 24);
  for (let i = 1; i < steps; i++) if (!canStand(world, sector, state, a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) return false;
  return true;
};

function tickChaser(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, st: BrineState, dt: number): void {
  st.vx = 0;
  st.vy = 0;
  const target = nearestPlayer(world, st);
  if (!target) return;
  st.staggerGap = Math.max(0, st.staggerGap - dt);
  if (st.staggerGap <= 0 && isShotNear(world, st, RULES.shotPx, dt)) {
    st.staggerGap = RULES.staggerGapSec;
    st.restSec = Math.max(st.restSec, RULES.staggerSec);
    st.tellSec = 0;
    st.dashSec = 0;
  }
  if (st.shut >= 0) {
    // It stands at the sheet of steel, level with you.
    const door = getSluices(sector)[st.shut];
    walk(world, sector, state, st, { x: door.x - 30, y: Math.max(door.top + 24, Math.min(door.bottom - 24, target.y)) }, dt);
    if (st.x > door.x - 50) {
      st.vx = 0;
      st.vy = 0;
      st.facing = Math.atan2(target.y - st.y, target.x - st.x);
      st.knockIn -= dt;
      if (st.knockIn <= 0 && st.phase === 'running') {
        st.knockIn = RULES.knockEverySec;
        world.bus.emit('wallKnock', { x: door.x });
      }
    }
    return;
  }
  if (st.restSec > 0) {
    st.restSec -= dt;
    return;
  }
  const d = Math.hypot(target.x - st.x, target.y - st.y);
  if (st.tellSec > 0) {
    st.tellSec -= dt;
    if (st.tellSec <= 0) st.dashSec = RULES.dashSec;
    return;
  }
  if (st.dashSec > 0) {
    st.dashSec -= dt;
    advance(world, sector, state, st, RULES.dashSpeed, st.facing, dt);
  } else {
    st.dashIn -= dt;
    if (st.dashIn <= 0 && d < RULES.dashFromPx && d > RULES.touchPx * 2 && seesStraight(world, sector, state, st, target)) {
      st.dashIn = RULES.dashEverySec;
      st.tellSec = RULES.dashTellSec;
      st.facing = Math.atan2(target.y - st.y, target.x - st.x);
      world.bus.emit('followerStep', { x: st.x });
      return;
    }
    walk(world, sector, state, st, target, dt);
  }
  for (const p of world.livingPlayers()) {
    if (Math.hypot(p.x - st.x, p.y - st.y) > RULES.touchPx || p.invulnTimer > 0 || p.dashTimer > 0) continue;
    if (!world.withPlayer(p, () => world.damagePlayer(1, 'Lo que te sigue'))) continue;
    st.restSec = RULES.restSec;
    st.dashSec = 0;
    st.dashIn = RULES.dashEverySec;
    dive(sector, st, p);
    break;
  }
}

/** After touching you it goes under, and comes up behind the last sluice you left open: there is always time to shut it. */
function dive(sector: WorldSectorIR, st: BrineState, p: Vec2): void {
  const behind = getSluices(sector).filter((s, i) => !(st.used & (1 << i)) && s.x < p.x);
  const last = behind[behind.length - 1];
  st.route = [];
  st.routeIn = 0;
  if (!last || st.x < last.x) return;
  st.x = last.x - sector.tileSize / 2;
  st.y = (last.top + last.bottom) / 2;
}

function tickWater(world: World, sector: WorldSectorIR, st: BrineState, dt: number): void {
  const stop = st.shut >= 0 ? getSluices(sector)[st.shut].x : sector.widthPx;
  st.waterX = Math.min(stop, st.waterX + RULES.waterSpeed * dt);
  for (const p of world.livingPlayers()) {
    if (st.waterX - p.x < RULES.deepPx) {
      st.burnIn.delete(p.slot);
      continue;
    }
    const left = (st.burnIn.get(p.slot) ?? RULES.burnEverySec) - dt;
    if (left <= 0) world.withPlayer(p, () => world.damagePlayer(1, 'Salmuera'));
    st.burnIn.set(p.slot, left <= 0 ? RULES.burnEverySec : left);
  }
}

export function tickBrineFlight(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, dt: number): void {
  if (!isBrineRoom(sector.id)) {
    world.runtime.brine = null;
    return;
  }
  const st = (world.runtime.brine ??= create(sector.id));
  if (dt <= 0) return;
  const ts = sector.tileSize;
  if (hasRegionMark(state, BRINE_OVER_MARK)) {
    // Also after coming back to the room: it is still there.
    if (st.phase !== 'over') {
      const door = getSluices(sector)[SLUICE_COLS.length - 1];
      Object.assign(st, { phase: 'over', shut: SLUICE_COLS.length - 1, holdSec: Infinity, waterX: door.x, x: door.x - 40, y: (door.top + door.bottom) / 2 });
      for (const p of world.livingPlayers()) if (p.x < door.x + ts * 2) { p.x = door.winch.x; p.y = door.winch.y; }
    }
    tickWater(world, sector, st, dt);
    tickChaser(world, sector, state, st, dt);
    return;
  }
  const alive = world.livingPlayers();
  if (alive.length === 0) return;
  st.clock += dt;
  if (st.phase === 'idle') {
    if (!alive.some((p) => p.x > RULES.startCol * ts)) return;
    st.phase = 'warning';
    st.clock = 0;
    queueStoryLines(world, [{ speaker: 'narrator', text: BRINE_LINES.warning }]);
    world.bus.emit('sluiceDrop', { x: 0 });
    return;
  }
  if (st.phase === 'warning') {
    if (st.clock < RULES.warningSec) return;
    st.phase = 'running';
    st.clock = 0;
    const gate = sector.gates[0];
    const at = centreOf(sector, cellOf(sector, { x: gate.x + ts * 1.5, y: gate.y + gate.height / 2 }));
    st.x = at.x;
    st.y = at.y;
    st.facing = 0;
    st.waterX = ts;
    queueStoryLines(world, [{ speaker: 'narrator', text: hasStoryFact(getNarrativeMemory(), 'follower.shot') ? BRINE_LINES.comesShot : BRINE_LINES.comes }]);
    return;
  }
  if (st.shut >= 0) {
    st.holdSec -= dt;
    if (st.holdSec <= 0) {
      const { x } = getSluices(sector)[st.shut];
      st.shut = -1;
      st.dashIn = RULES.dashEverySec;
      queueStoryLines(world, [{ speaker: 'narrator', text: BRINE_LINES.gives }]);
      world.bus.emit('sluiceDrop', { x });
    }
  }
  tickWater(world, sector, st, dt);
  if (st.clock >= RULES.chaserDelaySec) tickChaser(world, sector, state, st, dt);
}

// ---------------------------------------------------------------- guests

export const packBrine = (st: BrineState): NonNullable<NetWorldRegionSnapshot['brine']> =>
  [Math.round(st.phase === 'idle' || st.phase === 'warning' ? 0 : st.waterX), Math.round(st.x), Math.round(st.y), Math.round(st.facing * 100) / 100, (st.shut + 1) | (st.phase === 'over' ? OVER_BIT : 0) | (st.used << 3)];

export function unpackBrine(sectorId: string, wire: NonNullable<NetWorldRegionSnapshot['brine']>, before: BrineState | null): BrineState {
  const [waterX, x, y, facing, bits] = wire;
  const st = before?.sectorId === sectorId ? before : create(sectorId);
  const moved = st.x > 0 ? Math.hypot(x - st.x, y - st.y) : 0;
  Object.assign(st, {
    phase: bits & OVER_BIT ? 'over' : waterX > 0 ? 'running' : 'idle', waterX, x, y, facing, shut: (bits & 7) - 1, used: (bits >> 3) & 7,
    walkDistance: st.walkDistance + moved, vx: Math.cos(facing) * moved * 20, vy: Math.sin(facing) * moved * 20,
  });
  return st;
}
