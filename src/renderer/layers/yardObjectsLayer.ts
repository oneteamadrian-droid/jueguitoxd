/**
 * What stands in the painted yards: crates of cover, the wagon with its levers, the crane, and what hangs on the walls
 * or lies on the ground. Everything joins the depth queue. Ground and walls are baked apart (`regionArt/yardBake.ts`).
 */
import type { World } from '../../core/World';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { REGION_YARDS, type WallDecorKind, type YardDef } from '../../data/regionYards';
import { getWagonBox, getWagonLoad } from '../../systems/regionWagon';
import { getRegionCoverHp } from '../../systems/worldRegionCollision';
import type { Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { LEVER } from '../figures/props/machineProps';
import { COVER_STACK, CRANE_BEAM, CRANE_LEG, CRANE_LOAD, FALLEN_BAGS, RUBBLE, SPENT_SHELLS, TARP, WAGON_DECK, WALL_PIPE, WALL_VENT, WALL_WINDOW } from '../figures/props/yardProps';
import { drawRegionProp } from './regionPropDraw';

const WALL: Readonly<Partial<Record<WallDecorKind, Figure<unknown>>>> = { window: WALL_WINDOW, vent: WALL_VENT, pipe: WALL_PIPE };
const LITTER: Readonly<Record<YardDef['litter'][number]['kind'], Figure<unknown>>> = { shells: SPENT_SHELLS, bags: FALLEN_BAGS, tarp: TARP, rubble: RUBBLE };

/** The active room has its own ground, so the shared floor decoration stays out. */
export function isPaintedYard(world: World): boolean {
  return Boolean(REGION_YARDS[world.runtime.worldRegion?.activeSectorId ?? '']);
}

const BEAM_HEIGHT_PX = 182;
const LOAD_HEIGHT_PX = 62;

function drawStack(ctx: CanvasRenderingContext2D, variant: number, cracked: boolean, x: number, footY: number): void {
  drawAnchoredShadow(ctx, x + 3, footY - 4, 35, 13, 0, 0.7);
  drawRegionProp(ctx, COVER_STACK, { variant, cracked }, `${variant}${cracked ? 1 : 0}`, x, footY);
}

function appendCover(queue: YSortableItem[], sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const ts = sector.tileSize;
  sector.collisionGrid.forEach((cell, i) => {
    if (cell !== REGION_CELL.COVER) return;
    const col = i % sector.cols;
    const row = Math.floor(i / sector.cols);
    const hp = getRegionCoverHp(sector, state, col, row);
    const x = (col + 0.5) * ts;
    const bottom = (row + 1) * ts;
    queue.push(hp > 0
      ? { footY: bottom - 4, subLayer: SORT_SUBLAYER.solid, stableId: 1000 + i, draw: (ctx) => drawStack(ctx, (col * 5 + row * 3) % 3, hp === 1, x, bottom - 4) }
      : { footY: bottom - ts, subLayer: SORT_SUBLAYER.rubble, stableId: 1000 + i, draw: (ctx) => drawRegionProp(ctx, RUBBLE, null, '', x, bottom - 22) });
  });
}

function appendWagon(queue: YSortableItem[], sector: WorldSectorIR, state: WorldRegionRuntimeState, yard: YardDef): void {
  const wagon = getWagonBox(sector, state);
  if (!wagon) return;
  const load = getWagonLoad(sector, wagon);
  const ts = sector.tileSize;
  queue.push({
    footY: wagon.y - ts,
    subLayer: SORT_SUBLAYER.rubble,
    stableId: 500,
    draw: (ctx) => drawRegionProp(ctx, WAGON_DECK, null, '', wagon.x + wagon.w * 0.5, wagon.y + wagon.h),
  });
  for (let r = 0; r * ts < load.h; r++) {
    const footY = load.y + (r + 1) * ts - 5;
    queue.push({ footY, subLayer: SORT_SUBLAYER.solid, stableId: 501 + r, draw: (ctx) => drawStack(ctx, r === 0 ? 2 : 1, false, load.x + load.w * 0.5, footY) });
  }
  const thrown = !wagon.moving && Math.round(wagon.x / ts) === yard.wagon.stops[1];
  yard.wagon.levers.forEach((l, i) => {
    queue.push({
      footY: l.y,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 510 + i,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, l.x, l.y, 30, 9, 0, 0.6);
        drawRegionProp(ctx, LEVER, { thrown }, thrown ? '1' : '0', l.x, l.y);
      },
    });
  });
}

/** True when somebody of the squad stands where the beam or its load would hide them. */
function hidesSomebody(world: World, x0: number, x1: number, y0: number, y1: number): boolean {
  return world.players.some((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1);
}

function appendCrane(queue: YSortableItem[], world: World, sector: WorldSectorIR, yard: YardDef, clock: number): void {
  const ts = sector.tileSize;
  const [a, b] = yard.crane.legCells.map(([c, r]) => ({ x: (c + 0.5) * ts, footY: (r + 1) * ts - 4 }));
  [a, b].forEach((leg, i) => {
    queue.push({
      footY: leg.footY,
      subLayer: SORT_SUBLAYER.solid,
      stableId: 520 + i,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, leg.x + 4, leg.footY - 5, 38, 14, 0, 0.7);
        drawRegionProp(ctx, CRANE_LEG, null, '', leg.x, leg.footY);
      },
    });
  });
  const beamY = a.footY - BEAM_HEIGHT_PX;
  const half = (b.x - a.x) / 2;
  const { hook } = yard.crane;
  queue.push({
    footY: 1,
    subLayer: SORT_SUBLAYER.rubble,
    stableId: 522,
    draw: (ctx) => {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = '#05060a';
      ctx.fillRect(a.x, a.footY - 14, b.x - a.x, 15);
      ctx.restore();
      drawAnchoredShadow(ctx, hook.x, hook.y, 34, 13, 0, 0.6);
    },
  });
  queue.push({
    footY: a.footY,
    subLayer: SORT_SUBLAYER.overhead,
    stableId: 523,
    draw: (ctx) => {
      ctx.save();
      if (hidesSomebody(world, a.x, b.x, beamY - 34, beamY + 34)) ctx.globalAlpha = 0.45;
      for (const s of [0.5, 1.5]) drawRegionProp(ctx, CRANE_BEAM, null, '', a.x + half * s, beamY);
      ctx.restore();
      ctx.save();
      if (hidesSomebody(world, hook.x - 44, hook.x + 44, hook.y - LOAD_HEIGHT_PX - 125, hook.y - LOAD_HEIGHT_PX + 34)) ctx.globalAlpha = 0.45;
      drawRegionProp(ctx, CRANE_LOAD, null, '', hook.x + Math.sin(clock * 0.7) * 2.4, hook.y - LOAD_HEIGHT_PX);
      ctx.restore();
    },
  });
}

export function appendYardYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, clock: number): void {
  const yard = REGION_YARDS[sector.id];
  if (!yard) return;
  const ts = sector.tileSize;
  yard.wallDecor.forEach((d, i) => {
    const figure = WALL[d.kind];
    if (!figure) return;
    const footY = (d.row + 1) * ts;
    queue.push({ footY: footY - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 530 + i, draw: (ctx) => drawRegionProp(ctx, figure, null, '', (d.col + 0.5) * ts, footY) });
  });
  yard.litter.forEach((l, i) => {
    queue.push({ footY: l.y - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 560 + i, draw: (ctx) => drawRegionProp(ctx, LITTER[l.kind], null, '', l.x, l.y) });
  });
  appendCover(queue, sector, state);
  appendWagon(queue, sector, state, yard);
  appendCrane(queue, world, sector, yard, clock);
}
