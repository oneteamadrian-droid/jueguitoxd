/**
 * Bright-room duels of Act 1, stages 2 to 5: one Anudado (or an Anudado and a Mudo) waits in silence;
 * at half health or when his partner falls, the Anudado drops his shield for good and chains two charges.
 * Pure data and deterministic helpers (no imports from core, systems or renderer).
 */

export type DuelPhase = 'waiting' | 'fighting' | 'dropping';

export interface DuelState {
  phase: DuelPhase;
  /** Seconds in the phase. */
  clock: number;
  /** A shot rang on his shield while he waited. */
  provoked: boolean;
  hadPartner: boolean;
  lastHp: number;
  /** He was charging on the last tick. */
  wasActive: boolean;
  /** The charge that ends next is the second of the pair. */
  chained: boolean;
  /** Start the second charge as soon as he is idle. */
  chainNext: boolean;
}

export interface DroppedShield {
  x: number;
  y: number;
  angle: number;
  ownerId: number;
}

export const DUEL_RULES = {
  stages: [2, 3, 4, 5],
  pairFromStage: 4,
  anudadoArchetype: 'aegis_lancer',
  mudoArchetype: 'phase_stalker',
  anudadoHpMultSolo: 2.8,
  anudadoHpMultPair: 2.0,
  mudoHpMult: 1.6,
  pairOffsetPx: 70,
  startDistPx: 240,
  startGraceSec: 1,
  startTimeoutSec: 9,
  firstCooldownSec: 0.9,
  dropHpFrac: 0.5,
  dropSec: 0.7,
  dropCooldownSec: 0.35,
  dropAheadPx: 30,
  droppedSpeedMult: 1.25,
  chainRecoverySec: 0.28,
  wallSlamAboveSec: 0.53,
  turnHoldSec: 0.35,
  turnReadySec: 0.1,
  turnRangePx: 424,
} as const;

export const DUEL_LINES = { drop: 'Ya no necesito volver.' } as const;

export function createDuelState(hp: number, hadPartner: boolean): DuelState {
  return {
    phase: 'waiting',
    clock: 0,
    provoked: false,
    hadPartner,
    lastHp: hp,
    wasActive: false,
    chained: false,
    chainNext: false,
  };
}

export function isWaitingDuelist(e: { dying: boolean; duel?: DuelState }): boolean {
  return !e.dying && e.duel?.phase === 'waiting';
}
