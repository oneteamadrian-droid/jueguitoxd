/**
 * Nadir, Anhel and Goran Leal on the floor of Acts 2 to 4 (`data/companions.ts`). Host/solo simulates them in
 * `world.runtime.companions`; a guest mirrors it from the snapshot. Their wounds are the ones of Ilsa and Teo
 * (`squadAllyWounds.ts`) and nothing here touches `world.rng`: who misses follows from the seed. Pure headless TypeScript.
 */
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { CENIZAS_REFUGE_IDS } from '../core/worldRegion/act4CenizasLoader';
import { AMMO_KINDS, getWeaponCalibre } from '../data/ammoTable';
import {
  ANHEL_LIST, ANHEL_RULES, COMPANION_CHOICE_REGION, COMPANION_IDS, COMPANION_LINES, COMPANION_RULES as RULES, COMPANIONS,
  LEAL_RULES, NADIR_RULES, type CompanionId,
} from '../data/companions';
import { isDescentRoom } from '../data/descent';
import type { StoryFigureId } from './story/storyBeatTypes';
import { SeededRng } from '../engine/SeededRng';
import { getPlayerAmmo } from './ammo';
import { areCompanionsHere, createCompanion, createCompanionRunState, type CompanionEntity, type CompanionRunState } from './companionTypes';
import { isRainingOn, isRainyRoom } from './corrosiveRain';
import { isDuelRoom } from './duelState';
import { isEchoWavering } from './echoWavering';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { isEnemyAutoTargetable } from './enemyTargetability';
import { getPlayerMedkitState, isPlayerChannelingMedkit } from './medkitSystem';
import { canStand, cellOf, centreOf, reachFrom, WALKABLE, type Reach } from './regionPaths';
import { getRegionSolids } from './regionSolids';
import { refillSquadAllyForRoom } from './squadAllyWounds';
import { getStoryFigures } from './story/storyBeatDriver';
import { queueStoryLines, type StoryLine } from './story/storyLinePlayer';
import { isTruceHeld } from './truceState';
import { getMagazineSize } from './weapons/weaponMounts';
import { findWalkableSectorPosition, getActiveSectorLookup, getEffectiveCollisionCell, resolveWorldRegionActorCollision } from './worldRegionCollision';

/** What each one is about to do. Worked out again after a save, so it is not part of the run. */
interface Steps {
  slot: number;
  pathSec: number;
  way: { readonly to: number; readonly reach: Reach } | null;
  lostSec: number;
  lookSec: number;
}
const steps = new WeakMap<CompanionEntity, Steps>();

function stepsOf(c: CompanionEntity): Steps {
  let s = steps.get(c);
  if (!s) steps.set(c, (s = { slot: -1, pathSec: 0, way: null, lostSec: 0, lookSec: 0 }));
  return s;
}

/** Runs with a fight still on, to know when it ends. */
const atWar = new WeakSet<CompanionRunState>();
const NOBODY: readonly CompanionEntity[] = [];

/** Those on the floor of this room, for whoever draws or hears them. */
export const getCompanions = (world: World): readonly CompanionEntity[] =>
  world.runtime.companions && areCompanionsHere(world) ? world.runtime.companions.field : NOBODY;

export const getCompanion = (world: World, id: CompanionId): CompanionEntity | null =>
  getCompanions(world).find((c) => c.id === id) ?? null;

// ---------------------------------------------------------------- what they say

export const companionLine = (id: CompanionId, key: string): StoryLine => ({ speaker: COMPANIONS[id].speaker, text: COMPANION_LINES[id][key] });

/** Once in an outing. */
function say(world: World, st: CompanionRunState, id: CompanionId, key: string): void {
  const mark = `${id}:${key}`;
  if (st.said.includes(mark)) return;
  st.said.push(mark);
  queueStoryLines(world, [companionLine(id, key)]);
}

// ---------------------------------------------------------------- who comes

const isLanternOut = (): boolean => hasStoryFact(getNarrativeMemory(), 'act4.watch.relieved');
const isRefuge = (sectorId: string): boolean => (CENIZAS_REFUGE_IDS as readonly string[]).includes(sectorId);

