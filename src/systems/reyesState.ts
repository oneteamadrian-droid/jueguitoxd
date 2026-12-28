/**
 * Sergeant Reyes: her state, its sanitizer and the questions other systems ask about her. Pure on purpose, because
 * `corpseRising.ts` imports this file. What she does is in `reyesSystem.ts`. She depends on the truce, never the other
 * way round: without her the truce plays exactly the same.
 */
import type { RisingCorpse } from '../core/factionTypes';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { REYES_RULES as RULES } from '../data/reyes';
import { activeTruce, isTruceSilent, type TruceRunState } from './truceState';

const PHASES = ['with_you', 'down', 'beating', 'risen', 'cut'] as const;
export type ReyesPhase = (typeof PHASES)[number];

/** A shot for the eye only: whatever it did is already done. */
export interface ReyesTracer {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  timer: number;
  /** The one that brings her down. */
  hostile: boolean;
}

export interface ReyesRunState {
  phase: ReyesPhase;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  shotTimer: number;
  tracer: ReyesTracer | null;
  /** Seconds of Stage 1-1 with a living Tide enemy in the room. */
  hostileSec: number;
  /** Health of the player in the last tick, to notice the first wound. */
  seenHp: number | null;
  /** Seconds since the first soldier of the exit room fell. */
  firstBodySec: number | null;
  /** Seconds since she fell. */
  fallSec: number;
  /** Seconds since she got up. */
  risenSec: number;
  /** Id of her `RisingCorpse`, and later of the body her Levantado got up from. */
  bodyId: number | null;
  saidLesson: boolean;
  saidWarning: boolean;
  saidIntro: boolean;
  saidDown: boolean;
  saidKnocks: boolean;
  saidRepeat: boolean;
}

export function createReyesRunState(x: number, y: number): ReyesRunState {
  return {
    phase: 'with_you',
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    radius: RULES.radius,
    facing: 0,
    shotTimer: RULES.shotEverySec,
    tracer: null,
    hostileSec: 0,
    seenHp: null,
    firstBodySec: null,
    fallSec: 0,
    risenSec: 0,
    bodyId: null,
    saidLesson: false,
    saidWarning: false,
    saidIntro: false,
    saidDown: false,
    saidKnocks: false,
    saidRepeat: false,
  };
}

/** Her Levantado, also while it falls for the second time. */
export function findRisenReyes(enemies: readonly EnemyEntity[]): EnemyEntity | undefined {
  return enemies.find((e) => e.risenAs === 'reyes');
}

export function findReyesBody(corpses: readonly RisingCorpse[]): RisingCorpse | undefined {
  return corpses.find((c) => c.risenAs === 'reyes');
}

/** She is on the floor and has not begun to beat: the room is still waiting for her. */
export function isReyesDown(world: World): boolean {
  return world.runtime.reyes?.phase === 'down' && activeTruce(world) !== null;
}

/** Her body lies in this room. While her Levantado is there, that one is the body. */
export function isReyesOnFloor(world: World): boolean {
  const phase = world.runtime.reyes?.phase;
  if (phase !== 'down' && phase !== 'beating' && phase !== 'cut') return false;
  return activeTruce(world) !== null && findRisenReyes(world.enemies) === undefined;
}

/**
 * No music over the truce, nor over her knocks when it ended quietly. When it was broken the fight comes back at once.
 * `isTruceSilent` stays apart because `mayLeaveTruceBody` depends on it.
 */
export function isSceneSilent(world: World): boolean {
  if (isTruceSilent(world)) return true;
  if (world.runtime.reyes?.phase !== 'beating') return false;
  const outcome = activeTruce(world)?.outcome;
  return outcome === 'teru_shot' || outcome === 'watched';
}

// ---------------------------------------------------------------- saves

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const finiteOrNull = (v: unknown): v is number | null => v === null || finite(v);

function isValidState(s: Partial<ReyesRunState>): s is ReyesRunState {
  return (
    PHASES.some((p) => p === s.phase) &&
    [s.x, s.y, s.facing, s.shotTimer, s.hostileSec, s.fallSec, s.risenSec].every(finite) &&
    [s.seenHp, s.firstBodySec, s.bodyId].every(finiteOrNull) &&
    [s.saidLesson, s.saidWarning, s.saidIntro, s.saidDown, s.saidKnocks, s.saidRepeat].every((v) => typeof v === 'boolean')
  );
}

export interface ReyesSaveContext {
  readonly enemies: readonly EnemyEntity[];
  readonly corpses: readonly RisingCorpse[];
  /** Already sanitized. */
  readonly truce: TruceRunState | null;
  /** `act1.reyes.fallen` is recorded: she cannot be alive any more. */
  readonly hasFallen: boolean;
}

function contradictsSave(s: ReyesRunState, { enemies, corpses, truce, hasFallen }: ReyesSaveContext): boolean {
  if (!truce) return true;
  if (s.phase === 'with_you' || s.phase === 'down') return hasFallen;
  if (s.phase === 'beating') return findReyesBody(corpses)?.id !== s.bodyId || s.bodyId === null;
  return s.phase === 'risen' && (s.bodyId === null || findRisenReyes(enemies)?.risenFromCorpseId !== s.bodyId);
}

/**
 * Reyes of a save. Null when there is none, when it is broken or when it says something the rest of the save denies.
 * Then nobody else is her: a body left without a story is an ordinary one, so it can never lock the room.
 */
export function sanitizeReyesRunState(raw: unknown, save: ReyesSaveContext): ReyesRunState | null {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const s = raw as Partial<ReyesRunState>;
    if (isValidState(s) && !contradictsSave(s, save)) {
      return { ...s, prevX: s.x, prevY: s.y, vx: 0, vy: 0, radius: RULES.radius, tracer: null };
    }
  }
  for (const it of [...save.corpses, ...save.enemies]) delete it.risenAs;
  return null;
}
