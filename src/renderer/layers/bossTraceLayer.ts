/** Puts in the depth queue what an absent boss left, and Marga Soler on the outings when she lets you through. */
import type { World } from '../../core/World';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { planBossTrace } from '../../systems/bossTrace';
import { getStoryFigures } from '../../systems/story/storyBeatDriver';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { drawMargaSolerFigure } from '../figures/act5CastBodies';
import { BOSS_TRACES } from '../figures/props/bossTraceProps';
import { drawRegionProp } from './regionPropDraw';

export function appendBossTraceYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, clock: number): void {
  const trace = planBossTrace(state.regionId, sector);
  if (!trace) return;
  const { bossId, x, y } = trace;
  if (bossId === 'marga_soler') {
    // While she has something to say, her scene already draws her.
    if (getStoryFigures(world).length > 0) return;
    queue.push({ footY: y + 12, subLayer: SORT_SUBLAYER.actor, stableId: 750, draw: (ctx) => drawMargaSolerFigure(ctx, x, y, clock) });
    return;
  }
  queue.push({
    footY: y - 6,
    subLayer: SORT_SUBLAYER.prop,
    stableId: 750,
    draw: (ctx) => {
      drawAnchoredShadow(ctx, x, y - 2, 56, 11, 0, 0.6);
      drawRegionProp(ctx, BOSS_TRACES[bossId], null, '', x, y);
    },
  });
}
