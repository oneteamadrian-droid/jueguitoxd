/**
 * What follows you (`docs/design/DIRECCION.md`, "Lo que te sigue"): the rehearsal of you that closes Act 3. Once in Act 1
 * and once in Act 2 it is heard, then its prints come in, then it is there. It never hurts and nothing hurts it.
 */
export type FollowerShow = 'still' | 'mirror';

export const FOLLOWER_ACTS: Readonly<Record<string, { readonly show: FollowerShow; readonly heardAfterZones: readonly number[] }>> = {
  bastionAct1: { show: 'still', heardAfterZones: [1, 2] },
  crucible_region_1: { show: 'mirror', heardAfterZones: [2, 3] },
};

export const FOLLOWER_RULES = {
  /** Seconds of quiet before anything starts. */
  quietSec: 2.2,
  /** Your own steps, late. When you stop, there is one more. */
  stridePx: 58,
  echoDelaySec: 0.42,
  extraStepSec: 0.95,
  echoesToRemember: 9,
  echoBehindPx: 190,
  /** Its prints come in one by one, with nobody on them. */
  printEveryPx: 34,
  printEverySec: 0.36,
  printsFromPx: 220,
  printsToPx: 760,
  /** How far from you it stops. */
  nearestPx: 270,
  idealPx: 380,
  farthestPx: 560,
  /** Always inside the picture, below and above you too. */
  sameScreenYPx: 180,
  /** It is there when you were not looking, or after this long. */
  appearSec: 3.4,
  coneHalfRad: 0.62,
  /** Then it leaves: too close, a shot, or looked at for long enough. */
  tooClosePx: 200,
  shotPx: 84,
  lookedSec: { still: 5, mirror: 9 },
  /** The mirror repeats you late and the wrong way round. */
  mirrorDelaySec: 0.34,
  mirrorSpeed: 0.92,
  /** Your dash, three times too often. */
  dashSpeedPx: 760,
  dashSec: 0.17,
  dashPauseSec: 0.24,
} as const;

export const FOLLOWER_LINES = {
  heard: 'Por cada paso tuyo se oyen dos.',
  prints: 'Las huellas son de tus botas. Vienen hacia aquí.',
  left: { still: 'Llevaba tu arma. No respiraba.', mirror: 'Lleva una placa como la tuya. No pone nada.' },
} as const;

/** What the Sovereign remembers of those two times (first phase). */
export const FOLLOWER_MET_LINES = {
  shot: 'Ya me disparaste una vez. Me enseñaste a apartarme.',
  spared: 'Me viste y no disparaste. Yo habría disparado.',
} as const;
