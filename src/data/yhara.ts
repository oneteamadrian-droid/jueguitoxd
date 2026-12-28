/**
 * Yhara Dal, who commands the Tide (`docs/design/HISTORIA.md`): every number and every line of hers in the truce of
 * Stage 1-1. How she stands still, walks and fades on an ordinary way out is in `TRUCE_RULES`. Pure static data.
 */

export const YHARA_RULES = {
  radius: 14,

  // Seconds since she appeared
  haltAtSec: 0.2,
  haltVisibleSec: 0.9,
  fadeInSec: 0.4,

  // The walk to her brother. She stops behind him as the player sees him
  standOffPx: 120,
  arriveInSec: 3.4,
  minSpeed: 110,
  maxSpeed: 240,
  /** On her knees by now, wherever she is. */
  kneelBySec: 5.0,

  // An attack on her is read from the aim
  aimMarginPx: 6,
  shotReachPx: 900,
  bladeReachPx: 110,

  // The minute
  ringRadiusPx: 60,
  ringSpeed: 120,
  firstShotSec: 1.8,
  shotEverySec: 3.6,
  shotDamage: 12,
  shotTracerSec: 0.07,

  // The way out
  farewellVisibleSec: 2.6,
  fireVisibleSec: 1.0,
  fireSpeed: 190,
  fireLeaveSec: 1.4,
  fireFadeSec: 1.0,
} as const;

/** She speaks low and never repeats an order. */
export const YHARA_TEXTS = {
  halt: 'YHARA: Alto.',
  farewell: {
    teru_shot: 'YHARA: Te he visto. Cada cual a su orilla.',
    watched: 'YHARA: Cada cual a su orilla.',
  },
  fire: 'YHARA: Fuego.',
} as const;
