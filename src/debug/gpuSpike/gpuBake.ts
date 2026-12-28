/** Pictures that the GPU path uploads once: scenery, shots, a disc and the sheets of the actor atlas. */
import { CanvasSource, Rectangle, Texture } from 'pixi.js';
import type { ActorSheet } from '../../renderer/atlas/actorAtlas';
import { findPaintedBox } from '../../renderer/atlas/bakeChannels';

/** A texture and where it goes, in world px from the point it was painted around. */
export interface Decal { readonly texture: Texture; readonly left: number; readonly top: number; readonly scale: number }

export function uploadOnce(canvas: HTMLCanvasElement): Texture {
  return new Texture({ source: new CanvasSource({ resource: canvas, resolution: 1, autoDensity: false }) });
}

/** Paints in world px on a `width` x `height` area and keeps only the painted box. Null when nothing was painted. */
export function bakeDecal(width: number, height: number, scale: number, paint: (ctx: CanvasRenderingContext2D) => void): Decal | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No hay canvas 2D');
  ctx.scale(scale, scale);
  paint(ctx);
  const box = findPaintedBox(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  if (!box) return null;
  const crop = document.createElement('canvas');
  crop.width = box.width;
  crop.height = box.height;
  crop.getContext('2d')?.drawImage(canvas, -box.x, -box.y);
  return { texture: uploadOnce(crop), left: box.x / scale, top: box.y / scale, scale: 1 / scale };
}

export function bakeDisc(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No hay canvas 2D');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 64, 63, 0, Math.PI * 2);
  ctx.fill();
  return uploadOnce(canvas);
}

export interface SheetTextures {
  readonly color: Texture;
  readonly normal: Texture;
  readonly emission: Texture;
  readonly flash: Texture;
  readonly silhouette: Texture;
}

const uploaded = new WeakMap<ActorSheet, SheetTextures>();

/** Same layout as `actorAtlas.ts`: colour on the left, the four half-size channels on the right. */
export function sheetTextures(sheet: ActorSheet): SheetTextures {
  const known = uploaded.get(sheet);
  if (known) return known;
  const { width: w, height: h } = sheet;
  const { source } = uploadOnce(sheet.canvas);
  const cut = (x: number, y: number, cw: number, ch: number): Texture => new Texture({ source, frame: new Rectangle(x, y, cw, ch) });
  const textures = {
    color: cut(0, 0, w, h),
    normal: cut(w, 0, w / 2, h / 2),
    emission: cut(w, h / 2, w / 2, h / 2),
    flash: cut(w * 1.5, 0, w / 2, h / 2),
    silhouette: cut(w * 1.5, h / 2, w / 2, h / 2),
  };
  uploaded.set(sheet, textures);
  return textures;
}
