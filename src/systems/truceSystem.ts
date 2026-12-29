/**
 * The truce of one minute (`docs/design/HISTORIA.md`). In the exit room of Stage 1-1 the first soldier to die, Teru,
 * always stands up again. Every rifle goes quiet and Ithe drops his to embrace him. The player keeps control all along:
 * shooting Teru, doing nothing or shooting the Tide each leave one fact. The first two open the minute both armies fight
 * together, which lives in `truceTogether.ts`.
 *
 * Solo only. Held soldiers carry `truceHold` and move only in `stepTruceActor`. Damage has no source, so a hit counts
 * as the player's only when they attacked a moment before. Rolls come from their own seeded stream.
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { StageGraph } from '../core/expedition/stageGraphGenerator';
import { hasStoryFact, recordStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { clampEntityToArena, findSafeArenaPosition } from '../core/world/worldGeometry';
import { TRUCE_FACT_IDS, TRUCE_RULES as RULES, TRUCE_TEXTS } from '../data/truce';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { clearAfflictions, standDown } from './echoWavering';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { collideWithRoom, dieQuietly, lookAt, moveTowards, reached, release, releaseAll, say } from './truceActors';
import {
  activeTruce,
  contactSpot,
  createTruceRunState,
  distance,
  farthestWall,
  hasArrived,
  isTruceHeld,
  trackPlayerAttacks,
  TRUCE_EPSILON,
  truceWithdrawStart,
  type TruceOutcome,
  type TruceRunState,
} from './truceState';
import { stepTogetherActor, tickTogether } from './truceTogether';

// ---------------------------------------------------------------- the room

function isTruceDecided(storage?: RunSaveStorageLike | null): boolean {
  const memory = getNarrativeMemory(storage);
  return Object.values(TRUCE_FACT_IDS).some((id) => hasStoryFact(memory, id));
}

/** Books the exit room of Stage 1-1 for the scene. Its door keeps the reward and stops announcing a danger. */
export function reserveTruceRoom(world: World, graph: StageGraph, storage?: RunSaveStorageLike | null): void {
  world.runtime.truce = null;
  const exit = graph.nodes[graph.exitNodeId];
  if (graph.actId !== 'act_1_bastion' || graph.stageIndex !== 1 || exit?.kind !== 'combat') return;
  if (world.netRole === 'client' || world.runtime.activeIncursionProfile) return;
  if (isTruceDecided(storage)) return;
  world.runtime.truce = createTruceRunState(graph.exitNodeId);
  exit.mutator = 'none';
}

const truceRng = (world: World): SeededRng => new SeededRng(`${world.seed}:truce:${world.room.roomNumber}`);

/** Place of the n-th soldier: the spawns of the room in order, then near them. */
function soldierSpot(world: World, index: number, rng: SeededRng, anchors: readonly Vec2[]): Vec2 {
  const spawns = world.room.enemySpawns;
  const base = spawns.length > 0 ? spawns[index % spawns.length] : { x: world.room.width * 0.5, y: world.room.height * 0.25 };
  const jitter = RULES.spawnJitterPx;
  const wanted = index < spawns.length ? base : { x: base.x + rng.range(-jitter, jitter), y: base.y + rng.range(-jitter, jitter) };
  return ensureSafeSpawnClearance(world.room, wanted, anchors);
}

