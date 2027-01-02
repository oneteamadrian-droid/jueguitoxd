/**
 * La Última Guardia. The door closes by hand, from inside, in eleven minutes. Three posts, a wheel that wants somebody
 * at it, and your people, who shoot, get tired and fall. Between one and three do not come back; if nobody has died,
 * the last bolt is on the outside. Whoever dies here dies only in this ending.
 */
import type { EnemyEntity, Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { finalizeEnemyDeath } from '../../core/world/worldEnemyDeath';
import { ENDING_SPOTS, LAST_WATCH, LAST_WATCH_RULES as RULES } from '../../data/endings';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { FEEL } from '../../data/feel';
import { getRoomSolids } from '../enemyAI/squadTacticsBrain';
import { computeObstacleAwareSteerAngle } from '../enemyAI/tacticalGeometry';
import { isStoryTalking, queueStoryLines } from '../story/storyLinePlayer';
import { DOOR_ORDER, listDoorGuards, type DoorGuardId, type EndingMemory } from './endingRules';
import { makeActor, nextStep, walkActor, type EndingActor, type EndingState } from './endingState';

export const WATCH_STEP = { hold: 0, bolt: 1, call: 2 } as const;

/** In front of the door and at both sides, on floor in every plan. */
export const DOOR_POSTS: readonly Vec2[] = [{ x: 470, y: 600 }, { x: 440, y: 440 }, { x: 440, y: 800 }, { x: 540, y: 690 }, { x: 540, y: 510 }];
const SHORE_POSTS: readonly Vec2[] = [{ x: 330, y: 830 }, { x: 390, y: 890 }];
const HOLES: readonly Vec2[] = [{ x: 112, y: 330 }, { x: 112, y: 950 }, { x: 240, y: 300 }, { x: 240, y: 980 }];
/** Where they line up to be counted. */
const rollSpot = (i: number): Vec2 => ({ x: 420 + i * 62, y: 640 + (i % 2) * 14 });

const isGuard = (a: EndingActor): boolean => (DOOR_ORDER as readonly string[]).includes(a.id);
const isUp = (a: EndingActor): boolean => !a.down && !a.dead && a.shown > 0;
export const listGuards = (st: EndingState): EndingActor[] => st.cast.filter(isGuard);
const deaths = (st: EndingState): number => listGuards(st).filter((g) => g.dead).length;
/** Somebody always has to be left to answer. */
const maxDeaths = (st: EndingState): number => Math.min(RULES.maxDead, listGuards(st).length - 1);

export function startLastWatch(world: World, st: EndingState, memory: EndingMemory): void {
  const guards = listDoorGuards(memory).reverse();
  st.cast = guards.map((id, i) => makeActor(id, { x: 250 + i * 34, y: 640 }, { hp: RULES.guardHp, post: DOOR_POSTS[i], cool: 0.4 + i * 0.17 }));
  if (memory.activeRouteId === 'la_orilla') {
    st.cast.push(...SHORE_POSTS.map((post, i) => makeActor('sahri', { x: 200 + i * 40, y: 700 }, { hp: Infinity, post, cool: 0.6 + i * 0.3 })));
  }
  st.mem.wave = 0;
  queueStoryLines(world, [...LAST_WATCH.start, ...(memory.activeRouteId === 'la_orilla' ? [LAST_WATCH.shore] : [])]);
}

// ---------------------------------------------------------------- who comes

function sendWave(world: World, st: EndingState, index: number): void {
  const { door, floor } = RULES.waves[index];
  const rng = new SeededRng(`${world.seed}:puerta:${index}`);
  const alive = world.enemies.filter((e) => !e.dying).length;
  door.slice(0, Math.max(1, RULES.maxAlive - alive)).forEach((kind, i) => {
    const at = { x: ENDING_SPOTS.door.x + 12 + (i % 2) * 30, y: ENDING_SPOTS.door.y - 30 + i * 22 };
    world.enemies.push(createEnemy(world.allocId(), kind, at, 6, rng, { playerCount: world.players.length }));
  });
  for (let i = 0; i < floor; i++) {
    const hole = HOLES[(index + i) % HOLES.length];
    const archetype = i % 2 === 0 ? 'feinter' : 'swarmer';
    const { radius, baseHp, baseSpeed } = ENEMY_CONFIGS[archetype];
    world.runtime.risingCorpses.push({
      id: world.allocId(), archetype, x: hole.x + rng.range(-20, 20), y: hole.y + rng.range(-20, 20), angle: rng.range(0, 6.2), radius, isElite: false, elapsed: 0, maxHp: baseHp, baseSpeed,
    });
  }
  world.spawnParticles(ENDING_SPOTS.door.x, ENDING_SPOTS.door.y, '#6d6c6a', 14, 180);
  st.mem.wave = index + 1;
}

/** Whoever is nearer than the player gets the visit. Called by the enemy loop, one enemy at a time. */
export function huntDoorGuard(world: World, e: EnemyEntity, target: Vec2, dt: number, chillMult: number): boolean {
  const st = world.runtime.ending;
  if (st?.id !== 'lastwatch' || st.step !== WATCH_STEP.hold || world.netRole === 'client' || e.attackState !== 'idle') return false;
  let prey: EndingActor | null = null;
  let best = Math.hypot(target.x - e.x, target.y - e.y) * 0.9;
  for (const g of st.cast) {
    if (!isUp(g) || g.hp === Infinity) continue;
    const d = Math.hypot(g.x - e.x, g.y - e.y);
    if (d < best) [prey, best] = [g, d];
  }
  if (!prey) return false;
  if (best > e.radius + 16 + RULES.squeezeReachPx) {
    e.angle = computeObstacleAwareSteerAngle(getRoomSolids(world), e.x, e.y, prey.x, prey.y, e.radius, e.id % 2 === 0 ? 1 : -1);
    e.vx = Math.cos(e.angle) * e.speed * chillMult;
    e.vy = Math.sin(e.angle) * e.speed * chillMult;
    return true;
  }
  e.angle = Math.atan2(prey.y - e.y, prey.x - e.x);
  e.vx = 0;
  e.vy = 0;
  const sec = (e.truceGrab?.sec ?? 0) + dt;
  const hits = sec >= RULES.squeezeSec;
  e.truceGrab = { x: prey.x, y: prey.y, sec: hits ? 0 : sec };
  if (hits) hurt(world, st, prey, 1);
  return true;
}

function hurt(world: World, st: EndingState, g: EndingActor, amount: number): void {
  g.hp -= amount;
  if (g.hp > 0 || g.down || g.dead) return;
  g.hp = 0;
  g.down = true;
  g.moving = false;
  g.bleed = RULES.bleedSec;
  if (st.mem.warned) return;
  st.mem.warned = 1;
  queueStoryLines(world, [LAST_WATCH.down]);
}

/** Nobody falls for good while you are here: somebody pays for pulling you out. */
export function keepStanding(world: World, amount: number): number {
  const st = world.runtime.ending;
  if (!st || st.plate >= 0) return st ? 0 : amount;
  const { player } = world;
  if (st.id !== 'lastwatch' || st.step !== WATCH_STEP.hold) return 0;
  if (amount < player.hp) return amount;
  const payer = listGuards(st).filter(isUp).sort((a, b) => b.hp - a.hp)[0];
  if (payer) hurt(world, st, payer, RULES.dragCost);
  player.hp = Math.max(player.hp, Math.ceil(player.maxHp / 2) + 1);
  player.invulnTimer = 1.6;
  world.spawnShockwave(player.x, player.y, 90, '#8d8f8c', 0.3);
  return Math.min(1, player.hp - 1);
}

// ---------------------------------------------------------------- who holds

function shootFrom(world: World, g: EndingActor, dt: number): void {
  g.shot = Math.max(0, g.shot - dt);
  g.cool -= dt;
  let prey: EnemyEntity | null = null;
  let best: number = RULES.shotRangePx;
  for (const e of world.enemies) {
    if (e.dying) continue;
    const d = Math.hypot(e.x - g.x, e.y - g.y);
    if (d < best) [prey, best] = [e, d];
  }
  if (!prey) return;
  if (!g.moving) g.facing = Math.atan2(prey.y - g.y, prey.x - g.x);
  if (g.cool > 0) return;
  g.cool = RULES.shotEverySec;
  g.shot = RULES.tracerSec;
  g.toX = prey.x;
  g.toY = prey.y;
  world.bus.emit('truceShot', { x: g.x });
  prey.hp -= RULES.shotDamage;
  prey.hitFlashTimer = FEEL.hitFlash.enemySec;
  if (prey.hp <= 0) finalizeEnemyDeath(world, prey, RULES.shotDamage, (prey.x - g.x) / (best || 1), (prey.y - g.y) / (best || 1));
}

/** Somebody on the floor that a player can lift now. */
export function fallenInReach(world: World, st: EndingState): EndingActor | null {
  if (st.id !== 'lastwatch') return null;
  return st.cast.find((g) => g.down && !g.dead && world.playersInCircle(g.x, g.y, RULES.liftReachPx).length > 0) ?? null;
}
export const isAtWheel = (world: World): boolean => world.playersInCircle(ENDING_SPOTS.wheel.x, ENDING_SPOTS.wheel.y + 30, RULES.wheelReachPx).length > 0;

function tickGuards(world: World, st: EndingState, held: boolean, dt: number): void {
  const helped = held ? fallenInReach(world, st) : null;
  st.hold = helped ? st.hold + dt / RULES.liftSec : 0;
  if (helped && st.hold >= 1) {
    st.hold = 0;
    helped.down = false;
    helped.hp = RULES.liftedHp;
  }
  for (const g of st.cast) {
    if (g.dead) continue;
    if (g.down) {
      if (g !== helped) g.bleed -= dt;
      if (g.bleed > 0) continue;
      if (deaths(st) < maxDeaths(st)) g.dead = true;
      else Object.assign(g, { down: false, hp: 3 });
      continue;
    }
    if (g.post) walkActor(g, g.post, 190, dt);
    shootFrom(world, g, dt);
  }
}

export function tickLastWatch(world: World, st: EndingState, held: boolean, dt: number): boolean {
  if (st.step === WATCH_STEP.hold) {
    tickGuards(world, st, held, dt);
    const turning = held && !fallenInReach(world, st) && isAtWheel(world);
    st.target = turning ? 1 : 0;
    const before = Math.floor(st.count);
    st.count = Math.min(RULES.minutes, st.count + (dt * RULES.minutes * (turning ? RULES.wheelTurn : RULES.idleTurn)) / RULES.lengthSec);
    const now = Math.floor(st.count);
    if (now !== before && LAST_WATCH.minutes[now]) queueStoryLines(world, [LAST_WATCH.minutes[now]]);
    const wave = st.mem.wave ?? 0;
    if (wave < RULES.waves.length && st.count >= RULES.waves[wave].minute) sendWave(world, st, wave);
    if (st.count < RULES.minutes) return false;
    closeDoor(world, st);
    return false;
  }
  if (st.step === WATCH_STEP.bolt) return tickBolt(world, st, dt);
  return tickRollCall(world, st, dt);
}

/** Shut: what was behind goes out like a lamp, without a name. */
function closeDoor(world: World, st: EndingState): void {
  for (const e of world.enemies) if (!e.dying) finalizeEnemyDeath(world, e, 1, 0, 0);
  world.runtime.risingCorpses.length = 0;
  for (const g of st.cast) if (g.down && !g.dead) Object.assign(g, { down: false, hp: 1 });
  nextStep(st);
  st.target = -1;
  const outside = deaths(st) === 0 ? DOOR_ORDER.map((id) => st.cast.find((g) => g.id === id)).find((g) => g) : undefined;
  st.mem.outside = outside ? st.cast.indexOf(outside) : -1;
  queueStoryLines(world, outside ? [LAST_WATCH.bolt, LAST_WATCH.volunteer[outside.id], LAST_WATCH.shut] : [LAST_WATCH.shut]);
}

function tickBolt(world: World, st: EndingState, dt: number): boolean {
  const outside = st.cast[st.mem.outside ?? -1];
  let i = 0;
  let ready = true;
  for (const g of st.cast) {
    if (g.dead) continue;
    if (g === outside) {
      if (st.clock < 4.5) {
        ready = false;
        continue;
      }
      const there = walkActor(g, ENDING_SPOTS.door, 95, dt);
      if (there) g.shown = Math.max(0, g.shown - dt * 1.2);
      if (g.shown <= 0) g.dead = true;
      ready = false;
      continue;
    }
    g.down = false;
    ready = walkActor(g, rollSpot(i++), 120, dt) && ready;
    if (!g.moving) g.facing = 0;
  }
  st.dark = Math.min(0.35, st.dark + dt * 0.06);
  if (!ready || isStoryTalking(world) || st.clock < 5) return false;
  nextStep(st);
  st.names = listGuards(st).map((g) => g.id);
  st.mem.next = 0;
  st.mem.wait = 3.2;
  st.mem.knocked = 0;
  queueStoryLines(world, [LAST_WATCH.number]);
  return false;
}

/** One by one, in the order of the number. Yours is the third, and it is two knocks. */
export function rollOrder(st: EndingState): string[] {
  const on = listGuards(st).map((g) => g.id as DoorGuardId);
  return [...(['ilsa', 'teo'] as const).filter((id) => on.includes(id)), 'you', ...(['nadir', 'anhel', 'leal'] as const).filter((id) => on.includes(id))];
}

function tickRollCall(world: World, st: EndingState, dt: number): boolean {
  st.mem.wait -= dt;
  const order = rollOrder(st);
  const who = order[st.mem.next];
  st.target = who === 'you' ? 0 : -1;
  if (who === 'you') {
    // The knock or, if it never comes, the same patience as for everybody.
    if (!st.mem.knocked && st.mem.wait > -9) return false;
    st.mem.knocked = 0;
    st.mem.next += 1;
    st.mem.wait = 1.6;
    return false;
  }
  if (st.mem.wait > 0) return false;
  if (who === undefined) return st.mem.wait < -2;
  const g = st.cast.find((a) => a.id === who);
  const answer = LAST_WATCH.answers[who];
  if (g && !g.dead && answer) {
    queueStoryLines(world, [answer]);
    st.mem.wait = 2.9;
  } else st.mem.wait = LAST_WATCH.waitSec;
  st.mem.next += 1;
  return false;
}

export const listDoorDead = (st: EndingState): string[] => listGuards(st).filter((g) => g.dead).map((g) => g.id);
