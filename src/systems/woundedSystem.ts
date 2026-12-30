/**
 * Somebody still alive on the floor of a room, from either army (`docs/design/DIRECCION.md`, "Crudeza"). They ask for
 * help once and nothing on the screen insists. Helping costs a bandage and standing still; without a bandage you can only
 * stay. Leaving is also an answer: whoever was left is dead when you come back. There is no reward.
 *
 * Where they lie comes from the layout seed and what happened is written in `usedInteractableIds`, which already travels
 * in the save and in the co-op snapshot. Solo/host decides; guests only read.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { isBastionRefugeSector } from '../core/worldRegion/bastionAct1Loader';
import { CLIMAX_RULES } from '../data/roomClimax';
import { WOUNDED_LINES, WOUNDED_PROMPTS, WOUNDED_RULES, type WoundedSide } from '../data/wounded';
import { getPalette } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { isRescueRoom } from './climaxPlan';
import { getPlayerMedkitState } from './medkitSystem';

/** `calling` until something is decided. `tended` and `kept` are the two ways of not leaving them alone. */
export type WoundedFate = 'calling' | 'tended' | 'kept' | 'dead';

export interface WoundedPlan extends Vec2 {
  readonly side: WoundedSide;
  /** Which of the lines of their side they say. */
  readonly voice: number;
  readonly facing: 1 | -1;
}

export interface ActiveWounded extends WoundedPlan {
  readonly sectorId: string;
  readonly fate: WoundedFate;
  /** 0 to 1 while somebody is with them. */
  readonly care: number;
}

interface WoundedRuntime {
  sectorKey: string;
  spoke: boolean;
  /** Seconds bleeding under fire, and since they last called. */
  bleeding: number;
  sinceCall: number;
  /** Tended before this visit: somebody already took them away. */
  gone: boolean;
  care: { readonly slot: number; readonly bandage: boolean; elapsed: number } | null;
}

const plans = new Map<string, WoundedPlan | null>();
const runtimes = new WeakMap<World, WoundedRuntime>();
const TIMER_EPSILON = 1e-6;

const markOf = (sectorId: string, what: Exclude<WoundedFate, 'calling'> | 'seen'): string => `herido:${sectorId}:${what}`;

function reachableCells(sector: WorldSectorIR): Uint8Array {
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const seen = new Uint8Array(cols * rows);
  const start = sector.spawns[0];
  const queue = [Math.floor(start.y / ts) * cols + Math.floor(start.x / ts)];
  while (queue.length > 0) {
    const i = queue.pop()!;
    if (i < 0 || i >= seen.length || seen[i] || (grid[i] !== REGION_CELL.EMPTY && grid[i] !== REGION_CELL.BRIDGE)) continue;
    seen[i] = 1;
    queue.push(i - 1, i + 1, i - cols, i + cols);
  }
  return seen;
}

/** Who lies in a room of this outing, or null. Pure: same seed, same answer on every machine. */
export function planWounded(sector: WorldSectorIR, layoutSeed: string): WoundedPlan | null {
  const key = `${layoutSeed}:${sector.id}`;
  const known = plans.get(key);
  if (known !== undefined) return known;
  if (plans.size > 200) plans.clear();
  const plan = rollWounded(sector, layoutSeed);
  plans.set(key, plan);
  return plan;
}

function rollWounded(sector: WorldSectorIR, layoutSeed: string): WoundedPlan | null {
  if (sector.encounterZones.length === 0 || sector.encounterZones.some((z) => z.bossId) || isBastionRefugeSector(sector.id)) return null;
  const rng = new SeededRng(`${layoutSeed}:herido:${sector.id}`);
  const rolled = rng.chance(WOUNDED_RULES.roomChance);
  if (!rolled && !isRescueRoom(sector.id, layoutSeed)) return null;
  const { cols, tileSize: ts, collisionGrid: grid } = sector;
  const open = reachableCells(sector);
  const busy = [
    ...sector.spawns, ...sector.switches, ...sector.interactables,
    ...sector.gates.map((g) => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 })),
  ];
  const cells: number[] = [];
  open.forEach((ok, i) => {
    if (!ok || grid[i] !== REGION_CELL.EMPTY) return;
    // They crawled to a wall or to something that covers them.
    const covered = [i - 1, i + 1, i - cols].some((n) => grid[n] === REGION_CELL.WALL || grid[n] === REGION_CELL.COVER);
    const x = ((i % cols) + 0.5) * ts;
    const y = (Math.floor(i / cols) + 0.5) * ts;
    if (covered && busy.every((b) => Math.hypot(b.x - x, b.y - y) >= WOUNDED_RULES.clearOfUsePx)) cells.push(i);
  });
  if (cells.length === 0) return null;
  const at = rng.pick(cells);
  const side = rng.pick<WoundedSide>(['sahri', 'pacto']);
  return {
    x: ((at % cols) + 0.5) * ts,
    y: (Math.floor(at / cols) + 0.5) * ts,
    side,
    voice: rng.int(0, WOUNDED_LINES[side].length - 1),
    facing: rng.chance(0.5) ? 1 : -1,
  };
}

