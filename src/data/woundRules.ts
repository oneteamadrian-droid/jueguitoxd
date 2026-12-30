/** Numbers of the wounds that change how somebody fights (`src/systems/wounds.ts`). Bosses have theirs in `bossParts.ts`. */
export const WOUND_RULES = {
  /** Life left, as a share, at which a blow can take something off. Once per body. */
  hpShare: 0.55,
  /** On the knee after losing something: the moment to finish it. */
  kneelSec: 1.5,
  /** Without a weapon it comes with its hands. */
  handsSpeedMult: 1.3,
  handsWindupSec: 0.36,
  handsReachPx: 34,
  handsStartPx: 44,
  handsCooldownSec: 1.1,
  /** Without legs it crawls and fires slowly. */
  crawlSpeedMult: 0.34,
  crawlShotWindupSec: 0.6,
  crawlShotRangePx: 430,
  crawlShotCooldownSec: 2.8,
  crawlShotSpeed: 300,
  /** Whoever still lives and has lost the weapon runs, and then gives up. */
  fleeSec: 2.4,
  fleeSpeedMult: 1.15,
  /** Without a head it goes to the last shot it heard. */
  headlessSpeedMult: 0.8,
  headlessArrivePx: 26,
  headlessTouchPx: 14,
  /** Nobody stays on the floor for ever: a room always ends. */
  bleedOutSec: 18,
  finisherTossSpeed: 150,
} as const;
