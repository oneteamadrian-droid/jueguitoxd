/**
 * Yhara Dal: her state, its sanitizer and whether she is there to be painted. Pure on purpose, like `reyesState.ts`.
 * What she does is in `yharaSystem.ts`. She depends on the truce, never the other way round.
 */
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { YHARA_RULES as RULES } from '../data/yhara';
import type { ReyesTracer } from './reyesState';
import { activeTruce, type TruceRunState } from './truceState';

const PHASES = ['arriving', 'kneeling', 'beside', 'leaving'] as const;
export type YharaPhase = (typeof PHASES)[number];

const MANNERS = ['farewell', 'fire', 'quiet'] as const;
export type YharaManner = (typeof MANNERS)[number];

export interface YharaRunState {
  phase: YharaPhase;
  /** How she leaves. Null until she does. */
  manner: YharaManner | null;
  /** Seconds since she appeared; since she began to leave in `leaving`. */
  clock: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  /** Where she is walking to. */
  post: Vec2 | null;
  /** Speed of the walk to her brother. */
  speed: number;
  shotTimer: number;
  tracer: Omit<ReyesTracer, 'hostile'> | null;
  /** 0 to 1. */
  fade: number;
  /** `world.shotsFired` in the last tick. */
  seenShots: number;
  saidHalt: boolean;
  joinedRing: boolean;
}

export function createYharaRunState(x: number, y: number): YharaRunState {
  return {
    phase: 'arriving',
    manner: null,
    clock: 0,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    radius: RULES.radius,
    facing: 0,
    post: null,
    speed: RULES.minSpeed,
    shotTimer: RULES.firstShotSec,
    tracer: null,
    fade: 0,
    seenShots: 0,
    saidHalt: false,
    joinedRing: false,
  };
}

export function isYharaDrawn(world: World): boolean {
  return world.runtime.yhara !== null && activeTruce(world) !== null;
}

// ---------------------------------------------------------------- saves

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPoint = (v: unknown): v is Vec2 =>
  typeof v === 'object' && v !== null && finite((v as Partial<Vec2>).x) && finite((v as Partial<Vec2>).y);

function isValidState(s: Partial<YharaRunState>): s is YharaRunState {
  return (
    PHASES.some((p) => p === s.phase) &&
    (s.manner === null ? s.phase !== 'leaving' : MANNERS.some((m) => m === s.manner)) &&
    [s.clock, s.x, s.y, s.facing, s.speed, s.shotTimer, s.fade, s.seenShots].every(finite) &&
    (s.post === null || isPoint(s.post)) &&
    typeof s.saidHalt === 'boolean' && typeof s.joinedRing === 'boolean'
  );
}

/** Yhara of a save. `truce` is already sanitized. Null when there is none, when she is broken or when it is not her moment. */
export function sanitizeYharaRunState(raw: unknown, truce: TruceRunState | null): YharaRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  if (!truce || truce.phase === 'reserved' || truce.phase === 'war' || truce.phase === 'beating') return null;
  const s = raw as Partial<YharaRunState>;
  if (!isValidState(s)) return null;
  return {
    ...s,
    prevX: s.x,
    prevY: s.y,
    vx: 0,
    vy: 0,
    radius: RULES.radius,
    post: s.post && { x: s.post.x, y: s.post.y },
    fade: Math.max(0, Math.min(1, s.fade)),
    tracer: null,
  };
}
