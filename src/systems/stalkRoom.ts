/**
 * The dark room of Act 1, stages 2 and 4. The only light is the hero's: a stalker walks around their back, stops
 * breathing for 1.1 s and attacks with the ordinary combo of the Cazador (`updatePhaseStalkerAI`), which is not changed.
 *
 * Solo only. Phases and visibility live in `enemy.lurk` and advance only in `updateStalkSystem`. Rolls come from their
 * own seeded streams, never from `world.rngs`.
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { StageGraph } from '../core/expedition/stageGraphGenerator';
import { computeUniqueStageRoomNumber } from '../core/expedition/stageRoomBuilder';
import type { EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { CORPSE_RULES } from '../data/levantados';
import { createLurkState, STALK_RULES as RULES, type LurkState } from '../data/stalkRoom';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { computeObstacleAwareSteerAngle, getRoomSolids } from './enemyAI/squadTacticsBrain';
import { clearEnemyAttackCommit } from './mareaMorale';
import { isStalkRoom } from './stalkState';
import { normalizeAngleDiff } from './weapons/weaponBallistics';

const TIMER_EPSILON = 1e-6;
const SECOND_SPAWN_OFFSET_PX = 90;

// ---------------------------------------------------------------- the room

function isRiftNode(graph: StageGraph, nodeId: string): boolean {
  const n = computeUniqueStageRoomNumber(graph, nodeId);
  const { firstRiftRoom, riftRoomPeriod } = CORPSE_RULES;
  return n >= firstRiftRoom && (n - firstRiftRoom) % riftRoomPeriod === 0;
}

/** Books one combat room of the critical path. Its door keeps the reward and announces nothing new. */
export function reserveStalkRoom(world: World, graph: StageGraph): void {
  if (graph.actId !== 'act_1_bastion' || !RULES.stages.some((s) => s === graph.stageIndex)) return;
  if (world.netRole === 'client' || world.runtime.activeIncursionProfile) return;
  const candidates = graph.nodeOrder.filter((id) => {
    const n = graph.nodes[id];
    return n !== undefined && n.kind === 'combat' && n.isCriticalPath && !n.isStageExit && id !== graph.startNodeId;
  });
  if (candidates.length === 0) return;
  const quiet = candidates.filter((id) => !isRiftNode(graph, id));
  const rng = new SeededRng(`${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:stalk`);
  const node = graph.nodes[rng.pick(quiet.length > 0 ? quiet : candidates)];
  node.encounterKind = 'acecho';
  node.mutator = 'none';
}

function stalkerSpots(world: World, count: number): Vec2[] {
  const { enemySpawns, playerSpawn, width, height } = world.room;
  const far = (p: Vec2): number => Math.hypot(p.x - playerSpawn.x, p.y - playerSpawn.y);
  const sorted = enemySpawns
    .map((p, i) => ({ p, i }))
    .sort((a, b) => far(b.p) - far(a.p) || a.i - b.i)
    .map(({ p }) => p);
  const first = sorted[0] ?? { x: width * 0.5, y: height * 0.25 };
  const second = sorted[1] ?? { x: first.x + SECOND_SPAWN_OFFSET_PX, y: first.y };
  return [first, second].slice(0, count).map((p) => ensureSafeSpawnClearance(world.room, p, [playerSpawn]));
}

/** Fills the dark room with its one or two stalkers. False in any other room. */
export function spawnStalkers(world: World): boolean {
  if (!isStalkRoom(world)) return false;
  const diff = resolveWorldDifficultyContext(world);
  // One for each, when two come in.
  const count = diff.stageIndex >= 4 || world.playerCount > 1 ? 2 : 1;
  const mult = count === 1 ? RULES.hpMultSolo : RULES.hpMultPair;
  const rng = new SeededRng(`${world.seed}:stalkers:${world.room.roomNumber}`);
  const door = world.room.playerSpawn;
  stalkerSpots(world, count).forEach((at, index) => {
    const e = createEnemy(world.allocId(), RULES.archetype, at, diff.stageIndex, rng, {
      noHpBloat: true,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    e.maxHp = Math.round(e.maxHp * mult);
    e.hp = e.maxHp;
    e.mareaRank = 'mudo';
    e.mareaMorale = { phase: 'steady', hesitationTimer: 0 };
    e.lurk = createLurkState(e.hp, index === 0 ? 1 : -1);
    e.angle = Math.atan2(door.y - at.y, door.x - at.x);
    world.enemies.push(e);
  });
  world.encounter.initialEnemyCount = count;
  world.encounter.waveLivingBaseline = count;
  world.encounter.totalWaves = 1;
  world.encounter.wavesSpawned = 1;
  world.bus.emit('act1RoomCue', { cue: 'act1_stalk_entry' });
  return true;
}

// ---------------------------------------------------------------- seeing him

/** Inside the cone of any living hero's lamp. Walls are ignored. */
export function isInHeroLight(world: World, e: Vec2): boolean {
  const living = world.livingPlayers();
  const heroes = living.length > 0 ? living : [world.player];
  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i];
    const dx = e.x - hero.x;
    const dy = e.y - hero.y;
    if (Math.hypot(dx, dy) > RULES.coneRangePx) continue;
    if (Math.abs(normalizeAngleDiff(Math.atan2(dy, dx), hero.aimAngle)) <= RULES.coneHalfRad) return true;
  }
  return false;
}

