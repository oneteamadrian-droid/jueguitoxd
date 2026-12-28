/**
 * The truce of Stage 1-1: its state, its sanitizer and the questions other systems ask about it. Pure on purpose:
 * `corpseRising.ts` and `worldCombat.ts` import this file, so it imports no system. The scene is in `truceSystem.ts`.
 */
import type { EnemyEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { FEEL } from '../data/feel';
import { TRUCE_RULES, TRUCE_TOGETHER as TOGETHER } from '../data/truce';

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Absorbs the rounding left after adding many frame steps to a timer. */
export const TRUCE_EPSILON = 1e-6;

const PHASES = ['reserved', 'war', 'beating', 'ceasefire', 'embrace', 'together', 'aftermath', 'done'] as const;
export type TrucePhase = (typeof PHASES)[number];

const OUTCOMES = ['teru_shot', 'watched', 'broken'] as const;
export type TruceOutcome = (typeof OUTCOMES)[number];

export interface TruceRunState {
  /** Stage node that holds the scene. */
  nodeId: string;
  phase: TrucePhase;
  /** Seconds since Teru stood up; since the decision in `together`, and since they part in `aftermath`. */
  clock: number;
  teruBodyId: number | null;
  teruEnemyId: number | null;
  itheEnemyId: number | null;
  /** `clock` when Ithe reached Teru. After the decision, when he knelt. */
  contactClock: number | null;
  /** Seconds Ithe has been running. */
  runSec: number;
  /** Seconds since the player last attacked. */
  attackAgeSec: number;
  seenShots: number;
  seenMeleeCooldown: number;
  seenAbilityCooldown: number;
  seenSkillCooldown: number;
  /** Who was hit since the last tick. */
  pendingHit: 'teru' | 'marea' | null;
  outcome: TruceOutcome | null;
  /** Where Ithe dropped his weapon, which is also where he began to run. */
  weapon: Vec2 | null;
  saidName: boolean;
  saidWarning: boolean;
  saidRadio: boolean;
  /** Centre of the ring of soldiers while both armies fight together. */
  rally: Vec2 | null;
  /** Waves of bodies already out of the mud. */
  nextWave: number;
  /** Aimed hits of the player on them, slowly forgotten. */
  strikes: number;
  saidBehind: boolean;
  saidTogetherRadio: boolean;
  tossedAmmo: boolean;
}

/** Runs saved before the minute existed have none of these. */
const TOGETHER_START = {
  rally: null, nextWave: 0, strikes: 0, saidBehind: false, saidTogetherRadio: false, tossedAmmo: false,
} as const satisfies Partial<TruceRunState>;

export function createTruceRunState(nodeId: string, phase: TrucePhase = 'reserved'): TruceRunState {
  return {
    nodeId,
    phase,
    clock: 0,
    teruBodyId: null,
    teruEnemyId: null,
    itheEnemyId: null,
    contactClock: null,
    runSec: 0,
    attackAgeSec: 0,
    seenShots: 0,
    seenMeleeCooldown: 0,
    seenAbilityCooldown: 0,
    seenSkillCooldown: 0,
    pendingHit: null,
    outcome: null,
    weapon: null,
    saidName: false,
    saidWarning: false,
    saidRadio: false,
    ...TOGETHER_START,
  };
}

/** The truce, only while the player is in its room. */
export function activeTruce(world: World): TruceRunState | null {
  const t = world.runtime.truce;
  return t && world.runtime.stageGraph?.currentNodeId === t.nodeId ? t : null;
}

/** Stands down for the scene: harmless, out of reach of the AI and moved only by `stepTruceActor`. */
export function isTruceHeld(e: EnemyEntity): boolean {
  return !e.dying && e.truceHold !== undefined;
}

const isScenePhase = (phase: TrucePhase | undefined): boolean =>
  phase === 'ceasefire' || phase === 'embrace' || phase === 'together' || phase === 'aftermath';

/** From the moment Teru stands up until nobody is held any more. */
export function isTruceScene(world: World): boolean {
  return isScenePhase(activeTruce(world)?.phase);
}

/** A soldier of the Tide who fights beside the player during the minute. Neither Teru nor Ithe is one. */
export function isTruceFighter(world: World, e: EnemyEntity): boolean {
  const t = activeTruce(world);
  return t?.phase === 'together' && isTruceHeld(e) && e.faction === 'marea' && e.id !== t.teruEnemyId && e.id !== t.itheEnemyId;
}

/** Whoever the bullets of the player go through during the minute: the fighters, and Ithe on his knees. */
export function isTruceComrade(world: World, e: EnemyEntity): boolean {
  if (isTruceFighter(world, e)) return true;
  const t = activeTruce(world);
  return t?.phase === 'together' && e.id === t.itheEnemyId && isTruceHeld(e) && e.truceHold?.gesture === 'kneel';
}

/** The music is gone from the first body until the decision. */
export function isTruceSilent(world: World): boolean {
  const phase = activeTruce(world)?.phase;
  return phase === 'beating' || phase === 'ceasefire' || phase === 'embrace';
}

// ---------------------------------------------------------------- the first body

/** While the scene waits for Teru or shows him, nobody else's body beats. */
export function mayLeaveTruceBody(world: World): boolean {
  return !isTruceSilent(world);
}

/** The first soldier to leave a body is Teru, whoever he is. */
export function layTruceBody(world: World, corpseId: number): void {
  const t = activeTruce(world);
  if (t?.phase !== 'war') return;
  t.teruBodyId = corpseId;
  t.phase = 'beating';
}

/** Teru's body: no blade and no blast cuts it. */
export function isTruceBody(world: World, corpseId: number): boolean {
  const t = activeTruce(world);
  return t?.phase === 'beating' && t.teruBodyId === corpseId;
}

// ---------------------------------------------------------------- hits

/** `clock` of the aftermath when this soldier starts to leave. */
export function truceWithdrawStart(t: TruceRunState, e: EnemyEntity): number {
  if (e.id === t.teruEnemyId) return Infinity;
  if (e.id !== t.itheEnemyId) return TRUCE_RULES.stillSec;
  return t.contactClock === null ? Infinity : t.contactClock + TRUCE_RULES.kneelSec;
}

/** The player was after a Levantado, or a body, and he was in the way. */
function isStrayHit(world: World, e: EnemyEntity): boolean {
  const { x, y, aimAngle } = world.player;
  const explains = (at: Vec2): boolean => {
    if (distance(at, e) <= TOGETHER.strayNearPx) return true;
    const off = Math.atan2(at.y - y, at.x - x) - aimAngle;
    return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= TOGETHER.strayConeRad;
  };
  return world.runtime.risingCorpses.some(explains) ||
    world.enemies.some((o) => !o.dying && o.risenFromCorpseId !== undefined && explains(o));
}

/**
 * Damage to somebody the truce holds. Returns true when it must do nothing but be written down: whether it was the
 * player's is decided by the tick, because damage carries no source.
 */
export function absorbTruceHit(world: World, e: EnemyEntity): boolean {
  if (!isTruceHeld(e)) return false;
  const t = activeTruce(world);
  if (!t) return false;
  const isTeru = e.id === t.teruEnemyId;
  const isIthe = e.id === t.itheEnemyId;
  // The fight is still dying down for the rest.
  if (!isTeru && !isIthe && t.phase === 'ceasefire' && t.clock < TRUCE_RULES.runAtSec - TRUCE_EPSILON) return false;
  e.hitFlashTimer = FEEL.hitFlash.enemySec;
  if (t.phase === 'together') {
    // Neither the end of the burst that decided nor a bullet meant for the dead turns them.
    if (t.clock >= TOGETHER.formFromSec - TRUCE_EPSILON && !isStrayHit(world, e)) t.pendingHit = 'marea';
  } else if (t.phase === 'aftermath') {
    // The end of the burst that decided is not a second decision: only those who are already leaving can answer.
    if (t.clock >= truceWithdrawStart(t, e) - TRUCE_EPSILON) t.pendingHit = 'marea';
  } else if (isTeru || (isIthe && t.phase === 'embrace')) {
    t.pendingHit = 'teru';
  } else {
    t.pendingHit ??= 'marea';
  }
  return true;
}

/** Damage carries no source, so what the player does is read from their own attacks. */
export function trackPlayerAttacks(world: World, t: TruceRunState, dt: number): void {
  const p = world.player;
  const skill = p.classSkillCooldownTimer ?? 0;
  const attacked =
    world.shotsFired > t.seenShots ||
    p.meleeCooldownTimer > t.seenMeleeCooldown ||
    p.abilityCooldownTimer > t.seenAbilityCooldown ||
    skill > t.seenSkillCooldown ||
    p.trackingActive;
  t.attackAgeSec = attacked ? 0 : t.attackAgeSec + dt;
  t.seenShots = world.shotsFired;
  t.seenMeleeCooldown = p.meleeCooldownTimer;
  t.seenAbilityCooldown = p.abilityCooldownTimer;
  t.seenSkillCooldown = skill;
}

// ---------------------------------------------------------------- places of the scene

/** Where Ithe ends: on the side he came from and a little lower. */
export function contactSpot(t: TruceRunState, teru: Vec2): Vec2 {
  const side = (t.weapon?.x ?? teru.x) < teru.x ? -1 : 1;
  const across = Math.sqrt(TRUCE_RULES.contactGapPx ** 2 - TRUCE_RULES.contactDropPx ** 2);
  return { x: teru.x + side * across, y: teru.y + TRUCE_RULES.contactDropPx };
}

export function hasArrived(t: TruceRunState, ithe: EnemyEntity): boolean {
  if (!t.weapon || !ithe.truceHold) return false;
  return distance(ithe, contactSpot(t, { x: ithe.truceHold.faceX, y: ithe.truceHold.faceY })) < TRUCE_EPSILON;
}

/** Middle of the wall farthest from the player. */
export function farthestWall(world: World): Vec2 {
  const { width, height } = world.room;
  const { x, y } = world.player;
  const walls = [
    { far: y, x: width / 2, y: 0 },
    { far: height - y, x: width / 2, y: height },
    { far: x, x: 0, y: height / 2 },
    { far: width - x, x: width, y: height / 2 },
  ];
  return walls.reduce((best, wall) => (wall.far > best.far ? wall : best));
}

// ---------------------------------------------------------------- camera and drawing

/** Seconds into the embrace, or 0 outside it. */
export function getTruceEmbraceSec(world: World): number {
  const t = activeTruce(world);
  return t?.phase === 'embrace' && t.contactClock !== null ? t.clock - t.contactClock : 0;
}

export function getTruceFocus(world: World): Vec2 | null {
  const t = activeTruce(world);
  if (t?.phase !== 'ceasefire' && t?.phase !== 'embrace') return null;
  if (t.clock < TRUCE_RULES.focusFromSec - TRUCE_EPSILON) return null;
  const teru = world.enemies.find((e) => e.id === t.teruEnemyId);
  if (!teru) return null;
  const ithe = t.phase === 'embrace' ? world.enemies.find((e) => e.id === t.itheEnemyId) : undefined;
  return ithe ? { x: (teru.x + ithe.x) / 2, y: (teru.y + ithe.y) / 2 } : { x: teru.x, y: teru.y };
}

/** The weapon on the floor, until the scene is over. */
export function getTruceDroppedWeapon(world: World): Vec2 | null {
  const t = activeTruce(world);
  return t && t.phase !== 'done' ? t.weapon : null;
}

// ---------------------------------------------------------------- saves

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const finiteOrNull = (v: unknown): v is number | null => v === null || finite(v);
const isPoint = (v: unknown): v is Vec2 =>
  typeof v === 'object' && v !== null && finite((v as Partial<Vec2>).x) && finite((v as Partial<Vec2>).y);

function isValidState(s: Partial<TruceRunState>): s is TruceRunState {
  return (
    typeof s.nodeId === 'string' && s.nodeId.length > 0 &&
    PHASES.some((p) => p === s.phase) &&
    finite(s.clock) && finite(s.runSec) && finite(s.attackAgeSec) && finite(s.seenShots) &&
    finite(s.seenMeleeCooldown) && finite(s.seenAbilityCooldown) && finite(s.seenSkillCooldown) &&
    finiteOrNull(s.teruBodyId) && finiteOrNull(s.teruEnemyId) && finiteOrNull(s.itheEnemyId) && finiteOrNull(s.contactClock) &&
    (s.pendingHit === null || s.pendingHit === 'teru' || s.pendingHit === 'marea') &&
    (s.outcome === null || OUTCOMES.some((o) => o === s.outcome)) &&
    (s.weapon === null || isPoint(s.weapon)) &&
    (s.rally === null || isPoint(s.rally)) && finite(s.strikes) && s.strikes >= 0 &&
    Number.isInteger(s.nextWave) && Number(s.nextWave) >= 0 && Number(s.nextWave) <= TOGETHER.waves.length &&
    [s.saidName, s.saidWarning, s.saidRadio, s.saidBehind, s.saidTogetherRadio, s.tossedAmmo].every((v) => typeof v === 'boolean')
  );
}

/** The ring forms at a fixed second: past it there is always a centre. */
const lacksRally = (t: TruceRunState): boolean => t.phase === 'together' && t.clock > TOGETHER.formFromSec && t.rally === null;

function namesSomebodyMissing(t: TruceRunState, enemies: readonly EnemyEntity[]): boolean {
  const missing = (id: number | null): boolean => id !== null && !enemies.some((e) => e.id === id);
  if (t.phase === 'together' || t.phase === 'aftermath') return missing(t.teruEnemyId);
  return (t.phase === 'ceasefire' || t.phase === 'embrace') && (missing(t.teruEnemyId) || missing(t.itheEnemyId));
}

/**
 * Truce of a save. Runs saved before it existed have none and play the ordinary room; a broken one is over. Nobody
 * stays held unless the scene is really going on.
 */
export function sanitizeTruceRunState(raw: unknown, enemies: readonly EnemyEntity[]): TruceRunState | null {
  let state: TruceRunState | null = null;
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const s: Partial<TruceRunState> = { ...TOGETHER_START, ...(raw as Partial<TruceRunState>) };
    state = isValidState(s) && !namesSomebodyMissing(s, enemies) && !lacksRally(s)
      ? { ...s, weapon: s.weapon && { x: s.weapon.x, y: s.weapon.y }, rally: s.rally && { x: s.rally.x, y: s.rally.y } }
      : createTruceRunState(typeof s.nodeId === 'string' ? s.nodeId : '', 'done');
  }
  const inScene = isScenePhase(state?.phase);
  for (const e of enemies) {
    delete e.truceGrab;
    if (!inScene) delete e.truceHold;
  }
  return state;
}
