/**
 * Fills and strokes as triangles. The GPU has no antialiasing here, so every edge carries a strip one pixel wide whose
 * coverage goes from 1 to 0, half inside and half outside the shape.
 */
import { earcut } from 'pixi.js';

export interface TriangleSink {
  /** Adds a point and returns its index. `coverage` is how much of the pixel the shape takes, 0 to 1. */
  vertex(x: number, y: number, coverage: number): number;
  triangle(a: number, b: number, c: number): void;
}

const HALF_FRINGE = 0.5;
/** Longest corner of a joint, in half widths. */
const MITER_LIMIT = 2;

function quad(sink: TriangleSink, a: number, b: number, c: number, d: number): void {
  sink.triangle(a, b, c);
  sink.triangle(a, c, d);
}

/** A rectangle given by a corner and its two sides, in px. Thinner than a pixel means fainter, not gone. */
export function fillBox(sink: TriangleSink, x: number, y: number, ux: number, uy: number, vx: number, vy: number): void {
  const w = Math.hypot(ux, uy);
  const h = Math.hypot(vx, vy);
  if (w <= 0 || h <= 0) return;
  const ax = (ux / w) * HALF_FRINGE;
  const ay = (uy / w) * HALF_FRINGE;
  const bx = (vx / h) * HALF_FRINGE;
  const by = (vy / h) * HALF_FRINGE;
  // How far the full core stays from the edge, in fringes
  const iw = Math.min(1, w);
  const ih = Math.min(1, h);
  const coverage = iw * ih;
  const corner = (s: number, t: number, grow: boolean): number => {
    const px = x + (s > 0 ? ux : 0) + (t > 0 ? vx : 0);
    const py = y + (s > 0 ? uy : 0) + (t > 0 ? vy : 0);
    const kw = grow ? s : -s * iw;
    const kh = grow ? t : -t * ih;
    return sink.vertex(px + ax * kw + bx * kh, py + ay * kw + by * kh, grow ? 0 : coverage);
  };
  const inner = [corner(-1, -1, false), corner(1, -1, false), corner(1, 1, false), corner(-1, 1, false)];
  const outer = [corner(-1, -1, true), corner(1, -1, true), corner(1, 1, true), corner(-1, 1, true)];
  quad(sink, inner[0], inner[1], inner[2], inner[3]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(sink, outer[i], outer[j], inner[j], inner[i]);
  }
}

/** Joint normal at point `i`: the mean of its two sides, stretched so that the edge keeps its distance. */
function jointNormals(xs: Float32Array, ys: Float32Array, start: number, count: number, closed: boolean): Float32Array {
  const normals = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const p = start + (i > 0 ? i - 1 : closed ? count - 1 : 0);
    const q = start + i;
    const r = start + (i < count - 1 ? i + 1 : closed ? 0 : count - 1);
    let ax = xs[q] - xs[p];
    let ay = ys[q] - ys[p];
    let bx = xs[r] - xs[q];
    let by = ys[r] - ys[q];
    const al = Math.hypot(ax, ay);
    const bl = Math.hypot(bx, by);
    if (al > 0) { ax /= al; ay /= al; }
    if (bl > 0) { bx /= bl; by /= bl; }
    if (al === 0) { ax = bx; ay = by; }
    if (bl === 0) { bx = ax; by = ay; }
    let nx = ay + by;
    let ny = -(ax + bx);
    const nl = Math.hypot(nx, ny);
    if (nl < 1e-4) { nx = ay; ny = -ax; } else { nx /= nl; ny /= nl; }
    const reach = Math.min(MITER_LIMIT, 1 / Math.max(0.01, nx * ay - ny * ax));
    normals[i * 2] = nx * reach;
    normals[i * 2 + 1] = ny * reach;
  }
  return normals;
}