function distanceToHero(world: World, e: Vec2): number {
  const living = world.livingPlayers();
  const heroes = living.length > 0 ? living : [world.player];
  let best = Infinity;
  for (let i = 0; i < heroes.length; i++) {
    const d = Math.hypot(e.x - heroes[i].x, e.y - heroes[i].y);
    if (d < best) best = d;
  }
  return best;
}

function isSeen(world: World, e: EnemyEntity, lurk: LurkState): boolean {
  if (lurk.phase === 'strike' || e.attackState !== 'idle' || (e.verbState?.phasedTimer ?? 0) > 0) return true;
  if (lurk.seenSec > 0) return true;
  if (
    (e.burnTimer ?? 0) > 0 ||
    e.freezeTimer > 0 ||
    (e.stunTimer ?? 0) > 0 ||
    e.poisonTimer > 0 ||
    (e.markTimer ?? 0) > 0 ||
    (e.verbState?.exposedTimer ?? 0) > 0
  ) {
    return true;
  }
  return distanceToHero(world, e) <= RULES.nearSeenPx || isInHeroLight(world, e);
}

// ---------------------------------------------------------------- phases

const isStaggered = (e: EnemyEntity): boolean => (e.stunTimer ?? 0) > 0 || (e.verbState?.exposedTimer ?? 0) > 0;

const isLurking = (e: EnemyEntity): boolean => e.lurk !== undefined && !e.dying && e.hp > 0;

function isAnotherCommitted(world: World, self: EnemyEntity): boolean {
  return world.enemies.some((e) => e !== self && isLurking(e) && e.lurk?.phase !== 'prowl');
}

function endStrike(world: World, e: EnemyEntity, lurk: LurkState): void {
  clearEnemyAttackCommit(world, e);
  lurk.phase = 'prowl';
  lurk.strikes += 1;
  lurk.side = lurk.side === 1 ? -1 : 1;
  const wounded = e.hp <= e.maxHp * RULES.woundedHpFrac;
  const rng = new SeededRng(`${world.seed}:stalk:${world.room.roomNumber}:${e.id}:${lurk.strikes}`);
  lurk.timer = wounded
    ? rng.range(RULES.woundedWaitMinSec, RULES.woundedWaitMaxSec)
    : rng.range(RULES.waitMinSec, RULES.waitMaxSec);
}

function tickPhase(world: World, e: EnemyEntity, lurk: LurkState, dt: number): void {
  const heroDown = world.player.hp <= 0;
  if (lurk.phase === 'strike') {
    if (!heroDown) lurk.strikeSec += dt;
    const phased = (e.verbState?.phasedTimer ?? 0) > 0;
    if (phased || e.attackState !== 'idle') lurk.struck = true;
    const finished = lurk.struck && !phased && e.attackState === 'idle' && !isStaggered(e);
    const gaveUp = !lurk.struck && lurk.strikeSec >= RULES.strikeTimeoutSec - TIMER_EPSILON;
    if (finished || gaveUp) endStrike(world, e, lurk);
    return;
  }
  if (heroDown || isStaggered(e)) return;
  lurk.timer = Math.max(0, lurk.timer - dt);
  if (lurk.timer > TIMER_EPSILON) return;
  lurk.timer = 0;
  if (lurk.phase === 'hush') {
    lurk.phase = 'strike';
    lurk.struck = false;
    lurk.strikeSec = 0;
    e.attackCooldown = 0;
  } else if (!isAnotherCommitted(world, e) && distanceToHero(world, e) <= RULES.hushMaxDistPx) {
    lurk.phase = 'hush';
    lurk.timer = RULES.hushSec;
  }
}

