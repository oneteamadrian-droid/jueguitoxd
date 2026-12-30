/** Puts what the infection did to the room in the depth queue (`regionArt/infectionPlan.ts`). */
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { getSectorInfection } from '../../systems/infectionState';
import { toldThings } from '../../systems/roomTrail';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import type { Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import {
  BEATING_SHEET, BED_BODY, DOOR_FLESH, FLOOR_HANDS, HEAP, PIPE_HANDS, RIFLE_BODY, WALL_HANDS, WALL_PEOPLE, type InfectedPropLook,
} from '../figures/props/infectedProps';
import { planInfection, type InfectedKind, type PlacedInfection } from '../regionArt/infectionPlan';
import { planRoomTraces } from '../regionArt/roomTraces';
import { drawRegionProp } from './regionPropDraw';

const FIGURES: Readonly<Record<InfectedKind, Figure<InfectedPropLook>>> = {
  sheet: BEATING_SHEET, bed: BED_BODY, rifle: RIFLE_BODY, wall_hands: WALL_HANDS, pipe: PIPE_HANDS,
  wall_people: WALL_PEOPLE, heap: HEAP, door: DOOR_FLESH, floor_hands: FLOOR_HANDS,
};
/** Half width of the shadow of what stands on the floor. */
const SHADOW: Partial<Record<InfectedKind, number>> = { bed: 42, rifle: 30, heap: 52 };
const LIES: ReadonlySet<InfectedKind> = new Set(['sheet', 'floor_hands']);

let planned: { readonly key: string; readonly items: readonly PlacedInfection[] } | null = null;

export function appendInfectionYSortItems(queue: YSortableItem[], sector: WorldSectorIR, clock: number): void {
  const key = `${sector.id}:${sector.layoutKey ?? ''}`;
  if (planned?.key !== key) planned = { key, items: planInfection(sector, getSectorInfection(sector).phase, [...toldThings(sector), ...planRoomTraces(sector)]) };
  if (planned.items.length === 0) return;
  const covered = getReducedViolencePreference();
  planned.items.forEach((it, i) => {
    const look: InfectedPropLook = { covered, variant: it.variant };
    const lookKey = `${it.variant}${covered ? 'c' : ''}`;
    const shadow = SHADOW[it.kind];
    queue.push({
      footY: LIES.has(it.kind) ? it.footY - 40 : it.footY - (shadow ? 6 : 38),
      subLayer: shadow ? SORT_SUBLAYER.prop : SORT_SUBLAYER.rubble,
      stableId: 760 + i,
      draw: (ctx) => {
        if (shadow) drawAnchoredShadow(ctx, it.x, it.footY, shadow, 9, 0, 0.62);
        // Out of step with the others: nobody here breathes together.
        drawRegionProp(ctx, FIGURES[it.kind], look, lookKey, it.x, it.footY, clock + i * 0.23, 0, it.flip);
      },
    });
  });
}