function fateOf(state: WorldRegionRuntimeState, sectorId: string): WoundedFate {
  for (const fate of ['dead', 'kept', 'tended'] as const) if (state.usedInteractableIds.includes(markOf(sectorId, fate))) return fate;
  return 'calling';
}

/** The person on the floor of this room now, with what has happened to them. */
export function getActiveWounded(world: World): ActiveWounded | null {
  const state = world.runtime.worldRegion;
  if (!state?.layoutSeed) return null;
  const sector = getWorldRegionById(state.regionId)?.sectorById[state.activeSectorId];
  const plan = sector ? planWounded(sector, state.layoutSeed) : null;
  if (!sector || !plan) return null;
  const rt = runtimes.get(world);
  const fate = fateOf(state, sector.id);
  if (fate === 'tended' && rt?.gone) return null;
  const need = rt?.care?.bandage ? WOUNDED_RULES.bandageSec : WOUNDED_RULES.staySec;
  return { ...plan, sectorId: sector.id, fate, care: rt?.care ? Math.min(1, rt.care.elapsed / need) : 0 };
}

const isRoomQuiet = (world: World): boolean => !world.enemies.some((e) => !e.dying);

/** Where the fight is about them, they can be reached while it lasts (`roomClimax.ts`). */
function isRescueOn(world: World): boolean {
  const state = world.runtime.worldRegion;
  return Boolean(state?.layoutSeed && state.activeEncounterZoneId && isRescueRoom(state.activeSectorId, state.layoutSeed, state.activeEncounterZoneId));
}

const canBeReached = (world: World): boolean => isRoomQuiet(world) || isRescueOn(world);

function say(world: World, who: Vec2, text: string): void {
  world.spawnFloatingText(who.x, who.y - 40, text, getPalette(world.room.biomeId).ui, 'voice', 1, 0, WOUNDED_RULES.voiceSec);
}

function mark(world: World, sectorId: string, what: Parameters<typeof markOf>[1]): void {
  const ids = world.runtime.worldRegion?.usedInteractableIds;
  const id = markOf(sectorId, what);
  if (ids && !ids.includes(id)) ids.push(id);
}

/** The label of what can be done here, or null. Not during a fight nor when somebody is already doing it. */
export function getWoundedPrompt(world: World): string | null {
  const w = getActiveWounded(world);
  if (!w || w.fate !== 'calling' || w.care > 0 || runtimes.get(world)?.care || !canBeReached(world)) return null;
  const p = world.getLocalPlayer();
  if (Math.hypot(p.x - w.x, p.y - w.y) > WOUNDED_RULES.reachPx) return null;
  return getPlayerMedkitState(world, p).charges > 0 ? WOUNDED_PROMPTS.bandage : WOUNDED_PROMPTS.stay;
}

/** Next to somebody who calls, the interact key helps and never cuts, also while the bandage is going on. */
export function isBesideWounded(world: World, player: Vec2): boolean {
  const w = getActiveWounded(world);
  return w?.fate === 'calling' && canBeReached(world) && Math.hypot(player.x - w.x, player.y - w.y) <= WOUNDED_RULES.reachPx;
}

