/**
 * The part of the 2D canvas that the scene draws with, turned into triangles for the GPU. The layers of the game do not
 * know which one they are painting on, so both renderers show the same picture from the same code.
 *
 * What it does not do like a canvas: outlines of one path are filled one by one, `multiply` only darkens, and
 * `clip` takes one convex outline. `clearRect` does nothing: the surface starts empty in every frame.
 */
import { GpuBatch, packColor, SHAPE_ONLY, type BatchChunk } from './gpuBatch';
import { GpuTextures, type GradientStop } from './gpuTextures';
import { parsePenColor, type PenColor } from './penColor';
import { PenPath, type Affine } from './penPath';
import { dashOutline, fillBox, fillOutline, strokeOutline, type LineCap, type TriangleSink } from './penShapes';

const WHITE: PenColor = { r: 255, g: 255, b: 255, a: 1 };
const MAX_CLIP_POINTS = 16;
/** Letters are painted at steps of this scale, so a slow zoom does not repaint them every frame. */
const TEXT_SCALE_STEP = 0.5;

export class PenGradient {
  public readonly stops: GradientStop[] = [];
  /** A straight one goes from (x0, y0) to (x1, y1); a radial one is centred in (x1, y1), from `r0` to `r1`. */
  constructor(
    public readonly x0: number, public readonly y0: number, public readonly x1: number, public readonly y1: number,
    public readonly r0: number, public readonly r1: number | null,
  ) {}
  public addColorStop(at: number, color: string): void { this.stops.push({ at, color }); }
}

type Paint = string | PenGradient;
type Polygon = readonly (readonly [number, number])[];

interface PenState {
  m: Affine;
  globalAlpha: number;
  fillStyle: Paint;
  strokeStyle: Paint;
  lineWidth: number;
  lineCap: LineCap;
  lineJoin: string;
  lineDashOffset: number;
  globalCompositeOperation: GlobalCompositeOperation;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  imageSmoothingEnabled: boolean;
  dash: readonly number[];
  clipTo: Polygon | null;
}

const START: Readonly<PenState> = {
  m: [1, 0, 0, 1, 0, 0], globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
  lineDashOffset: 0, globalCompositeOperation: 'source-over', font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
  imageSmoothingEnabled: true, dash: [], clipTo: null,
};

/** Darkness that `multiply` would leave with a colour, as a plain black veil. */
function veilOf({ r, g, b, a }: PenColor): PenColor {
  return { r: 0, g: 0, b: 0, a: a * (1 - (r + g + b) / 765) };
}

function cutHalf(points: number[][], ax: number, ay: number, bx: number, by: number, side: number): number[][] {
  const out: number[][] = [];
  const depth = (p: number[]): number => ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) * side;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const dp = depth(p);
    const dq = depth(q);
    if (dp >= 0) out.push(p);
    if ((dp >= 0) === (dq >= 0)) continue;
    const t = dp / (dp - dq);
    out.push(p.map((value, k) => value + (q[k] - value) * t));
  }
  return out;
}

function windingOf(polygon: Polygon): number {
  let area = 0;
  polygon.forEach(([x, y], i) => {
    const [nx, ny] = polygon[(i + 1) % polygon.length];
    area += x * ny - nx * y;
  });
  return area >= 0 ? 1 : -1;
}

/** What is left of `points` inside a convex polygon. Every point may carry more numbers after x and y. */
export function clipToPolygon(points: number[][], polygon: Polygon): number[][] {
  const side = windingOf(polygon);
  let left = points;
  for (let i = 0; i < polygon.length && left.length > 0; i++) {
    const [ax, ay] = polygon[i];
    const [bx, by] = polygon[(i + 1) % polygon.length];
    left = cutHalf(left, ax, ay, bx, by, side);
  }
  return left;
}

export class GpuPen implements TriangleSink {
  public globalAlpha!: number;
  public fillStyle!: Paint;
  public strokeStyle!: Paint;
  public lineWidth!: number;
  public lineCap!: LineCap;
  public lineJoin!: string;
  public lineDashOffset!: number;
  public globalCompositeOperation!: GlobalCompositeOperation;
  public font!: string;
  public textAlign!: CanvasTextAlign;
  public textBaseline!: CanvasTextBaseline;
  public imageSmoothingEnabled!: boolean;
  /** Size of the surface in px. Some layers ask for it like they would ask a canvas. */
  public readonly canvas = { width: 1, height: 1 };