function bring(world: World, st: CompanionRunState, id: CompanionId, at: Readonly<Vec2>): void {
  const c = createCompanion(id, at, getNarrativeMemory().bandagedAllies.includes(id));
  // Called back from a refuge, the bandage is no news.
  if (st.said.includes(`${id}:came`)) c.wound.returnLinePending = false;
  else st.said.push(`${id}:came`);
  c.lit = id === 'anhel' && !isLanternOut();
  st.field.push(c);
}

/** Where the scene that brought them has them standing, or beside the first of the squad. */
function arrivalSpot(world: World, id: CompanionId, index: number): Vec2 {
  const figure = getStoryFigures(world).find((f) => f.id === (id satisfies StoryFigureId));
  if (figure) return { x: figure.x, y: figure.y };
  const active = getActiveSectorLookup(world)!;
  const lead = world.livingPlayers()[0] ?? world.player;
  return findWalkableSectorPosition(active.sector, active.state, lead.x + (index === 0 ? 46 : -46), lead.y + 14);
}

/** Whoever joined the story is in the field as soon as the act goes on, also in a run saved before they could be. */
function syncWithStory(world: World, regionId: string, sectorId: string): CompanionRunState | null {
  const memory = getNarrativeMemory();
  for (const id of COMPANION_IDS) {
    if (!COMPANIONS[id].regions.includes(regionId) || !hasStoryFact(memory, COMPANIONS[id].joinedFact)) continue;
    const st = (world.runtime.companions ??= createCompanionRunState());
    if (st.retired.includes(id) || st.waiting.includes(id) || st.field.some((c) => c.id === id)) continue;
    const charges = id === 'goran_leal' && isRefuge(sectorId);
    if (charges || st.field.length >= RULES.maxInField) st.waiting.push(id);
    else bring(world, st, id, arrivalSpot(world, id, st.field.length));
  }
  return world.runtime.companions;
}

/** Puts them beside the squad, as on coming through a door. */
export function placeCompanions(world: World): void {
  const active = getActiveSectorLookup(world);
  const st = world.runtime.companions;
  if (!active || !st) return;
  const lead = world.livingPlayers()[0] ?? world.player;
  st.field.forEach((c, i) => {
    const at = findWalkableSectorPosition(active.sector, active.state, lead.x + (i === 0 ? 46 : -46), lead.y + 14);
    Object.assign(c, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0, post: null, blindSec: 0, tracer: null });
    steps.delete(c);
  });
}

/** Coming into a room, as opposed to resuming a save in the middle of one. */
export function enterRoomWithCompanions(world: World): void {
  const st = world.runtime.companions;
  if (!st || world.netRole === 'client') return;
  refillSquadAllyForRoom(world);
  const sectorId = world.runtime.worldRegion?.activeSectorId ?? '';
  if (isRefuge(sectorId) && st.tolledAt !== sectorId) {
    const leal = st.field.find((c) => c.id === 'goran_leal');
    if (leal) {
      st.field = st.field.filter((c) => c !== leal);
      st.waiting.push('goran_leal');
      say(world, st, 'goran_leal', 'toll');
    }
  }
  placeCompanions(world);
  if (isDescentRoom(sectorId) && st.field.some((c) => c.id === 'nadir')) say(world, st, 'nadir', 'descent');
}

// ---------------------------------------------------------------- choosing in a refuge

export const isCompanionWaiting = (world: World, id: CompanionId): boolean => world.runtime.companions?.waiting.includes(id) ?? false;
export const isFieldFull = (world: World): boolean => (world.runtime.companions?.field.length ?? 0) >= RULES.maxInField;
export const canPayCompanion = (world: World, id: CompanionId): boolean =>
  id !== 'goran_leal' || getPlayerMedkitState(world, world.player).charges >= LEAL_RULES.tollMedkits;

