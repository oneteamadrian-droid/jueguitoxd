/**
 * Painted characters on the actor atlas. A `Figure` says how its body and its loose parts are painted; this module
 * picks the frame from the pose, bakes it, and stacks the parts that follow the look on top of or behind the body.
 */
import { ACTOR_VISUAL_SCALE } from '../../data/actorScale';
import type { Pen, PenStyle } from '../figures/figureKit';
import { Pen as FigurePen } from '../figures/figureKit';
import { motionOf, POSE_TIMING, type FigurePose, type Motion, type PoseState } from '../figures/figurePose';
import { drawBakedBody, warmBakedBody } from './actorAtlas';
import type { BakedBody, BodyCell } from './bakedBody';
import { FOOT_RATIO } from './compactActor';

/** Room for a lying body, a raised weapon and a thrown arm. Trimmed after the bake, so it costs no memory. */
export const FIGURE_CELL: BodyCell = { width: 144, height: 124, originX: 72, originY: 88 };
/** For the wide ones, and for those that spill over the floor when they fall as elites. */
export const FIGURE_HEAVY_CELL: BodyCell = { width: 180, height: 156, originX: 90, originY: 102 };
export const PART_CELL: BodyCell = { width: 120, height: 120, originX: 60, originY: 60 };
export const PART_LONG_CELL: BodyCell = { width: 160, height: 160, originX: 80, originY: 80 };

/** A shield, a weapon with its arms: it follows the look and is baked apart from the body. */
export interface FigurePart<K> {
  readonly id: string;
  /** Pictures per turn. */
  readonly facings: number;
  /** Painted along +X and turned with the look. Otherwise `paint` draws each facing upright. */
  readonly turns?: boolean;
  readonly cell?: BodyCell;
  /** What changes this part and not the body, such as the weapon in the hands. */
  key?(look: K): string;
  /** Light of the part, when it is not that of the figure. */
  glow?(look: K): readonly string[];
  /** A part that moves by itself while nothing happens. */
  loop?(look: K): { readonly frames: number; readonly loopSec: number } | null;
  /** Drawing px from the feet of a body that looks to the right. */
  at(m: Motion, facing: number, look: K): readonly [number, number];
  /** Drawn before the body for these looks. */
  behind(facing: number): boolean;
  paint(pen: Pen, m: Motion, look: K, facing: number): void;
}

export interface Figure<K> {
  readonly id: string;
  /** Top of the head above the feet as it is drawn, at `radius`, before the shared actor scale. */
  readonly height: number;
  /** Hit radius it was drawn for. A larger entity (an elite) scales the picture. */
  readonly radius: number;
  /** Enlarges the drawing without touching its numbers. `height` already counts it. */
  readonly size?: number;
  /** Whose side it is on, or `prop` for a piece of the room, which keeps its own size. An enemy by default. */
  readonly kind?: 'friendly' | 'prop';
  readonly pen: PenStyle;
  readonly glow: readonly string[];
  readonly cell?: BodyCell;
  /** Has its own drawing seen from behind. */
  readonly hasBack?: boolean;
  body(pen: Pen, m: Motion, look: K, back: boolean): void;
  readonly parts?: readonly FigurePart<K>[];
}

export interface FigureDraw<K> {
  readonly figure: Figure<K>;
  readonly look: K;
  /** Everything in `look` that changes the picture. */
  readonly lookKey: string;
  readonly actor: object;
  readonly state: PoseState;
  readonly facing: number;
  readonly radius: number;
  /** Where the entity is; `ctx` is already moved there and squashed. */
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly flash: number;
  /** World px that the turning parts jump back along the look. */
  readonly kick?: number;
  /** Colour of a state such as frozen, over the whole body. */
  readonly tint?: string;
  /** Badly mounted body: how much one side hangs lower than the other. */
  readonly slump?: number;
  /** Nothing in the hands: only the body is drawn, without its loose parts. */
  readonly bare?: boolean;
}

const TINT_ALPHA = 0.42;
const FULL_SIZE = { width: 1, height: 1 } as const;

