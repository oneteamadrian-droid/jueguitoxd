/** Puts on the ground what the rooms tell on their own: the signs of the doors and the trail of the act. */
import type { World } from '../../core/World';
import type { SectorGateEntityIR, WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { readGateSign } from '../../systems/gateSigns';
import { planRoutePiece, planTrailSpot } from '../../systems/roomTrail';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import type { Figure } from '../atlas/figureBodies';
import type { GateSide } from '../figures/props/gateProps';
import { GATE_SIGN } from '../figures/props/gateSignProps';
import { LITTER } from '../figures/props/litterProps';
import { ROUTE_PROPS } from '../figures/props/routeRoomProps';
import { TRAIL_MARK, TRAIL_SCENES } from '../figures/props/trailProps';
import { drawRegionProp } from './regionPropDraw';

/** Where a sign lies on the floor beside a door that is not in the wall of the north. */
function besideDoor(g: SectorGateEntityIR, side: GateSide): readonly [number, number] {
  if (side === 's') return [g.x + g.width + 34, g.y - 16];
  return [side === 'w' ? g.x + g.width + 34 : g.x - 34, g.y + g.height + 22];
}

export function appendGateSigns(queue: YSortableItem[], world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, sideOf: (g: SectorGateEntityIR) => GateSide): void {
  const region = getActiveWorldRegion(world)?.region;
  if (!region) return;
  sector.gates.forEach((g, i) => {
    const sign = readGateSign(region, state, g);
    if (!sign) return;
    const side = sideOf(g);
    const wall = side === 'n';
    const [x, footY] = wall ? [g.x + g.width / 2, g.y] : besideDoor(g, side);
    queue.push({ footY: wall ? g.y + 1 : footY - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 130 + i, draw: (ctx) => drawRegionProp(ctx, GATE_SIGN, { sign, wall }, `${sign}${wall ? 1 : 0}`, x, footY) });
  });
}

/** One thing of the room, on the ground, that things can stand in front of. */
function standing(figure: Figure<unknown>, x: number, y: number): YSortableItem {
  return {
    footY: y + 6,
    subLayer: SORT_SUBLAYER.prop,
    stableId: 769,
    draw: (ctx) => {
      drawAnchoredShadow(ctx, x, y + 4, 60, 13, 0, 0.55);
      drawRegionProp(ctx, figure, null, '', x, y);
    },
  };
}

const TURNS = 16;

export function appendTrailYSortItems(queue: YSortableItem[], sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const spot = planTrailSpot(state.regionId, sector);
  if (!spot) {
    const piece = ROUTE_PROPS[sector.id];
    const at = piece ? planRoutePiece(sector) : null;
    if (at) queue.push(standing(piece, at.x, at.y));
    return;
  }
  const { trail, index, scene, x, y, marks } = spot;
  scene.around.forEach(([kind, dx, dy], i) => queue.push({
    footY: y + dy - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 770 + i, draw: (ctx) => drawRegionProp(ctx, LITTER[kind], null, '', x + dx, y + dy),
  }));
  queue.push(standing(TRAIL_SCENES[trail.id][index], x, y));
  marks.forEach((m, i) => {
    const next = marks[i + 1] ?? null;
    const from = next ? m : marks[i - 1] ?? spot;
    const to = next ?? m;
    const turn = ((Math.round((Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;
    queue.push({
      footY: 3, subLayer: SORT_SUBLAYER.rubble, stableId: 780 + i,
      draw: (ctx) => drawRegionProp(ctx, TRAIL_MARK, { id: trail.id, turn: (turn / TURNS) * Math.PI * 2 }, `${trail.id}${turn}`, m.x, m.y),
    });
  });
}
