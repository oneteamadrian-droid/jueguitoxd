/**
 * Actors drawn this frame, in order, so the hybrid backend can repeat them in its normal and emission buffers.
 * Nothing is recorded until a renderer starts a frame: other users of the draw functions have no buffers to fill.
 */
import { drawSheetChannel, type ActorSheet, type BodyPlacement } from './actorAtlas';

interface QueuedActor {
  readonly sheet: ActorSheet | null;
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly turn: number;
  /** Only for actors painted live. */
  readonly radius: number;
}

const queue: QueuedActor[] = [];
const glowing = new Set<object>();
let recording = false;

export function clearActorQueue(): void {
  queue.length = 0;
  glowing.clear();
  recording = true;
}

export function queueBakedActor(actor: object, sheet: ActorSheet, place: BodyPlacement, turn: number): void {
  if (!recording) return;
  if (sheet.glows) glowing.add(actor);
  queue.push({ sheet, x: place.x, y: place.y, scaleX: place.scaleX, scaleY: place.scaleY, turn, radius: 0 });
}

/** Actors without a bake (bosses, rare enemies) keep a round volume of `radius` world px. */
export function queueLiveActor(x: number, y: number, radius: number): void {
  if (recording) queue.push({ sheet: null, x, y, scaleX: 1, scaleY: 1, turn: 0, radius });
}

/** True when the eyes, visor or core of the actor are already in the emission channel this frame. */
export function hasBakedGlow(actor: object): boolean {
  return glowing.has(actor);
}

export function isSheetQueued(sheet: ActorSheet): boolean {
  return queue.some((entry) => entry.sheet === sheet);
}

function replaySheet(ctx: CanvasRenderingContext2D, entry: QueuedActor, sheet: ActorSheet, channel: 'normal' | 'emission'): void {
  if (entry.turn === 0) {
    drawSheetChannel(ctx, sheet, channel, entry.x, entry.y, entry.scaleX, entry.scaleY);
    return;
  }
  ctx.save();
  ctx.translate(entry.x, entry.y);
  ctx.scale(entry.scaleX, entry.scaleY);
  ctx.rotate(entry.turn);
  drawSheetChannel(ctx, sheet, channel);
  ctx.restore();
}

export function drawQueuedActorNormals(ctx: CanvasRenderingContext2D, dome: HTMLCanvasElement | null): void {
  for (const entry of queue) {
    if (entry.sheet) replaySheet(ctx, entry, entry.sheet, 'normal');
    else if (dome) ctx.drawImage(dome, entry.x - entry.radius, entry.y - entry.radius * 1.1, entry.radius * 2, entry.radius * 2);
  }
}

export function drawQueuedActorEmission(ctx: CanvasRenderingContext2D): void {
  for (const entry of queue) if (entry.sheet?.glows) replaySheet(ctx, entry, entry.sheet, 'emission');
}