type Sized = Pick<Figure<never>, 'height' | 'radius' | 'kind'>;

function visualScaleOf(figure: Pick<Sized, 'kind'>): { readonly width: number; readonly height: number } {
  return figure.kind === 'prop' ? FULL_SIZE : ACTOR_VISUAL_SCALE;
}

/** World px per drawing px, across and up, for an entity of `radius`. */
function figureScale<K>(figure: Figure<K>, radius: number): readonly [number, number] {
  const scale = (radius / figure.radius) * (figure.size ?? 1);
  const visual = visualScaleOf(figure);
  return [scale * visual.width, scale * visual.height];
}

/** Distance from the centre of the entity to the top of its head. */
export function figureTopPx(figure: Sized, radius: number): number {
  return ((figure.height * radius) / figure.radius) * visualScaleOf(figure).height - radius * FOOT_RATIO;
}

/** A part has one still picture, and those of its charge. */
function partPose(pose: FigurePose): FigurePose {
  return pose === 'charge' || pose === 'strike' ? pose : 'idle';
}

function partTiming<K>(part: FigurePart<K>, pose: FigurePose, look: K): { readonly frames: number; readonly loopSec: number } {
  if (pose !== 'idle') return POSE_TIMING[pose];
  return part.loop?.(look) ?? { frames: 1, loopSec: 1 };
}

interface Picture<K> {
  readonly draw: FigureDraw<K>;
  readonly pose: FigurePose;
  readonly part?: FigurePart<K>;
  readonly back: boolean;
}

function paintPicture<K>(ctx: CanvasRenderingContext2D, { draw, pose, part, back }: Picture<K>, clock: number, facing: number): void {
  const { figure, look, radius, tint, slump } = draw;
  const { loopSec } = part ? partTiming(part, pose, look) : POSE_TIMING[pose];
  const m = motionOf(pose, loopSec > 0 ? clock / loopSec : clock);
  const [scaleX, scaleY] = figureScale(figure, radius);
  const pen = new FigurePen(ctx, figure.pen);
  ctx.save();
  if (!part) ctx.translate(0, radius * FOOT_RATIO);
  if (slump) ctx.transform(1, slump, slump * -0.5, 1, 0, 0);
  ctx.scale(scaleX, scaleY);
  pen.figure(() => {
    if (!part) pen.at(0, 0, 0, () => figure.body(pen, m, look, back), Math.cos(facing) < 0);
    else if (part.turns) pen.at(0, 0, facing, () => part.paint(pen, m, look, facing), false, Math.cos(facing) < -0.01 ? -1 : 1);
    else part.paint(pen, m, look, facing);
    if (!part) pen.ground();
    if (tint) pen.tint(tint, TINT_ALPHA);
  });
  ctx.restore();
}

function describe<K>(d: FigureDraw<K>, pose: FigurePose, back: boolean, part?: FigurePart<K>): BakedBody<Picture<K>> {
  const { frames, loopSec } = part ? partTiming(part, pose, d.look) : POSE_TIMING[pose];
  const family = `${d.figure.id}|${d.lookKey}|${d.radius}|${back ? 'b' : ''}|${part ? `${part.id}|${part.key?.(d.look) ?? ''}` : ''}`;
  return {
    key: `${family}|${pose}|${d.tint ?? ''}|${d.slump ?? ''}`,
    family,
    cell: part ? part.cell ?? PART_CELL : d.figure.cell ?? FIGURE_CELL,
    frames,
    loopSec: loopSec || 1,
    facings: part?.facings ?? 2,
    turnsWhole: part?.turns,
    glow: part?.glow?.(d.look) ?? d.figure.glow,
    side: d.figure.kind === 'prop' ? undefined : d.figure.kind ?? 'enemy',
    paint: paintPicture,
  };
}

/** One picture of the stack, in world px from the centre of the entity. */
interface Layer<K> {
  readonly picture: Picture<K>;
  readonly ox: number;
  readonly oy: number;
  readonly clock: number;
  readonly facing: number;
}

