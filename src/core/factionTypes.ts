/** Sides of the war as data of each actor, and the bodies that are about to change side. */
import type { EchoNameId } from '../data/echoNames';
import type { EnemyArchetype } from './types';
import type { DuelState } from '../data/duelRoom';
import type { MareaMoraleState, MareaRank } from '../data/mareaRanks';
import type { LevantadoInfection } from '../data/infection';
import type { LurkState } from '../data/stalkRoom';
import type { CopiedPlayerHabit } from './narrative/narrativeMemory';

/** Pact: players and allies. Tide: living enemies. Levantados: risen bodies, Resonantes and echoes. */
export type ActorFaction = 'pacto' | 'marea' | 'levantado';

/** Last living action recorded when a soldier falls; looped in place after rising until interrupted. */
export type LevantadoLastAction = 'cover_door' | 'reload' | 'drag_wounded' | 'hold_line';

export interface LevantadoLoopState {
  lastAction: LevantadoLastAction;
  interrupted: boolean;
  loopPhaseSec: number;
  anchorX: number;
  anchorY: number;
  /** Single rotating copied player habit this Levantado counters once interrupted. */
  counterHabit: CopiedPlayerHabit | null;
  /** Acts 4 and 5: this one has a single habit of yours and does it when it is hit. */
  wearsHabit?: boolean;
  wornHabit?: CopiedPlayerHabit | null;
  habitStepSec?: number;
  habitCooldownSec?: number;
  habitAngle?: number;
  lastObservedHp: number;
}

export interface FactionMember {
  faction: ActorFaction;
}

/** What a soldier does while the truce holds him (`systems/truceState.ts`). Local to the solo run: never sent. */
export interface TruceHold {
  /** Point of the room he looks at. */
  faceX: number;
  faceY: number;
  gesture: 'none' | 'neck' | 'embrace' | 'kneel';
  unarmed: boolean;
  /** 1 is fully visible. */
  fade: number;
  /** His place in the ring while both armies fight together (`systems/truceTogether.ts`). */
  post?: { x: number; y: number };
  /** Seconds of target left before he shoots again. */
  shotTimer?: number;
  /** His last shot, for the eye only: whatever it did is already done. */
  shot?: { toX: number; toY: number; timer: number };
}

/** A Levantado squeezing a held soldier: where he is, and the seconds since the last squeeze. Local to the solo run. */
export interface TruceGrab {
  x: number;
  y: number;
  sec: number;
}

/** Somebody of ours who gets up as themselves (`systems/reyesState.ts`). Local to the solo run: never sent. */
export type RisenPerson = 'reyes';

export interface EnemyFactionState extends FactionMember {
  /** Set only on a Levantado: id of the body it got up from. */
  risenFromCorpseId?: number;
  risenAs?: RisenPerson;
  /** How badly it was put together, and who else is in it (`data/infection.ts`). Only on a Levantado. */
  infection?: LevantadoInfection;
  /** Last action captured at death for Levantado behavior (`systems/levantadoBehavior.ts`). */
  lastAction?: LevantadoLastAction;
  /** Live loop & interruption state for a risen Levantado (`systems/levantadoBehavior.ts`). */
  levantadoLoop?: LevantadoLoopState;
  truceHold?: TruceHold;
  truceGrab?: TruceGrab;
  /** Living humanoid Marea rank (`data/mareaRanks.ts`). Absent on bosses, machines, Levantados, and pre-PR saves. */
  mareaRank?: MareaRank;
  /** Morale, hesitation, surrender, and Mudo telegraph runtime state (`systems/mareaMorale.ts`). */
  mareaMorale?: MareaMoraleState;
  /** Stalker of the dark room (`systems/stalkRoom.ts`). Local to the solo run: never sent. */
  lurk?: LurkState;
  /** Duelist of the bright room (`systems/duelRoom.ts`). Local to the solo run: never sent. */
  duel?: DuelState;
  /** He let go of his shield for good. Local to the solo run: never sent. */
  shieldDropped?: true;
}

/** A body that beats. Its id is that of the enemy that died. */
export interface RisingCorpse {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  /** Way it fell. */
  angle: number;
  radius: number;
  isElite: boolean;
  /** Seconds of simulation since it fell. */
  elapsed: number;
  maxHp: number;
  baseSpeed: number;
  /** Whose body it is: requires heavy hold cut and keeps their figure. Absent on every ordinary soldier. */
  risenAs?: RisenPerson;
  /** Optional named echo rising body: also requires heavy hold cut (~0.75 s). */
  namedEchoId?: EchoNameId;
  /** Last living action to loop when this corpse rises as a Levantado. */
  lastAction?: LevantadoLastAction;
  /** Neck-pulse gesture exposed by every rising corpse during the 4.11 s rise window. */
  neckPulseActive?: boolean;
  /** 0..1 phase within the 0.5 s heartbeat beat for neck-pulse rendering/audio. */
  neckPulsePhase?: number;
  /** Accumulated hold-cut seconds on Reyes or a rising Name (0..0.75 s). */
  cutHoldSec?: number;
}

/** What a co-op guest needs to show it. The host keeps the rest. */
export type NetRisingCorpse = Omit<RisingCorpse, 'maxHp' | 'baseSpeed' | 'risenAs' | 'namedEchoId' | 'lastAction' | 'cutHoldSec'>;
