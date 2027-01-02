/**
 * Actor atlas: paints each frame of a body once and then only copies it.
 *
 * One sheet per baked frame holds five channels: colour at full resolution on the left; normals, emission, hit flash
 * and silhouette at half resolution on the right. Sheets are baked the first time they are needed, a few per frame, and the
 * least recently used ones leave when the memory cap is reached. While a frame waits for its turn the caller paints
 * the body live, so nobody ever disappears.
 */
import { facingAngle, resolveBakeScale, resolvePairBakeScale, selectFacing, selectFrame, type ActorSide, type BakedBody } from './bakedBody';
import { buildBodyChannels, buildSilhouette, findPaintedBox } from './bakeChannels';
import { clearActorQueue, isSheetQueued, queueBakedActor } from './actorFrameQueue';
import { SheetCache } from './sheetCache';

export const ACTOR_ATLAS_CAP_BYTES = 64 * 1024 * 1024;
/** One bake is always allowed; the next ones only while this time lasts, so a slow phone bakes one per frame. */
const BAKE_BUDGET_MS = 1;
const WARM_SHARE = 0.6;

export interface ActorSheet {
  readonly canvas: HTMLCanvasElement;
  /** Size of the colour picture in sheet px. The other channels are half of it. */
  readonly width: number;
  readonly height: number;
  /** Where the picture goes relative to the body origin, in world px. */
  readonly left: number;
  readonly top: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly glows: boolean;
  readonly side: ActorSide | null;
}

export interface BodyPlacement {
  /** World position and squash of the body. `ctx` must already have both applied: they are kept for the other buffers. */
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly clock: number;
  readonly facing: number;
  /** Strength of the white hit flash, 0 to 1. */
  readonly flash?: number;
}

const sheets = new SheetCache<ActorSheet>(ACTOR_ATLAS_CAP_BYTES, (sheet) => {
  // Safari frees canvas memory late unless it is emptied; a sheet used this frame still has to be replayed.
  if (!isSheetQueued(sheet)) sheet.canvas.width = 0;
});
let bakeScale = 2;
let bakeMsLeft = Number.POSITIVE_INFINITY;
let bakeCount = 0;
let clippedKeys = 0;
/** Last sheet shown by each family, with and without its facing, to cover for a frame that waits for its bake. */
const standIns = new Map<string, { readonly key: string; readonly facing: number }>();
let work: CanvasRenderingContext2D | null = null;

/** Starts a rendered frame: fixes the bake resolution, refills the bake budget and empties the actor queue. */
export function beginActorFrame(pixelsPerWorldPx: number, sharedCamera = false): void {
  bakeScale = sharedCamera ? resolvePairBakeScale(pixelsPerWorldPx, bakeScale) : resolveBakeScale(pixelsPerWorldPx);
  bakeMsLeft = BAKE_BUDGET_MS;
  clearActorQueue();
}

export function clearActorAtlas(): void {
  clearActorQueue();
  sheets.clear();
  standIns.clear();
}

/** `clipped` counts frames that touched the edge of their cell: that body needs a larger one. */
export function getActorAtlasStats(): { sheets: number; bytes: number; bakes: number; clipped: number } {
  return { sheets: sheets.size, bytes: sheets.bytes, bakes: bakeCount, clipped: clippedKeys };
}

function acquireWorkSurface(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  work ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!work) return null;
  // Setting the size also clears the pixels and every bit of context state.
  work.canvas.width = width;
  work.canvas.height = height;
  return work;
}

function blitHalf(target: ImageData, source: Uint8ClampedArray, w: number, h: number, dx: number, dy: number): void {
  for (let y = 0; y < h; y++) target.data.set(source.subarray(y * w * 4, (y + 1) * w * 4), ((dy + y) * target.width + dx) * 4);
}

const EMPTY_BOX = { x: 0, y: 0, width: 2, height: 2 } as const;

function bakeSheet<T>(body: BakedBody<T>, subject: T, clock: number, facing: number): ActorSheet | null {
  const { cell } = body;
  const cellW = cell.width * bakeScale;
  const cellH = cell.height * bakeScale;
  const surface = acquireWorkSurface(cellW, cellH);
  if (!surface) return null;
  surface.setTransform(bakeScale, 0, 0, bakeScale, cell.originX * bakeScale, cell.originY * bakeScale);
  body.paint(surface, subject, clock, facing);
  const pixels = surface.getImageData(0, 0, cellW, cellH).data;
  const painted = findPaintedBox(pixels, cellW, cellH);
  // A part that is not there any more (a piece a boss has lost) is an empty picture, not a reason to paint it live.
  const box = painted ?? EMPTY_BOX;
  if (painted && (box.x === 0 || box.y === 0 || box.x + box.width >= cellW || box.y + box.height >= cellH)) clippedKeys += 1;

  const canvas = document.createElement('canvas');
  canvas.width = box.width * 2;
  canvas.height = box.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < box.height; y++) {
    const from = ((box.y + y) * cellW + box.x) * 4;
    image.data.set(pixels.subarray(from, from + box.width * 4), y * canvas.width * 4);
  }
  const channels = buildBodyChannels(pixels, cellW, box, bakeScale, body.glow);
  blitHalf(image, channels.normal, channels.width, channels.height, box.width, 0);
  blitHalf(image, channels.emission, channels.width, channels.height, box.width, channels.height);
  blitHalf(image, channels.flash, channels.width, channels.height, box.width + channels.width, 0);
  if (body.side) blitHalf(image, buildSilhouette(channels, body.side), channels.width, channels.height, box.width + channels.width, channels.height);
  ctx.putImageData(image, 0, 0);
  bakeCount += 1;
  return {
    canvas,
    width: box.width,
    height: box.height,
    left: box.x / bakeScale - cell.originX,
    top: box.y / bakeScale - cell.originY,
    worldWidth: box.width / bakeScale,
    worldHeight: box.height / bakeScale,
    glows: channels.emission.some((value) => value > 0),
    side: body.side ?? null,
  };
}

