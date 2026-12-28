/**
 * Yhara Dal (`docs/design/HISTORIA.md`) commands the Tide, and Teru is her brother. When he stands up she walks in from
 * the far side, silences the rifles with one word and kneels in front of him. Then she answers what the player did: she
 * fights beside them and says goodbye, or she orders fire.
 *
 * Solo only. She is not an `EnemyEntity`: nothing can hurt her, block her or hunt her. She depends on the truce and
 * touches it in two places: an attack on her becomes its `pendingHit`, and `part` keeps quiet when she is there.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { clampEntityToArena, findSafeArenaPosition } from '../core/world/worldGeometry';
import { TRUCE_RULES, TRUCE_TOGETHER } from '../data/truce';
import { WEAPON_META_MAP } from '../data/weapons';
import { YHARA_RULES as RULES, YHARA_TEXTS } from '../data/yhara';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { computeObstacleAwareSteerAngle, hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { collideWithRoom, reached, say } from './truceActors';
import { activeTruce, distance, farthestWall, TRUCE_EPSILON, type TruceRunState } from './truceState';
import { findTruceTarget, hitTruceTarget } from './truceTogether';
import { createYharaRunState, type YharaManner, type YharaRunState } from './yharaState';

/** Nearer than this she has arrived. */
const ARRIVED_PX = 2;
/** Share of a step below which she is not getting anywhere. */
const NO_PROGRESS = 0.05;
/** Cosine of a turn too sharp for anybody who is walking somewhere, as for the soldiers of the ring. */
const TURNED_BACK = -0.5;

const angleTo = (from: Vec2, to: Vec2): number => Math.atan2(to.y - from.y, to.x - from.x);

/** The point `far` px from `from` in the direction of `towards`; straight up when both are the same spot. */
function pointTowards(from: Vec2, towards: Vec2, far: number): Vec2 {
  const gap = distance(from, towards);
  if (gap < TRUCE_EPSILON) return { x: from.x, y: from.y - far };
  return { x: from.x + ((towards.x - from.x) / gap) * far, y: from.y + ((towards.y - from.y) / gap) * far };
}

const findTeru = (world: World, t: TruceRunState): Vec2 | undefined => world.enemies.find((e) => e.id === t.teruEnemyId);

// ---------------------------------------------------------------- how she moves

function halt(y: YharaRunState): void {
  y.vx = 0;
  y.vy = 0;
}

/** One step around the room. Returns true when there is no more way to walk: she is there, or something stops her. */
function walk(world: World, y: YharaRunState, to: Vec2, speed: number, dt: number): boolean {
  const left = distance(y, to);
  if (left < ARRIVED_PX) return true;
  const from = { x: y.x, y: y.y };
  y.facing = computeObstacleAwareSteerAngle(getRoomSolids(world), y.x, y.y, to.x, to.y, y.radius, 1);
  y.vx = Math.cos(y.facing) * speed;
  y.vy = Math.sin(y.facing) * speed;
  const step = Math.min(left, speed * dt);
  y.x += Math.cos(y.facing) * step;
  y.y += Math.sin(y.facing) * step;
  collideWithRoom(world, y);
  clampEntityToArena(y, world.room);
  return distance(y, to) < ARRIVED_PX || distance(from, y) < speed * dt * NO_PROGRESS;
}

// ---------------------------------------------------------------- she walks in and kneels

function appear(world: World, t: TruceRunState): void {
  const teru = findTeru(world, t);
  if (!teru) return;
  const { x, y: top } = farthestWall(world);
  const y = createYharaRunState(x, top);
  clampEntityToArena(y, world.room);
  y.prevX = y.x;
  y.prevY = y.y;
  // Behind him as the player sees him, never between them.
  const behind = pointTowards(teru, { x: teru.x * 2 - world.player.x, y: teru.y * 2 - world.player.y }, RULES.standOffPx);
  y.post = findSafeArenaPosition(world.room, behind.x, behind.y);
  y.speed = Math.max(RULES.minSpeed, Math.min(RULES.maxSpeed, distance(y, y.post) / RULES.arriveInSec));
  y.seenShots = world.shotsFired;
  y.facing = angleTo(y, teru);
  world.runtime.yhara = y;
}

/** The line of the aim crosses a body of `radius` at `at`. */
function isAimedAt(world: World, at: Vec2, radius: number): boolean {
  const off = angleTo(world.player, at) - world.player.aimAngle;
  const wide = Math.atan2(radius + RULES.aimMarginPx, distance(world.player, at));
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= wide;
}

/** She has no body for weapons, so the aim of an attack made this very tick says whether it was for her. */
function isAttacked(world: World, t: TruceRunState, y: YharaRunState): boolean {
  const { player } = world;
  if (t.attackAgeSec !== 0 || !reached(t.clock, TRUCE_RULES.decideFromSec)) return false;
  const shoots = world.shotsFired > y.seenShots && !WEAPON_META_MAP[player.activeWeapon].isMeleeWeapon;
  const far = distance(player, y);
  if (far > (shoots ? RULES.shotReachPx : RULES.bladeReachPx) + y.radius || !isAimedAt(world, y, y.radius)) return false;
  if (!hasClearLineOfSight(getRoomSolids(world), player.x, player.y, y.x, y.y)) return false;
  return !world.enemies.some((e) => !e.dying && distance(player, e) < far && isAimedAt(world, e, e.radius));
}

