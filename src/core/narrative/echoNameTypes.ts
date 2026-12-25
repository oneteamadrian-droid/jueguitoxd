/** Serializable Echo Names state shared by the simulation, the run save and the co-op snapshots. */
import type { EchoNameId } from '../../data/echoNames';

export interface EchoNameState {
  nameId: EchoNameId;
  /** Seconds left of the wavering state; 0 when it is not wavering. */
  waverRemaining: number;
  /** Seconds of the current uninterrupted recognition. */
  recognizeSec: number;
  /** An echo wavers once: after a timeout the next lethal hit is final. */
  wavered: boolean;
  anchorX: number;
  anchorY: number;
}

export interface NamePlate {
  nameId: EchoNameId;
  x: number;
  y: number;
}

export interface EchoNamesRunState {
  plateDroppedThisRun: boolean;
  resonanteNamedThisRun: boolean;
  plate: NamePlate | null;
  /** Slots holding Interact near a wavering echo, collected and consumed within one tick (never saved). */
  heldSlots: number[];
}
