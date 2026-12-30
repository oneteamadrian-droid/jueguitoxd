/** Things that happened once in a region during the outing. They go in the save and in the co-op snapshot. */
import type { WorldRegionRuntimeState } from './worldRegionTypes';

export const hasRegionMark = (state: Pick<WorldRegionRuntimeState, 'marks'> | null | undefined, mark: string): boolean => state?.marks?.includes(mark) ?? false;
export function addRegionMark(state: WorldRegionRuntimeState | null | undefined, mark: string): void {
  if (state && !hasRegionMark(state, mark)) (state.marks ??= []).push(mark);
}
