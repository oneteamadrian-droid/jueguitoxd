/**
 * What stands in the rooms of the connected maps: cover, what hangs on the walls or lies on the ground, and in the
 * munitions yard the wagon with its levers and the crane. Everything joins the depth queue. Ground and walls are baked
 * apart (`regionArt/yardBake.ts`).
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { REGION_CELL, type WorldRegionRuntimeState, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { CoverSet, WallDecorKind } from '../../data/regionThemes';
import type { RoomTraceKind } from '../../data/roomTraces';
import { REGION_YARDS, type YardDef } from '../../data/regionYards';
import { getSignalHere, planVoiceSpot } from '../../systems/radioVoices';
import { getWagonBox, getWagonLoad } from '../../systems/regionWagon';
import { getRegionCoverHp } from '../../systems/worldRegionCollision';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { COVERS } from '../figures/props/coverProps';
import { COVER_REMAINS, LITTER } from '../figures/props/litterProps';
import { LEVER } from '../figures/props/machineProps';
import { CRANE_BEAM, CRANE_LEG, CRANE_LOAD, WAGON_DECK } from '../figures/props/yardProps';
import { ROOM_TRACES } from '../figures/props/routeTraceProps';
import { WALL_DECOR } from '../figures/props/wallProps';
import { materialsAt, resolveRoomLook } from '../regionArt/roomLook';
import { planLitter, planWallDecor, type PlacedDecor, type PlacedLitter } from '../regionArt/roomPlan';
import { planRoomTraces, type PlacedTrace } from '../regionArt/roomTraces';
import { appendBossTraceYSortItems } from './bossTraceLayer';
import { appendCallerYSortItems } from './callerLayer';
import { appendFollowerYSortItems } from './followerLayer';
import { appendEndingYSortItems } from './endingsLayer';
import { appendDescentYSortItems } from './descentLayer';
import { appendInterludeYSortItems } from './interludeLayer';
import { appendInfectionYSortItems } from './infectionLayer';
import { appendTrailYSortItems } from './roomStoryLayer';
import { appendRoomLifeYSortItems } from './roomLifeLayer';
import { appendRoomMachineYSortItems } from './roomMachineLayer';
import { drawRegionProp } from './regionPropDraw';

interface Dressing {
  readonly key: string;
  readonly decor: readonly PlacedDecor[];
  readonly litter: readonly PlacedLitter[];
  readonly traces: readonly PlacedTrace[];
}
let dressing: Dressing | null = null;
/** The rest lies on the ground or hangs from a rope. */
const STANDING_TRACES: ReadonlySet<RoomTraceKind> = new Set(['helmet_rifle', 'ammo_nest', 'field_radio', 'name_wall']);

/** Worked out once per room and outing. */
function getDressing(sector: WorldSectorIR, caller: Vec2 | null): Dressing {
  const key = `${sector.id}:${sector.layoutKey ?? ''}:${caller ? 'v' : ''}`;
  if (dressing?.key === key) return dressing;
  const look = resolveRoomLook(sector);
  const yard = REGION_YARDS[sector.id];
  // Whoever calls from here has the place for themselves.
  const free = (p: Vec2): boolean => !caller || Math.hypot(p.x - caller.x, p.y - caller.y) > 130;
  const traces = planRoomTraces(sector).filter(free);
  const litter = yard?.litter ?? planLitter(sector, look).filter((l) => free(l) && traces.every((t) => Math.hypot(t.x - l.x, t.y - l.y) > 96));
  dressing = { key, decor: yard?.wallDecor ?? planWallDecor(sector, look), litter, traces };
  return dressing;
}

const BEAM_HEIGHT_PX = 182;
const LOAD_HEIGHT_PX = 62;

function drawCover(ctx: CanvasRenderingContext2D, set: CoverSet, variant: number, cracked: boolean, x: number, footY: number): void {
  drawAnchoredShadow(ctx, x + 3, footY - 4, 35, 13, 0, 0.7);
  drawRegionProp(ctx, COVERS[set], { variant, cracked }, `${variant}${cracked ? 1 : 0}`, x, footY);
}