/** Fills the booked room with its fixed squad. False in any other room, and once the scene is over. */
export function spawnTruceSquad(world: World): boolean {
  const booked = activeTruce(world);
  if (!booked || booked.phase === 'done') return false;
  world.runtime.truce = createTruceRunState(booked.nodeId, 'war');
  const rng = truceRng(world);
  const diff = resolveWorldDifficultyContext(world);
  // The player is still at the door of the previous room: only where they will come in counts.
  const door = world.room.playerSpawn;
  RULES.squad.forEach((archetype, i) => {
    const at = soldierSpot(world, i, rng, [door]);
    const e = createEnemy(world.allocId(), archetype, at, diff.stageIndex, rng, {
      noHpBloat: true,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    e.angle = Math.atan2(door.y - at.y, door.x - at.x);
    world.enemies.push(e);
  });
  world.encounter.initialEnemyCount = RULES.squad.length;
  world.encounter.waveLivingBaseline = RULES.squad.length;
  world.encounter.totalWaves = 1;
  world.encounter.wavesSpawned = 1;
  return true;
}

/** More soldiers, so somebody is there when he stands up. Only the marks on the floor: no wave banner. */
function announceReinforcements(world: World): void {
  const rng = truceRng(world);
  const living = world.livingPlayers();
  const anchors = living.length > 0 ? living : [world.room.playerSpawn];
  world.encounter.pendingWaveTelegraphs = RULES.reinforcements.map((archetype, i) => {
    const at = soldierSpot(world, RULES.squad.length + i, rng, anchors);
    return {
      id: world.allocId(),
      x: Math.round(at.x),
      y: Math.round(at.y),
      archetype,
      isElite: false,
      timer: RULES.reinforceTelegraphSec,
      maxTimer: RULES.reinforceTelegraphSec,
      waveIndex: 2,
    };
  });
  world.encounter.totalWaves = 2;
  world.encounter.pendingWaveIndex = 2;
}

/** Two Marea scouts arrive from the trench edge so Ithe is always there to recognize Teru. */
function announceScoutArrival(world: World, teru: Vec2): void {
  const nextWave = Math.max(world.encounter.totalWaves ?? 1, world.encounter.wavesSpawned ?? 1) + 1;
  const rng = new SeededRng(`${world.seed}:truce_scouts:${world.room.roomNumber}:${nextWave}`);
  const edge = farthestWall(world);
  const living = world.livingPlayers();
  const anchors: readonly Vec2[] = [...(living.length > 0 ? living : [world.room.playerSpawn]), teru];
  const isHorizontalWall = edge.y === 0 || edge.y === world.room.height;
  world.encounter.pendingWaveTelegraphs = RULES.scouts.map((archetype, i) => {
    const sign = i === 0 ? -1 : 1;
    const offset = sign * RULES.scoutSpreadPx + rng.range(-12, 12);
    const rawX = isHorizontalWall ? edge.x + offset : edge.x;
    const rawY = isHorizontalWall ? edge.y : edge.y + offset;
    const inside = findSafeArenaPosition(world.room, rawX, rawY, 24);
    const at = ensureSafeSpawnClearance(world.room, inside, anchors);
    return {
      id: world.allocId(),
      x: Math.round(at.x),
      y: Math.round(at.y),
      archetype,
      isElite: false,
      timer: RULES.reinforceTelegraphSec,
      maxTimer: RULES.reinforceTelegraphSec,
      waveIndex: nextWave,
    };
  });
  world.encounter.totalWaves = nextWave;
  world.encounter.pendingWaveIndex = nextWave;
}

// ---------------------------------------------------------------- who is held

const findLiving = (world: World, id: number | null): EnemyEntity | undefined =>
  id === null ? undefined : world.enemies.find((e) => e.id === id && !e.dying);

/** Living soldiers of the Tide, nearest to `at` first. */
function tideByDistance(world: World, at: Vec2): EnemyEntity[] {
  return world.enemies
    .filter((e) => !e.dying && !e.isBoss && e.faction === 'marea')
    .sort((a, b) => distance(a, at) - distance(b, at) || a.id - b.id);
}

function hold(world: World, e: EnemyEntity, at: Vec2, teru = false): void {
  standDown(world, e);
  clearAfflictions(e);
  e.vx = 0;
  e.vy = 0;
  // Nothing of the last manoeuvre may stay frozen on screen: these only fade while the AI runs.
  e.trail = [];
  e.feintFlash = 0;
  e.reflexWindowTimer = 0;
  e.truceHold = { faceX: at.x, faceY: at.y, gesture: teru ? 'neck' : 'none', unarmed: teru, fade: 1 };
}

// ---------------------------------------------------------------- the scene

function tickBody(world: World, t: TruceRunState): void {
  const teru = world.enemies.find((e) => !e.dying && e.risenFromCorpseId === t.teruBodyId);
  if (teru) {
    beginCeasefire(world, t, teru);
    return;
  }
  const body = world.runtime.risingCorpses.find((c) => c.id === t.teruBodyId);
  if (!body) {
    t.phase = 'war';
    t.teruBodyId = null;
  } else if (reached(body.elapsed, RULES.reinforceAtBodySec) && (world.encounter.totalWaves ?? 1) < 2) {
    announceReinforcements(world);
  }
}

/** Damage has no source: a hit is the player's when they attacked a moment before. */
const isPlayerAttacking = (t: TruceRunState): boolean => t.attackAgeSec <= RULES.attackMemorySec + TRUCE_EPSILON;

const isAnybodyComing = (world: World): boolean => (world.encounter.pendingWaveTelegraphs?.length ?? 0) > 0;

function beginCeasefire(world: World, t: TruceRunState, teru: EnemyEntity): void {
  if (tideByDistance(world, teru).length === 0 && !isAnybodyComing(world)) {
    announceScoutArrival(world, teru);
  }
  t.phase = 'ceasefire';
  t.clock = 0;
  t.teruEnemyId = teru.id;
  hold(world, teru, world.player, true);
  chooseIthe(world, t, teru);
}

/** Immediately binds arriving Marea scouts to an active ceasefire so they cannot be killed before witnessing Teru. */
export function onTruceReinforcementSpawned(world: World, e: EnemyEntity): void {
  const t = activeTruce(world);
  if (!t || t.phase !== 'ceasefire' || e.dying || e.isBoss || e.faction !== 'marea') return;
  const teru = findLiving(world, t.teruEnemyId);
  if (!teru) return;
  if (t.itheEnemyId === null) {
    t.itheEnemyId = e.id;
    hold(world, e, teru);
    lookAt(teru, e);
  } else if (!isTruceHeld(e)) {
    hold(world, e, teru);
  }
}

function chooseIthe(world: World, t: TruceRunState, teru: EnemyEntity): EnemyEntity | undefined {
  const [ithe] = tideByDistance(world, teru);
  if (!ithe) return undefined;
  t.itheEnemyId = ithe.id;
  hold(world, ithe, teru);
  lookAt(teru, ithe);
  return ithe;
}

/** The rest stop one by one, nearest first, and all of them by the end of the count. */
function holdTheRest(world: World, t: TruceRunState, teru: EnemyEntity, before: number): void {
  const free = tideByDistance(world, teru).filter((e) => !isTruceHeld(e));
  const steps = (clock: number): number => Math.floor(clock / RULES.holdStepSec + TRUCE_EPSILON);
  const due = reached(t.clock, RULES.holdAllSec) ? free.length : steps(t.clock) - steps(before);
  for (const e of free.slice(0, due)) hold(world, e, teru);
}

function startRun(world: World, t: TruceRunState, ithe: EnemyEntity): void {
  t.weapon = { x: ithe.x, y: ithe.y };
  if (ithe.truceHold) ithe.truceHold.unarmed = true;
  if (world.runtime.squadAlly) world.runtime.squadAlly.pendingCharges = [];
}

function tickScene(world: World, t: TruceRunState, dt: number, hit: TruceRunState['pendingHit'], storage?: RunSaveStorageLike | null): void {
  const teru = findLiving(world, t.teruEnemyId);
  if (!teru) {
    releaseAll(world, t);
    return;
  }
  const ithe = findLiving(world, t.itheEnemyId) ?? (t.itheEnemyId === null ? chooseIthe(world, t, teru) : undefined);
  if (!ithe) {
    // Once Ithe was chosen, losing him ends the scene; while scouts are still arriving, hold Teru in his wait state.
    if (t.itheEnemyId !== null) {
      releaseAll(world, t);
      return;
    }
    if (!isAnybodyComing(world)) announceScoutArrival(world, teru);
    return;
  }
  const before = t.clock;
  t.clock += dt;
  lookAt(ithe, teru);
  lookAt(teru, ithe);
  holdTheRest(world, t, teru, before);

  if (!t.saidName && reached(t.clock, RULES.nameAtSec)) {
    t.saidName = true;
    say(world, ithe, TRUCE_TEXTS.name, RULES.nameVisibleSec);
  }
  if (!t.weapon && reached(t.clock, RULES.runAtSec)) startRun(world, t, ithe);
  if (!t.saidWarning && reached(t.clock, RULES.runAtSec)) {
    t.saidWarning = true;
    const other = tideByDistance(world, ithe).find((e) => e.id !== ithe.id);
    if (other) say(world, other, TRUCE_TEXTS.warning, RULES.warningVisibleSec);
  }
  if (!reached(t.clock, RULES.decideFromSec)) return;

  if (hit && isPlayerAttacking(t)) {
    decide(world, t, hit === 'teru' ? 'teru_shot' : 'broken', teru, ithe, storage);
    return;
  }
  if (t.phase === 'ceasefire' && hasArrived(t, ithe)) {
    t.phase = 'embrace';
    t.contactClock = t.clock;
    for (const e of [teru, ithe]) if (e.truceHold) e.truceHold.gesture = 'embrace';
  }
  if (t.phase !== 'embrace' || t.contactClock === null) return;
  if (!t.saidRadio && reached(t.clock, Math.max(t.contactClock + RULES.radioAfterContactSec, RULES.radioFromSec))) {
    t.saidRadio = true;
    world.bus.emit('act1RoomCue', { cue: 'act1_truce_rise' });
  }
  if (reached(t.clock - t.contactClock, RULES.embraceSec)) decide(world, t, 'watched', teru, ithe, storage);
}

function decide(
  world: World, t: TruceRunState, outcome: TruceOutcome, teru: EnemyEntity, ithe: EnemyEntity, storage?: RunSaveStorageLike | null,
): void {
  recordStoryFact(world, TRUCE_FACT_IDS[outcome], storage);
  t.outcome = outcome;
  if (outcome === 'broken') {
    releaseAll(world, t);
    return;
  }
  const embraced = t.phase === 'embrace';
  // Without a soldier to stand beside the player there is no minute: whoever is left just goes.
  t.phase = world.enemies.some((e) => isTruceHeld(e) && e.faction === 'marea' && e.id !== ithe.id) ? 'together' : 'aftermath';
  t.clock = 0;
  t.contactClock = null;
  if (outcome === 'teru_shot') {
    delete teru.truceHold;
    t.teruEnemyId = null;
    finalizeEnemyDeath(world, teru, teru.hp, 0, 1);
    if (embraced) kneel(t, ithe);
    return;
  }
  if (teru.truceHold) teru.truceHold.gesture = 'none';
  dieQuietly(world, ithe);
}

function kneel(t: TruceRunState, ithe: EnemyEntity): void {
  t.contactClock = t.clock;
  if (ithe.truceHold) ithe.truceHold.gesture = 'kneel';
}

/** After the decision Teru is an ordinary Levantado again, and Ithe kneels wherever his run ends. */
function settlePair(world: World, t: TruceRunState): void {
  const teru = findLiving(world, t.teruEnemyId);
  if (teru && reached(t.clock, RULES.teruReleaseSec)) {
    release(teru);
    t.teruEnemyId = null;
  }
  const ithe = findLiving(world, t.itheEnemyId);
  if (ithe && t.contactClock === null && hasArrived(t, ithe)) kneel(t, ithe);
}

function tickAftermath(world: World, t: TruceRunState, dt: number, hit: TruceRunState['pendingHit']): void {
  t.clock += dt;
  if (hit && isPlayerAttacking(t)) {
    releaseAll(world, t);
    return;
  }
  settlePair(world, t);
  if (!world.enemies.some(isTruceHeld)) t.phase = 'done';
}

/** Host/solo tick, right after the bodies: whoever stood up this very tick is already held when the AI runs. */
export function updateTruceSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  if (world.netRole === 'client') return;
  const t = activeTruce(world);
  if (!t || dt <= 0 || t.phase === 'reserved' || t.phase === 'done') return;
  trackPlayerAttacks(world, t, dt);
  const hit = t.pendingHit;
  t.pendingHit = null;
  if (t.phase === 'war') {
    // Resumed at the door of a room that was already decided: the decision stands and they are ordinary soldiers.
    if (isTruceDecided(storage)) t.phase = 'done';
  } else if (t.phase === 'beating') {
    tickBody(world, t);
  } else if (t.phase === 'together') {
    t.clock += dt;
    settlePair(world, t);
    tickTogether(world, t, dt, hit !== null && isPlayerAttacking(t));
  } else if (t.phase === 'aftermath') {
    tickAftermath(world, t, dt, hit);
  } else {
    tickScene(world, t, dt, hit, storage);
  }
}

// ---------------------------------------------------------------- movement of held soldiers

/** Goes around what it can at first and through anything after that: he always gets there. */
function runToTeru(world: World, t: TruceRunState, ithe: EnemyEntity, hold: { faceX: number; faceY: number }, dt: number): void {
  const teru = { x: hold.faceX, y: hold.faceY };
  const to = contactSpot(t, teru);
  const speed = Math.max(RULES.runMinSpeed, distance(t.weapon ?? ithe, teru) / RULES.runCoverSec);
  const passes = reached(t.runSec, RULES.runCollideSec);
  const timeLeft = RULES.runCollideSec + RULES.runFinishSec - t.runSec;
  t.runSec += dt;
  moveTowards(ithe, to, passes ? Math.max(speed, distance(ithe, to) / Math.max(dt, timeLeft)) : speed, dt);
  if (!passes) collideWithRoom(world, ithe);
}

/** Moves one held soldier. The enemy loop calls it instead of the AI, and it may remove him from the room. */
export function stepTruceActor(world: World, e: EnemyEntity, dt: number): void {
  clearAfflictions(e);
  e.vx = 0;
  e.vy = 0;
  const t = activeTruce(world);
  const held = e.truceHold;
  if (!t || !held) {
    release(e);
    return;
  }
  if (e.id === t.itheEnemyId && t.weapon && t.contactClock === null) {
    runToTeru(world, t, e, held, dt);
    return;
  }
  if (t.phase === 'together') {
    stepTogetherActor(world, t, e, dt);
    return;
  }
  const walked = t.clock - truceWithdrawStart(t, e);
  if (t.phase !== 'aftermath' || !reached(walked, 0)) return;
  if (reached(walked, RULES.withdrawSec)) {
    // He leaves without dying: no loot, no score and no `enemyKilled`.
    world.enemies.splice(world.enemies.indexOf(e), 1);
    return;
  }
  if (!reached(walked, dt)) {
    held.gesture = 'none';
    lookAt(e, farthestWall(world));
  }
  moveTowards(e, { x: held.faceX, y: held.faceY }, RULES.withdrawSpeed, dt);
  collideWithRoom(world, e);
  clampEntityToArena(e, world.room);
  held.fade = Math.min(1, (RULES.withdrawSec - walked) / RULES.fadeSec);
}