/** Kneels beside them. Returns true when it began. */
export function beginWoundedCare(world: World): boolean {
  const w = getActiveWounded(world);
  const rt = runtimes.get(world);
  const p = world.player;
  if (world.netRole === 'client' || !w || !rt || rt.care || w.fate !== 'calling' || !canBeReached(world)) return false;
  if (Math.hypot(p.x - w.x, p.y - w.y) > WOUNDED_RULES.reachPx) return false;
  rt.care = { slot: p.slot, bandage: getPlayerMedkitState(world, p).charges > 0, elapsed: 0 };
  return true;
}

/** A shot or a cut that reaches them. During a fight nothing does: nobody should kill them by accident. */
export function tryHitWounded(world: World, reaches: (x: number, y: number, radius: number) => boolean): boolean {
  const w = getActiveWounded(world);
  if (world.netRole === 'client' || !w || w.fate !== 'calling' || !isRoomQuiet(world)) return false;
  if (!reaches(w.x, w.y, WOUNDED_RULES.hitRadiusPx)) return false;
  mark(world, w.sectorId, 'dead');
  const rt = runtimes.get(world);
  if (rt) rt.care = null;
  return true;
}

/** Under fire they call again and again, and do not last. True when it was too late. */
function bleed(world: World, w: ActiveWounded, rt: WoundedRuntime, dt: number): boolean {
  const { bleedSec, callAgainSec } = CLIMAX_RULES.rescue;
  rt.sinceCall += dt;
  if (!rt.care) rt.bleeding += dt;
  if (rt.bleeding >= bleedSec) {
    rt.care = null;
    mark(world, w.sectorId, 'dead');
    return true;
  }
  if (rt.sinceCall >= callAgainSec) {
    rt.sinceCall = 0;
    rt.spoke = true;
    mark(world, w.sectorId, 'seen');
    say(world, w, WOUNDED_LINES[w.side][w.voice].call);
  }
  return false;
}

/** Host/solo tick. */
export function updateWoundedSystem(world: World, dt: number): void {
  const state = world.runtime.worldRegion;
  if (!state?.layoutSeed || dt <= 0) {
    if (!state) runtimes.delete(world);
    return;
  }
  const sectorKey = `${state.layoutSeed}:${state.activeSectorId}`;
  let rt = runtimes.get(world);
  if (!rt || rt.sectorKey !== sectorKey) {
    const cameBack = rt !== undefined;
    const fate = fateOf(state, state.activeSectorId);
    // Resuming a save is not coming back: whoever was calling still calls.
    if (cameBack && world.netRole !== 'client' && fate === 'calling' && state.usedInteractableIds.includes(markOf(state.activeSectorId, 'seen'))) {
      mark(world, state.activeSectorId, 'dead');
    }
    rt = { sectorKey, spoke: false, bleeding: 0, sinceCall: Infinity, gone: cameBack && fate === 'tended', care: null };
    runtimes.set(world, rt);
  }
  if (world.netRole === 'client') return;
  const w = getActiveWounded(world);
  if (!w || w.fate !== 'calling' || !canBeReached(world)) {
    rt.care = null;
    return;
  }
  if (!isRoomQuiet(world) && bleed(world, w, rt, dt)) return;
  const near = world.livingPlayers().some((p) => Math.hypot(p.x - w.x, p.y - w.y) <= WOUNDED_RULES.callPx);
  if (near && !rt.spoke) {
    rt.spoke = true;
    mark(world, w.sectorId, 'seen');
    say(world, w, WOUNDED_LINES[w.side][w.voice].call);
  }
  const { care } = rt;
  if (!care) return;
  const helper = world.livingPlayers().find((p) => p.slot === care.slot);
  if (!helper || Math.hypot(helper.x - w.x, helper.y - w.y) > WOUNDED_RULES.reachPx * 1.25) {
    rt.care = null;
    return;
  }
  care.elapsed += dt;
  if (care.elapsed < (care.bandage ? WOUNDED_RULES.bandageSec : WOUNDED_RULES.staySec) - TIMER_EPSILON) return;
  rt.care = null;
  const kit = getPlayerMedkitState(world, helper);
  const bandaged = care.bandage && kit.charges > 0;
  if (bandaged) kit.charges -= 1;
  mark(world, w.sectorId, bandaged ? 'tended' : 'kept');
  const lines = WOUNDED_LINES[w.side][w.voice];
  say(world, w, bandaged ? lines.tended : lines.kept);
}
