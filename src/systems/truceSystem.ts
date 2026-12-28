/**
 * The truce of one minute, part 1 (`docs/design/HISTORIA.md`). In the exit room of Stage 1-1 the first soldier to die,
 * Teru, always stands up again. Every rifle goes quiet and Ithe drops his to embrace him. The player keeps control all
 * along: shooting Teru, doing nothing or shooting the Tide each leave one fact.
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
import { clampEntityToArena, resolveCircleVsRect } from '../core/world/worldGeometry';
import { TRUCE_FACT_IDS, TRUCE_RULES as RULES, TRUCE_TEXTS } from '../data/truce';
import { getPalette } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { tryLeaveBeatingCorpse } from './corpseRising';
import { clearAfflictions, standDown } from './echoWavering';
import { releaseAttackToken } from './enemyAI/enemyAITactics';
import { ensureSafeSpawnClearance } from './encounterDirector';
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
import { WAVE_TELEGRAPH_DURATION_SEC } from './waveDirector';

/** `clock` has reached `at`, forgiving the rounding of many small steps. */
const reached = (clock: number, at: number): boolean => clock >= at - TRUCE_EPSILON;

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
  if (world.netRole !== 'solo' || world.players.length !== 1 || world.runtime.activeIncursionProfile) return;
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
      timer: WAVE_TELEGRAPH_DURATION_SEC,
      maxTimer: WAVE_TELEGRAPH_DURATION_SEC,
      waveIndex: 2,
    };
  });
  world.encounter.totalWaves = 2;
  world.encounter.pendingWaveIndex = 2;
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

function release(e: EnemyEntity): void {
  delete e.truceHold;
  e.attackCooldown = Math.max(e.attackCooldown, RULES.releaseCooldownSec);
}

function releaseAll(world: World, t: TruceRunState): void {
  for (const e of world.enemies) if (isTruceHeld(e)) release(e);
  t.phase = 'done';
}

function lookAt(e: EnemyEntity, at: Vec2): void {
  if (!e.truceHold) return;
  e.truceHold.faceX = at.x;
  e.truceHold.faceY = at.y;
}

// ---------------------------------------------------------------- the scene

function say(world: World, over: Vec2, text: string, seconds: number): void {
  world.spawnFloatingText(over.x, over.y - RULES.textOffsetY, text, getPalette(world.room.biomeId).ui, 'voice', 1.0, 0, seconds);
}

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

const isAnybodyComing = (world: World): boolean => (world.encounter.pendingWaveTelegraphs?.length ?? 0) > 0;

function beginCeasefire(world: World, t: TruceRunState, teru: EnemyEntity): void {
  if (tideByDistance(world, teru).length === 0 && !isAnybodyComing(world)) {
    // Nobody left to recognize him: he is one more, and the scene waits for another run.
    t.phase = 'done';
    return;
  }
  t.phase = 'ceasefire';
  t.clock = 0;
  t.teruEnemyId = teru.id;
  hold(world, teru, world.player, true);
  chooseIthe(world, t, teru);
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
  const before = t.clock;
  t.clock += dt;
  const teru = findLiving(world, t.teruEnemyId);
  const ithe = findLiving(world, t.itheEnemyId) ?? (teru && t.itheEnemyId === null ? chooseIthe(world, t, teru) : undefined);
  if (!teru || !ithe) {
    // Without both of them there is no scene, and nobody may stay held.
    if (!teru || t.itheEnemyId !== null || !isAnybodyComing(world)) releaseAll(world, t);
    return;
  }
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

  if (hit && t.attackAgeSec <= RULES.attackMemorySec + TRUCE_EPSILON) {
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
  t.phase = 'aftermath';
  t.clock = 0;
  t.contactClock = null;
  if (outcome === 'teru_shot') {
    delete teru.truceHold;
    t.teruEnemyId = null;
    finalizeEnemyDeath(world, teru, teru.hp, 0, 1);
    if (embraced) kneel(t, ithe);
    return;
  }
  // Ithe dies without a sound: no score, no loot and no kill hooks.
  delete ithe.truceHold;
  if (teru.truceHold) teru.truceHold.gesture = 'none';
  tryLeaveBeatingCorpse(world, ithe);
  releaseAttackToken(world, ithe);
  ithe.hp = 0;
  ithe.dying = true;
  ithe.deathTimer = ithe.maxDeathTimer;
}

function kneel(t: TruceRunState, ithe: EnemyEntity): void {
  t.contactClock = t.clock;
  if (ithe.truceHold) ithe.truceHold.gesture = 'kneel';
}

function tickAftermath(world: World, t: TruceRunState, dt: number, hit: TruceRunState['pendingHit']): void {
  t.clock += dt;
  if (hit && t.attackAgeSec <= RULES.attackMemorySec + TRUCE_EPSILON) {
    releaseAll(world, t);
    return;
  }
  const teru = findLiving(world, t.teruEnemyId);
  if (teru && reached(t.clock, RULES.teruReleaseSec)) {
    release(teru);
    t.teruEnemyId = null;
  }
  const ithe = findLiving(world, t.itheEnemyId);
  if (ithe && t.contactClock === null && hasArrived(t, ithe)) kneel(t, ithe);
  if (!world.enemies.some(isTruceHeld)) t.phase = 'done';
}

/** Solo tick, right after the bodies: whoever stood up this very tick is already held when the AI runs. */
export function updateTruceSystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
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
  } else if (t.phase === 'aftermath') {
    tickAftermath(world, t, dt, hit);
  } else {
    tickScene(world, t, dt, hit, storage);
  }
}

// ---------------------------------------------------------------- movement of held soldiers

function moveTowards(e: EnemyEntity, to: Vec2, speed: number, dt: number): void {
  const left = distance(e, to);
  if (left < TRUCE_EPSILON) return;
  const step = Math.min(left, speed * dt);
  const ux = (to.x - e.x) / left;
  const uy = (to.y - e.y) / left;
  e.vx = ux * speed;
  e.vy = uy * speed;
  e.x = step === left ? to.x : e.x + ux * step;
  e.y = step === left ? to.y : e.y + uy * step;
}

function collideWithRoom(world: World, e: EnemyEntity): void {
  for (const rect of world.room.wallBlocks) resolveCircleVsRect(e, rect);
  for (const rect of world.room.obstacles) resolveCircleVsRect(e, rect);
}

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