  private m!: Affine;
  private dash!: readonly number[];
  private clipTo!: Polygon | null;
  private readonly saved: PenState[] = [];
  private readonly path = new PenPath();
  /** While set, everything is painted in this colour: only shapes count. */
  private flat: { readonly color: PenColor; readonly additive: boolean } | null = null;

  private chunk!: BatchChunk;
  private slot = 0;
  private tint = 0;
  private color: PenColor = WHITE;
  private opacity = 1;
  private additive = false;
  /** From surface px to the texture of the current gradient; null for a plain colour. */
  private uv: Affine | null = null;

  constructor(private readonly batch: GpuBatch, private readonly textures: GpuTextures) {
    this.load(START);
  }

  /** The type that the layers ask for. `gpuPen.test.ts` checks that they use nothing that is missing here. */
  public get context(): CanvasRenderingContext2D { return this as unknown as CanvasRenderingContext2D; }

  public begin(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
    this.saved.length = 0;
    this.flat = null;
    this.load(START);
    this.path.reset();
    this.batch.begin();
  }

  public end(): void { this.batch.end(); }

  /** Runs `paint` with one colour for everything it draws. */
  public flatten(color: PenColor, additive: boolean, paint: () => void): void {
    this.save();
    this.flat = { color, additive };
    paint();
    this.flat = null;
    this.restore();
  }

  public save(): void { this.saved.push(this.copy()); }
  public restore(): void {
    const state = this.saved.pop();
    if (state) this.load(state);
  }