function isConvex(xs: Float32Array, ys: Float32Array, start: number, count: number): boolean {
  let sign = 0;
  let turn = 0;
  for (let i = 0; i < count; i++) {
    const a = start + i;
    const b = start + ((i + 1) % count);
    const c = start + ((i + 2) % count);
    const ux = xs[b] - xs[a];
    const uy = ys[b] - ys[a];
    const vx = xs[c] - xs[b];
    const vy = ys[c] - ys[b];
    const cross = ux * vy - uy * vx;
    turn += Math.atan2(cross, ux * vx + uy * vy);
    if (Math.abs(cross) < 1e-3) continue;
    if (sign !== 0 && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  // A star also turns to one side all the time, but more than once around
  return Math.abs(turn) < Math.PI * 2 + 0.1;
}

/** Fills one outline. Outlines of the same path are filled one by one, so a hole has to be drawn as one crescent. */
export function fillOutline(sink: TriangleSink, xs: Float32Array, ys: Float32Array, start: number, count: number): void {
  if (count < 3) return;
  let area = 0;
  for (let i = 0; i < count; i++) {
    const a = start + i;
    const b = start + ((i + 1) % count);
    area += xs[a] * ys[b] - xs[b] * ys[a];
  }
  if (Math.abs(area) < 1e-3) return;
  const normals = jointNormals(xs, ys, start, count, true);
  const out = (area > 0 ? 1 : -1) * HALF_FRINGE;
  const inner: number[] = [];
  const outer: number[] = [];
  for (let i = 0; i < count; i++) {
    const nx = normals[i * 2] * out;
    const ny = normals[i * 2 + 1] * out;
    inner.push(sink.vertex(xs[start + i] - nx, ys[start + i] - ny, 1));
    outer.push(sink.vertex(xs[start + i] + nx, ys[start + i] + ny, 0));
  }
  if (isConvex(xs, ys, start, count)) {
    for (let i = 2; i < count; i++) sink.triangle(inner[0], inner[i - 1], inner[i]);
  } else {
    const flat: number[] = [];
    for (let i = start; i < start + count; i++) flat.push(xs[i], ys[i]);
    const cut = earcut(flat);
    for (let i = 0; i < cut.length; i += 3) sink.triangle(inner[cut[i]], inner[cut[i + 1]], inner[cut[i + 2]]);
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    quad(sink, inner[i], inner[j], outer[j], outer[i]);
  }
}

export type LineCap = 'butt' | 'round' | 'square';

/** Four points across the line: faded edge, core, core, faded edge. */
function crossSection(sink: TriangleSink, x: number, y: number, nx: number, ny: number, half: number, coverage: number): number {
  const core = Math.max(0, half - HALF_FRINGE);
  const edge = half + HALF_FRINGE;
  const strength = coverage * Math.min(1, half * 2);
  const first = sink.vertex(x + nx * edge, y + ny * edge, 0);
  sink.vertex(x + nx * core, y + ny * core, strength);
  sink.vertex(x - nx * core, y - ny * core, strength);
  sink.vertex(x - nx * edge, y - ny * edge, 0);
  return first;
}

function joinSections(sink: TriangleSink, a: number, b: number): void {
  for (let k = 0; k < 3; k++) quad(sink, a + k, b + k, b + k + 1, a + k + 1);
}

/** Closes an end. (dx, dy) points out of the line. */
function capEnd(sink: TriangleSink, from: number, x: number, y: number, dx: number, dy: number, nx: number, ny: number, half: number, cap: LineCap): void {
  let last = from;
  const add = (along: number, width: number, coverage: number): void => {
    const next = crossSection(sink, x + dx * along, y + dy * along, nx, ny, width, coverage);
    joinSections(sink, last, next);
    last = next;
  };
  if (cap === 'round') {
    add(half * 0.5, half * 0.87, 1);
    add(half * 0.87, half * 0.5, 1);
    add(half + HALF_FRINGE, half * 0.1, 0);
    return;
  }
  const reach = cap === 'square' ? half : 0;
  if (reach > HALF_FRINGE) add(reach - HALF_FRINGE, half, 1);
  add(reach + HALF_FRINGE, half, 0);
}

/** Strokes one outline with a line of `width` px. */
export function strokeOutline(
  sink: TriangleSink, xs: Float32Array, ys: Float32Array, start: number, count: number, closed: boolean, width: number, cap: LineCap,
): void {
  if (count < 2 || width <= 0) return;
  const half = width / 2;
  const normals = jointNormals(xs, ys, start, count, closed && count > 2);
  const at = (i: number): number => crossSection(sink, xs[start + i], ys[start + i], normals[i * 2], normals[i * 2 + 1], half, 1);
  const first = at(0);
  let last = first;
  for (let i = 1; i < count; i++) {
    const next = at(i);
    joinSections(sink, last, next);
    last = next;
  }
  if (closed && count > 2) {
    joinSections(sink, last, first);
    return;
  }
  const end = (count - 1) * 2;
  capEnd(sink, first, xs[start], ys[start], normals[1], -normals[0], normals[0], normals[1], half, cap);
  capEnd(sink, last, xs[start + count - 1], ys[start + count - 1], -normals[end + 1], normals[end], normals[end], normals[end + 1], half, cap);
}

/** Cuts an outline into the pieces of a dash pattern in px and hands each one over. */
export function dashOutline(
  xs: Float32Array, ys: Float32Array, start: number, count: number, closed: boolean, pattern: readonly number[], offset: number,
  piece: (xs: Float32Array, ys: Float32Array, count: number) => void,
): void {
  const total = pattern.reduce((sum, value) => sum + value, 0);
  if (!(total > 0.5)) {
    piece(xs.subarray(start, start + count), ys.subarray(start, start + count), count);
    return;
  }
  let index = 0;
  let left = ((offset % total) + total) % total;
  while (left >= pattern[index]) {
    left -= pattern[index];
    index = (index + 1) % pattern.length;
  }
  left = pattern[index] - left;
  let on = index % 2 === 0;
  let px: number[] = [xs[start]];
  let py: number[] = [ys[start]];
  const flush = (): void => {
    if (on && px.length > 1) piece(Float32Array.from(px), Float32Array.from(py), px.length);
  };
  const segments = closed ? count : count - 1;
  for (let i = 0; i < segments; i++) {
    const a = start + i;
    const b = start + ((i + 1) % count);
    const length = Math.hypot(xs[b] - xs[a], ys[b] - ys[a]);
    let done = 0;
    while (length - done > left) {
      done += left;
      const x = xs[a] + ((xs[b] - xs[a]) * done) / length;
      const y = ys[a] + ((ys[b] - ys[a]) * done) / length;
      px.push(x);
      py.push(y);
      flush();
      px = [x];
      py = [y];
      index = (index + 1) % pattern.length;
      left = pattern[index];
      on = !on;
    }
    left -= length - done;
    px.push(xs[b]);
    py.push(ys[b]);
  }
  flush();
}
