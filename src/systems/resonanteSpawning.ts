/**
 * Production spawn rules for the Resonantes, shared by `encounterDirector.ts` (initial squad) and
 * `waveDirector.ts` (reinforcement pool): one 50% roll per squad swaps a single filler.
 * Rolls use their own `SeededRng` string, so `world.rngs.ai` and the wave stream never drift.
 * Pure headless TypeScript (zero DOM).
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { EnemyArchetype } from '../core/types';
import type { World } from '../core/World';
import { NEW_ENEMY_ARCHETYPE_MAP } from '../data/enemyArchetypesNew';
import {
  isResonanteArchetype,
  RESONANTE_ACT1_MIN_STAGE,
  RESONANTE_ENEMY_ARCHETYPES,
  type ResonanteArchetypeId,
} from '../data/resonanteEntities';
import { SeededRng } from '../engine/SeededRng';

type SpawnableArchetype = Exclude<EnemyArchetype, 'boss'>;

export const RESONANTE_SPAWN_CHANCE = 0.5;

/** Act 1 unlocks them stage by stage; Acts 2-5 allow both from their first stage. */
export function isResonanteEligible(id: ResonanteArchetypeId, actOrder: number, stageIndex: number): boolean {
  return actOrder >= 2 || stageIndex >= RESONANTE_ACT1_MIN_STAGE[id];
}

function countInRoom(world: World, id: SpawnableArchetype, queued: readonly { archetype: EnemyArchetype }[]): number {
  let count = 0;
  for (const e of world.enemies) if (e.archetype === id && !e.dying) count += 1;
  for (const q of queued) if (q.archetype === id) count += 1;
  return count;
}

/** Rolls which Resonante (if any) joins this squad, and the RNG that also picks the slot it takes. */
function rollResonante(world: World, wave: number): { id: ResonanteArchetypeId; rng: SeededRng } | null {
  const { actOrder, stageIndex } = resolveWorldDifficultyContext(world);
  const eligible = RESONANTE_ENEMY_ARCHETYPES.filter(
    (def) => isResonanteEligible(def.id, actOrder, stageIndex) && countInRoom(world, def.id, []) < def.roomCap,
  );
  if (eligible.length === 0) return null;
  const zone = world.runtime.worldRegion?.activeEncounterZoneId ?? '';
  const rng = new SeededRng(`${world.seed}:resonante:${world.room.roomNumber}:${actOrder}:${stageIndex}:${wave}:${zone}`);
  if (!rng.chance(RESONANTE_SPAWN_CHANCE)) return null;
  return { id: rng.pick(eligible).id, rng };
}

/**
 * Swaps the most expensive filler of the initial squad (indices >= `coreCount`) for a Resonante, which keeps
 * the threat budget as close as possible to the original. Returns the threat cost added to the squad.
 */
export function swapFillerForResonante(
  world: World,
  roster: SpawnableArchetype[],
  coreCount: number,
  costOf: (archetype: SpawnableArchetype) => number,
): number {
  if (roster.length <= coreCount) return 0;
  const roll = rollResonante(world, 1);
  if (!roll) return 0;
  let slot = coreCount;
  for (let i = coreCount + 1; i < roster.length; i++) {
    if (costOf(roster[i]) >= costOf(roster[slot])) slot = i;
  }
  const removed = costOf(roster[slot]);
  roster[slot] = roll.id;
  return NEW_ENEMY_ARCHETYPE_MAP[roll.id].threatCost - removed;
}

/** Swaps one filler entry (`fillerStart` .. `fillerEnd`) of a reinforcement pool; its length never changes. */
export function swapPoolFillerForResonante(
  world: World,
  pool: SpawnableArchetype[],
  fillerStart: number,
  fillerEnd: number,
): void {
  if (fillerEnd <= fillerStart) return;
  const roll = rollResonante(world, (world.encounter.wavesSpawned ?? 1) + 1);
  if (roll) pool[roll.rng.int(fillerStart, fillerEnd - 1)] = roll.id;
}

/** Replaces capped Resonantes left in the pool once the room (living + queued) already holds the maximum. */
export function enforceResonanteRoomCaps(
  world: World,
  pool: SpawnableArchetype[],
  queued: readonly { archetype: EnemyArchetype }[],
): void {
  for (let i = 0; i < pool.length; i++) {
    const id = pool[i];
    if (isResonanteArchetype(id) && countInRoom(world, id, queued) >= NEW_ENEMY_ARCHETYPE_MAP[id].roomCap) {
      pool[i] = 'feinter';
    }
  }
}
