/**
 * Compact wire codec for Echo Names: the name and wavering progress of each named echo, and the plate on the ground.
 * Like the rest of the encounter wire, an absent key always means "cleared".
 */
import type { NetWorldSnapshot } from '../../core/types';
import { isEchoNameId, type EchoNameId } from '../../data/echoNames';
import { q2 } from './netProtocol';

type SnapEnemy = NetWorldSnapshot['enemies'][number];

/** [nameId, waverRemaining, recognizeSec, wavered(0|1)] */
export type CompactWireEchoName = [EchoNameId, number, number, 0 | 1];
/** [nameId, x, y] */
export type CompactWireNamePlate = [EchoNameId, number, number];

export function encodeEchoNameWire(e: SnapEnemy): CompactWireEchoName | undefined {
  const st = e.echoName;
  return st ? [st.nameId, q2(st.waverRemaining), q2(st.recognizeSec), st.wavered ? 1 : 0] : undefined;
}

export function decodeEchoNameWire(wire: CompactWireEchoName | undefined, x: number, y: number): Pick<SnapEnemy, 'echoName'> {
  if (!wire || !isEchoNameId(wire[0])) return {};
  return {
    echoName: { nameId: wire[0], waverRemaining: wire[1], recognizeSec: wire[2], wavered: wire[3] === 1, anchorX: x, anchorY: y },
  };
}

export function encodeNamePlateWire(plate: NetWorldSnapshot['namePlate']): CompactWireNamePlate | undefined {
  return plate ? [plate.nameId, Math.round(plate.x), Math.round(plate.y)] : undefined;
}

export function decodeNamePlateWire(wire: CompactWireNamePlate | undefined): Pick<NetWorldSnapshot, 'namePlate'> {
  return wire && isEchoNameId(wire[0]) ? { namePlate: { nameId: wire[0], x: wire[1], y: wire[2] } } : {};
}