/** Solo tick of every stalker: the wait, the silence, the end of the attack and how much of him is seen. */
export function updateStalkSystem(world: World, dt: number): void {
  if (dt <= 0) return;
  if (!isStalkRoom(world)) {
    // A run that turns into co-op must not keep enemies nobody can see.
    for (const e of world.enemies) if (e.lurk) delete e.lurk;
    return;
  }
  for (const e of world.enemies) {
    const lurk = e.lurk;
    if (!lurk || !isLurking(e)) continue;
    lurk.seenSec = e.hp < lurk.lastHp ? RULES.hitSeenSec : Math.max(0, lurk.seenSec - dt);
    lurk.lastHp = e.hp;
    tickPhase(world, e, lurk, dt);
    const step = isSeen(world, e, lurk) ? dt / RULES.fadeInSec : -dt / RULES.fadeOutSec;
    lurk.shown = Math.max(0, Math.min(1, lurk.shown + step));
  }
}

// ---------------------------------------------------------------- movement

function brake(e: EnemyEntity): void {
  e.vx *= 0.78;
  e.vy *= 0.78;
}

/** Walks the stalker around the hero's back, or holds him still while he is silent. False lets the Cazador AI run. */
export function stepStalker(world: World, e: EnemyEntity, dt: number, chillMult: number): boolean {
  const lurk = e.lurk;
  if (!lurk || lurk.phase === 'strike' || !isStalkRoom(world)) return false;
  if (isStaggered(e)) {
    e.attackCooldown = Math.max(e.attackCooldown, 0.2);
    return false;
  }
  if (e.hasAttackToken || e.attackState !== 'idle') clearEnemyAttackCommit(world, e);
  if (e.verbState && (e.verbState.phasedTimer ?? 0) > 0) {
    e.verbState.phasedTimer = 0;
    e.verbState.phaseTrail = undefined;
  }

  const hero = world.player;
  const around = Math.atan2(e.y - hero.y, e.x - hero.x);
  e.angle = Math.atan2(hero.y - e.y, hero.x - e.x);
  if (lurk.phase === 'hush') {
    brake(e);
    return true;
  }

  const want = hero.aimAngle + Math.PI + lurk.side * RULES.backOffsetRad;
  const turn = Math.max(-RULES.maxStepRad, Math.min(RULES.maxStepRad, normalizeAngleDiff(want, around)));
  const goal = findSafeArenaPosition(
    world.room,
    hero.x + Math.cos(around + turn) * RULES.ringPx,
    hero.y + Math.sin(around + turn) * RULES.ringPx,
    e.radius + 8,
    { x: e.x, y: e.y },
  );
  if (Math.hypot(goal.x - e.x, goal.y - e.y) <= RULES.arrivePx) {
    brake(e);
    return true;
  }
  const hurried = isInHeroLight(world, e) || distanceToHero(world, e) < RULES.hurryNearPx;
  const steer = computeObstacleAwareSteerAngle(getRoomSolids(world), e.x, e.y, goal.x, goal.y, e.radius, 0);
  const spd = e.baseSpeed * RULES.speedMult * chillMult * (hurried ? RULES.hurryMult : 1);
  const blend = Math.min(1, dt * 6);
  e.vx += (Math.cos(steer) * spd - e.vx) * blend;
  e.vy += (Math.sin(steer) * spd - e.vy) * blend;
  return true;
}

// ---------------------------------------------------------------- saves

/** A resumed run always starts with a full wait, whatever the save says. */
export function sanitizeStalkers(world: World): void {
  const inStalkRoom = isStalkRoom(world);
  for (const e of world.enemies) {
    if (!('lurk' in e)) continue;
    if (!inStalkRoom || e.archetype !== RULES.archetype || e.dying) {
      delete e.lurk;
      continue;
    }
    const raw = e.lurk as Partial<LurkState> | null | undefined;
    const strikes = raw?.strikes;
    e.lurk = createLurkState(e.hp, raw?.side === -1 ? -1 : 1);
    if (typeof strikes === 'number' && Number.isFinite(strikes)) {
      e.lurk.strikes = Math.max(0, Math.min(99, Math.floor(strikes)));
    }
  }
}
