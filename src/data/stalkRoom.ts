/**
 * The dark room of Act 1: one or two stalkers walk around the hero in the dark, hold their breath and strike.
 * Pure data and deterministic helpers (no imports from core, systems or renderer).
 */

export type LurkPhase = 'prowl' | 'hush' | 'strike';

export interface LurkState {
  phase: LurkPhase;
  /** Seconds left of the wait (`prowl`) or of the silence (`hush`). */
  timer: number;
  /** Attacks already finished. */
  strikes: number;
  /** Side of the hero's back he circles towards. */
  side: 1 | -1;
  /** The attack of this `strike` has really started. */
  struck: boolean;
  strikeSec: number;
  /** Seconds he stays visible after a hit. */
  seenSec: number;
  /** 0 is hidden, 1 is fully visible. */
  shown: number;
  lastHp: number;
}

export const STALK_RULES = {
  stages: [2, 4],
  archetype: 'phase_stalker',
  hpMultSolo: 2.4,
  hpMultPair: 1.6,
  ringPx: 330,
  backOffsetRad: 0.7,
  maxStepRad: 0.6,
  arrivePx: 14,
  speedMult: 0.62,
  hurryMult: 1.35,
  hurryNearPx: 240,
  firstWaitSec: 7,
  waitMinSec: 4.5,
  waitMaxSec: 7,
  woundedWaitMinSec: 2.5,
  woundedWaitMaxSec: 4,
  woundedHpFrac: 0.5,
  hushSec: 1.1,
  hushMaxDistPx: 440,
  strikeTimeoutSec: 5,
  nearSeenPx: 150,
  coneHalfRad: 0.54,
  coneRangePx: 300,
  hitSeenSec: 1.2,
  fadeInSec: 0.08,
  fadeOutSec: 0.45,
  hiddenBelow: 0.02,
  breathCycleSec: 2.6,
  exhaleAtSec: 0.9,
  woundedBreathCycleSec: 1.5,
  woundedExhaleAtSec: 0.55,
  stepEverySec: 0.42,
  stepMinSpeed: 40,
} as const;

export function createLurkState(hp: number, side: 1 | -1): LurkState {
  return {
    phase: 'prowl',
    timer: STALK_RULES.firstWaitSec,
    strikes: 0,
    side,
    struck: false,
    strikeSec: 0,
    seenSec: 0,
    shown: 0,
    lastHp: hp,
  };
}

/** True while nobody can see him: every layer that would give him away skips him. */
export function isHiddenInDark(e: { dying: boolean; lurk?: LurkState }): boolean {
  return !e.dying && e.lurk !== undefined && e.lurk.shown <= STALK_RULES.hiddenBelow;
}