function tickCeasefire(world: World, t: TruceRunState, y: YharaRunState, dt: number): void {
  y.fade = Math.min(1, y.clock / RULES.fadeInSec);
  if (!y.saidHalt && reached(y.clock, RULES.haltAtSec)) {
    y.saidHalt = true;
    say(world, y, YHARA_TEXTS.halt, RULES.haltVisibleSec);
  }
  if (y.phase === 'arriving') {
    const isThere = !y.post || walk(world, y, y.post, y.speed, dt);
    if (isThere || reached(y.clock, RULES.kneelBySec)) y.phase = 'kneeling';
  }
  if (y.phase === 'kneeling') {
    halt(y);
    const teru = findTeru(world, t);
    if (teru) y.facing = angleTo(y, teru);
  }
  if (isAttacked(world, t, y)) t.pendingHit ??= 'marea';
}

// ---------------------------------------------------------------- the minute

function tickBeside(world: World, t: TruceRunState, y: YharaRunState, dt: number): void {
  if (y.phase !== 'beside') {
    y.phase = 'beside';
    y.post = null;
  }
  if (!y.joinedRing && t.rally) {
    y.joinedRing = true;
    const place = pointTowards(t.rally, y, RULES.ringRadiusPx);
    y.post = findSafeArenaPosition(world.room, place.x, place.y);
  }
  if (y.post) {
    const { vx, vy } = y;
    const isThere = walk(world, y, y.post, RULES.ringSpeed, dt);
    // Caught at a corner she would tremble there for the whole minute: this is her place now.
    const isTrembling = vx * y.vx + vy * y.vy < TURNED_BACK * RULES.ringSpeed ** 2;
    if (isThere || isTrembling) y.post = null;
  }
  if (!y.post) halt(y);

  const target = findTruceTarget(world, t, y);
  if (!target) {
    if (!y.post) y.facing = angleTo(y, world.player);
    return;
  }
  y.facing = angleTo(y, target);
  y.shotTimer -= dt;
  if (y.shotTimer > TRUCE_EPSILON) return;
  y.shotTimer = RULES.shotEverySec;
  y.tracer = { fromX: y.x, fromY: y.y, toX: target.x, toY: target.y, timer: RULES.shotTracerSec };
  hitTruceTarget(world, y, target, RULES.shotDamage);
}

// ---------------------------------------------------------------- the way out

function mannerOf(t: TruceRunState): YharaManner {
  if (t.phase === 'aftermath') return 'farewell';
  return t.outcome === 'broken' || reached(t.strikes, TRUCE_TOGETHER.strikeLimit) ? 'fire' : 'quiet';
}

function startLeaving(world: World, t: TruceRunState, y: YharaRunState): void {
  y.phase = 'leaving';
  y.manner = mannerOf(t);
  y.clock = 0;
  y.post = null;
  y.tracer = null;
  halt(y);
  if (y.manner === 'farewell') {
    const { teru_shot, watched } = YHARA_TEXTS.farewell;
    say(world, y, t.outcome === 'teru_shot' ? teru_shot : watched, RULES.farewellVisibleSec);
  } else if (y.manner === 'fire') {
    say(world, y, YHARA_TEXTS.fire, RULES.fireVisibleSec);
  }
}

function tickLeaving(world: World, y: YharaRunState, dt: number): void {
  const way = y.manner === 'fire'
    ? { stillSec: 0, speed: RULES.fireSpeed, totalSec: RULES.fireLeaveSec, fadeSec: RULES.fireFadeSec }
    : {
      stillSec: TRUCE_RULES.stillSec,
      speed: TRUCE_RULES.withdrawSpeed,
      totalSec: TRUCE_RULES.stillSec + TRUCE_RULES.withdrawSec,
      fadeSec: TRUCE_RULES.fadeSec,
    };
  if (reached(y.clock, way.totalSec)) {
    world.runtime.yhara = null;
    return;
  }
  // Never brighter than she was: she may have been told to go while she was still coming in.
  y.fade = Math.min(y.fade, (way.totalSec - y.clock) / way.fadeSec);
  if (!reached(y.clock, way.stillSec)) {
    y.facing = angleTo(y, world.player);
    return;
  }
  y.post ??= farthestWall(world);
  walk(world, y, y.post, way.speed, dt);
}

// ---------------------------------------------------------------- the tick

/** Solo tick, right after Reyes and the truce, so she always sees what has just been decided there. */
export function updateYharaSystem(world: World, dt: number): void {
  const y = world.runtime.yhara;
  if (y) {
    y.prevX = y.x;
    y.prevY = y.y;
  }
  if (dt <= 0 || world.netRole !== 'solo' || world.players.length !== 1 || world.allPlayersDown()) return;
  const t = activeTruce(world);
  if (!t || t.phase === 'reserved' || t.phase === 'war' || t.phase === 'beating') {
    world.runtime.yhara = null;
    return;
  }
  if (!y) {
    // Only on the tick he stands up: she never comes late.
    if (t.phase === 'ceasefire' && t.clock < TRUCE_EPSILON) appear(world, t);
    return;
  }
  if (y.tracer) {
    y.tracer.timer -= dt;
    if (y.tracer.timer <= TRUCE_EPSILON) y.tracer = null;
  }
  y.clock += dt;
  if (y.phase === 'leaving') tickLeaving(world, y, dt);
  else if (t.phase === 'aftermath' || t.phase === 'done') startLeaving(world, t, y);
  else if (t.phase === 'together') tickBeside(world, t, y, dt);
  else tickCeasefire(world, t, y, dt);
  y.seenShots = world.shotsFired;
}
