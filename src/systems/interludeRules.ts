/** What the scenes of the interludes change in their rooms. Everything is read from the marks of the outing. */
import { hasRegionMark } from '../core/worldRegion/interludeRegions';
import type { World } from '../core/World';
import type { WorldRegionRuntimeState } from '../core/worldRegion/worldRegionTypes';

export const CAL_MARKS = { firstVote: 'cal:voto_1', secondVote: 'cal:voto_2', lit: 'cal:arde', dark: 'cal:nadie' } as const;
export const POZO_DARK_MARK = 'pozo:sin_luz';
/** With somebody burning in the middle, fewer come in and they are seen coming. */
export const LIT_SQUARE_WAVES: readonly number[] = [4, 4];

/** The next night waits for the town to vote. */
export function isInterludeHoldingFire(state: WorldRegionRuntimeState, zoneId: string): boolean {
  if (zoneId === 'cal_l4_noche_2') return !hasRegionMark(state, CAL_MARKS.firstVote);
  return zoneId === 'cal_l4_noche_3' && !hasRegionMark(state, CAL_MARKS.secondVote);
}

export const hasLitSquare = (state: WorldRegionRuntimeState, zoneId: string): boolean =>
  zoneId === 'cal_l4_noche_3' && hasRegionMark(state, CAL_MARKS.lit);

/** Light the room has to have before anybody looks at it. */
export function dressInterludeRoom(world: World, sectorId: string, state: WorldRegionRuntimeState): void {
  if (sectorId === 'cal_l4_plaza') {
    const morning = state.clearedZoneIds.includes('cal_l4_noche_3');
    world.room.lightKind = morning ? undefined : hasRegionMark(state, CAL_MARKS.dark) ? 'oscura' : 'penumbra';
  } else if (sectorId === 'pozo_l1_galeria') world.room.lightKind = 'penumbra';
  else if (sectorId.startsWith('pozo_l')) world.room.lightKind = 'oscura';
}