/** Bottom to top: the parts behind the body, the body and the parts in front. */
function stackOf<K>(d: FigureDraw<K>): Layer<K>[] {
  const { figure, state, facing } = d;
  const { frames, loopSec } = POSE_TIMING[state.pose];
  const clock = loopSec > 0 ? state.clock : Math.max(0, Math.min(0.999, state.clock));
  const left = Math.cos(facing) < 0;
  const back = Boolean(figure.hasBack) && Math.sin(facing) < -0.42;
  const layers: Layer<K>[] = [{ picture: { draw: d, pose: state.pose, back }, ox: 0, oy: 0, clock, facing: left ? Math.PI : 0 }];
  // On the floor nobody holds anything: the body paints what it dropped.
  if (state.pose === 'fall' || d.bare || !figure.parts) return layers;
  // The hands follow the frame of the body that is on screen.
  const phase = loopSec > 0 ? clock / loopSec - Math.floor(clock / loopSec) : clock;
  const m = motionOf(state.pose, Math.floor(phase * frames) / frames);
  const [scaleX, scaleY] = figureScale(figure, d.radius);
  const pose = partPose(state.pose);
  for (const part of figure.parts) {
    const [px, py] = part.at(m, facing, d.look);
    const kick = part.turns ? d.kick ?? 0 : 0;
    const layer: Layer<K> = {
      picture: { draw: d, pose, part, back },
      ox: (left ? -px : px) * scaleX - Math.cos(facing) * kick,
      oy: d.radius * FOOT_RATIO + py * scaleY - Math.sin(facing) * kick,
      clock,
      facing,
    };
    if (part.behind(facing)) layers.unshift(layer);
    else layers.push(layer);
  }
  return layers;
}

/** Draws a character at the origin of `ctx`. */
export function drawFigure<K>(ctx: CanvasRenderingContext2D, d: FigureDraw<K>): void {
  for (const { picture, ox, oy, clock, facing } of stackOf(d)) {
    const at = { x: d.x + ox * d.scaleX, y: d.y + oy * d.scaleY, scaleX: d.scaleX, scaleY: d.scaleY, flash: d.flash, clock, facing };
    ctx.save();
    ctx.translate(ox, oy);
    if (!drawBakedBody(ctx, describe(d, picture.pose, picture.back, picture.part), picture, d.actor, at)) paintPicture(ctx, picture, clock, facing);
    ctx.restore();
  }
}

/** Bakes the first missing picture of a pose, looking at `facing`. Returns false when there was none. */
export function warmFigure<K>(d: Omit<FigureDraw<K>, 'state'>, pose: FigurePose): boolean {
  const { frames, loopSec } = POSE_TIMING[pose];
  for (let f = 0; f < frames; f++) {
    const clock = ((f + 0.5) / frames) * (loopSec || 1);
    for (const { picture, facing } of stackOf({ ...d, state: { pose, clock } })) {
      if (warmBakedBody(describe(picture.draw, picture.pose, picture.back, picture.part), picture, clock, facing)) return true;
    }
  }
  return false;
}

/** Paints a character without the atlas, for a menu. `sheet` is a spare canvas: figures need an empty surface. */
export function composeFigure<K>(ctx: CanvasRenderingContext2D, sheet: HTMLCanvasElement, d: FigureDraw<K>, pixelsPerPx: number): void {
  const side = Math.max(200, (d.figure.cell?.height ?? 0) * 1.4);
  const pen = sheet.getContext('2d');
  if (!pen) return;
  sheet.width = Math.ceil(side * pixelsPerPx);
  sheet.height = sheet.width;
  for (const { picture, ox, oy, clock, facing } of stackOf(d)) {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, sheet.width, sheet.height);
    pen.setTransform(pixelsPerPx, 0, 0, pixelsPerPx, sheet.width / 2, sheet.height / 2);
    paintPicture(pen, picture, clock, facing);
    ctx.drawImage(sheet, ox - side / 2, oy - side / 2, side, side);
  }
}
