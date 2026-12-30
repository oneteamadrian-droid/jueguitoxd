/**
 * Shared test harness for painted figures: records canvas draw calls and fill hues, computes exact
 * painted bounds relative to the bake origin, builds `FigureDraw` fixtures, and provides a stub canvas.
 */
import type { Figure, FigureDraw } from '../../atlas/figureBodies';
import type { FigurePose } from '../figurePose';

export interface PaintRecord {
  readonly ops: string;
  readonly fills: Set<string>;
  readonly ellipses: number;
  readonly curves: number;
}

export interface PaintBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const RECORDED_OPS = new Set(['arcTo', 'quadraticCurveTo', 'bezierCurveTo', 'lineTo', 'rotate', 'translate']);

/** Records drawing geometry, fill colours, and finite-argument invariants for figure tests. */
export function recordPaint(paint: (ctx: CanvasRenderingContext2D) => void): PaintRecord {
  const ops: string[] = [];
  const fills = new Set<string>();
  let fill = '';
  let ellipses = 0;
  let curves = 0;
  const gradient = { addColorStop: (_at: number, color: string) => void fills.add(color) };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 32 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'createPattern') return () => null;
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args: unknown[]) => {
        const name = String(prop);
        for (const arg of args) {
          if (typeof arg === 'number' && !Number.isFinite(arg)) {
            throw new Error(`non-finite arg in ${name}`);
          }
        }
        if (name === 'fill') fills.add(fill);
        if (name === 'ellipse') ellipses += 1;
        if (name === 'quadraticCurveTo') curves += 1;
        if (RECORDED_OPS.has(name)) {
          ops.push(`${name}:${args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join()}`);
        }
      };
    },
    set: (_t, prop, value) => {
      if (prop === 'fillStyle' && typeof value === 'string') fill = value;
      return true;
    },
  });
  paint(ctx);
  return { ops: ops.join('|'), fills, ellipses, curves };
}

type Matrix = readonly [number, number, number, number, number, number];

/** Computes exact painted bounds around the bake origin to detect atlas cell clipping. */
export function boundsOf(paint: (ctx: CanvasRenderingContext2D) => void): PaintBounds {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const state = { m: [1, 0, 0, 1, 0, 0] as Matrix, lineWidth: 1, op: 'source-over' };
  const stack: (typeof state)[] = [];
  let path: [number, number][] = [];
  let home: readonly [number, number] | null = null;
  let pen: readonly [number, number] = [0, 0];

  const mul = (b: Matrix): void => {
    const a = state.m;
    state.m = [
      a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
    ];
  };
  const add = (...pts: number[]): void => {
    const [a, b, c, d, e, f] = state.m;
    for (let i = 0; i < pts.length; i += 2) {
      path.push([a * pts[i] + c * pts[i + 1] + e, b * pts[i] + d * pts[i + 1] + f]);
    }
  };
  const move = (x: number, y: number): void => {
    add(x, y);
    pen = [x, y];
  };
  const curve = (...controls: number[]): void => {
    const all = [...pen, ...controls];
    for (let s = 1; s <= 8; s++) {
      let pts = all;
      while (pts.length > 2) pts = pts.slice(0, -2).map((v, i) => v + ((pts[i + 2] - v) * s) / 8);
      add(pts[0], pts[1]);
    }
    pen = [all[all.length - 2], all[all.length - 1]];
  };
  const rect = (x: number, y: number, w: number, h: number): void => add(x, y, x + w, y, x, y + h, x + w, y + h);
  const ellipse = (x: number, y: number, rx: number, ry: number): void => rect(x - rx, y - ry, rx * 2, ry * 2);
  const commit = (padded: boolean): void => {
    if (state.op !== 'source-over') return;
    const [a, b, c, d] = state.m;
    const padX = padded ? (state.lineWidth / 2) * Math.hypot(a, c) : 0;
    const padY = padded ? (state.lineWidth / 2) * Math.hypot(b, d) : 0;
    for (const [x, y] of path) {
      box.left = Math.min(box.left, x - padX - (home?.[0] ?? 0));
      box.right = Math.max(box.right, x + padX - (home?.[0] ?? 0));
      box.top = Math.min(box.top, y - padY - (home?.[1] ?? 0));
      box.bottom = Math.max(box.bottom, y + padY - (home?.[1] ?? 0));
    }
  };
  const gradient = { addColorStop: () => undefined };
  const calls: Record<string, (...n: number[]) => unknown> = {
    save: () => void stack.push({ ...state }),
    restore: () => void Object.assign(state, stack.pop()),
    translate: (x, y) => {
      mul([1, 0, 0, 1, x, y]);
      home ??= [state.m[4], state.m[5]];
    },
    scale: (x, y) => mul([x, 0, 0, y, 0, 0]),
    rotate: (r) => mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
    transform: (a, b, c, d, e, f) => mul([a, b, c, d, e, f]),
    beginPath: () => void (path = []),
    moveTo: move,
    lineTo: move,
    arcTo: move,
    quadraticCurveTo: curve,
    bezierCurveTo: curve,
    arc: (x, y, r) => ellipse(x, y, r, r),
    ellipse,
    rect,
    roundRect: rect,
    fillRect: (x, y, w, h) => {
      const kept = path;
      path = [];
      rect(x, y, w, h);
      commit(false);
      path = kept;
    },
    fill: () => commit(false),
    stroke: () => commit(true),
    getTransform: () => ({ a: state.m[0], b: state.m[1], c: state.m[2], d: state.m[3], e: state.m[4], f: state.m[5] }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  paint(new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => (prop === 'globalAlpha' ? 1 : calls[String(prop)] ?? (() => undefined)),
    set: (_t, prop, value) => {
      if (prop === 'lineWidth') state.lineWidth = Number(value);
      if (prop === 'globalCompositeOperation') state.op = String(value);
      return true;
    },
  }));
  return box;
}

/** Builds a minimal `FigureDraw` call payload for headless figure tests. */
export function makeDraw<K>(
  figure: Figure<K>,
  look: K,
  lookKey: string,
  radius = figure.radius,
  facing = 0,
  pose: FigurePose = 'idle',
  clock = 0,
): FigureDraw<K> {
  return { figure, look, lookKey, actor: {}, state: { pose, clock }, facing, radius, x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 };
}

/** Creates a headless stub canvas whose 2D context supports `actorAtlas` baking and pixel probes. */
export function makeStubCanvas(rgb: readonly [number, number, number] = [135, 122, 112]): HTMLCanvasElement {
  const [r, g, b] = rgb;
  const canvas = { width: 64, height: 64 } as HTMLCanvasElement;
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy(
    {
      canvas,
      globalAlpha: 1,
      getImageData: (_x: number, _y: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(w * h * 4);
        const x0 = Math.max(4, Math.floor(w * 0.25));
        const x1 = Math.min(w - 4, Math.ceil(w * 0.75));
        const y0 = Math.max(4, Math.floor(h * 0.25));
        const y1 = Math.min(h - 4, Math.ceil(h * 0.75));
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const i = (y * w + x) * 4;
            data[i] = r;
            data[i + 1] = g;
            data[i + 2] = b;
            data[i + 3] = 255;
          }
        }
        return { data, width: w, height: h };
      },
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      createPattern: () => null,
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    } as Record<string, unknown>,
    {
      get: (target, prop) => (prop in target ? target[String(prop)] : () => undefined),
      set: (target, prop, value) => {
        target[String(prop)] = value;
        return true;
      },
    },
  );
  (canvas as unknown as { getContext: () => unknown }).getContext = () => ctx;
  return canvas;
}
