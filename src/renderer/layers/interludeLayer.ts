/** Paints what only happens between acts: the water, who comes with it, the pyre, and the people against the walls. */
import type { World } from '../../core/World';
import { isInterludeRegionId } from '../../core/worldRegion/interludeRegions';
import { hasRegionMark } from '../../core/worldRegion/regionMarks';
import type { WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { SLUICE_COLS } from '../../data/interludes';
import { YARD_HEX } from '../../data/visualPalette';
import { BRINE_OVER_MARK, getSluices, type BrineState } from '../../systems/brineFlight';
import { getFollowerWeapon } from '../../systems/follower';
import { CAL_MARKS } from '../../systems/interludeRules';
import { getPozoWitnesses } from '../../systems/pozoWitnesses';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { placeStoryMarker } from '../../systems/story/storyMarkerPlacement';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { drawFigure, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { MINER_FIGURE } from '../figures/minerFigure';
import { LISTENER, MUSIC_STAND, NAMELESS_STONE, PYRE, SHIRT_LINE, SLUICE, WINCH, type PyreState } from '../figures/props/interludeProps';
import { drawDouble } from './followerLayer';
import { drawRegionProp } from './regionPropDraw';

const FOAM_HEX = '#aab8b4';
const DEEP_HEX = '#141d20';

// ---------------------------------------------------------------- the water

/** Its front leans and breaks. Everything is a line over a dark sheet: brine does not shine. */
function frontX(waterX: number, y: number, clock: number): number {
  return waterX + Math.sin(y * 0.021 + clock * 2.1) * 13 + Math.sin(y * 0.057 - clock * 3.3) * 6;
}

function drawBrine(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, st: BrineState, clock: number): void {
  const top = sector.tileSize * 0.6;
  const bottom = sector.heightPx - sector.tileSize * 0.4;
  const held = st.shut >= 0 && st.waterX >= getSluices(sector)[st.shut].x - 1;
  const edge = (y: number): number => (held ? st.waterX : frontX(st.waterX, y, clock));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, top);
  for (let y = top; y <= bottom; y += 16) ctx.lineTo(edge(y), y);
  ctx.lineTo(0, bottom);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.66;
  ctx.fillStyle = YARD_HEX.water;
  ctx.fillRect(0, 0, st.waterX + 40, sector.heightPx);
  // Deeper the further back.
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = DEEP_HEX;
  for (const back of [240, 420, 640]) ctx.fillRect(0, 0, Math.max(0, st.waterX - back), sector.heightPx);
  ctx.strokeStyle = FOAM_HEX;
  for (let i = 0; i < 46; i++) {
    const x = st.waterX - 30 - ((i * 137) % 900) + Math.sin(clock * 1.3 + i) * 12;
    if (x < 0) continue;
    const y = top + ((i * 211) % Math.max(1, bottom - top));
    const w = 16 + ((i * 31) % 34);
    ctx.globalAlpha = 0.1 + ((i * 17) % 10) * 0.012;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w / 2, y - 4, x + w, y);
    ctx.stroke();
  }
  ctx.restore();
  if (!held) {
    ctx.strokeStyle = FOAM_HEX;
    for (const [dx, width, alpha] of [[-3, 6, 0.5], [-19, 2.4, 0.3], [-40, 1.6, 0.2]] as const) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let y = top; y <= bottom; y += 12) ctx.lineTo(edge(y) + dx + Math.sin(y * 0.13 + dx) * 3, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWade(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.strokeStyle = FOAM_HEX;
  for (const k of [0, 0.5]) {
    const t = (clock * 1.6 + k) % 1;
    ctx.globalAlpha = 0.5 * (1 - t);
    ctx.lineWidth = 2 - t;
    ctx.beginPath();
    ctx.ellipse(x, y, 14 + t * 22, 5 + t * 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function appendChannel(queue: YSortableItem[], world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, clock: number): void {
  const st = world.runtime.brine;
  const over = hasRegionMark(state, BRINE_OVER_MARK) || st?.phase === 'over';
  getSluices(sector).forEach((s, i) => {
    const shut = st ? st.shut === i : over && i === SLUICE_COLS.length - 1;
    const used = Boolean((st?.used ?? 0) & (1 << i)) || over;
    const look = { shut, dents: shut ? Math.min(3, 1 + i) : 0 };
    queue.push({ footY: s.bottom - 6, subLayer: SORT_SUBLAYER.prop, stableId: 760 + i, draw: (ctx) => drawRegionProp(ctx, SLUICE, look, `${shut ? 1 : 0}${look.dents}`, s.x + sector.tileSize / 2, s.bottom) });
    const footY = s.winch.y - 34;
    queue.push({
      footY, subLayer: SORT_SUBLAYER.prop, stableId: 764 + i, draw: (ctx) => {
        drawAnchoredShadow(ctx, s.winch.x, footY, 28, 7, 0, 0.6);
        drawRegionProp(ctx, WINCH, { used }, used ? '1' : '0', s.winch.x, footY);
      },
    });
  });
  if (!st || st.phase === 'idle' || st.phase === 'warning') return;
  queue.push({ footY: -990, subLayer: SORT_SUBLAYER.rubble, stableId: 770, draw: (ctx) => drawBrine(ctx, sector, st, clock) });
  for (const p of world.livingPlayers()) {
    if (p.x < st.waterX) queue.push({ footY: p.y + p.radius + 1, subLayer: SORT_SUBLAYER.actor, stableId: 771 + p.slot, draw: (ctx) => drawWade(ctx, p.x, p.y + p.radius, clock) });
  }
  if (st.x <= 0) return;
  const moving = Math.hypot(st.vx, st.vy) > 22;
  queue.push({
    footY: st.y + world.player.radius, subLayer: SORT_SUBLAYER.actor, stableId: 776,
    draw: (ctx) => {
      drawDouble(ctx, world, { ...st, actor: st, moving, weapon: world.runtime.follower ? getFollowerWeapon(world.runtime.follower, world.player.activeWeapon) : world.player.activeWeapon, shown: 1, striking: st.dashSec > 0 || st.tellSec > 0 });
      drawWade(ctx, st.x, st.y + world.player.radius, clock);
    },
  });
}

// ---------------------------------------------------------------- the square and the well

export function getPyreState(state: WorldRegionRuntimeState): PyreState {
  if (state.clearedZoneIds.includes('cal_l4_noche_3')) return 'embers';
  if (hasRegionMark(state, CAL_MARKS.dark)) return 'embers';
  if (hasRegionMark(state, CAL_MARKS.lit)) return 'burning';
  return hasRegionMark(state, 'cal:primera') ? (state.clearedZoneIds.includes('cal_l4_noche_2') ? 'embers' : 'burning') : 'cold';
}

const spots = new WeakMap<WorldSectorIR, { readonly x: number; readonly y: number }>();

/** Floor of this outing for the one thing each room is about, a step behind its mark. */
function spotOf(sector: WorldSectorIR, at: { readonly fx: number; readonly fy: number }): { readonly x: number; readonly y: number } {
  let p = spots.get(sector);
  if (!p) {
    const m = placeStoryMarker(sector, at, []) ?? { x: sector.widthPx * at.fx, y: sector.heightPx * at.fy };
    spots.set(sector, (p = { x: m.x, y: m.y - 36 }));
  }
  return p;
}

/** Where the fire is, for its light. */
export function getPyreSpot(world: World, sector: WorldSectorIR): { readonly x: number; readonly y: number; readonly state: PyreState } | null {
  const state = world.runtime.worldRegion;
  if (sector.id !== 'cal_l4_plaza' || !state) return null;
  const { x, y } = spotOf(sector, { fx: 0.5, fy: 0.5 });
  return { x, y, state: getPyreState(state) };
}

function appendWitnesses(queue: YSortableItem[], world: World): void {
  getPozoWitnesses(world).forEach((w, i) => {
    const look = { variant: w.variant };
    queue.push({
      footY: w.y + 14, subLayer: SORT_SUBLAYER.actor, stableId: 780 + i,
      draw: (ctx) => {
        ctx.save();
        ctx.translate(w.x, w.y);
        drawAnchoredShadow(ctx, 0, 14, 17, 7, 0, 0.75);
        // They do not breathe.
        drawFigure(ctx, { figure: MINER_FIGURE, look, lookKey: String(w.variant), actor: w, state: { pose: 'idle', clock: 0 }, facing: w.facing, radius: MINER_FIGURE.radius, x: w.x, y: w.y, scaleX: 1, scaleY: 1, flash: 0 });
        ctx.restore();
      },
    });
  });
}

// ---------------------------------------------------------------- things that stand still

interface Still {
  readonly at: { readonly fx: number; readonly fy: number };
  readonly shadow: number;
  draw(ctx: CanvasRenderingContext2D, state: WorldRegionRuntimeState, x: number, y: number): void;
}

const still = <K,>(at: Still['at'], shadow: number, figure: Figure<K>, look: (s: WorldRegionRuntimeState) => readonly [K, string]): Still => ({
  at, shadow, draw: (ctx, state, x, y) => { const [l, key] = look(state); drawRegionProp(ctx, figure, l, key, x, y); },
});

/** On the same places as the marks of `interludeBeats.ts`, a step behind them. */
const STILLS: Readonly<Record<string, Still>> = {
  diques_l1_monumento: still({ fx: 0.5, fy: 0.36 }, 60, NAMELESS_STONE, () => { const named = hasStoryFact(getNarrativeMemory(), 'inter.diques.named'); return [{ named }, named ? '1' : '0']; }),
  diques_l2_lavanderia: still({ fx: 0.8, fy: 0.5 }, 0, SHIRT_LINE, (s) => { const used = hasRegionMark(s, 'diques:camisas'); return [{ used }, used ? '1' : '0']; }),
  cal_l2_cafe: still({ fx: 0.5, fy: 0.35 }, 18, MUSIC_STAND, () => [null, '']),
  pozo_l4_maquina: still({ fx: 0.5, fy: 0.36 }, 120, LISTENER, () => { const filled = hasStoryFact(getNarrativeMemory(), 'inter.pozo.returned'); return [{ filled }, filled ? '1' : '0']; }),
};
function appendStill(queue: YSortableItem[], sector: WorldSectorIR, state: WorldRegionRuntimeState): void {
  const it = STILLS[sector.id];
  if (!it) return;
  const { x, y: footY } = spotOf(sector, it.at);
  queue.push({
    footY, subLayer: SORT_SUBLAYER.prop, stableId: 758,
    draw: (ctx) => {
      if (it.shadow > 0) drawAnchoredShadow(ctx, x, footY, it.shadow, it.shadow * 0.18, 0, 0.6);
      it.draw(ctx, state, x, footY);
    },
  });
}

export function appendInterludeYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, clock: number): void {
  if (!isInterludeRegionId(state.regionId)) return;
  if (sector.id === 'diques_l4_compuertas') appendChannel(queue, world, sector, state, clock);
  appendWitnesses(queue, world);
  appendStill(queue, sector, state);
  const pyre = getPyreSpot(world, sector);
  if (!pyre) return;
  const look = { state: pyre.state, covered: getReducedViolencePreference() };
  queue.push({ footY: pyre.y, subLayer: SORT_SUBLAYER.prop, stableId: 759, draw: (ctx) => drawRegionProp(ctx, PYRE, look, `${pyre.state}${look.covered ? 1 : 0}`, pyre.x, pyre.y, clock) });
}
