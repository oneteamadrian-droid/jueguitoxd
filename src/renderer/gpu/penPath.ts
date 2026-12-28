/** The current path of a `GpuPen`, flattened to points in surface px. Its arrays are reused by every path. */
export interface Outline {
  /** Index of its first point. */
  readonly start: number;
  readonly count: number;
  readonly closed: boolean;
}

/** `[a, b, c, d, e, f]`, like the canvas. */
export type Affine = readonly [number, number, number, number, number, number];

const TAU = Math.PI * 2;
/** How far a flattened curve may be from the real one, in px. */
const CURVE_ERROR = 0.2;
const CURVE_STEPS = 10;
const SAME_POINT = 1e-3;

export function arcSteps(radiusPx: number, sweep: number): number {
  if (radiusPx <= CURVE_ERROR) return 4;
  const step = 2 * Math.acos(1 - CURVE_ERROR / radiusPx);
  return Math.max(3, Math.min(96, Math.ceil(Math.abs(sweep) / step)));
}

/** Angle covered by a canvas arc, with its rules for turns and direction. */
export function arcSweep(from: number, to: number, reverse: boolean): number {
  const sweep = reverse ? from - to : to - from;
  if (sweep >= TAU) return reverse ? -TAU : TAU;
  const turn = ((sweep % TAU) + TAU) % TAU;
  return reverse ? -turn : turn;
}

export class PenPath {
  public xs = new Float32Array(1024);
  public ys = new Float32Array(1024);
  public size = 0;
  private readonly starts: number[] = [];
  private readonly closed: boolean[] = [];

  public reset(): void {
    this.size = 0;
    this.starts.length = 0;
    this.closed.length = 0;
  }

  public outlines(): Outline[] {
    return this.starts.map((start, i) => ({ start, count: (this.starts[i + 1] ?? this.size) - start, closed: this.closed[i] }));
  }

  public moveTo(x: number, y: number): void {
    this.starts.push(this.size);
    this.closed.push(false);
    this.push(x, y);
  }

  public lineTo(x: number, y: number): void {
    const last = this.starts.length - 1;
    if (last < 0) {
      this.moveTo(x, y);
      return;
    }
    if (this.closed[last]) {
      const first = this.starts[last];
      this.moveTo(this.xs[first], this.ys[first]);
    }
    const i = this.size - 1;
    if (Math.abs(this.xs[i] - x) < SAME_POINT && Math.abs(this.ys[i] - y) < SAME_POINT) return;
    this.push(x, y);
  }

  public close(): void {
    const last = this.starts.length - 1;
    if (last < 0 || this.closed[last]) return;
    const first = this.starts[last];
    const i = this.size - 1;
    if (i > first && Math.abs(this.xs[i] - this.xs[first]) < SAME_POINT && Math.abs(this.ys[i] - this.ys[first]) < SAME_POINT) this.size -= 1;
    this.closed[last] = true;
  }

  public ellipse(m: Affine, cx: number, cy: number, rx: number, ry: number, rotation: number, from: number, to: number, reverse: boolean): void {
    const sweep = arcSweep(from, to, reverse);
    const scale = Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
    const steps = arcSteps(Math.max(rx, ry) * scale, sweep);
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    for (let i = 0; i <= steps; i++) {
      const angle = from + (sweep * i) / steps;
      const ex = Math.cos(angle) * rx;
      const ey = Math.sin(angle) * ry;
      const x = cx + ex * cos - ey * sin;
      const y = cy + ex * sin + ey * cos;
      this.lineTo(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    }
  }

  /** All points in surface px. */
  public cubic(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    const x0 = this.size > 0 ? this.xs[this.size - 1] : x1;
    const y0 = this.size > 0 ? this.ys[this.size - 1] : y1;
    for (let i = 1; i <= CURVE_STEPS; i++) {
      const t = i / CURVE_STEPS;
      const u = 1 - t;
      const a = u * u * u;
      const b = 3 * u * u * t;
      const c = 3 * u * t * t;
      const d = t * t * t;
      this.lineTo(a * x0 + b * x1 + c * x2 + d * x, a * y0 + b * y1 + c * y2 + d * y);
    }
  }

  public quadratic(cx: number, cy: number, x: number, y: number): void {
    const x0 = this.size > 0 ? this.xs[this.size - 1] : cx;
    const y0 = this.size > 0 ? this.ys[this.size - 1] : cy;
    this.cubic(x0 + (cx - x0) * (2 / 3), y0 + (cy - y0) * (2 / 3), x + (cx - x) * (2 / 3), y + (cy - y) * (2 / 3), x, y);
  }

  private push(x: number, y: number): void {
    if (this.size === this.xs.length) {
      const xs = new Float32Array(this.size * 2);
      const ys = new Float32Array(this.size * 2);
      xs.set(this.xs);
      ys.set(this.ys);
      this.xs = xs;
      this.ys = ys;
    }
    this.xs[this.size] = x;
    this.ys[this.size] = y;
    this.size += 1;
  }
}
