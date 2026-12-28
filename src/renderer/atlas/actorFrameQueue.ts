/**
 * Actors drawn this frame, in order, so the buffers of the hybrid backend and the darkness of both can repeat them.
 * Nothing is recorded until a renderer starts a frame: other users of the draw functions have no buffers to fill.
 */
import type { ObstacleRect } from '../../core/types';
import { drawSheetChannel, type ActorSheet, type BodyPlacement, type SheetChannel } from './actorAtlas';

/** Box of a body painted live, in world px from its centre. */
export interface LiveVolume {
  readonly halfWidth: number;
  readonly top: number;
  readonly bottom: number;
}

type Place = Pick<BodyPlacement, 'x' | 'y' | 'scaleX' | 'scaleY'>;
type LivePaint = (ctx: CanvasRenderingContext2D) => void;

export interface BakedEntry extends Place {
  readonly kind: 'baked';
  readonly sheet: ActorSheet;
  readonly turn: number;
  readonly opacity: number;
}

/** Bosses and the enemies without a painted figure. `paint` draws the body again at the origin of a context. */
export interface LiveEntry extends Place {
  readonly kind: 'live';
  readonly volume: LiveVolume;
  readonly paint: LivePaint;
}

/** Something solid that was drawn over the actors behind it. */
export interface CoverEntry {
  readonly kind: 'cover';
  readonly box: ObstacleRect;
}

const queue: (BakedEntry | LiveEntry | CoverEntry)[] = [];
const glowing = new Set<object>();
let recording = false;

export function clearActorQueue(): void {
  queue.length = 0;
  glowing.clear();
  recording = true;
}

/** What was drawn so far this frame, in order. Only for reading. */
export function readActorQueue(): readonly (BakedEntry | LiveEntry | CoverEntry)[] {
  return queue;
}

export function queueBakedActor(actor: object, sheet: ActorSheet, place: BodyPlacement, turn: number, opacity: number): void {
  if (!recording) return;
  if (sheet.glows) glowing.add(actor);
  queue.push({ kind: 'baked', sheet, x: place.x, y: place.y, scaleX: place.scaleX, scaleY: place.scaleY, turn, opacity });
}

export function queueLiveActor({ x, y, scaleX, scaleY }: Place, volume: LiveVolume, paint: LivePaint): void {
  if (recording) queue.push({ kind: 'live', x, y, scaleX, scaleY, volume, paint });
}

/** The pillar or crate that was just drawn, from the floor to its top. */
export function queueCover(box: ObstacleRect, height: number): void {
  if (recording) queue.push({ kind: 'cover', box: { x: box.x, y: box.y - height, w: box.w, h: box.h + height } });
}

/** True when the eyes, visor or core of the actor are already in the emission channel this frame. */
export function hasBakedGlow(actor: object): boolean {
  return glowing.has(actor);
}

export function isSheetQueued(sheet: ActorSheet): boolean {
  return queue.some((entry) => entry.kind === 'baked' && entry.sheet === sheet);
}

function replaySheet(ctx: CanvasRenderingContext2D, entry: BakedEntry, channel: SheetChannel): void {
  if (entry.turn === 0) {
    drawSheetChannel(ctx, entry.sheet, channel, entry.x, entry.y, entry.scaleX, entry.scaleY);
    return;
  }
  ctx.save();
  ctx.translate(entry.x, entry.y);
  ctx.scale(entry.scaleX, entry.scaleY);
  ctx.rotate(entry.turn);
  drawSheetChannel(ctx, entry.sheet, channel);
  ctx.restore();
}

export function drawQueuedActorNormals(ctx: CanvasRenderingContext2D, dome: HTMLCanvasElement | null): void {
  const baseAlpha = ctx.globalAlpha;
  for (const entry of queue) {
    if (entry.kind === 'baked') {
      const alpha = baseAlpha * entry.opacity;
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      replaySheet(ctx, entry, 'normal');
    } else if (entry.kind === 'live' && dome) {
      ctx.globalAlpha = baseAlpha;
      drawVolume(ctx, dome, entry);
    }
  }
  ctx.globalAlpha = baseAlpha;
}

