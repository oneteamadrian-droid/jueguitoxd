/** Memory of the odd enemies, one rule each (`src/systems/enemyAI/oddArchetypesAI.ts`). Host only. */
import type { EnemyArchetype } from './types';

/** What an `odd_cue` announces, in its `value`. */
export const ODD_CUE = { statue: 1, lifted: 2, dinnerOver: 3 } as const;

export type OddArchetypeId = 'camillero' | 'vertido' | 'zurdo' | 'quieto' | 'comensal';

export interface OddRuntimeState {
  /** Where it came in: the Comensal goes back there. */
  homeX: number;
  homeY: number;
  /** Time a guest has been on its way out. */
  leaveSec?: number;
  /** Camillero: seconds bent over a body, and how many it has already lifted. */
  liftSec?: number;
  lifted?: number;
  /** Vertido: 0 molten, 1 set. Seconds left as a statue, and until the next puddle. */
  crust?: number;
  statueSec?: number;
  puddleSec?: number;
  /** Zurdo: shots of the squad already seen. */
  shotsSeen?: number;
}

/** Somebody who died in this room, for whoever comes to pick them up. */
export interface FallenPlace {
  readonly x: number;
  readonly y: number;
  readonly archetype: EnemyArchetype;
}
