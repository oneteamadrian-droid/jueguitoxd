/** Every picture the GPU world has uploaded: bakes, actor sheets, gradients and written words. Each one goes up once. */
import { CanvasSource, Texture, type TextureSource } from 'pixi.js';
import { isLiveCanvas } from '../liveCanvas';

export interface UploadedPicture {
  readonly source: TextureSource;
  readonly width: number;
  readonly height: number;
}

export interface GradientStop { readonly at: number; readonly color: string }

export interface TextStyle {
  readonly font: string;
  readonly color: string;
  /** Null fills the letters, a number strokes them with that width. */
  readonly stroke: number | null;
  readonly baseline: CanvasTextBaseline;
}

export interface WrittenText extends UploadedPicture {
  /** Where the picture goes from the point the text was written at, in text px. */
  readonly left: number;
  readonly top: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  /** Width of the text itself, to align it. */
  readonly advance: number;
}

interface Entry<T> { picture: T; lastUse: number }

/** Frames that a picture nobody draws stays on the GPU: ten seconds at 60 FPS. */
const KEEP_FRAMES = 600;
const SWEEP_EVERY = 120;
const RAMP_PX = 256;
const DISC_PX = 128;

function createSurface(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas to prepare a texture');
  return ctx;
}

function upload(canvas: HTMLCanvasElement): UploadedPicture {
  return { source: new CanvasSource({ resource: canvas, resolution: 1, autoDensity: false }), width: canvas.width, height: canvas.height };
}

export class GpuTextures {
  private readonly canvases = new Map<HTMLCanvasElement, Entry<UploadedPicture>>();
  private readonly gradients = new Map<string, Entry<UploadedPicture>>();
  private readonly texts = new Map<string, Entry<WrittenText>>();
  private ruler: CanvasRenderingContext2D | null = null;
  private frame = 0;

  /** Solid white, for everything that is only a colour. */
  public get white(): TextureSource { return Texture.WHITE.source; }

  public beginFrame(): void {
    this.frame += 1;
    if (this.frame % SWEEP_EVERY === 0) this.sweepAll(KEEP_FRAMES);
  }

  public canvas(canvas: HTMLCanvasElement): UploadedPicture | null {
    let entry = this.canvases.get(canvas);
    const live = isLiveCanvas(canvas);
    if (!entry) {
      if (canvas.width === 0 || canvas.height === 0) return null;
      entry = { picture: upload(canvas), lastUse: this.frame };
      this.canvases.set(canvas, entry);
    } else if (live) {
      // Follows the size of the canvas by itself. A new source would leave the old one bound to the shader
      entry.picture.source.update();
      entry.picture = { source: entry.picture.source, width: canvas.width, height: canvas.height };
    }
    entry.lastUse = this.frame;
    return entry.picture;
  }

  /** `inner` is the radius of the first stop over that of the last one, or null for a straight gradient. */
  public gradient(stops: readonly GradientStop[], inner: number | null): UploadedPicture {
    const key = `${inner === null ? 'line' : inner.toFixed(3)}|${stops.map(({ at, color }) => `${at}:${color}`).join('|')}`;
    return this.keep(this.gradients, key, () => {
      const half = DISC_PX / 2;
      const ctx = inner === null ? createSurface(RAMP_PX, 1) : createSurface(DISC_PX, DISC_PX);
      const paint = inner === null ? ctx.createLinearGradient(0, 0, RAMP_PX, 0) : ctx.createRadialGradient(half, half, half * inner, half, half, half);
      for (const { at, color } of stops) paint.addColorStop(at, color);
      ctx.fillStyle = paint;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      return upload(ctx.canvas);
    });
  }

  /** `scale` is the resolution of the letters: px of the picture per px of text. */
  public text(text: string, style: TextStyle, scale: number): WrittenText {
    const key = `${scale}|${style.font}|${style.color}|${style.stroke ?? 'fill'}|${style.baseline}|${text}`;
    return this.keep(this.texts, key, () => {
      const m = this.measure(text, style.font, style.baseline);
      const pad = (style.stroke ?? 0) + 2;
      const left = -Math.ceil(m.actualBoundingBoxLeft) - pad;
      const top = -Math.ceil(m.actualBoundingBoxAscent) - pad;
      const ctx = createSurface((Math.ceil(m.actualBoundingBoxRight) + pad - left) * scale, (Math.ceil(m.actualBoundingBoxDescent) + pad - top) * scale);
      ctx.scale(scale, scale);
      ctx.font = style.font;
      ctx.textBaseline = style.baseline;
      if (style.stroke === null) {
        ctx.fillStyle = style.color;
        ctx.fillText(text, -left, -top);
      } else {
        ctx.strokeStyle = style.color;
        ctx.lineWidth = style.stroke;
        ctx.strokeText(text, -left, -top);
      }
      const picture = upload(ctx.canvas);
      return { ...picture, left, top, worldWidth: picture.width / scale, worldHeight: picture.height / scale, advance: m.width };
    });
  }

  public measure(text: string, font: string, baseline: CanvasTextBaseline = 'alphabetic'): TextMetrics {
    this.ruler ??= createSurface(1, 1);
    this.ruler.font = font;
    this.ruler.textBaseline = baseline;
    return this.ruler.measureText(text);
  }

  public dispose(): void {
    this.sweepAll(-1);
  }

  private keep<T extends UploadedPicture>(list: Map<string, Entry<T>>, key: string, make: () => T): T {
    let entry = list.get(key);
    if (!entry) {
      entry = { picture: make(), lastUse: this.frame };
      list.set(key, entry);
    }
    entry.lastUse = this.frame;
    return entry.picture;
  }

  private sweepAll(keepFrames: number): void {
    this.sweep(this.canvases, keepFrames);
    this.sweep(this.gradients, keepFrames);
    this.sweep(this.texts, keepFrames);
  }

  private sweep<K>(list: Map<K, Entry<UploadedPicture>>, keepFrames: number): void {
    for (const [key, entry] of list) {
      if (this.frame - entry.lastUse <= keepFrames) continue;
      entry.picture.source.destroy();
      list.delete(key);
    }
  }
}
