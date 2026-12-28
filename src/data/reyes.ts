/**
 * Sergeant Amparo Reyes (`docs/design/HISTORIA.md`, "La pérdida que nadie evita"): every number and every room text of
 * the first of our own who gets up. Her radio lines live in `radioCommsCatalog.ts`. Pure static data.
 */
import type { StoryFactId } from '../core/types';

export const REYES_FACT_ID = 'act1.reyes.fallen' as const satisfies StoryFactId;

export const REYES_RULES = {
  radius: 14,
  /** Her place is the left of the screen, wherever the player aims. */
  followOffset: { x: -58, y: 6 },

  // Shooting. It never kills and never counts as the player's
  shotEverySec: 2.2,
  shotRangePx: 420,
  shotDamage: 8,
  /** Whoever has this or less is left for the player. */
  shotMinTargetHp: 24,
  sightMarginPx: 4,
  shotTracerSec: 0.07,

  // What she says alive, in seconds of the stage with a living enemy
  lessonAtSec: 6,
  introAtSec: 22,

  // The fall, in the exit room
  fallAfterBodySec: 0.35,
  fallAtRoomSec: 7.0,
  fallTracerSec: 0.12,
  medicVisibleSec: 1.7,
  downCueSec: 1.9,

  // The body
  beatAfterEmbraceSec: 2.0,
  bodyMaxHp: 180,
  knocksCueSec: 1.4,

  // Up again
  risenAttackDelaySec: 1.8,
  repeatAtSec: 1.0,
  repeatVisibleSec: 2.2,
} as const;

/** From her centre: height of the muzzle and of the chest, and how far the rifle reaches. */
export const REYES_DRAW = {
  chestY: 14,
  muzzlePx: 20,
  tracerPx: 1.4,
  chestSwellX: 0.05,
  chestSwellY: 0.14,
} as const;

export const REYES_TEXTS = {
  callsign: 'REYES',
  medic: { ilsa: 'ILSA: ¡Reyes! ¡Médico!', teo: 'TEO: ¡Reyes! ¡Un médico, alguien!' },
  repeat: 'REYES: Respira. Apunta. Otra vez.',
} as const;