/** `comes` leaves the refuge with you and, when there are already two, `stays` waits in it. `world.player` pays. */
export function callCompanion(world: World, comes: CompanionId, stays: CompanionId | null): readonly StoryLine[] {
  const st = world.runtime.companions;
  if (!st || world.netRole === 'client' || !st.waiting.includes(comes) || !canPayCompanion(world, comes)) return [];
  const left = stays ? st.field.find((c) => c.id === stays) : undefined;
  if (isFieldFull(world) && !left) return [];
  const at = arrivalSpot(world, comes, st.field.length);
  st.waiting = st.waiting.filter((id) => id !== comes);
  if (left) {
    st.field = st.field.filter((c) => c !== left);
    st.waiting.push(left.id);
  }
  bring(world, st, comes, at);
  if (comes !== 'goran_leal') return [];
  getPlayerMedkitState(world, world.player).charges -= LEAL_RULES.tollMedkits;
  st.tolledAt = world.runtime.worldRegion?.activeSectorId ?? null;
  return [companionLine('goran_leal', 'hired')];
}

// ---------------------------------------------------------------- walking

/** The one each of them covers: the nearest, and it does not change for a few steps. */
function patronOf(world: World, c: CompanionEntity): PlayerEntity | null {
  const s = stepsOf(c);
  const living = world.livingPlayers();
  const far = (p: PlayerEntity): number => Math.hypot(p.x - c.x, p.y - c.y) * (p.slot === s.slot ? 0.7 : 1);
  let best: PlayerEntity | null = null;
  for (const p of living) if (!best || far(p) < far(best)) best = p;
  s.slot = best?.slot ?? -1;
  return best;
}

interface Floor { readonly sector: WorldSectorIR; readonly state: WorldRegionRuntimeState }

function isStraightWay(world: World, { sector, state }: Floor, from: Vec2, to: Vec2): boolean {
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  for (let d = 16; d < far; d += 16) {
    if (!canStand(world, sector, state, from.x + ((to.x - from.x) * d) / far, from.y + ((to.y - from.y) * d) / far)) return false;
  }
  return canStand(world, sector, state, to.x, to.y);
}

/** Goes to a place by the floor: straight when it can, and round the walls when not. */
function walkTo(world: World, floor: Floor, c: CompanionEntity, to: Vec2, patron: PlayerEntity, dt: number, stopPx = 10): void {
  const s = stepsOf(c);
  const { sector } = floor;
  let next = to;
  let left = Math.hypot(to.x - c.x, to.y - c.y);
  if (left > stopPx && !isStraightWay(world, floor, c, to)) {
    s.pathSec -= dt;
    const goal = cellOf(sector, to);
    if (!s.way || (s.way.to !== goal && s.pathSec <= 0)) {
      s.way = { to: goal, reach: reachFrom(sector, floor.state, goal) };
      s.pathSec = RULES.pathEverySec;
    }
    const { reach } = s.way;
    let cell = cellOf(sector, c);
    left = reach.px[cell] ?? Infinity;
    if (!Number.isFinite(left)) {
      // Across a shaft or a shut gate: nobody is left behind for good.
      s.lostSec += dt;
      if (s.lostSec >= RULES.lostSec) {
        const at = findWalkableSectorPosition(sector, floor.state, patron.x, patron.y + 14);
        Object.assign(c, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0, post: null });
        s.lostSec = 0;
      }
      left = 0;
      next = c;
    } else {
      next = centreOf(sector, cell);
      for (let i = 0; i < 4 && reach.from[cell] >= 0; i++) {
        cell = reach.from[cell];
        const ahead = centreOf(sector, cell);
        if (i > 0 && !isStraightWay(world, floor, c, ahead)) break;
        next = ahead;
      }
    }
  } else {
    s.way = null;
  }
  if (next !== c && Number.isFinite(left)) s.lostSec = 0;
  const dx = next.x - c.x;
  const dy = next.y - c.y;
  const d = Math.hypot(dx, dy);
  if (left > stopPx && d > 0.5) {
    const speed = Math.min(RULES.walkSpeedPx, left * 5.6);
    c.vx += ((dx / d) * speed - c.vx) * Math.min(1, dt * 8.5);
    c.vy += ((dy / d) * speed - c.vy) * Math.min(1, dt * 8.5);
    c.facing = Math.atan2(c.vy, c.vx);
  } else {
    const keep = Math.pow(0.85, dt * 60);
    c.vx *= keep;
    c.vy *= keep;
  }
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  resolveWorldRegionActorCollision(world, c);
}

