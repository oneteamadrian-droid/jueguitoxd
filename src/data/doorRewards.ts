/**
 * Combat door rewards: the closed set of payouts a combat/elite node promises on its door,
 * the approved numbers behind each one, and the short text printed on the door itself.
 */
import type { RoomMutatorId } from './encounters';

export type CombatDoorReward = 'relic' | 'weapon' | 'forge' | 'gold';

export const COMBAT_DOOR_REWARDS: readonly CombatDoorReward[] = ['relic', 'weapon', 'forge', 'gold'];

/** A mutated room upgrades its promised reward; it never adds a second one. */
export const DOOR_REWARD_BALANCE = {
  goldBase: 40,
  goldPerStage: 12,
  mutatedGoldMult: 1.35,
  forgeUses: 1,
  mutatedForgeUses: 2,
  mutatedWeaponRarityShift: 1,
  mutatedRelicTier: 'rare_epic',
} as const;

export function isMutatedRoom(mutator: RoomMutatorId | undefined): boolean {
  return mutator !== undefined && mutator !== 'none';
}

export function computeDoorGoldReward(stageIndex: number, mutated: boolean): number {
  const base = DOOR_REWARD_BALANCE.goldBase + DOOR_REWARD_BALANCE.goldPerStage * stageIndex;
  return mutated ? Math.round(base * DOOR_REWARD_BALANCE.mutatedGoldMult) : base;
}

export function getDoorForgeUses(mutated: boolean): number {
  return mutated ? DOOR_REWARD_BALANCE.mutatedForgeUses : DOOR_REWARD_BALANCE.forgeUses;
}

/** Exact promise printed on the door, including the mutated-room upgrade. */
export function formatDoorReward(reward: CombatDoorReward, mutated: boolean, stageIndex: number): string {
  if (reward === 'relic') return mutated ? 'RELIQUIA RARA+' : 'RELIQUIA';
  if (reward === 'weapon') return mutated ? 'ARMA +1 RAREZA' : 'ARMA';
  if (reward === 'forge') return `FORJA ×${getDoorForgeUses(mutated)}`;
  return `${computeDoorGoldReward(stageIndex, mutated)} ORO`;
}
