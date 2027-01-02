/**
 * Marks of the story scenes: a warm glow on the floor, a short label and, when someone is waiting there, their figure.
 * `GpuPen` runs the same calls: keep to fills, strokes, gradients and text.
 */
import type { Vec2 } from '../../core/types';
import type { World } from '../../core/World';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { isDinnerLaid } from '../../systems/endings/endingRunner';
import { getStoryFigures, getStoryMarkers } from '../../systems/story/storyBeatDriver';
import type { StoryFigureId, StoryMarker } from '../../systems/story/storyBeatTypes';
import { SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { drawNadirFigure } from '../figures/act2CastBodies';
import { drawAnhelFigure } from '../figures/act3CastBodies';
import { drawGoranLealFigure } from '../figures/act4CastBodies';
import { drawMargaSolerFigure } from '../figures/act5CastBodies';
import { inkText } from './drawUtils';

const GLOW_R = 46;
const RING_R = 22;
const FIGURE_ID_BASE = 79900;
/** Of the 13 px monospace of the labels. */
const LABEL_CHAR_PX = 7.9;
const LABEL_LINE_PX = 17;

const DRAW_FIGURE: Readonly<Record<StoryFigureId, (ctx: CanvasRenderingContext2D, x: number, y: number, clock: number) => void>> = {
  nadir: (ctx, x, y, clock) => drawNadirFigure(ctx, x, y, clock),
  anhel: (ctx, x, y, clock) => drawAnhelFigure(ctx, x, y, clock, { seated: true }),
  goran_leal: (ctx, x, y, clock) => drawGoranLealFigure(ctx, x, y, clock),
  marga: (ctx, x, y, clock) => drawMargaSolerFigure(ctx, x, y, clock),
};

const promptOf = (m: StoryMarker): string => {
  if (!m.near || m.locked || m.kind === 'collect') return m.label;
  return m.kind === 'hold' ? `[E] mantén · ${m.label}` : `[E] · ${m.label}`;
};

function drawMarker(ctx: CanvasRenderingContext2D, m: StoryMarker, clock: number): void {
  const breath = 0.03 * Math.sin(clock * 2);
  const glow = ctx.createRadialGradient(m.x, m.y, 4, m.x, m.y, GLOW_R);
  glow.addColorStop(0, ACT1_LAMP_AMBER_HEX);
  glow.addColorStop(1, `${ACT1_LAMP_AMBER_HEX}00`);
  ctx.globalAlpha = (m.locked ? 0.12 : m.near ? 0.42 : 0.28) + breath;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(m.x, m.y, GLOW_R, 0, Math.PI * 2);
  ctx.fill();
  if (m.progress > 0) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ACT1_LAMP_HOT_HEX;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(m.x, m.y, RING_R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, m.progress));
    ctx.stroke();
  }
}

interface PlacedLabel { readonly x: number; readonly y: number; readonly half: number }

/** Two answers side by side can have longer words than the floor between them: the second goes a line up. */
function drawLabel(ctx: CanvasRenderingContext2D, m: StoryMarker, placed: PlacedLabel[]): void {
  const text = promptOf(m);
  const half = text.length * LABEL_CHAR_PX * 0.5 + 6;
  let y = m.y - (m.figure ? 74 : m.standsOn ? 100 : 30);
  while (placed.some((p) => Math.abs(p.y - y) < LABEL_LINE_PX && Math.abs(p.x - m.x) < p.half + half)) y -= LABEL_LINE_PX;
  placed.push({ x: m.x, y, half });
  ctx.globalAlpha = m.locked ? 0.6 : m.near ? 1 : 0.82;
  ctx.fillStyle = m.near && !m.locked ? ACT1_LAMP_HOT_HEX : UI_ROLE_HEX;
  inkText(ctx, text, m.x, y);
}

export function drawStoryMarkers(ctx: CanvasRenderingContext2D, world: World, clock: number): void {
  const markers = getStoryMarkers(world);
  if (markers.length === 0) return;
  ctx.save();
  for (const m of markers) drawMarker(ctx, m, clock);
  ctx.restore();
}

const BESIDE_PX = 170;
function nearestTo(markers: readonly StoryMarker[], me: Vec2): StoryMarker[] {
  const far = (m: StoryMarker): number => Math.hypot(m.x - me.x, m.y - me.y);
  return markers.filter((m) => far(m) <= BESIDE_PX).sort((a, b) => far(a) - far(b)).slice(0, 1);
}

export function drawStoryLabels(ctx: CanvasRenderingContext2D, world: World): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px monospace';
  const placed: PlacedLabel[] = [];
  const markers = getStoryMarkers(world);
  // Five things are waiting in the last room. Each one is named when you are beside it, and never two at once.
  for (const m of isDinnerLaid(world) ? nearestTo(markers, world.getLocalPlayer()) : markers) drawLabel(ctx, m, placed);
  ctx.restore();
}

export function appendStoryFigureYSortItems(queue: YSortableItem[], world: World, clock: number): void {
  const figures = getStoryFigures(world);
  for (let i = 0; i < figures.length; i++) {
    const f = figures[i];
    queue.push({
      footY: f.y,
      subLayer: SORT_SUBLAYER.actor,
      stableId: FIGURE_ID_BASE + i,
      draw: (ctx) => DRAW_FIGURE[f.id](ctx, f.x, f.y - 8, clock),
    });
  }
}
