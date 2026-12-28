/**
 * The minute of the truce (`docs/design/VISION.md`): once Teru is shot or Ithe is lost, the soldiers of the Tide stand
 * in a ring with the player and both armies fight what comes out of the mud. Then each one goes back to their side.
 *
 * Solo only. `truceSystem.ts` runs the clock and calls `tickTogether`, `stepTruceActor` moves the soldiers with
 * `stepTogetherActor`, and the enemy loop asks `huntTruceSoldier` whom a Levantado is after.
 */
import type { TruceHold } from '../core/factionTypes';
import type { EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { clampEntityToArena, findSafeArenaPosition } from '../core/world/worldGeometry';
import { FEEL } from '../data/feel';
import { CORPSE_RULES } from '../data/levantados';
import { TRUCE_TEXTS, TRUCE_TOGETHER as RULES } from '../data/truce';
import { FIGURE_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { ENEMY_CONFIGS } from '../entities/Enemy';
import { tossAmmo } from './ammoDrops';
import { hasBeatingCorpses, isLevantado } from './corpseRising';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { computeObstacleAwareSteerAngle, hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { collideWithRoom, dieQuietly, lookAt, moveTowards, reached, releaseAll, say } from './truceActors';
import { activeTruce, distance, isTruceFighter, TRUCE_EPSILON, type TruceRunState } from './truceState';

/** Cosine of a turn too sharp for anybody who is walking somewhere. */
const TURNED_BACK = -0.5;
/** Share of a step below which he is not getting anywhere. */
const NO_PROGRESS = 0.05;

const isLivingLevantado = (e: EnemyEntity): boolean => !e.dying && isLevantado(e);

/** In order of id, which is also their order in the ring. */
function listFighters(world: World): EnemyEntity[] {
  return world.enemies.filter((e) => isTruceFighter(world, e)).sort((a, b) => a.id - b.id);
}

function nearestTo(at: Vec2, soldiers: readonly EnemyEntity[]): EnemyEntity | undefined {
  let best: EnemyEntity | undefined;
  for (const e of soldiers) if (!best || distance(e, at) < distance(best, at)) best = e;
  return best;
}

// ---------------------------------------------------------------- the minute

function formRing(world: World, t: TruceRunState, fighters: readonly EnemyEntity[]): void {
  const centre = { x: 0, y: 0 };
  for (const e of fighters) {
    centre.x += e.x / fighters.length;
    centre.y += e.y / fighters.length;
  }
  const rally = findSafeArenaPosition(world.room, (world.player.x + centre.x) / 2, (world.player.y + centre.y) / 2);
  t.rally = rally;
  fighters.forEach((e, i) => {
    if (!e.truceHold) return;
    const angle = (i / fighters.length) * Math.PI * 2;
    e.truceHold.post = findSafeArenaPosition(
      world.room, rally.x + Math.cos(angle) * RULES.ringRadiusPx, rally.y + Math.sin(angle) * RULES.ringRadiusPx, e.radius,
    );
    e.truceHold.shotTimer = (i % 4) * RULES.shotStaggerSec;
    e.angle = steer(world, e, e.truceHold.post);
  });
}

function bodyFits(world: World): boolean {
  const beating = world.runtime.risingCorpses;
  if (beating.filter((c) => !c.risenAs).length >= CORPSE_RULES.maxBeating) return false;
  return beating.length + world.enemies.filter(isLivingLevantado).length < RULES.maxRisenAtOnce;
}

function layBody(world: World, archetype: EnemyArchetype, at: Vec2, angle: number): void {
  const { radius, baseHp, baseSpeed } = ENEMY_CONFIGS[archetype];
  world.runtime.risingCorpses.push({
    id: world.allocId(), archetype, x: at.x, y: at.y, angle, radius, isElite: false, elapsed: 0, maxHp: baseHp, baseSpeed,
  });
  world.addFloorDecal(at.x, at.y, 'crack', FIGURE_HEX.hollow, 22, 0.45);
  world.spawnParticles(at.x, at.y, FIGURE_HEX.hollow, 8, 120);
}

/** Old bodies the mud gives back around the ring. The one that does not fit is left out, never delayed. */
function raiseWave(world: World, rally: Vec2, wave: number, fighters: readonly EnemyEntity[]): void {
  const rng = new SeededRng(`${world.seed}:truce_together:${world.room.roomNumber}:${wave}`);
  const { bodies } = RULES.waves[wave];
  const anchors: readonly Vec2[] = [world.player, ...fighters];
  const turn = rng.range(0, Math.PI * 2);
  bodies.forEach((archetype, i) => {
    const angle = turn + (i / bodies.length) * Math.PI * 2;
    const far = rng.range(RULES.bodyMinRadiusPx, RULES.bodyMaxRadiusPx);
    const fallAngle = rng.range(0, Math.PI * 2);
    if (!bodyFits(world)) return;
    // Inside the room first: the clearance has to hold where the body really is.
    const wanted = findSafeArenaPosition(world.room, rally.x + Math.cos(angle) * far, rally.y + Math.sin(angle) * far, 24);
    layBody(world, archetype, ensureSafeSpawnClearance(world.room, wanted, anchors, RULES.bodyClearancePx), fallAngle);
  });
}

function tickMoments(world: World, t: TruceRunState, fighters: readonly EnemyEntity[]): void {
  const beside = nearestTo(world.player, fighters);
  if (!t.saidBehind && reached(t.clock, RULES.behindAtSec)) {
    t.saidBehind = true;
    if (beside) say(world, beside, TRUCE_TEXTS.behind, RULES.behindVisibleSec);
  }
  if (!t.saidTogetherRadio && reached(t.clock, RULES.radioAtSec)) {
    t.saidTogetherRadio = true;
    world.bus.emit('act1RoomCue', { cue: 'act1_truce_together' });
  }
  if (!t.tossedAmmo && reached(t.clock, RULES.tossAtSec)) {
    t.tossedAmmo = true;
    if (beside) tossAmmo(world, beside, world.player, RULES.tossSpeed);
  }
}

/** The minute is over: the ones who are left go back to their side, and what is still up belongs to the player. */
function part(world: World, t: TruceRunState, fighters: readonly EnemyEntity[]): void {
  // When Yhara is there the last word is hers (`yharaSystem.ts`).
  const last = world.runtime.yhara ? undefined : nearestTo(world.player, fighters);
  if (last) say(world, last, TRUCE_TEXTS.farewell, RULES.farewellVisibleSec);
  for (const e of world.enemies) {
    delete e.truceGrab;
    if (!e.truceHold) continue;
    delete e.truceHold.post;
    delete e.truceHold.shotTimer;
    delete e.truceHold.shot;
  }
  t.phase = 'aftermath';
  t.clock = 0;
  if (t.contactClock !== null) t.contactClock = 0;
}

/** One step of the minute, once its clock has moved. `struck` says that the player has just hit one of them on purpose. */
export function tickTogether(world: World, t: TruceRunState, dt: number, struck: boolean): void {
  t.strikes = struck ? t.strikes + 1 : Math.max(0, t.strikes - dt / RULES.strikeForgetSec);
  if (reached(t.strikes, RULES.strikeLimit)) {
    releaseAll(world, t);
    return;
  }
  const fighters = listFighters(world);
  if (!t.rally && fighters.length > 0 && reached(t.clock, RULES.formFromSec)) formRing(world, t, fighters);
  tickMoments(world, t, fighters);
  while (t.rally && t.nextWave < RULES.waves.length && reached(t.clock, RULES.waves[t.nextWave].atSec)) {
    raiseWave(world, t.rally, t.nextWave, fighters);
    t.nextWave += 1;
  }
  const isWon = t.nextWave >= RULES.waves.length && !hasBeatingCorpses(world) && !world.enemies.some(isLivingLevantado);
  if (fighters.length === 0 || isWon || reached(t.clock, RULES.lengthSec)) part(world, t, fighters);
}

// ---------------------------------------------------------------- the soldiers

/** Reyes, Teru and Ithe have a name in this room: whoever has to put them down is the player. */
function isFairTarget(t: TruceRunState, e: EnemyEntity): boolean {
  if (!isLivingLevantado(e) || e.risenAs) return false;
  return e.risenFromCorpseId !== t.teruBodyId && e.risenFromCorpseId !== t.itheEnemyId;
}

/** Whom one of the Tide shoots from `from`. Yhara chooses the same way. */
export function findTruceTarget(world: World, t: TruceRunState, from: Vec2): EnemyEntity | undefined {
  const solids = getRoomSolids(world);
  return nearestTo(from, world.enemies.filter((e) =>
    isFairTarget(t, e) && distance(e, from) <= RULES.shotRangePx && hasClearLineOfSight(solids, from.x, from.y, e.x, e.y)));
}

/** A shot of the Tide that has already found its target. */
export function hitTruceTarget(world: World, from: Vec2, target: EnemyEntity, damage: number): void {
  world.bus.emit('truceShot', { x: from.x });
  // Straight to the health, not through `damageEnemy`: nothing they do counts for the player.
  target.hp -= damage;
  target.hitFlashTimer = FEEL.hitFlash.enemySec;
  if (target.hp > 0) return;
  const far = distance(from, target) || 1;
  finalizeEnemyDeath(world, target, damage, (target.x - from.x) / far, (target.y - from.y) / far);
}

function shoot(world: World, soldier: EnemyEntity, target: EnemyEntity): void {
  if (!soldier.truceHold) return;
  soldier.truceHold.shot = { toX: target.x, toY: target.y, timer: RULES.shotTracerSec };
  hitTruceTarget(world, soldier, target, RULES.shotDamage);
}

/** Whoever squeezes him keeps the place where he stands. */
function isGrabbed(world: World, soldier: EnemyEntity): boolean {
  return world.enemies.some((e) => !e.dying && e.truceGrab !== undefined && distance(e.truceGrab, soldier) < TRUCE_EPSILON);
}

/** Heading to `to` around the room. Each one always prefers the same side, so nobody hesitates at a corner. */
const steer = (world: World, e: EnemyEntity, to: Vec2): number =>
  computeObstacleAwareSteerAngle(getRoomSolids(world), e.x, e.y, to.x, to.y, e.radius, e.id % 2 === 0 ? 1 : -1);

function walkToPost(world: World, e: EnemyEntity, held: TruceHold, dt: number): void {
  const { post } = held;
  if (!post) return;
  const left = distance(e, post);
  if (left < TRUCE_EPSILON) return;
  const from = { x: e.x, y: e.y };
  const angle = steer(world, e, post);
  const isTrembling = Math.cos(angle - e.angle) < TURNED_BACK;
  e.angle = angle;
  moveTowards(e, { x: e.x + Math.cos(angle) * left, y: e.y + Math.sin(angle) * left }, RULES.walkSpeed, dt);
  collideWithRoom(world, e);
  clampEntityToArena(e, world.room);
  // Caught at a corner he would push against it for the whole minute: this is his place now.
  if (isTrembling || distance(from, e) < RULES.walkSpeed * dt * NO_PROGRESS) held.post = { x: e.x, y: e.y };
}

/** Moves one held soldier during the minute. Teru and Ithe stay as they are. */
export function stepTogetherActor(world: World, t: TruceRunState, e: EnemyEntity, dt: number): void {
  const held = e.truceHold;
  if (!held || !t.rally || !isTruceFighter(world, e)) return;
  if (held.shot) {
    held.shot.timer -= dt;
    if (held.shot.timer <= TRUCE_EPSILON) delete held.shot;
  }
  if (!isGrabbed(world, e)) walkToPost(world, e, held, dt);
  const target = findTruceTarget(world, t, e);
  lookAt(e, target ?? { x: e.x * 2 - t.rally.x, y: e.y * 2 - t.rally.y });
  if (!target) return;
  // It only runs with somebody to shoot, so the ring never fires as one.
  held.shotTimer = (held.shotTimer ?? 0) - dt;
  if (held.shotTimer > TRUCE_EPSILON) return;
  held.shotTimer = RULES.shotEverySec;
  shoot(world, e, target);
}

// ---------------------------------------------------------------- the Levantados

function soldierToHunt(world: World, e: EnemyEntity, target: Vec2): EnemyEntity | undefined {
  if (activeTruce(world)?.phase !== 'together' || !isLevantado(e) || e.risenAs || e.attackState !== 'idle') return undefined;
  const soldier = nearestTo(e, listFighters(world));
  return soldier && distance(e, soldier) < RULES.huntRatio * distance(e, target) ? soldier : undefined;
}

/**
 * A Levantado goes for the nearest soldier instead of its `target`, holds him and squeezes. Returns true when this
 * step was that and its archetype has nothing else to do.
 */
export function huntTruceSoldier(world: World, e: EnemyEntity, target: Vec2, dt: number, chillMult: number): boolean {
  const soldier = soldierToHunt(world, e, target);
  if (!soldier) {
    if (e.truceGrab) delete e.truceGrab;
    return false;
  }
  if (distance(e, soldier) > e.radius + soldier.radius + RULES.grabReachPx) {
    delete e.truceGrab;
    e.angle = steer(world, e, soldier);
    e.vx = Math.cos(e.angle) * e.speed * chillMult;
    e.vy = Math.sin(e.angle) * e.speed * chillMult;
    return true;
  }
  e.angle = Math.atan2(soldier.y - e.y, soldier.x - e.x);
  e.vx = 0;
  e.vy = 0;
  const sec = (e.truceGrab?.sec ?? 0) + dt;
  const squeezes = reached(sec, RULES.grabEverySec);
  e.truceGrab = { x: soldier.x, y: soldier.y, sec: squeezes ? 0 : sec };
  if (!squeezes) return true;
  soldier.hp -= RULES.grabDamage;
  soldier.hitFlashTimer = FEEL.hitFlash.enemySec;
  if (soldier.hp <= 0) {
    dieQuietly(world, soldier);
    delete e.truceGrab;
  }
  return true;
}
