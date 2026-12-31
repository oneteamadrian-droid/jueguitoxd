/** Things that happened once in a region during the outing. They go in the save and in the co-op snapshot. */
import type { WorldRegionRuntimeState } from './worldRegionTypes';

export const hasRegionMark = (state: Pick<WorldRegionRuntimeState, 'marks'> | null | undefined, mark: string): boolean => state?.marks?.includes(mark) ?? false;
export function addRegionMark(state: WorldRegionRuntimeState | null | undefined, mark: string): void {
  if (state && !hasRegionMark(state, mark)) (state.marks ??= []).push(mark);
}

const OPENED = 'abre:';
/** A door that opens for this outing only. A permanent one is a shortcut. */
export const openDoorMark = (lockKey: string): string => `${OPENED}${lockKey}`;
export const getOpenedDoors = (state: Pick<WorldRegionRuntimeState, 'marks'>): string[] => (state.marks ?? []).filter((m) => m.startsWith(OPENED)).map((m) => m.slice(OPENED.length));
