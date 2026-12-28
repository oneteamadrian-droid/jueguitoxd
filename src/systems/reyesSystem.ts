/**
 * Sergeant Amparo Reyes (`docs/design/HISTORIA.md`). She walks and shoots at your left through Stage 1-1, falls in the
 * trench during the truce and gets up as the first Levantado of your own side: somebody you knew has to be put down.
 *
 * Solo only, and only in runs whose truce is still undecided. She is not a `SquadAllyId`: she walks beside Ilsa or Teo.
 * Her body and her Levantado are the ordinary ones of `corpseRising.ts`, marked with `risenAs`.
 */
import { hasStoryFact, recordStoryFact } from '../core/narrative/storyFacts';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { clampEntityToArena } from '../core/world/worldGeometry';
import { FEEL } from '../data/feel';
import { REYES_FACT_ID, REYES_RULES as RULES, REYES_TEXTS } from '../data/reyes';
import { TRUCE_RULES } from '../data/truce';
import { getPalette } from '../data/visualPalette';
import { ENEMY_CONFIGS } from '../entities/Enemy';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { createReyesRunState, findReyesBody, findRisenReyes, type ReyesRunState } from './reyesState';
import { followAnchor, getActiveSquadAllyId } from './squadAllySystem';
import { activeTruce, distance, farthestWall, getTruceEmbraceSec, isTruceHeld, TRUCE_EPSILON } from './truceState';
import { hasPendingCombatWaves } from './waveDirector';

/** `clock` has reached `at`, forgiving the rounding of many small steps. */
const reached = (clock: number, at: number): boolean => clock >= at - TRUCE_EPSILON;

const isLivingTide = (e: EnemyEntity): boolean => !e.dying && !e.isBoss && e.faction === 'marea';

function cue(world: World, id: GameEvents['act1RoomCue']['cue']): void {
  world.bus.emit('act1RoomCue', { cue: id });
}

/** A voice in the room, exactly as those of the truce. */
function say(world: World, over: Vec2, text: string, seconds: number): void {
  world.spawnFloatingText(over.x, over.y - TRUCE_RULES.textOffsetY, text, getPalette(world.room.biomeId).ui, 'voice', 1.0, 0, seconds);
}

// ---------------------------------------------------------------- when she is there

export function hasReyesFallen(storage?: RunSaveStorageLike | null): boolean {
  return hasStoryFact(getNarrativeMemory(storage), REYES_FACT_ID);
}

/** Start of a stage, once its first room is on. The booked truce already means solo, Stage 1-1 and no incursion. */
export function joinReyes(world: World, storage?: RunSaveStorageLike | null): void {
  world.runtime.reyes = null;
  if (!world.runtime.truce || hasReyesFallen(storage)) return;
  world.runtime.reyes = createReyesRunState(world.player.x, world.player.y);
  placeReyes(world);
}

/** At the left of the player: entering a room, or resuming a fight from its door. */
export function placeReyes(world: World): void {
  const r = world.runtime.reyes;
  if (r?.phase !== 'with_you') return;
  r.x = world.player.x + RULES.followOffset.x;
  r.y = world.player.y + RULES.followOffset.y;
  clampEntityToArena(r, world.room);
  r.prevX = r.x;
  r.prevY = r.y;
  r.vx = 0;
  r.vy = 0;
  r.tracer = null;
}

// ---------------------------------------------------------------- with you

/** Only plain soldiers, and never one she could finish. */
function isReyesTarget(e: EnemyEntity): boolean {
  return isLivingTide(e) && !isTruceHeld(e) && !e.echoName && e.shield <= 0 && e.hp > RULES.shotMinTargetHp;
}

