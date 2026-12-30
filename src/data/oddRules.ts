/** Numbers of the five enemies with a rule of their own (`src/systems/enemyAI/oddArchetypesAI.ts`). */
import type { OddArchetypeId } from '../core/oddTypes';

export const ODD_RULES = {
  camillero: { liftSec: 2.2, maxLifted: 3, reachPx: 30, searchPx: 900, keepAwayPx: 280 },
  vertido: {
    puddleEverySec: 1.15, puddleRadius: 40, puddleSec: 3.4,
    /** Share of its life in shots that sets it, how fast it melts again, and how long the statue lasts. */
    crustHpShare: 0.42, meltPerSec: 0.22, statueSec: 4.5,
    softShotMult: 0.55, statueShotMult: 0.12, reachPx: 30,
  },
  zurdo: { keepPx: 260, driftSpeedMult: 0.5, windupSec: 0.35, shotSpeed: 430, cooldownSec: 0.75, rangePx: 720 },
  quieto: { aimHalfAngleRad: 0.24, aimRangePx: 640 },
  comensal: { arrivePx: 70, angrySpeedMult: 1.75, leaveSpeedMult: 1.4, leaveMaxSec: 7 },
} as const;

/** Which one can come in each act, and how often. It takes the place of an ordinary soldier. */
export const ODD_BY_REGION: Readonly<Record<string, { readonly id: OddArchetypeId; readonly chance: number; readonly count: number }>> = {
  bastionAct1: { id: 'camillero', chance: 0.4, count: 1 },
  crucible_region_1: { id: 'vertido', chance: 0.5, count: 2 },
  voltaic_sanctum_2: { id: 'zurdo', chance: 0.45, count: 1 },
  cenizasAct4: { id: 'quieto', chance: 0.5, count: 2 },
  tronoAct5: { id: 'comensal', chance: 0.45, count: 4 },
};
/** Squads smaller than this keep all their soldiers. */
export const ODD_MIN_SQUAD = 4;
