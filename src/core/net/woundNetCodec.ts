/**
 * Compact wire codec for what a body has lost and for the state of the odd enemies (`src/systems/enemyAI/oddArchetypesAI.ts`).
 * Follows `mareaRankNetCodec.ts`: an absent key means a whole body in its ordinary state.
 */
import type { EnemyEntity } from '../entityTypes';

export interface NetWoundState {
  mask: number;
  kneeling?: boolean;
  oddStage?: number;
}

/** [mask, flags (bit 0 = on the knee, bits 1 and 2 = stage of an odd enemy)] */
export type CompactWireWound = [number, number];

/** A guest never counts it down: the next snapshot says whether it is still on the knee. */
const GUEST_KNEEL_SEC = 1;
const MASK_BITS = 7;

export function buildNetEnemyWounds(e: EnemyEntity): { wounds?: NetWoundState } {
  const mask = e.wounds?.mask ?? 0;
  const oddStage = e.oddStage ?? 0;
  if (mask === 0 && oddStage === 0) return {};
  return { wounds: { mask, ...((e.wounds?.kneelSec ?? 0) > 0 ? { kneeling: true } : {}), ...(oddStage > 0 ? { oddStage } : {}) } };
}

export function applyNetEnemyWounds(enemy: EnemyEntity, net: NetWoundState | undefined): void {
  if (net && net.mask > 0) enemy.wounds = { mask: net.mask, kneelSec: net.kneeling ? GUEST_KNEEL_SEC : 0 };
  else delete enemy.wounds;
  if (net?.oddStage) enemy.oddStage = net.oddStage;
  else delete enemy.oddStage;
}

export function encodeWoundWire(net: NetWoundState | undefined): CompactWireWound | undefined {
  if (!net) return undefined;
  return [net.mask & MASK_BITS, (net.kneeling ? 1 : 0) | (((net.oddStage ?? 0) & 3) << 1)];
}

export function decodeWoundWire(wire: CompactWireWound | undefined): { wounds?: NetWoundState } {
  if (!wire) return {};
  const flags = Number(wire[1]) || 0;
  const oddStage = (flags >> 1) & 3;
  return { wounds: { mask: (Number(wire[0]) || 0) & MASK_BITS, ...((flags & 1) !== 0 ? { kneeling: true } : {}), ...(oddStage > 0 ? { oddStage } : {}) } };
}