/** Stretches a round sprite over the volume of a live body. */
function drawVolume(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, { x, y, volume }: LiveEntry): void {
  ctx.drawImage(sprite, x - volume.halfWidth, y + volume.top, volume.halfWidth * 2, volume.bottom - volume.top);
}

export function drawQueuedActorEmission(ctx: CanvasRenderingContext2D): void {
  const baseAlpha = ctx.globalAlpha;
  for (const entry of queue) {
    if (entry.kind !== 'baked' || !entry.sheet.glows) continue;
    const alpha = baseAlpha * entry.opacity;
    if (alpha <= 0) continue;
    ctx.globalAlpha = alpha;
    replaySheet(ctx, entry, 'emission');
  }
  ctx.globalAlpha = baseAlpha;
}

/**
 * Silhouettes of the combat mask, in the order of the scene: whoever is in front covers the others, and so does cover.
 * `paintLive` turns the paint of a live enemy into a flat shape.
 */
export function drawQueuedSilhouettes(ctx: CanvasRenderingContext2D, coverColor: string, paintLive: (entry: LiveEntry) => void): void {
  for (const entry of queue) {
    if (entry.kind === 'cover') {
      ctx.fillStyle = coverColor;
      ctx.fillRect(entry.box.x, entry.box.y, entry.box.w, entry.box.h);
    } else if (entry.kind === 'live') paintLive(entry);
    else if (entry.sheet.side) {
      ctx.globalAlpha = entry.opacity;
      replaySheet(ctx, entry, 'silhouette');
      ctx.globalAlpha = 1;
    }
  }
}

function touches(box: ObstacleRect, left: number, top: number, right: number, bottom: number): boolean {
  return box.x < right && box.x + box.w > left && box.y < bottom && box.y + box.h > top;
}

/** Leaves out of the clip the cover that was drawn after entry `index`, which is what stands in front of it. */
function clipCover(ctx: CanvasRenderingContext2D, index: number, left: number, top: number, right: number, bottom: number): void {
  for (let i = index + 1; i < queue.length; i++) {
    const entry = queue[i];
    if (entry.kind !== 'cover' || !touches(entry.box, left, top, right, bottom)) continue;
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.rect(entry.box.x, entry.box.y, entry.box.w, entry.box.h);
    ctx.clip('evenodd');
  }
}

/** Cuts `strength` of the darkness over every enemy. `ctx` is a darkness mask, in world px, that is being carved. */
export function cutEnemiesOutOfDarkness(ctx: CanvasRenderingContext2D, disc: HTMLCanvasElement, strength: number): void {
  queue.forEach((entry, index) => {
    if (entry.kind === 'cover' || (entry.kind === 'baked' && entry.sheet.side !== 'enemy')) return;
    const box = entry.kind === 'live'
      ? { left: -entry.volume.halfWidth, top: entry.volume.top, right: entry.volume.halfWidth, bottom: entry.volume.bottom }
      : reachOf(entry.sheet);
    ctx.save();
    clipCover(ctx, index, entry.x + box.left, entry.y + box.top, entry.x + box.right, entry.y + box.bottom);
    ctx.globalAlpha = strength * (entry.kind === 'baked' ? entry.opacity : 1);
    if (entry.kind === 'baked') replaySheet(ctx, entry, 'silhouette');
    else drawVolume(ctx, disc, entry);
    ctx.restore();
  });
}

/** Box that holds a sheet however it is turned and squashed. */
function reachOf(sheet: ActorSheet): { left: number; top: number; right: number; bottom: number } {
  const r = 1.5 * Math.hypot(Math.max(-sheet.left, sheet.left + sheet.worldWidth), Math.max(-sheet.top, sheet.top + sheet.worldHeight));
  return { left: -r, top: -r, right: r, bottom: r };
}