export type SheetChannel = 'normal' | 'emission' | 'flash' | 'silhouette';

/** Copies one half-resolution channel to the body box around (x, y), under the current transform. */
export function drawSheetChannel(
  ctx: CanvasRenderingContext2D, sheet: ActorSheet, channel: SheetChannel, x = 0, y = 0, scaleX = 1, scaleY = 1,
): void {
  const w = sheet.width / 2;
  const h = sheet.height / 2;
  const sx = channel === 'flash' || channel === 'silhouette' ? sheet.width + w : sheet.width;
  const sy = channel === 'emission' || channel === 'silhouette' ? h : 0;
  ctx.drawImage(sheet.canvas, sx, sy, w, h, x + sheet.left * scaleX, y + sheet.top * scaleY, sheet.worldWidth * scaleX, sheet.worldHeight * scaleY);
}

function bakeInto<T>(key: string, body: BakedBody<T>, subject: T, frame: number, facingIndex: number): ActorSheet | null {
  const startMs = performance.now();
  const sheet = bakeSheet(body, subject, (frame * body.loopSec) / body.frames, facingAngle(facingIndex, body.facings));
  bakeMsLeft -= performance.now() - startMs;
  if (!sheet) return null;
  sheets.set(key, sheet, sheet.canvas.width * sheet.canvas.height * 4);
  if (body.family !== undefined) {
    const entry = { key, facing: facingAngle(facingIndex, body.facings) };
    standIns.set(`${body.family}|${facingIndex}`, entry);
    standIns.set(body.family, entry);
  }
  return sheet;
}

/** Only a frame that has baked nothing has time to get ahead, and only while it pushes nobody out of the cache. */
export function canWarmActors(): boolean {
  return bakeMsLeft === BAKE_BUDGET_MS && sheets.bytes < ACTOR_ATLAS_CAP_BYTES * WARM_SHARE;
}

/** Bakes one frame ahead of time. Returns false when it was already there. */
export function warmBakedBody<T>(body: BakedBody<T>, subject: T, clock: number, facing: number): boolean {
  const frame = selectFrame(clock, body.loopSec, body.frames);
  const facingIndex = selectFacing(facing, body.facings);
  const key = `${body.key}|${frame}|${facingIndex}|${bakeScale}`;
  return sheets.get(key) === undefined && bakeInto(key, body, subject, frame, facingIndex) !== null;
}

/**
 * Draws a body from the atlas at the origin of `ctx` and leaves it ready for the normal and emission passes.
 * `actor` is the entity it belongs to. Returns false when the caller has to paint the body live this time.
 */
export function drawBakedBody<T>(
  ctx: CanvasRenderingContext2D, body: BakedBody<T>, subject: T, actor: object, place: BodyPlacement,
): boolean {
  const frame = selectFrame(place.clock, body.loopSec, body.frames);
  const facingIndex = selectFacing(place.facing, body.facings);
  let facing = facingAngle(facingIndex, body.facings);
  const key = `${body.key}|${frame}|${facingIndex}|${bakeScale}`;
  const standInKey = body.family === undefined ? undefined : `${body.family}|${facingIndex}`;
  let sheet = sheets.get(key);
  // Out of time: the last picture of the same character holds for one more frame.
  if (!sheet && bakeMsLeft <= 0) {
    if (standInKey === undefined) return false;
    for (const name of [standInKey, body.family ?? '']) {
      const other = standIns.get(name);
      sheet = other && sheets.get(other.key);
      if (!sheet || !other) continue;
      facing = other.facing;
      break;
    }
  } else if (sheet && standInKey !== undefined) standIns.set(standInKey, { key, facing });
  if (!sheet) {
    const baked = bakeInto(key, body, subject, frame, facingIndex);
    if (!baked) return false;
    sheet = baked;
  }
  const turn = body.turnsWhole ? place.facing - facing : 0;
  const flash = place.flash ?? 0;
  const opacity = ctx.globalAlpha;
  const isolated = turn !== 0 || flash > 0;
  if (isolated) ctx.save();
  if (turn !== 0) ctx.rotate(turn);
  ctx.drawImage(sheet.canvas, 0, 0, sheet.width, sheet.height, sheet.left, sheet.top, sheet.worldWidth, sheet.worldHeight);
  if (flash > 0) {
    ctx.globalAlpha *= flash;
    drawSheetChannel(ctx, sheet, 'flash');
  }
  if (isolated) ctx.restore();
  queueBakedActor(actor, sheet, place, turn, opacity);
  return true;
}
