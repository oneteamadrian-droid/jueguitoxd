/**
 * Who of those that walk with you after Act 1 is still there. They are lost only in the minute written for each
 * (`data/breakingPoints.ts`). Losing somebody writes `fallenAllies` and erases that they joined: whatever asks whether
 * they are with you stops finding them, in any act. Host and solo only. Pure headless TypeScript.
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { COMPANIONS, type CompanionId } from '../data/companions';
import type { FallenAllyId } from '../data/squadAllies';

/** The ones who have a minute of their own. */
export type BreakableCompanionId = CompanionId & FallenAllyId;

/** What is written when they come out of it. It does not happen twice. */
export const SAVED_FACT: Readonly<Record<BreakableCompanionId, StoryFactId>> = { nadir: 'act4.nadir.relieved', anhel: 'act4.anhel.heard' };

export const isCompanionLost = (memory: Pick<NarrativeMemory, 'fallenAllies'>, id: CompanionId): boolean => memory.fallenAllies.includes(id);

/** They came out of it, or they never will. */
export const isBreakingPointOver = (memory: Pick<NarrativeMemory, 'fallenAllies' | 'facts'>, id: BreakableCompanionId): boolean =>
  isCompanionLost(memory, id) || memory.facts.includes(SAVED_FACT[id]);

export const saveCompanion = (world: World, id: BreakableCompanionId): void => recordStoryFact(world, SAVED_FACT[id]);

export function loseCompanion(world: World, id: BreakableCompanionId): void {
  if (world.netRole === 'client') return;
  const memory = getNarrativeMemory();
  if (!isCompanionLost(memory, id)) {
    updateNarrativeMemory({
      fallenAllies: [...memory.fallenAllies, id],
      bandagedAllies: memory.bandagedAllies.filter((other) => other !== id),
      facts: memory.facts.filter((fact) => fact !== COMPANIONS[id].joinedFact),
    });
  }
  const st = world.runtime.companions;
  if (!st) return;
  st.field = st.field.filter((c) => c.id !== id);
  st.waiting = st.waiting.filter((other) => other !== id);
}