/** A place on the floor at this angle and distance of somebody, closer to them when there is a wall. */
function beside(world: World, { sector, state }: Floor, p: Vec2, angle: number, px: number): Vec2 {
  for (const far of [px, px * 0.6]) {
    const at = { x: p.x + Math.cos(angle) * far, y: p.y + Math.sin(angle) * far };
    if (canStand(world, sector, state, at.x, at.y)) return at;
  }
  return { x: p.x, y: p.y };
}

/** Out of a marked circle, or from under somebody's hands: they have legs too. Null when where they are will do. */
function wayOut(world: World, { sector, state }: Floor, c: CompanionEntity, foes: readonly EnemyEntity[]): Vec2 | null {
  const harm: Array<Vec2 & { reach: number }> = [];
  for (const m of world.mortarTelegraphs) harm.push({ x: m.x, y: m.y, reach: m.radius + c.radius + 10 });
  for (const e of foes) harm.push({ x: e.x, y: e.y, reach: e.radius + c.radius + RULES.handsPx });
  const near = harm.filter((h) => Math.hypot(h.x - c.x, h.y - c.y) < h.reach);
  if (near.length === 0) return null;
  let best: Vec2 | null = null;
  let bestRoom = -Infinity;
  for (let i = 0; i < 12; i++) {
    const at = { x: c.x + Math.cos((i * Math.PI) / 6) * RULES.stepAsidePx, y: c.y + Math.sin((i * Math.PI) / 6) * RULES.stepAsidePx };
    if (!canStand(world, sector, state, at.x, at.y)) continue;
    const room = Math.min(...near.map((h) => Math.hypot(h.x - at.x, h.y - at.y) - h.reach));
    if (room > bestRoom) { best = at; bestRoom = room; }
  }
  return best;
}

// ---------------------------------------------------------------- shooting

/** Names, bosses about to fall and whoever gave up are for somebody else to end. */
function isFairTarget(e: EnemyEntity): boolean {
  return e.hp > 0 && isEnemyAutoTargetable(e) && !e.echoName && !e.fallenEchoAllyId && !isEchoWavering(e) && !isTruceHeld(e) &&
    !(e.isBoss && e.hp <= e.maxHp * RULES.bossShareLeft);
}

function pickTarget(world: World, c: CompanionEntity, rangePx: number, costOf: (e: EnemyEntity) => number): EnemyEntity | null {
  const solids = getRegionSolids(world);
  let best: EnemyEntity | null = null;
  let bestCost = Infinity;
  for (const e of world.enemies) {
    if (!isFairTarget(e) || Math.hypot(e.x - c.x, e.y - c.y) > rangePx) continue;
    const cost = costOf(e);
    if (cost >= bestCost || !hasClearLineOfSight(solids, c.x, c.y, e.x, e.y, RULES.sightMarginPx)) continue;
    best = e;
    bestCost = cost;
  }
  return best;
}

/** The one place of every `size` shots that is different, for this seed. */
const oddShot = (world: World, id: CompanionId, size: number): number => new SeededRng(`${world.seed}:${id}:shots`).int(0, size - 1);

/** The player it covers gets the credit: it was their round. */
function shoot(world: World, c: CompanionEntity, patron: PlayerEntity, target: EnemyEntity, damage: number, hits: boolean): void {
  const angle = Math.atan2(target.y - c.y, target.x - c.x);
  const side = c.shots % 2 === 0 ? 1 : -1;
  c.facing = angle;
  c.shots += 1;
  c.streak = hits ? c.streak + 1 : 0;
  c.tracer = {
    toX: hits ? target.x : target.x + Math.cos(angle) * 90 - Math.sin(angle) * 34 * side,
    toY: hits ? target.y : target.y + Math.sin(angle) * 90 + Math.cos(angle) * 34 * side,
    timer: RULES.tracerSec,
  };
  if (hits) world.withPlayer(patron, () => world.damageEnemy(target, damage, Math.cos(angle) * 60, Math.sin(angle) * 60, false));
  world.bus.emit('companionShot', { id: c.id, x: c.x });
}

