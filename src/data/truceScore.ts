/**
 * The score of the truce of Stage 1-1 (`docs/design/HISTORIA.md`): how the Tide breathes as one, the dry drums of the
 * minute and the theme of Yhara. `core/narrative/truceCues.ts` decides when each thing sounds. Pure static data.
 */

export type TruceDrum = 'low' | 'stick';

interface ThemeNote {
  readonly hz: number;
  /** Step of the breath on which it starts during the minute. */
  readonly step: number;
  readonly sec: number;
  /** Seconds since she began to leave. */
  readonly farewellAtSec: number;
  readonly farewellSec: number;
}

export const TRUCE_SCORE = {
  // The grid. One breath is 6.0 s
  /** Seconds since Teru stood up, when the last rifle has stopped. */
  breathFromSec: 1.5,
  stepSec: 0.375,
  stepsPerBreath: 16,

  // The Tide breathing
  maxVoices: 4,
  /** Where the first and the second note of the breath begin. */
  breathSteps: [0, 4] as readonly [number, number],

  /** One pattern per number of waves already out. `L` is a low stroke, `s` a stick and `.` nothing. */
  drums: [
    'L...L...........',
    'L...L...s..s..s.',
    'L...L..ss.Ls..s.',
    'L.s.L.s.s.Ls.Ls.',
    'L.sLL.sLL.LsL.LL',
  ] as readonly string[],

  // Yhara
  theme: [
    { hz: 220.0, step: 0, sec: 1.4, farewellAtSec: 0.3, farewellSec: 1.0 },
    { hz: 261.63, step: 4, sec: 0.7, farewellAtSec: 1.2, farewellSec: 0.5 },
    { hz: 246.94, step: 6, sec: 0.7, farewellAtSec: 1.65, farewellSec: 0.5 },
    { hz: 164.81, step: 8, sec: 2.1, farewellAtSec: 2.1, farewellSec: 1.3 },
    { hz: 110.0, step: 14, sec: 2.2, farewellAtSec: 3.3, farewellSec: 2.4 },
  ] as readonly ThemeNote[],
  /** It sounds in the scored breaths 2, 5, 8... */
  themeEvery: 3,
  themeOffset: 2,
  themeVolume: 0.08,
  farewellVolume: 0.1,
  /** Whoever only watched never hears the last one: her brother is lost, and the phrase stays open. */
  farewellNotes: { teru_shot: 5, watched: 4 },
} as const;
