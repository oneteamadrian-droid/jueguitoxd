/** Every number of the radio (`docs/design/ENTREGA_RADIO.md`): the dial, how each one breathes and how long they last. */
export const DIAL_RULES = {
  /** Shorter than this is two knocks, as always. */
  holdSec: 0.24,
  moveShare: 0.42,
  /** Pointing within the first, the voice is as clear as it gets; past the second there is only noise. */
  alignFullRad: 0.17,
  alignLostRad: 0.62,
  /** How clear a voice is from its own room, from the next one, and so on. The last holds for the rest. */
  clearByRooms: [1, 0.96, 0.88, 0.8, 0.72, 0.64],
  /** A whole line with at least this clarity tells who it is. */
  hearClarity: 0.55,
  /** Seconds after letting go in which two knocks still go to the voice that was tuned. */
  answerSec: 6,
  /** The needle comes up and goes down in this long. */
  raiseSec: 0.12,
  fadeSec: 0.35,
  /** Two voices behind the same door are this far apart on the dial, each to its side. */
  sameDoorRad: 0.34,
  /** Between one knock and the next, and until the one that comes by mistake. */
  knockGapSec: 0.14,
  strayKnockSec: 1.3,
  /** Scratching on the microphone. */
  scratchSec: 1.9,
  /** The living take this long to answer. The dead do not. */
  replySec: 1.1,
  /** The trace on the ring: samples kept and samples per second. */
  traceSize: 96,
  traceHz: 32,
} as const;

export const BREATH_RULES = {
  /** The living: from shortest to longest, never the same twice in a row. */
  human: [0.42, 1.05],
  sahri: [1.7, 2.3],
  /** What the Rift copied: always this. */
  copiedSec: 0.7,
  /** Rift Pressure from which the dead breathe, and act from which all of them do. */
  copyPressure: 3,
  copyAct: 3,
  lineSec: 3.3,
  gapSec: 1.15,
} as const;

export const VOICE_RULES = {
  /** Fights they last over the ones on the way to them, and those that two knocks add. */
  spareFights: 1,
  answerFights: 1,
  /** Outings without getting to somebody who was heard. The last one finds them dead. */
  outingsLost: 2,
  /** Outings before a lost voice calls again. */
  outingsToReturn: 2,
  /** This close to the radio of one of the dead, the voice stops and the floor gets up. */
  trapPx: 112,
  /** By act. One more if the player had answered. */
  trapCount: [3, 4, 4, 5, 5],
  trapNearestPx: 130,
  trapFarthestPx: 330,
  /** A shot that passes this close to the radio breaks it. */
  radioHitPx: 17,
  /** The set by itself hisses this far away. */
  hissPx: 420,
} as const;

/** Rooms where nobody calls from: refuges, ends of act, and rooms whose scene needs all the attention. */
export const VOICE_FREE_ROOMS: ReadonlySet<string> = new Set([
  'bastion_b1_puerta_dique', 'bastion_b2_patio_municion', 'bastion_s3_pasarela_compuerta', 'bastion_b4_nucleo_monolito',
  'architect_forge_arena', 'sovereign_spire_arena', 'cenizas_l6_deposito', 'trono_l2_salon_juramentos', 'trono_l5_la_mesa',
]);

export const VOICE_REGIONS: Readonly<Record<string, 1 | 2 | 3 | 4 | 5>> = {
  bastionAct1: 1, crucible_region_1: 2, voltaic_sanctum_2: 3, cenizasAct4: 4, tronoAct5: 5,
};