/** Takes the price of a shot from whoever she covers: reserve, never the last magazine, or mana if they carry no rounds. */
function payNadir(world: World, patron: PlayerEntity): boolean {
  const ammo = getPlayerAmmo(world, patron);
  const inHand = getWeaponCalibre(patron.activeWeapon);
  const carried = patron.unlockedWeapons.filter((w) => getWeaponCalibre(w));
  if (carried.length === 0) {
    if (patron.mana < NADIR_RULES.manaCost) return false;
    patron.mana -= NADIR_RULES.manaCost;
    return true;
  }
  const cost: Partial<Record<string, number>> = NADIR_RULES.reserveCost;
  for (const calibre of [...AMMO_KINDS].sort((a, b) => Number(b === inHand) - Number(a === inHand))) {
    const price = cost[calibre];
    const magazines = carried.filter((w) => getWeaponCalibre(w) === calibre).map((w) => getMagazineSize(patron, w));
    if (!price || magazines.length === 0 || ammo.reserve[calibre] - price < Math.max(...magazines)) continue;
    ammo.reserve[calibre] -= price;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- each one

/** The war as they see it this step. */
interface Fight {
  readonly floor: Floor;
  readonly foes: readonly EnemyEntity[];
  readonly st: CompanionRunState;
  /** Two soldiers who agreed to be alone: nobody puts a round in the middle. */
  readonly holdsFire: boolean;
}

const nearestTo = (p: Vec2, foes: readonly EnemyEntity[]): EnemyEntity | null => {
  let best: EnemyEntity | null = null;
  for (const e of foes) if (!best || Math.hypot(e.x - p.x, e.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y)) best = e;
  return best;
};

/** True when she was left to choose whom to cover. What you did to Lía stays in where she stands. */
export const doesNadirCoverYou = (): boolean => !hasStoryFact(getNarrativeMemory(), 'act1.lia.finished');

/** A cell beside a wall or a cover that sees the nearest of them, by what it takes to walk there. */
export function pickNadirPost(world: World, floor: Floor, c: Vec2, patron: Vec2, foes: readonly EnemyEntity[]): Vec2 | null {
  const { sector, state } = floor;
  const solids = getRegionSolids(world);
  const reach = reachFrom(sector, state, cellOf(sector, c));
  const covers = doesNadirCoverYou();
  const rainy = isRainyRoom(world);
  const isFloor = (col: number, row: number): boolean => WALKABLE.has(getEffectiveCollisionCell(sector, state, col, row));
  const places: Array<{ at: Vec2; score: number }> = [];
  for (let i = 0; i < reach.px.length; i++) {
    if (!Number.isFinite(reach.px[i])) continue;
    const at = centreOf(sector, i);
    const toPatron = Math.hypot(at.x - patron.x, at.y - patron.y);
    if (covers ? toPatron > NADIR_RULES.nearReachPx : toPatron < NADIR_RULES.farFromPx) continue;
    if (foes.some((e) => Math.hypot(e.x - at.x, e.y - at.y) < NADIR_RULES.foeGapPx)) continue;
    const col = i % sector.cols;
    const row = Math.floor(i / sector.cols);
    const guarded = !isFloor(col - 1, row) || !isFloor(col + 1, row) || !isFloor(col, row - 1) || !isFloor(col, row + 1);
    places.push({ at, score: reach.px[i] + (covers ? toPatron * 0.5 : 0) + (guarded ? 0 : NADIR_RULES.bareCostPx) + (rainy && isRainingOn(world, at) ? NADIR_RULES.wetCostPx : 0) });
  }
  places.sort((a, b) => a.score - b.score);
  const seenFrom = (at: Vec2): number => foes.filter((e) =>
    Math.hypot(e.x - at.x, e.y - at.y) <= NADIR_RULES.shotRangePx && hasClearLineOfSight(solids, at.x, at.y, e.x, e.y, RULES.sightMarginPx * 2)).length;
  let best: Vec2 | null = null;
  let bestScore = Infinity;
  for (const { at, score } of places) {
    if (score - foes.length * NADIR_RULES.sightWorthPx >= bestScore) break;
    const seen = seenFrom(at);
    if (seen === 0 || score - seen * NADIR_RULES.sightWorthPx >= bestScore) continue;
    best = at;
    bestScore = score - seen * NADIR_RULES.sightWorthPx;
  }
  return best;
}

function tickNadir(world: World, c: CompanionEntity, patron: PlayerEntity, fight: Fight, dt: number): void {
  const { foes, floor, st } = fight;
  if (foes.length === 0 || fight.holdsFire) {
    c.post = null;
    c.blindSec = 0;
    walkTo(world, floor, c, beside(world, floor, patron, patron.aimAngle - Math.PI * 0.72, COMPANIONS.nadir.followPx), patron, dt);
    return;
  }
  const covers = doesNadirCoverYou();
  const step = stepsOf(c);
  const out = wayOut(world, floor, c, foes);
  if (c.post && foes.some((e) => Math.hypot(e.x - c.x, e.y - c.y) < NADIR_RULES.foeGapPx * 0.6)) c.post = null;
  if (c.post && (c.wound.aguante < c.postAguante || c.blindSec >= NADIR_RULES.blindSec)) c.post = null;
  // With no place to see them from, she asks again in a moment.
  step.lookSec = Math.max(0, step.lookSec - dt);
  if (!c.post && step.lookSec <= 0) {
    c.post = pickNadirPost(world, floor, c, patron, foes);
    c.postAguante = c.wound.aguante;
    c.blindSec = 0;
    step.lookSec = NADIR_RULES.lookAgainSec;
    if (c.post) say(world, st, 'nadir', covers ? 'near' : 'far');
  }
  walkTo(world, floor, c, out ?? c.post ?? beside(world, floor, patron, patron.aimAngle - Math.PI * 0.72, COMPANIONS.nadir.followPx), patron, dt, c.post ? 3 : 10);

  const target = pickTarget(world, c, NADIR_RULES.shotRangePx, (e) => {
    if (!covers) return Math.hypot(e.x - c.x, e.y - c.y);
    const behind = Math.cos(Math.atan2(e.y - patron.y, e.x - patron.x) - patron.aimAngle) < -0.2;
    return Math.hypot(e.x - patron.x, e.y - patron.y) - (behind ? 160 : 0);
  });
  c.blindSec = target ? 0 : c.blindSec + dt;
  if (!target) return;
  c.facing = Math.atan2(target.y - c.y, target.x - c.x);
  if (c.shotTimer > 0) return;
  c.shotTimer = NADIR_RULES.shotEverySec;
  if (!payNadir(world, patron)) {
    say(world, st, 'nadir', patron.unlockedWeapons.some((w) => getWeaponCalibre(w)) ? 'dry' : 'spent');
    return;
  }
  const hits = c.shots % NADIR_RULES.missEvery !== oddShot(world, 'nadir', NADIR_RULES.missEvery);
  shoot(world, c, patron, target, NADIR_RULES.shotDamage, hits);
  if (c.streak === NADIR_RULES.missEvery - 1) say(world, st, 'nadir', 'eight');
}

/** Between you and the nearest of them while you hold a medkit to your arm; if not, in their place. */
function standPlace(world: World, c: CompanionEntity, patron: PlayerEntity, { foes, floor }: Fight, angle: number): Vec2 {
  const foe = nearestTo(patron, foes);
  if (foe && isPlayerChannelingMedkit(world, patron.slot)) {
    return beside(world, floor, patron, Math.atan2(foe.y - patron.y, foe.x - patron.x), 38);
  }
  const out = wayOut(world, floor, c, foes);
  if (out) return out;
  return beside(world, floor, patron, angle, COMPANIONS[c.id].followPx);
}

function tickAnhel(world: World, c: CompanionEntity, patron: PlayerEntity, fight: Fight, dt: number): void {
  const { st, floor, foes } = fight;
  if (c.lit && isLanternOut()) {
    c.lit = false;
    say(world, st, 'anhel', 'unlit');
  }
  c.names = c.lit && getNarrativeMemory().restedNames.length > 0;
  const foe = nearestTo(patron, foes);
  // Behind you: the far side of whoever comes first.
  walkTo(world, floor, c, standPlace(world, c, patron, fight, foe ? Math.atan2(patron.y - foe.y, patron.x - foe.x) : patron.aimAngle + Math.PI * 0.85), patron, dt);
  if (c.lit && world.runtime.risingCorpses.some((b) => Math.hypot(b.x - c.x, b.y - c.y) <= ANHEL_RULES.beatReachPx)) say(world, st, 'anhel', c.names ? 'beat' : 'named');
  if (isRainyRoom(world) && foes.length === 0) say(world, st, 'anhel', 'rain');
}

function tickLeal(world: World, c: CompanionEntity, patron: PlayerEntity, fight: Fight, dt: number): void {
  const { st, floor } = fight;
  walkTo(world, floor, c, standPlace(world, c, patron, fight, patron.aimAngle + Math.PI * 0.72), patron, dt);
  if (isRainyRoom(world)) say(world, st, 'goran_leal', 'filter');
  if (c.shotTimer > 0 || fight.holdsFire) return;
  const target = pickTarget(world, c, LEAL_RULES.shotRangePx, (e) => Math.hypot(e.x - c.x, e.y - c.y));
  if (!target) return;
  c.shotTimer = LEAL_RULES.shotEverySec;
  shoot(world, c, patron, target, LEAL_RULES.shotDamage, c.shots % LEAL_RULES.hitsOneOf === oddShot(world, 'goran_leal', LEAL_RULES.hitsOneOf));
}

/** The name on a body, for whoever stands in the light of his lantern. The list is his, so the same body keeps its name. */
export function anhelNameOf(seed: string, corpseId: number): string {
  return ANHEL_LIST[new SeededRng(`${seed}:anhel:${corpseId}`).int(0, ANHEL_LIST.length - 1)];
}

/** Host/solo tick, once per step. */
export function updateCompanions(world: World, dt: number): void {
  const region = world.runtime.worldRegion;
  if (world.netRole === 'client' || dt <= 0 || !region || !getWorldCampaignContext(world).inCampaignExpedition) return;
  if (!areCompanionsHere(world)) return;
  const floor = getActiveSectorLookup(world);
  const st = floor && syncWithStory(world, region.regionId, region.activeSectorId);
  if (!st) return;
  st.field = st.field.filter((c) => COMPANIONS[c.id].regions.includes(region.regionId));
  if (region.regionId === COMPANION_CHOICE_REGION && !isRefuge(region.activeSectorId) && st.waiting.includes('goran_leal') && st.said.includes('goran_leal:toll')) {
    say(world, st, 'goran_leal', 'unpaid');
  }
  const foes = world.enemies.filter(isFairTarget);
  // Between two fights of the same room they get their breath back, as Ilsa and Teo do between two rooms.
  const isCalm = !region.activeEncounterZoneId && !world.enemies.some((e) => !e.dying && e.hp > 0);
  if (isCalm && atWar.has(st)) refillSquadAllyForRoom(world);
  if (isCalm) atWar.delete(st);
  else atWar.add(st);
  const fight: Fight = { floor, foes, st, holdsFire: isDuelRoom(world) };
  for (const c of st.field) {
    c.prevX = c.x;
    c.prevY = c.y;
    if (c.tracer && (c.tracer.timer -= dt) <= 0) c.tracer = null;
    c.shotTimer = Math.max(0, c.shotTimer - dt);
    const patron = patronOf(world, c);
    if (!patron || c.wound.state !== 'active') continue;
    if (c.id === 'nadir') tickNadir(world, c, patron, fight, dt);
    else if (c.id === 'anhel') tickAnhel(world, c, patron, fight, dt);
    else tickLeal(world, c, patron, fight, dt);
  }
}
