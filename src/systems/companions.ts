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
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import { CENIZAS_REFUGE_IDS } from '../core/worldRegion/act4CenizasLoader';
import { AMMO_KINDS, getWeaponCalibre } from '../data/ammoTable';
import {
  ANHEL_LIST, ANHEL_RULES, COMPANION_CHOICE_REGION, COMPANION_IDS, COMPANION_LINES, COMPANION_RULES as RULES, COMPANIONS,
  LEAL_RULES, NADIR_RULES, type CompanionId,
} from '../data/companions';
import { ANHEL_LINES, LANTERN_OUT_MARK, TOWER_BREAK } from '../data/breakingPoints';
import { isDescentRoom } from '../data/descent';
import { SeededRng } from '../engine/SeededRng';
import { getPlayerAmmo } from './ammo';
import { forgetWay, walkFloor, type Floor } from './allyWalk';
import { isCompanionLost, loseCompanion } from './companionFate';
import { areCompanionsHere, createCompanion, createCompanionRunState, type CompanionEntity, type CompanionRunState } from './companionTypes';
import { isRainingOn, isRainyRoom } from './corrosiveRain';
import { isDuelRoom } from './duelState';
import { getLine } from './lineSoldierTypes';
import { isEchoWavering } from './echoWavering';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { isEnemyAutoTargetable } from './enemyTargetability';
import { getPlayerMedkitState, isPlayerChannelingMedkit } from './medkitSystem';
import { canStand, cellOf, centreOf, reachFrom, WALKABLE } from './regionPaths';
import { getRegionSolids } from './regionSolids';
import { refillSquadAllyForRoom } from './squadAllyWounds';
import { isOnStage, takeStageSpot } from '../core/narrative/stagedScenes';
import { getStoryFigures } from './story/storyBeatDriver';
import { interruptStoryLines, queueStoryLines, type StoryLine } from './story/storyLinePlayer';
import { isTruceHeld } from './truceState';
import { getMagazineSize } from './weapons/weaponMounts';
import { findWalkableSectorPosition, getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';

/** What each one is about to do. Worked out again after a save, so it is not part of the run. */
interface Steps {
  slot: number;
  lookSec: number;
}
const steps = new WeakMap<CompanionEntity, Steps>();

function stepsOf(c: CompanionEntity): Steps {
  let s = steps.get(c);
  if (!s) steps.set(c, (s = { slot: -1, lookSec: 0 }));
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

/** For good once the nine are relieved, and for an outing when you ask him to. */
const isLanternOut = (world: World): boolean => hasStoryFact(getNarrativeMemory(), 'act4.watch.relieved') || hasRegionMark(world.runtime.worldRegion, LANTERN_OUT_MARK);
const isRefuge = (sectorId: string): boolean => (CENIZAS_REFUGE_IDS as readonly string[]).includes(sectorId);

function bring(world: World, st: CompanionRunState, id: CompanionId, at: Readonly<Vec2>): void {
  const c = createCompanion(id, at, getNarrativeMemory().bandagedAllies.includes(id));
  // Called back from a refuge, the bandage is no news.
  if (st.said.includes(`${id}:came`)) c.wound.returnLinePending = false;
  else st.said.push(`${id}:came`);
  c.lit = id === 'anhel' && !isLanternOut(world);
  st.field.push(c);
}

/** Where the scene that brought them has them standing, or beside the first of the squad. */
function arrivalSpot(world: World, id: CompanionId, index: number): Vec2 {
  const figure = takeStageSpot(world, id) ?? getStoryFigures(world).find((f) => f.id === id);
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
    if (isOnStage(world, id) || st.retired.includes(id) || st.waiting.includes(id) || st.field.some((c) => c.id === id)) continue;
    const charges = id === 'goran_leal' && isRefuge(sectorId);
    if (charges || st.field.length >= RULES.maxInField) st.waiting.push(id);
    else bring(world, st, id, arrivalSpot(world, id, st.field.length));
  }
  return world.runtime.companions;
}

/** Somebody who had gone for the rest of the outing comes back to this room with whatever they have left. */
export function bringBack(world: World, id: CompanionId, at: Readonly<Vec2>): boolean {
  const st = world.runtime.companions;
  if (!st || !st.retired.includes(id) || st.field.length >= RULES.maxInField || isCompanionLost(getNarrativeMemory(), id)) return false;
  st.retired = st.retired.filter((other) => other !== id);
  bring(world, st, id, at);
  return true;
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
    forgetWay(c);
  });
}