  public setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  public setTransform(matrix?: DOMMatrix2DInit): void;
  public setTransform(a?: number | DOMMatrix2DInit, b = 0, c = 0, d = 1, e = 0, f = 0): void {
    if (typeof a === 'number') this.m = [a, b, c, d, e, f];
    else this.m = [a?.a ?? 1, a?.b ?? 0, a?.c ?? 0, a?.d ?? 1, a?.e ?? 0, a?.f ?? 0];
  }
  public resetTransform(): void { this.m = START.m; }
  public getTransform(): { a: number; b: number; c: number; d: number; e: number; f: number } {
    const [a, b, c, d, e, f] = this.m;
    return { a, b, c, d, e, f };
  }
  public transform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    const m = this.m;
    this.m = [
      m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * d, m[1] * c + m[3] * d,
      m[0] * e + m[2] * f + m[4], m[1] * e + m[3] * f + m[5],
    ];
  }
  public translate(x: number, y: number): void { this.transform(1, 0, 0, 1, x, y); }
  public scale(x: number, y: number): void { this.transform(x, 0, 0, y, 0, 0); }
  public rotate(angle: number): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.transform(cos, sin, -sin, cos, 0, 0);
  }

  public setLineDash(dash: readonly number[]): void { this.dash = dash.length % 2 === 0 ? [...dash] : [...dash, ...dash]; }
  public getLineDash(): number[] { return [...this.dash]; }
  public createLinearGradient(x0: number, y0: number, x1: number, y1: number): PenGradient { return new PenGradient(x0, y0, x1, y1, 0, null); }
  public createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): PenGradient { return new PenGradient(x0, y0, x1, y1, r0, r1); }
  /** Patterns only appear in bakes. Whoever asks for one here already knows how to go without it. */
  public createPattern(): null { return null; }

  public beginPath(): void { this.path.reset(); }
  public closePath(): void { this.path.close(); }
  public moveTo(x: number, y: number): void { this.path.moveTo(this.px(x, y), this.py(x, y)); }
  public lineTo(x: number, y: number): void { this.path.lineTo(this.px(x, y), this.py(x, y)); }
  public arc(x: number, y: number, r: number, from: number, to: number, reverse = false): void { this.path.ellipse(this.m, x, y, r, r, 0, from, to, reverse); }
  public ellipse(x: number, y: number, rx: number, ry: number, rotation: number, from: number, to: number, reverse = false): void {
    this.path.ellipse(this.m, x, y, rx, ry, rotation, from, to, reverse);
  }
  public quadraticCurveTo(cx: number, cy: number, x: number, y: number): void {
    this.path.quadratic(this.px(cx, cy), this.py(cx, cy), this.px(x, y), this.py(x, y));
  }
  public bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number): void {
    this.path.cubic(this.px(ax, ay), this.py(ax, ay), this.px(bx, by), this.py(bx, by), this.px(x, y), this.py(x, y));
  }
  public rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.path.close();
  }

  public clearRect(): void {}

  public fillRect(x: number, y: number, w: number, h: number): void {
    const [a, b, c, d] = this.m;
    this.shape(this.fillStyle, this.boxOnScreen(x, y, w, h), () => fillBox(this, this.px(x, y), this.py(x, y), a * w, b * w, c * h, d * h));
  }

  public strokeRect(x: number, y: number, w: number, h: number): void {
    const xs = Float32Array.of(this.px(x, y), this.px(x + w, y), this.px(x + w, y + h), this.px(x, y + h));
    const ys = Float32Array.of(this.py(x, y), this.py(x + w, y), this.py(x + w, y + h), this.py(x, y + h));
    const width = this.lineWidth * this.pxPerUnit();
    if (this.onScreen(xs, ys, 0, 4, width)) this.strokeLine(xs, ys, 0, 4, true, width);
  }

  public fill(): void {
    const { xs, ys } = this.path;
    for (const { start, count } of this.path.outlines()) {
      this.shape(this.fillStyle, this.onScreen(xs, ys, start, count, 1), () => fillOutline(this, xs, ys, start, count));
    }
  }

  public stroke(): void {
    const { xs, ys } = this.path;
    const width = this.lineWidth * this.pxPerUnit();
    for (const { start, count, closed } of this.path.outlines()) {
      if (this.onScreen(xs, ys, start, count, width)) this.strokeLine(xs, ys, start, count, closed, width);
    }
  }

  public clip(): void {
    const outline = this.path.outlines()[0];
    if (!outline || outline.count < 3) return;
    const step = Math.max(1, Math.ceil(outline.count / MAX_CLIP_POINTS));
    const points: [number, number][] = [];
    for (let i = 0; i < outline.count; i += step) points.push([this.path.xs[outline.start + i], this.path.ys[outline.start + i]]);
    const next = this.clipTo ? clipToPolygon(points, this.clipTo).map(([x, y]) => [x, y] as const) : points;
    // Nothing in common leaves a point outside the surface, where nothing is ever drawn
    this.clipTo = next.length >= 3 ? next : [[-9, -9], [-8, -9], [-9, -8]];
  }

  public drawImage(image: HTMLCanvasElement, ...at: number[]): void {
    const picture = this.textures.canvas(image);
    if (!picture) return;
    const whole = at.length < 8;
    const [sx, sy, sw, sh] = whole ? [0, 0, picture.width, picture.height] : at;
    const [x, y, w = picture.width, h = picture.height] = whole ? at : at.slice(4);
    if (!this.boxOnScreen(x, y, w, h) || !this.openTexture(picture.source, WHITE)) return;
    // Half a texel in, so a channel of a sheet never shows the one next to it
    const inset = whole ? 0 : 0.5;
    this.picture(x, y, w, h, (sx + inset) / picture.width, (sy + inset) / picture.height, (sx + sw - inset) / picture.width, (sy + sh - inset) / picture.height);
  }

  public fillText(text: string, x: number, y: number): void { this.write(text, x, y, this.fillStyle, null); }
  public strokeText(text: string, x: number, y: number): void { this.write(text, x, y, this.strokeStyle, this.lineWidth); }
  public measureText(text: string): TextMetrics { return this.textures.measure(text, this.font); }

  public vertex(x: number, y: number, coverage: number): number {
    const color = coverage >= 1 ? this.tint : coverage <= 0 ? 0 : packColor(this.color, this.opacity * coverage, this.additive);
    const { uv } = this;
    return uv
      ? this.chunk.vertex(x, y, uv[0] * x + uv[2] * y + uv[4], uv[1] * x + uv[3] * y + uv[5], color, this.slot)
      : this.chunk.vertex(x, y, 0.5, 0.5, color, this.slot);
  }

  public triangle(a: number, b: number, c: number): void { this.chunk.triangle(a, b, c); }

  private px(x: number, y: number): number { return this.m[0] * x + this.m[2] * y + this.m[4]; }
  private py(x: number, y: number): number { return this.m[1] * x + this.m[3] * y + this.m[5]; }
  private pxPerUnit(): number { return Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2])); }

  private onScreen(xs: ArrayLike<number>, ys: ArrayLike<number>, start: number, count: number, margin: number): boolean {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (let i = start; i < start + count; i++) {
      left = Math.min(left, xs[i]);
      right = Math.max(right, xs[i]);
      top = Math.min(top, ys[i]);
      bottom = Math.max(bottom, ys[i]);
    }
    return right >= -margin && bottom >= -margin && left <= this.canvas.width + margin && top <= this.canvas.height + margin;
  }

  private boxOnScreen(x: number, y: number, w: number, h: number): boolean {
    const xs = [this.px(x, y), this.px(x + w, y), this.px(x + w, y + h), this.px(x, y + h)];
    const ys = [this.py(x, y), this.py(x + w, y), this.py(x + w, y + h), this.py(x, y + h)];
    return this.onScreen(xs, ys, 0, 4, 1);
  }

  /** Draws one shape with a colour or a gradient. */
  private shape(paint: Paint, visible: boolean, draw: () => void): void {
    if (!visible || !this.openPaint(paint)) return;
    const from = this.chunk.indices;
    draw();
    this.cut(from);
    this.uv = null;
  }

  private strokeLine(xs: Float32Array, ys: Float32Array, start: number, count: number, closed: boolean, width: number): void {
    this.shape(this.strokeStyle, true, () => {
      if (this.dash.length === 0) {
        strokeOutline(this, xs, ys, start, count, closed, width, this.lineCap);
        return;
      }
      const scale = this.pxPerUnit();
      dashOutline(xs, ys, start, count, closed, this.dash.map((value) => value * scale), this.lineDashOffset * scale, (px, py, points) => {
        strokeOutline(this, px, py, 0, points, false, width, this.lineCap);
      });
    });
  }

  private openPaint(paint: Paint): boolean {
    if (typeof paint === 'string') return this.openTexture(this.textures.white, parsePenColor(paint));
    if (paint.stops.length === 0) return false;
    const { x0, y0, x1, y1, r0, r1 } = paint;
    const picture = this.textures.gradient(paint.stops, r1 === null ? null : Math.min(0.999, r0 / Math.max(r1, 1e-3)));
    if (!this.openTexture(picture.source, WHITE)) return false;
    const [a, b, c, d, e, f] = this.m;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-9) return false;
    // Unit vectors of the texture in the space of the gradient, then through the inverse of the transform
    let ux: number;
    let uy: number;
    let vx = 0;
    let vy = 0;
    let u0: number;
    let v0 = 0.5;
    if (r1 === null) {
      const length2 = Math.max(1e-6, (x1 - x0) ** 2 + (y1 - y0) ** 2);
      ux = (x1 - x0) / length2;
      uy = (y1 - y0) / length2;
      u0 = -(x0 * ux + y0 * uy);
    } else {
      ux = vy = 0.5 / Math.max(r1, 1e-3);
      uy = 0;
      u0 = 0.5 - x1 * ux;
      v0 = 0.5 - y1 * vy;
    }
    const ia = d / det;
    const ib = -b / det;
    const ic = -c / det;
    const id = a / det;
    const ie = -(ia * e + ic * f);
    const jf = -(ib * e + id * f);
    this.uv = [ux * ia + uy * ib, vx * ia + vy * ib, ux * ic + uy * id, vx * ic + vy * id, ux * ie + uy * jf + u0, vx * ie + vy * jf + v0];
    return true;
  }

  /** Gets a texture and a colour ready. False when there would be nothing to see. */
  private openTexture(source: Parameters<GpuBatch['open']>[0], color: PenColor): boolean {
    const { flat } = this;
    const operation = this.globalCompositeOperation;
    this.additive = flat ? flat.additive : operation === 'lighter' || operation === 'screen';
    this.color = flat ? { ...flat.color, a: color.a } : operation === 'multiply' ? veilOf(color) : color;
    this.opacity = this.globalAlpha;
    if (this.color.a * this.opacity <= 0.002) return false;
    this.tint = packColor(this.color, this.opacity, this.additive);
    const { chunk, slot } = this.batch.open(source);
    this.chunk = chunk;
    this.slot = flat ? slot + SHAPE_ONLY : slot;
    this.uv = null;
    return true;
  }

  private picture(x: number, y: number, w: number, h: number, u0: number, v0: number, u1: number, v1: number): void {
    const from = this.chunk.indices;
    const corner = (cx: number, cy: number, u: number, v: number): number =>
      this.chunk.vertex(this.px(cx, cy), this.py(cx, cy), u, v, this.tint, this.slot);
    const a = corner(x, y, u0, v0);
    const b = corner(x + w, y, u1, v0);
    const c = corner(x + w, y + h, u1, v1);
    const d = corner(x, y + h, u0, v1);
    this.chunk.triangle(a, b, c);
    this.chunk.triangle(a, c, d);
    this.cut(from);
  }

  private write(text: string, x: number, y: number, style: Paint, stroke: number | null): void {
    if (!text) return;
    const css = typeof style === 'string' ? style : style.stops[0]?.color ?? '#ffffff';
    const scale = Math.max(1, Math.ceil(this.pxPerUnit() / TEXT_SCALE_STEP) * TEXT_SCALE_STEP);
    const picture = this.textures.text(text, { font: this.font, color: css, stroke, baseline: this.textBaseline }, scale);
    const { textAlign } = this;
    const shift = textAlign === 'center' ? picture.advance / 2 : textAlign === 'right' || textAlign === 'end' ? picture.advance : 0;
    const left = x + picture.left - shift;
    const top = y + picture.top;
    if (!this.boxOnScreen(left, top, picture.worldWidth, picture.worldHeight) || !this.openTexture(picture.source, WHITE)) return;
    this.picture(left, top, picture.worldWidth, picture.worldHeight, 0, 0, 1, 1);
  }

  /** Leaves inside the clip the triangles written since `from`. */
  private cut(from: number): void {
    const { clipTo, chunk } = this;
    if (!clipTo) return;
    const triangles = chunk.takeTriangles(from);
    for (let i = 0; i < triangles.length; i += 3) {
      const corners = [0, 1, 2].map((k) => chunk.read(triangles[i + k]));
      const slot = corners[0][5];
      // The four bytes of the colour travel apart, so a faded edge stays faded where it is cut
      const points = corners.map(([x, y, u, v, color]) => [x, y, u, v, color & 255, (color >>> 8) & 255, (color >>> 16) & 255, color >>> 24]);
      const left = clipToPolygon(points, clipTo);
      const added = left.map(([x, y, u, v, r, g, b, a]) =>
        chunk.vertex(x, y, u, v, ((Math.round(a) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0, slot));
      for (let k = 2; k < added.length; k++) chunk.triangle(added[0], added[k - 1], added[k]);
    }
  }

  private copy(): PenState {
    const { m, globalAlpha, fillStyle, strokeStyle, lineWidth, lineCap, lineJoin, lineDashOffset, globalCompositeOperation, font, textAlign, textBaseline, imageSmoothingEnabled, dash, clipTo } = this;
    return { m, globalAlpha, fillStyle, strokeStyle, lineWidth, lineCap, lineJoin, lineDashOffset, globalCompositeOperation, font, textAlign, textBaseline, imageSmoothingEnabled, dash, clipTo };
  }

  private load(state: Readonly<PenState>): void {
    this.m = state.m;
    this.globalAlpha = state.globalAlpha;
    this.fillStyle = state.fillStyle;
    this.strokeStyle = state.strokeStyle;
    this.lineWidth = state.lineWidth;
    this.lineCap = state.lineCap;
    this.lineJoin = state.lineJoin;
    this.lineDashOffset = state.lineDashOffset;
    this.globalCompositeOperation = state.globalCompositeOperation;
    this.font = state.font;
    this.textAlign = state.textAlign;
    this.textBaseline = state.textBaseline;
    this.imageSmoothingEnabled = state.imageSmoothingEnabled;
    this.dash = state.dash;
    this.clipTo = state.clipTo;
  }
}
