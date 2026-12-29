/**
 * The truce of one minute (`docs/design/HISTORIA.md`): every number and every room text of the scene in the exit room
 * of Stage 1-1. Pure static data.
 */
import type { EnemyArchetype, StoryFactId } from '../core/types';

type Soldier = Exclude<EnemyArchetype, 'boss'>;

export const TRUCE_FACT_IDS = {
  teru_shot: 'act1.truce.teru_shot',
  watched: 'act1.truce.watched',
  broken: 'act1.truce.broken',
} as const satisfies Record<string, StoryFactId>;

export const TRUCE_RULES = {
  squad: ['feinter', 'lancer', 'sniper', 'feinter', 'lancer', 'sniper'] as readonly Soldier[],
  reinforcements: ['lancer', 'sniper', 'feinter'] as readonly Soldier[],
  /** Two Marea scouts arriving from the trench edge if the player cleared every soldier before Teru rises. */
  scouts: ['lancer', 'feinter'] as readonly Soldier[],
  reinforceTelegraphSec: 0.9,
  scoutSpreadPx: 44,
  spawnJitterPx: 48,
  /** Age of the first body when the second group is announced, so somebody is alive to see him rise. */
  reinforceAtBodySec: 3.1,

  // Seconds since Teru stands up
  holdStepSec: 0.3,
  holdAllSec: 1.5,
  nameAtSec: 1.1,
  nameVisibleSec: 1.4,
  focusFromSec: 0.9,
  /** Ithe drops his weapon and runs; from here on nobody who stands down can be hurt. */
  runAtSec: 2.5,
  warningVisibleSec: 1.8,
  /** Neither the embrace nor a decision can come before this. */
  decideFromSec: 3.2,
  radioFromSec: 4.5,

  // The run and the embrace
  runMinSpeed: 150,
  /** The run is as fast as it takes to cover the starting distance in this time. */
  runCoverSec: 3,
  runCollideSec: 2.0,
  runFinishSec: 1.8,
  contactGapPx: 24,
  /** Ithe stands this much lower, so he is drawn in front. */
  contactDropPx: 2,
  radioAfterContactSec: 0.5,
  embraceSec: 6.0,

  /** A hit only counts as the player's when they attacked this recently. */
  attackMemorySec: 1.5,

  // Seconds since the decision
  stillSec: 1.0,
  teruReleaseSec: 1.0,
  kneelSec: 2.5,
  withdrawSpeed: 130,
  withdrawSec: 3.0,
  fadeSec: 0.8,
  releaseCooldownSec: 0.8,

  textOffsetY: 34,
} as const;

interface TogetherWave {
  /** Second of the minute at which its bodies begin to beat. */
  readonly atSec: number;
  readonly bodies: readonly Soldier[];
}

/** The minute both armies fight the same thing (`systems/truceTogether.ts`). Seconds since the decision. */
export const TRUCE_TOGETHER = {
  lengthSec: 60,

  // The ring of soldiers
  formFromSec: 1.0,
  ringRadiusPx: 120,
  walkSpeed: 120,
  shotEverySec: 1.8,
  /** Nobody shoots in step with the one beside him. */
  shotStaggerSec: 0.45,
  shotDamage: 6,
  shotRangePx: 460,
  shotTracerSec: 0.07,

  // The Levantados that embrace them
  /** A soldier is hunted when he is this much closer than whoever they were after. */
  huntRatio: 0.7,
  grabReachPx: 4,
  grabEverySec: 1.2,
  grabDamage: 24,

  // The bodies that come out of the mud
  waves: [
    { atSec: 4.0, bodies: ['lancer', 'feinter'] },
    { atSec: 16.0, bodies: ['lancer', 'sniper', 'feinter'] },
    { atSec: 28.0, bodies: ['feinter', 'lancer', 'feinter'] },
    { atSec: 40.0, bodies: ['lancer', 'sniper', 'feinter', 'lancer'] },
  ] as readonly TogetherWave[],
  /** Living Levantados plus beating bodies. */
  maxRisenAtOnce: 8,
  bodyMinRadiusPx: 260,
  bodyMaxRadiusPx: 340,
  bodyClearancePx: 140,

  // Voices and the gift
  behindAtSec: 7.5,
  behindVisibleSec: 1.8,
  radioAtSec: 10.0,
  tossAtSec: 22.0,
  tossSpeed: 160,
  farewellVisibleSec: 1.8,

  // Fire of the player on them
  strikeLimit: 4,
  strikeForgetSec: 2.0,
  /** A hit with a Levantado or a body this near, or this close to the aim, was not meant for them. */
  strayNearPx: 90,
  strayConeRad: 0.35,
} as const;

/** Shapes over the finished body. Fractions are of its height, measured from the feet and towards its front. */
export const TRUCE_DRAW = {
  shoulder: [0.16, 0.6],
  neckElbow: [0.26, 0.52],
  neckHand: [0.04, 0.74],
  embraceHandHeights: [0.58, 0.48],
  embraceReachPx: 22,
  /** Teru's arms do not stop closing. */
  embraceClosedPx: 16,
  embraceCloseFromSec: 2,
  embraceCloseToSec: 4,
  kneelScaleY: 0.82,
  armPx: 5,
  armEdgePx: 1,
  handRadiusPx: 2.6,
  weaponPx: [18, 3.2],
  weaponAngle: 0.5,
  /** From the centre of who dropped it to the floor at his feet. */
  weaponOffsetY: 13,
} as const;

export const TRUCE_TEXTS = {
  name: 'VOZ SAHRI: ¿Teru?',
  warning: 'VOZ SAHRI: ¡Ithe, no!',
  behind: 'VOZ SAHRI: ¡Detrás de ti!',
  farewell: 'VOZ SAHRI: Cada cual a su orilla.',
} as const;
