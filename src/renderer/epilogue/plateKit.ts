/**
 * Kit of the epilogue plates: a small stage of 640 x 360 with its sky or wall, its light, and the same painted objects
 * and people as the game. `still` is painted once; `live` runs on top at each frame and only holds what moves alone.
 */
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, PROP_HEX, TILE_HEX } from '../../data/visualPalette';
import { composeFigure, type Figure } from '../atlas/figureBodies';
import { mixHex } from '../figures/figureColor';
import { getGrainPattern, type GrainKind } from '../figures/figureGrain';
import type { FigurePose } from '../figures/figurePose';

export const PLATE_W = 640;
export const PLATE_H = 360;

export interface PlatePainting {
  readonly still: (ctx: CanvasRenderingContext2D) => void;
  readonly live?: (ctx: CanvasRenderingContext2D, clock: number) => void;
}

type Ctx = CanvasRenderingContext2D;

export function poly(ctx: Ctx, color: string, pts: readonly number[], alpha = 1): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function stroke(ctx: Ctx, color: string, width: number, pts: readonly number[], alpha = 1): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
  ctx.restore();
}

/** Vertical wash from one tone to another. */
export function wash(ctx: Ctx, top: string, bottom: string, y0 = 0, y1 = PLATE_H): void {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, PLATE_W, y1 - y0);
}

export function grain(ctx: Ctx, kind: GrainKind, x: number, y: number, w: number, h: number, alpha = 0.5): void {
  const pattern = getGrainPattern(ctx, kind);
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** A room seen from the front: wall, skirting and boards that open towards us. */
export function room(ctx: Ctx, wall: string, floorY = 250, floor: string = TILE_HEX.plank): void {
  wash(ctx, mixHex(wall, FIGURE_HEX.ink, 0.45), wall, 0, floorY);
  grain(ctx, 'rust', 0, 0, PLATE_W, floorY, 0.35);
  wash(ctx, floor, mixHex(floor, FIGURE_HEX.ink, 0.6), floorY, PLATE_H);
  for (let i = -8; i <= 8; i++) stroke(ctx, FIGURE_HEX.ink, 1.2, [320 + i * 44, floorY, 320 + i * 92, PLATE_H], 0.4);
  poly(ctx, mixHex(wall, FIGURE_HEX.ink, 0.55), [0, floorY - 9, PLATE_W, floorY - 9, PLATE_W, floorY, 0, floorY]);
  stroke(ctx, FIGURE_HEX.ink, 1.4, [0, floorY, PLATE_W, floorY], 0.8);
}

/** Window with its frame. What is outside goes in `view`, already cut by the glass. */
export function windowAt(ctx: Ctx, x: number, y: number, w: number, h: number, view: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  view();
  ctx.restore();
  const frame = PROP_HEX.woodDark;
  for (const r of [[x - 8, y - 8, w + 16, 8], [x - 8, y + h, w + 16, 9], [x - 8, y, 8, h], [x + w, y, 8, h], [x + w / 2 - 2.5, y, 5, h], [x, y + h * 0.45, w, 4]] as const) {
    ctx.fillStyle = frame;
    ctx.fillRect(r[0], r[1], r[2], r[3]);
    stroke(ctx, PROP_HEX.wood, 1, [r[0], r[1] + 0.5, r[0] + r[2], r[1] + 0.5], 0.8);
  }
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 8, y - 8, w + 16, h + 17);
}

/** Light that falls from a point. Never over the whole plate. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string = ACT1_LAMP_AMBER_HEX, alpha = 0.4): void {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, `${color}00`);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** Dark edges, so that the drawing ends before the paper does. */
export function vignette(ctx: Ctx, alpha = 0.8): void {
  const g = ctx.createRadialGradient(PLATE_W / 2, PLATE_H * 0.52, PLATE_H * 0.42, PLATE_W / 2, PLATE_H * 0.52, PLATE_W * 0.6);
  g.addColorStop(0, `${FIGURE_HEX.hollow}00`);
  g.addColorStop(1, FIGURE_HEX.hollow);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PLATE_W, PLATE_H);
  ctx.restore();
}

export function shadow(ctx: Ctx, x: number, y: number, rx: number, ry = rx * 0.24, alpha = 0.55): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = FIGURE_HEX.hollow;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface PutOptions {
  readonly scale?: number;
  readonly pose?: FigurePose;
  /** 0 looks right, PI looks left, -PI/2 turns the back to us. */
  readonly facing?: number;
  readonly clock?: number;
  readonly flip?: boolean;
  readonly alpha?: number;
}

let sheet: HTMLCanvasElement | null = null;

const wide = new WeakMap<object, unknown>();
/** `composeFigure` measures its square by the height of the cell: anything wide or tall from the feet needs more. */
function roomy<K>(figure: Figure<K>): Figure<K> {
  const { cell } = figure;
  if (!cell || figure.kind !== 'prop') return figure;
  let f = wide.get(figure) as Figure<K> | undefined;
  if (!f) wide.set(figure, (f = { ...figure, cell: { ...cell, height: Math.max(cell.height, cell.originY * 1.6, cell.width * 0.8) } }));
  return f;
}

/** Any painted object or person of the game with the feet at (x, footY). `FOOT` of a figure is 0.9 of its radius. */
export function put<K>(ctx: Ctx, figure: Figure<K>, look: K, x: number, footY: number, o: PutOptions = {}): void {
  const { scale = 1, pose = 'idle', facing = 0, clock = 0, flip = false, alpha = 1 } = o;
  sheet ??= document.createElement('canvas');
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, footY);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.translate(0, -figure.radius * 0.9);
  const { a, b } = ctx.getTransform();
  composeFigure(ctx, sheet, { figure: roomy(figure), look, lookKey: '', actor: figure, state: { pose, clock }, facing, radius: figure.radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 }, Math.min(4, Math.hypot(a, b)));
  ctx.restore();
}

/** Something written by hand in the drawing. */
export function written(ctx: Ctx, text: string, x: number, y: number, size: number, color: string = FIGURE_HEX.ink, angle = 0, alpha = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.font = `italic ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// ---------------------------------------------------------------- what moves alone

export function rain(ctx: Ctx, clock: number, alpha = 0.35, area: readonly [number, number, number, number] = [0, 0, PLATE_W, PLATE_H]): void {
  const [x0, y0, w, h] = area;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = FIGURE_HEX.noiseRim;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const x = x0 + ((i * 97.3) % (w + 40));
    const y = y0 + ((i * 53.7 + clock * (420 + (i % 5) * 40)) % (h + 30)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3.6, y + 16);
  }
  ctx.stroke();
  ctx.restore();
}

/** Smoke or steam from a point. */
export function smoke(ctx: Ctx, x: number, y: number, clock: number, size = 1, alpha = 0.16): void {
  ctx.save();
  ctx.fillStyle = PROP_HEX.linen;
  for (let i = 0; i < 7; i++) {
    const t = (clock * 0.16 + i / 7) % 1;
    ctx.globalAlpha = alpha * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.ellipse(x + Math.sin(t * 5 + i) * 9 * size, y - t * 74 * size, (4 + t * 15) * size, (3 + t * 9) * size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A flame or a filament that is not perfectly still. */
export const flicker = (clock: number, seed = 0): number => 0.9 + Math.sin(clock * 7.3 + seed) * 0.06 + Math.sin(clock * 12.7 + seed * 3) * 0.04;
