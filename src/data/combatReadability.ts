/**
 * Limits that keep a fight readable: how bright a hero may get, how dark an enemy may get, how much glow may cover a
 * threat and how loud the floor may be. Presentation only; the shaders and the canvas passes are built from these.
 */

/** Light on the hero and the squad, as multiples of the painted colour. */
export const HERO_LIGHT_LIMITS = {
  /** Ambient plus diffuse, on its brightest channel. */
  diffuseMax: 1.12,
  specularMax: 0.12,
  rimMax: 0.3,
  /** Brightest channel of the lit pixel, before the film curve: under it two plates never merge into white. */
  peakMax: 0.8,
} as const;

/** What an enemy keeps in the darkest corner of a room. */
export const ENEMY_VISIBILITY = {
  /** Least light on the body, as a multiple of the painted colour. */
  lightMin: 0.62,
  /** Brightness of the line around its silhouette when nothing else lights it. */
  contourMin: 0.34,
  /** Width of that line in screen px. */
  contourPx: 2,
  /** Part of the darkness lightmap that is cut away over its body. */
  darknessCut: 0.7,
} as const;

/** Light cones, god rays and bloom that are taken away over each silhouette, 0 to 1. */
export const GLOW_GUARD = {
  actor: 0.85,
  threat: 1,
  /** A threat is never darker than this multiple of its own colour. */
  threatLightMin: 1,
} as const;

export const BLOOM_LIMITS = {
  coreHigh: 0.85,
  coreLow: 0.72,
  wideHigh: 0.48,
  /** Lamps, grates and slits of the room in the emissive buffer. The fight glows at full strength. */
  roomEmissive: 0.6,
} as const;

/** Opacity of everything on the floor that is only there to be looked at. Obstacles, pickups and hazards use 1. */
export const FLOOR_DECOR_ALPHA = 0.55;

/** Red and blue split on a hit. */
export const DAMAGE_FRINGE = {
  durationSec: 0.18,
  /** Largest distance between the red and the blue picture, in px. */
  maxOffsetPx: 4,
  /** The fringe starts at this part of each half axis, so the clean centre is its square: 67% of the screen. */
  cleanHalfAxis: 0.82,
} as const;
