/** Paints what the loading shaft adds to its rooms: brakes, hoist, hoppers, the mouth of the fire, the breath and who sits down. */
import type { World } from '../../core/World';
import { hasRegionMark } from '../../core/worldRegion/regionMarks';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { DESCENT_BELL, DESCENT_BRAKES, DESCENT_CHUTES, DESCENT_MARKS, DESCENT_RULES as RULES, getDescentFloor, type DescentCell } from '../../data/descent';
import { PROP_GLOW_HEX } from '../../data/visualPalette';
import { isSquadAllyLostInMemory } from '../../systems/amarraLivingHub';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getBreath, getDescentDoor, isQueueRoom, seatOf, type DescentState } from '../../systems/descentState';
import { drawFigure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import { BRAKE, FIRE_MOUTH, HOIST, HOPPER, HOPPER_STAIN, STOKER_STAIR } from '../figures/props/descentProps';
import { ILSA_SEATED } from '../figures/seatedFigures';
import type { PooledDynamicLightBuffer } from './lightingLayer';
import { drawRegionProp } from './regionPropDraw';
import type { WritePooledLightFn } from './worldRegionLayer';

const BREATH_HEX = '#c9d3d6';
/** Columns of the mouth of the fire and of the stair, in the wall of the north of the last room. */
const FIRE_COL = 8.4;
const STAIR_COL = 3.7;

const at = (sector: WorldSectorIR, [c, r]: DescentCell): readonly [number, number] => [(c + 0.5) * sector.tileSize, (r + 0.5) * sector.tileSize];

// ---------------------------------------------------------------- what stands there

function appendBrakes(queue: YSortableItem[], world: World, sector: WorldSectorIR): void {
  DESCENT_BRAKES.forEach((cell, i) => {
    const [x, y] = at(sector, cell);
    const loose = hasRegionMark(world.runtime.worldRegion, DESCENT_MARKS.brakes[i]);
    queue.push({
      footY: y - 16, subLayer: SORT_SUBLAYER.prop, stableId: 790 + i,
      draw: (ctx) => {
        drawAnchoredShadow(ctx, x, y - 18, 40, 12, 0, 0.6);
        drawRegionProp(ctx, BRAKE, { loose }, loose ? '1' : '0', x, y - 16, 0, 0, i === 1);
      },
    });
  });
}

function appendScale(queue: YSortableItem[], world: World, sector: WorldSectorIR, st: DescentState | null, clock: number): void {
  const [x, y] = at(sector, DESCENT_BELL);
  const turning = (st?.cageIn ?? -1) > 0;
  const look = { turn: turning ? Math.floor(clock * 9) % 16 : 0, here: st?.cageIn === 0 };
  queue.push({
    footY: y - 18, subLayer: SORT_SUBLAYER.prop, stableId: 792,
    draw: (ctx) => {
      drawAnchoredShadow(ctx, x, y - 20, 58, 15, 0, 0.62);
      drawRegionProp(ctx, HOIST, look, `${look.turn}${look.here ? 'h' : ''}`, x, y - 18);
    },
  });
  DESCENT_CHUTES.forEach((cell, i) => {
    const [cx, cy] = at(sector, cell);
    queue.push({ footY: 2, subLayer: SORT_SUBLAYER.rubble, stableId: 793 + i, draw: (ctx) => drawRegionProp(ctx, HOPPER_STAIN, null, '', cx, cy) });
    queue.push({
      footY: cy + 4, subLayer: SORT_SUBLAYER.overhead, stableId: 797 + i,
      draw: (ctx) => {
        ctx.save();
        // Whoever walks behind it is still seen.
        if (world.players.some((p) => Math.abs(p.x - cx) < 74 && p.y < cy - 90 && p.y > cy - 270)) ctx.globalAlpha = 0.4;
        drawRegionProp(ctx, HOPPER, null, '', cx, cy);
        ctx.restore();
      },
    });
  });
}

function appendFire(queue: YSortableItem[], sector: WorldSectorIR, clock: number): void {
  const x = FIRE_COL * sector.tileSize;
  const y = sector.tileSize + 6;
  queue.push({ footY: y, subLayer: SORT_SUBLAYER.prop, stableId: 801, draw: (ctx) => drawRegionProp(ctx, FIRE_MOUTH, null, '', x, y, clock) });
}

/** Light of the furnace, strong enough to be the only one. */
export function injectDescentLights(world: World, sector: WorldSectorIR, clock: number, pool: PooledDynamicLightBuffer, writeLight: WritePooledLightFn): void {
  const floor = getDescentFloor(sector.id);
  if (floor !== 4 && floor !== 5) return;
  const waver = getReduceMotionPreference() ? 1 : 1 + Math.sin(clock * 5.3) * 0.02 + Math.sin(clock * 2.1) * 0.02;
  if (floor === 5) {
    writeLight(pool, FIRE_COL * sector.tileSize, sector.tileSize + 40, 520 * waver, PROP_GLOW_HEX.flame, 0.34, 60, 'brazier');
    return;
  }
  // On the fourth it only comes under the door.
  const door = getDescentDoor(sector);
  writeLight(pool, door.x - 20, door.y, 720 * waver, PROP_GLOW_HEX.flame, 0.42, 60, 'brazier');
}

// ---------------------------------------------------------------- the breath

interface Vapour { clock: number; readonly phase: number[] }
const vapours = new WeakMap<World, Vapour>();
const PUFFS = 3;

/** The breath of each one, as long and as often as it is heard. There is no other gauge of it. */
function appendBreath(queue: YSortableItem[], world: World, clock: number): void {
  let v = vapours.get(world);
  if (!v) vapours.set(world, v = { clock, phase: [] });
  const dt = Math.min(0.1, Math.max(0, clock - v.clock));
  v.clock = clock;
  const still = getReduceMotionPreference();
  for (const p of world.livingPlayers()) {
    const breath = getBreath(world, p.slot);
    const phase = v.phase[p.slot] = ((v.phase[p.slot] ?? 0) + dt * (0.32 + breath * 1.35)) % 1;
    const side = Math.cos(p.aimAngle) < 0 ? -1 : 1;
    queue.push({
      footY: p.y + 40, subLayer: SORT_SUBLAYER.actor, stableId: 805 + p.slot,
      draw: (ctx) => {
        ctx.save();
        ctx.fillStyle = BREATH_HEX;
        for (let i = 0; i < PUFFS; i++) {
          const t = still ? 0.35 + i * 0.12 : phase * 1.7 - i * 0.16;
          if (t <= 0 || t >= 1) continue;
          const reach = 10 + breath * 26;
          ctx.globalAlpha = (0.16 + breath * 0.42) * (1 - t) * Math.min(1, t * 6);
          ctx.beginPath();
          ctx.ellipse(p.x + side * (13 + t * reach), p.y - 31 - t * (8 + breath * 9) - i * 2, 3 + t * (6 + breath * 10), 2.2 + t * (4 + breath * 6), 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      },
    });
  }
}

// ---------------------------------------------------------------- the bottom

/** She comes down by the stair of the stokers and sits beside whoever sat first. */
function appendCompanion(queue: YSortableItem[], sector: WorldSectorIR, st: DescentState, clock: number): void {
  if (st.clock < RULES.companionArrivesSec || isSquadAllyLostInMemory(getNarrativeMemory(), 'ilsa')) return;
  const look = personLook('ilsa', false);
  const seat = seatOf(sector, -1);
  const t = Math.min(1, (st.clock - RULES.companionArrivesSec) / (RULES.companionSitsSec - RULES.companionArrivesSec));
  const from = { x: STAIR_COL * sector.tileSize, y: sector.tileSize + 34 };
  const x = from.x + (seat.x - from.x) * t;
  const y = from.y + (seat.y - from.y) * t;
  const sits = t >= 1;
  queue.push({
    footY: y + 14, subLayer: SORT_SUBLAYER.actor, stableId: 810,
    draw: (ctx) => {
      ctx.save();
      ctx.translate(x, y);
      drawAnchoredShadow(ctx, sits ? 8 : 0, 14, sits ? 31 : 17, sits ? 8 : 7, 0, 0.75);
      drawFigure(ctx, {
        figure: sits ? ILSA_SEATED : ALLY_FIGURES.ilsa, look, lookKey: 'alive', actor: sits ? ILSA_SEATED : st, state: { pose: sits ? 'idle' : 'move', clock },
        facing: sits ? 0 : Math.atan2(seat.y - from.y, seat.x - from.x), radius: 14, x, y, scaleX: 1, scaleY: 1, flash: 0,
      });
      ctx.restore();
    },
  });
}

export function appendDescentYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, clock: number): void {
  const floor = getDescentFloor(sector.id);
  if (floor === null) return;
  const st = world.runtime.descent;
  if (floor === 2) appendBrakes(queue, world, sector);
  if (floor === 3) appendScale(queue, world, sector, st, clock);
  if (isQueueRoom(world)) appendBreath(queue, world, clock);
  if (floor !== 5) return;
  appendFire(queue, sector, clock);
  const x = STAIR_COL * sector.tileSize;
  const y = sector.tileSize + 6;
  queue.push({ footY: y, subLayer: SORT_SUBLAYER.prop, stableId: 802, draw: (ctx) => drawRegionProp(ctx, STOKER_STAIR, null, '', x, y) });
  if (st) appendCompanion(queue, sector, st, clock);
}