/** The long table is one piece of furniture: each cell knows if it is the near side and if it is an end. */
function coverVariant(sector: WorldSectorIR, set: CoverSet, col: number, row: number): number {
  if (set !== 'table') return (col * 5 + row * 3) % 3;
  const same = (c: number, r: number): boolean => sector.collisionGrid[r * sector.cols + c] === REGION_CELL.COVER;
  return (same(col, row + 1) ? 0 : 1) + (same(col - 1, row) ? 0 : 2) + (same(col + 1, row) ? 0 : 4);
}

function appendCover(queue: YSortableItem[], sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const ts = sector.tileSize;
  const look = resolveRoomLook(sector);
  sector.collisionGrid.forEach((cell, i) => {
    if (cell !== REGION_CELL.COVER) return;
    const col = i % sector.cols;
    const row = Math.floor(i / sector.cols);
    const hp = getRegionCoverHp(sector, state, col, row);
    const x = (col + 0.5) * ts;
    const bottom = (row + 1) * ts;
    const set = materialsAt(sector, look, x, bottom - ts / 2).cover;
    queue.push(hp > 0
      ? { footY: bottom - 4, subLayer: SORT_SUBLAYER.solid, stableId: 1000 + i, draw: (ctx) => drawCover(ctx, set, coverVariant(sector, set, col, row), hp === 1, x, bottom - 4) }
      : { footY: bottom - ts, subLayer: SORT_SUBLAYER.rubble, stableId: 1000 + i, draw: (ctx) => drawRegionProp(ctx, COVER_REMAINS[set], null, '', x, bottom - 22) });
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
    queue.push({ footY, subLayer: SORT_SUBLAYER.solid, stableId: 501 + r, draw: (ctx) => drawCover(ctx, 'war', r === 0 ? 2 : 1, false, load.x + load.w * 0.5, footY) });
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
  const { decor, litter, traces } = getDressing(sector, getSignalHere(world) ? planVoiceSpot(sector) : null);
  const ts = sector.tileSize;
  decor.forEach((d, i) => {
    if (d.kind === 'sign') return;
    const figure = WALL_DECOR[d.kind];
    const footY = (d.row + 1) * ts;
    queue.push({ footY: footY - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 530 + i, draw: (ctx) => drawRegionProp(ctx, figure, null, '', (d.col + 0.5) * ts, footY) });
  });
  litter.forEach((l, i) => {
    queue.push({ footY: l.y - 40, subLayer: SORT_SUBLAYER.rubble, stableId: 600 + i, draw: (ctx) => drawRegionProp(ctx, LITTER[l.kind], null, '', l.x, l.y, 0, 0, i % 2 === 1) });
  });
  traces.forEach((t, i) => {
    queue.push({
      footY: t.y, subLayer: SORT_SUBLAYER.prop, stableId: 740 + i,
      draw: (ctx) => { if (STANDING_TRACES.has(t.kind)) drawAnchoredShadow(ctx, t.x, t.y - 1, 44, 10, 0, 0.5); drawRegionProp(ctx, ROOM_TRACES[t.kind], null, '', t.x, t.y); },
    });
  });
  appendRoomLifeYSortItems(queue, world, sector, clock);
  appendCover(queue, sector, state);
  appendInfectionYSortItems(queue, sector, clock);
  appendBossTraceYSortItems(queue, world, sector, state, clock);
  appendFollowerYSortItems(queue, world);
  appendInterludeYSortItems(queue, world, sector, state, clock);
  appendEndingYSortItems(queue, world, sector, state, clock);
  appendDescentYSortItems(queue, world, sector, clock);
  appendRoomMachineYSortItems(queue, world, clock);
  appendTrailYSortItems(queue, sector, state);
  appendCallerYSortItems(queue, world, sector, clock);
  const yard = REGION_YARDS[sector.id];
  if (!yard) return;
  appendWagon(queue, sector, state, yard);
  appendCrane(queue, world, sector, yard, clock);
}
