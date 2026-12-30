/** What a body has lost in this fight (`src/systems/wounds.ts`, `src/systems/bossBreaking.ts`). */

/** Where a blow comes from and with what. Without it a blow reaches the body as a whole (poison, chains, relics). */
export interface StrikeInfo {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  /** `melee` is close enough to finish somebody off; `blade` is a wave that travels. */
  readonly kind: 'shot' | 'blade' | 'melee' | 'blast';
}

/** Bits of `EnemyWoundState.mask` for everybody but the bosses. For a boss, bit i is piece i of `BOSS_BODIES`. */
export const WOUND = { arms: 1, legs: 2, head: 4 } as const;

export interface EnemyWoundState {
  mask: number;
  /** Seconds left on the knee: whoever gets close can finish it. */
  kneelSec: number;
  /** Bosses only, never sent to guests: damage taken by each piece. */
  taken?: number[];
  /** Who runs away without a weapon: seconds until it gives up. */
  fleeSec?: number;
  /** Seconds until an ordinary body bleeds out. */
  bleedSec?: number;
}