function findTarget(world: World, r: ReyesRunState): EnemyEntity | null {
  const solids = getRoomSolids(world);
  let best: EnemyEntity | null = null;
  let bestDist = Infinity;
  for (const e of world.enemies) {
    if (!isReyesTarget(e)) continue;
    const dist = distance(r, e);
    if (dist > RULES.shotRangePx || dist >= bestDist) continue;
    if (!hasClearLineOfSight(solids, r.x, r.y, e.x, e.y, RULES.sightMarginPx)) continue;
    best = e;
    bestDist = dist;
  }
  return best;
}

function shoot(world: World, r: ReyesRunState, dt: number): void {
  r.shotTimer = Math.max(0, r.shotTimer - dt);
  const target = findTarget(world, r);
  if (!target) return;
  r.facing = Math.atan2(target.y - r.y, target.x - r.x);
  if (r.shotTimer > TRUCE_EPSILON) return;
  r.shotTimer = RULES.shotEverySec;
  // Straight to the health, not through `damageEnemy`: her shots wake no relic, combo, score nor kill hook.
  target.hp -= RULES.shotDamage;
  target.hitFlashTimer = FEEL.hitFlash.enemySec;
  r.tracer = { fromX: r.x, fromY: r.y, toX: target.x, toY: target.y, timer: RULES.shotTracerSec, hostile: false };
  world.bus.emit('reyesShot', { x: r.x });
}

/** She teaches without a tutorial. In the exit room she keeps quiet: that radio belongs to the scene. */
function speak(world: World, r: ReyesRunState, dt: number, inExitRoom: boolean): void {
  if (world.enemies.some(isLivingTide)) r.hostileSec += dt;
  const { hp } = world.player;
  const isHurt = r.seenHp !== null && hp < r.seenHp;
  r.seenHp = hp;
  if (inExitRoom) return;
  if (!r.saidLesson && reached(r.hostileSec, RULES.lessonAtSec)) {
    r.saidLesson = true;
    cue(world, 'act1_reyes_lesson');
  }
  if (!r.saidWarning && isHurt) {
    r.saidWarning = true;
    cue(world, 'act1_reyes_warning');
  }
  if (!r.saidIntro && reached(r.hostileSec, RULES.introAtSec)) {
    r.saidIntro = true;
    cue(world, 'act1_reyes_intro');
  }
}

function tickWithYou(world: World, r: ReyesRunState, dt: number): void {
  const { player } = world;
  followAnchor(world, r, { x: player.x + RULES.followOffset.x, y: player.y + RULES.followOffset.y }, dt);
  const truce = activeTruce(world);
  speak(world, r, dt, truce !== null);
  // A room that is already open has no fight left to fall in.
  if (truce && !world.room.exitGate.unlocked) {
    if (truce.phase === 'beating' || r.firstBodySec !== null) r.firstBodySec = (r.firstBodySec ?? 0) + dt;
    if (reached(r.firstBodySec ?? 0, RULES.fallAfterBodySec) || reached(world.roomElapsedTime, RULES.fallAtRoomSec)) {
      fall(world, r);
      return;
    }
  }
  shoot(world, r, dt);
}

// ---------------------------------------------------------------- the fall and the body

function nearestSoldier(world: World, at: Vec2): EnemyEntity | undefined {
  return world.enemies.filter(isLivingTide).sort((a, b) => distance(a, at) - distance(b, at) || a.id - b.id)[0];
}

function fall(world: World, r: ReyesRunState): void {
  const from = nearestSoldier(world, r) ?? farthestWall(world);
  r.phase = 'down';
  r.vx = 0;
  r.vy = 0;
  r.fallSec = 0;
  r.facing = Math.atan2(from.y - r.y, from.x - r.x);
  r.tracer = { fromX: from.x, fromY: from.y, toX: r.x, toY: r.y, timer: RULES.fallTracerSec, hostile: true };
  emitCombatPresentationFx(world, { type: 'ally_wounded', x: r.x, y: r.y, radius: r.radius });
  world.bus.emit('reyesFell', { x: r.x });
  const id = getActiveSquadAllyId(world);
  const ally = world.runtime.squadAlly?.activeAlly;
  if (id && ally) say(world, ally, REYES_TEXTS.medic[id], RULES.medicVisibleSec);
}