/** Coming into a room, as opposed to resuming a save in the middle of one. */
export function enterRoomWithCompanions(world: World): void {
  const st = world.runtime.companions;
  if (!st || world.netRole === 'client') return;
  st.stand = null;
  // He said that he was staying.
  if (st.field.some((c) => c.id === 'anhel' && c.stands)) {
    loseCompanion(world, 'anhel');
    interruptStoryLines(world, [{ speaker: 'narrator', text: ANHEL_LINES.gone }, { speaker: 'anhel', text: ANHEL_LINES.last }]);
  }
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

const WALK = { speedPx: RULES.walkSpeedPx, pathEverySec: RULES.pathEverySec, lostSec: RULES.lostSec } as const;

/** Goes to a place by the floor. Cut off from it, they come back beside whoever they cover and look for another place. */
function walkTo(world: World, floor: Floor, c: CompanionEntity, to: Vec2, patron: PlayerEntity, dt: number, stopPx = 10): void {
  if (walkFloor(world, floor, c, to, { x: patron.x, y: patron.y + 14 }, WALK, dt, stopPx)) c.post = null;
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
export function isFairTarget(e: EnemyEntity): boolean {
  return e.hp > 0 && isEnemyAutoTargetable(e) && !e.echoName && !e.fallenEchoAllyId && !isEchoWavering(e) && !isTruceHeld(e) &&
    !(e.isBoss && e.hp <= e.maxHp * RULES.bossShareLeft);
}

export function pickTarget(world: World, c: Readonly<Vec2>, rangePx: number, costOf: (e: EnemyEntity) => number): EnemyEntity | null {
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

/** Up there she sees over every wall, the rain falls on her and everybody knows where she is. It is your ammunition. */
function tickTower(world: World, c: CompanionEntity, patron: PlayerEntity, { floor, foes, st }: Fight, tower: Vec2, dt: number): void {
  c.post = null;
  c.up = Math.hypot(tower.x - c.x, tower.y - c.y) <= 12;
  if (!c.up) {
    walkTo(world, floor, c, tower, patron, dt, 4);
    return;
  }
  Object.assign(c, { vx: 0, vy: 0 });
  const target = nearestTo(patron, foes);
  if (!target) return;
  c.facing = Math.atan2(target.y - c.y, target.x - c.x);
  if (c.shotTimer > 0) return;
  c.shotTimer = NADIR_RULES.shotEverySec;
  // You asked her to stay: what she fires from now on is hers, and she does not miss.
  if (getLine(world)?.towerBreak?.asked) {
    c.shotTimer *= TOWER_BREAK.askedCadence;
    shoot(world, c, patron, target, NADIR_RULES.shotDamage, true);
    return;
  }
  if (!payNadir(world, patron)) {
    say(world, st, 'nadir', patron.unlockedWeapons.some((w) => getWeaponCalibre(w)) ? 'dry' : 'spent');
    return;
  }
  shoot(world, c, patron, target, NADIR_RULES.shotDamage, c.shots % NADIR_RULES.missEvery !== oddShot(world, 'nadir', NADIR_RULES.missEvery));
}

function tickNadir(world: World, c: CompanionEntity, patron: PlayerEntity, fight: Fight, dt: number): void {
  const { foes, floor, st } = fight;
  const tower = getLine(world)?.tower;
  if (tower) {
    tickTower(world, c, patron, fight, tower, dt);
    return;
  }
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
  // In the hole of the sergeant he goes nowhere, and where he goes from there is not yours to say.
  if (st.stand && c.post) {
    c.names = c.lit;
    walkTo(world, floor, c, c.post, patron, dt, 4);
    return;
  }
  if (c.lit && isLanternOut(world)) {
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
  const memory = getNarrativeMemory();
  st.field = st.field.filter((c) => COMPANIONS[c.id].regions.includes(region.regionId) && !isCompanionLost(memory, c.id));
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
    c.up = c.up && c.wound.state === 'active' && Boolean(getLine(world)?.tower);
    const patron = patronOf(world, c);
    if (!patron || c.wound.state !== 'active') continue;
    if (c.id === 'nadir') tickNadir(world, c, patron, fight, dt);
    else if (c.id === 'anhel') tickAnhel(world, c, patron, fight, dt);
    else tickLeal(world, c, patron, fight, dt);
  }
}
