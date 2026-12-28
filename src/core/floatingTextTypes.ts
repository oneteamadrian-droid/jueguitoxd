import type { Poolable } from '../engine/ObjectPool';

/**
 * What a floating text tells the player. Every caller must choose one (there is no default):
 * - `damage`: the result of a hit, anchored where it landed (numbers, blocks, broken shields).
 * - `reward`: something gained (gold, XP, mana, HP, materials).
 * - `callout`: a named event (synergy, contract, pact, loot, faction); one at a time in a fixed lane.
 * - `warning`: something that is about to threaten the squad; always shown at once.
 * - `voice`: words that someone in the room says, or a companion that needs help. The only text the clean HUD
 *   keeps during a fight.
 */
export const FLOATING_TEXT_CATEGORIES = ['damage', 'reward', 'callout', 'warning', 'voice'] as const;
export type FloatingTextCategory = (typeof FLOATING_TEXT_CATEGORIES)[number];

export function isFloatingTextCategory(value: unknown): value is FloatingTextCategory {
  return (FLOATING_TEXT_CATEGORIES as readonly unknown[]).includes(value);
}

export interface FloatingTextEntity extends Poolable {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
  category: FloatingTextCategory;
  /** Running total of a mergeable hit; 0 for crits, labels and every other text. */
  mergeAmount: number;
  /** Where and how long ago (seconds) the last merged hit landed. */
  hitX: number;
  hitY: number;
  sinceHit: number;
  /** Callouts only: waiting for the lane, in arrival order. */
  queued: boolean;
  order: number;
}

/** A floating text as the host sends it to its guests. */
export interface FloatingTextFx {
  x: number;
  y: number;
  text: string;
  color: string;
  category: FloatingTextCategory;
  scale: number;
  amount: number;
}