/** Her two knocks wait for the embrace to be seen, for the decision, or for a fight with nobody left in it. */
function shouldBeat(world: World): boolean {
  const truce = activeTruce(world);
  if (!truce) return false;
  if (truce.outcome !== null || truce.phase === 'done') return true;
  if (reached(getTruceEmbraceSec(world), RULES.beatAfterEmbraceSec)) return true;
  return !world.enemies.some(isLivingTide) && world.runtime.risingCorpses.length === 0 && !hasPendingCombatWaves(world);
}

function startBeating(world: World, r: ReyesRunState, storage?: RunSaveStorageLike | null): void {
  recordStoryFact(world, REYES_FACT_ID, storage);
  r.phase = 'beating';
  r.bodyId = world.allocId();
  // Past the cap on purpose: she is not one more.
  world.runtime.risingCorpses.push({
    id: r.bodyId,
    archetype: 'sniper',
    x: r.x,
    y: r.y,
    angle: r.facing,
    radius: r.radius,
    isElite: false,
    elapsed: 0,
    maxHp: RULES.bodyMaxHp,
    baseSpeed: ENEMY_CONFIGS.sniper.baseSpeed,
    risenAs: 'reyes',
  });
}

function follow(world: World, r: ReyesRunState, e: EnemyEntity): void {
  r.x = e.x;
  r.y = e.y;
  r.facing = Math.atan2(world.player.y - e.y, world.player.x - e.x);
}

function tickBeating(world: World, r: ReyesRunState): void {
  const body = findReyesBody(world.runtime.risingCorpses);
  if (body) {
    if (r.saidKnocks || !reached(body.elapsed, RULES.knocksCueSec)) return;
    r.saidKnocks = true;
    cue(world, 'act1_reyes_knocks');
    return;
  }
  const risen = findRisenReyes(world.enemies);
  r.phase = risen ? 'risen' : 'cut';
  if (!risen) return;
  r.risenSec = 0;
  risen.attackCooldown = Math.max(risen.attackCooldown, RULES.risenAttackDelaySec);
}

function tickRisen(world: World, r: ReyesRunState, dt: number): void {
  const risen = findRisenReyes(world.enemies);
  if (risen) follow(world, r, risen);
  if (!risen || risen.dying) {
    r.phase = 'cut';
    return;
  }
  r.risenSec += dt;
  if (r.saidRepeat || !reached(r.risenSec, RULES.repeatAtSec)) return;
  r.saidRepeat = true;
  say(world, risen, REYES_TEXTS.repeat, RULES.repeatVisibleSec);
}

/** Solo tick, right after the truce, so she always sees what has just been decided there. */
export function updateReyesSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const r = world.runtime.reyes;
  if (!r) return;
  r.prevX = r.x;
  r.prevY = r.y;
  if (dt <= 0 || world.netRole !== 'solo' || world.players.length !== 1 || world.allPlayersDown()) return;
  if (r.tracer) {
    r.tracer.timer -= dt;
    if (r.tracer.timer <= 0) r.tracer = null;
  }
  if (r.phase === 'with_you') {
    tickWithYou(world, r, dt);
    return;
  }
  r.fallSec += dt;
  if (!r.saidDown && reached(r.fallSec, RULES.downCueSec)) {
    r.saidDown = true;
    cue(world, 'act1_reyes_down');
  }
  if (r.phase === 'down') {
    if (shouldBeat(world)) startBeating(world, r, storage);
  } else if (r.phase === 'beating') {
    tickBeating(world, r);
  } else if (r.phase === 'risen') {
    tickRisen(world, r, dt);
  } else {
    // The second fall still slides a little before she stays where she is.
    const falling = findRisenReyes(world.enemies);
    if (falling) follow(world, r, falling);
  }
}
