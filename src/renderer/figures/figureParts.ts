/** Body parts shared by the painted characters: legs, arms, faces, shields, straps with gear, ragged cloth. */
import { FIGURE_HEX } from '../../data/visualPalette';
import { mixHex } from './figureColor';
import type { Material, Pen, Pts } from './figureKit';
import { material } from './figureKit';
import { footOf, jointOf, type Motion } from './figurePose';

/** The limb on the far side of a body: same stuff, in its shade. */
export function farSide(m: Material): Material {
  return material(mixHex(m.mid, FIGURE_HEX.ink, 0.34), m.grain, 0.8, m.grainAlpha);
}

export function boot(pen: Pen, m: Material, x: number, y: number, size = 1): void {
  const s = size;
  pen.shape(m, [x - 4 * s, y - 7.5 * s, x + 2.6 * s, y - 7.5 * s, x + 3.4 * s, y - 3.8 * s, x + 7.4 * s, y - 2.4 * s, x + 7.8 * s, y + 0.6, x - 4.2 * s, y + 0.6], { round: 1.6 });
  pen.line(FIGURE_HEX.ink, 0.9, [x - 3.4 * s, y - 0.9, x + 7 * s, y - 0.9], 0.6);
  pen.line(m.edge, 0.6, [x - 2.8 * s, y - 5.4 * s, x + 2.2 * s, y - 5.4 * s], 0.55);
}

interface LegOptions {
  readonly hipX: number;
  readonly hipY: number;
  readonly footX: number;
  readonly width?: number;
  readonly reach?: number;
  /** Knee to the front (1) or to the back (-1). */
  readonly bend?: 1 | -1;
  readonly bootSize?: number;
  /** Plate on the knee. */
  readonly knee?: Material;
}

/** One walking leg, planted at `footX` when the character stands. */
export function leg(pen: Pen, m: Motion, side: 0 | 1, cloth: Material, shoe: Material, o: LegOptions): void {
  const [dx, dy] = footOf(m, side, o.reach ?? 7);
  const w = o.width ?? 8;
  const fx = o.footX + dx;
  const fy = dy;
  const reachDown = -o.hipY - 5;
  const [kx, ky] = jointOf(o.hipX, o.hipY, fx - 0.6, fy - 6, reachDown * 0.56, reachDown * 0.56, -(o.bend ?? 1));
  const stuff = side ? farSide(cloth) : cloth;
  pen.limb(stuff, [o.hipX, o.hipY, kx, ky, fx - 0.6, fy - 5], w, w * 0.72);
  boot(pen, side ? farSide(shoe) : shoe, fx, fy, o.bootSize ?? 1);
  if (o.knee) {
    const k = side ? farSide(o.knee) : o.knee;
    pen.shape(k, [kx - w * 0.3, ky - 4, kx + w * 0.55, ky - 3.4, kx + w * 0.6, ky + 2.4, kx, ky + 4.4, kx - w * 0.4, ky + 1.8], { round: 1.4 });
  }
}

/** Sleeve from shoulder to hand with a glove at the end. */
export function arm(pen: Pen, sleeve: Material, glove: Material, sx: number, sy: number, hx: number, hy: number, bend: 1 | -1, width = 7): void {
  const reach = Math.max(9, Math.hypot(hx - sx, hy - sy) * 0.56);
  const [ex, ey] = jointOf(sx, sy, hx, hy, reach, reach, bend);
  pen.limb(sleeve, [sx, sy, ex, ey, hx, hy], width, width * 0.74);
  pen.line(FIGURE_HEX.ink, 0.7, [ex - 1.6, ey - 1.6, ex + 1.8, ey + 0.8], 0.4);
  pen.oval(glove, hx, hy, width * 0.46, width * 0.44);
}

export interface FaceLook {
  readonly skin: Material;
  readonly line: string;
  /** 0 calm, 1 in pain. */
  readonly pain: number;
  readonly eyes?: 'open' | 'closed';
}

/** Three-quarter face looking to the right, `r` is half of its width. */
export function face(pen: Pen, x: number, y: number, r: number, look: FaceLook): void {
  pen.soft(look.skin, [
    x - r, y - r * 0.9, x + r * 0.2, y - r * 1.3, x + r * 1.08, y - r * 0.75, x + r * 1.04, y + r * 0.35,
    x + r * 0.62, y + r * 1.18, x - r * 0.1, y + r * 1.22, x - r * 0.92, y + r * 0.5,
  ]);
  // Cheek and jaw in shade, then the features.
  pen.dot(look.skin.dark, x - r * 0.62, y + r * 0.35, r * 0.36, r * 0.7, 0.42);
  pen.dot(look.skin.light, x + r * 0.52, y - r * 0.3, r * 0.4, r * 0.3, 0.5);
  const eyeY = y - r * 0.02;
  if (look.pain > 0.5 || look.eyes === 'closed') {
    pen.line(look.line, 0.95, [x + r * 0.02, eyeY - 0.1, x + r * 0.34, eyeY + 0.35]);
    pen.line(look.line, 0.95, [x + r * 0.62, eyeY + 0.35, x + r * 0.92, eyeY - 0.1]);
  } else {
    pen.dot(look.line, x + r * 0.2, eyeY, r * 0.14, r * 0.2);
    pen.dot(look.line, x + r * 0.76, eyeY, r * 0.13, r * 0.2);
  }
  const tilt = look.pain * 0.7;
  pen.line(look.line, 0.85, [x - r * 0.1, eyeY - r * 0.34 + tilt, x + r * 0.38, eyeY - r * 0.38 - tilt * 0.4], 0.8);
  pen.line(look.line, 0.85, [x + r * 0.6, eyeY - r * 0.38 - tilt * 0.4, x + r * 0.96, eyeY - r * 0.32 + tilt], 0.8);
  pen.line(look.skin.dark, 0.8, [x + r * 0.54, eyeY + r * 0.1, x + r * 0.66, eyeY + r * 0.4], 0.75);
  if (look.pain > 0.5) pen.dot(look.line, x + r * 0.46, y + r * 0.72, r * 0.2, r * 0.14);
  else pen.line(look.line, 0.8, [x + r * 0.22, y + r * 0.72, x + r * 0.66, y + r * 0.7], 0.75);
}

/** Lower edge of torn cloth between two corners: points to append to a shape, right to left. */
export function ragged(fromX: number, toX: number, y: number, depth: number, teeth: number, sway: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= teeth * 2; i++) {
    const x = fromX + ((toX - fromX) * i) / (teeth * 2);
    const deep = i % 2 ? depth * (0.55 + ((i * 7) % 5) * 0.11) : 0;
    out.push(x + sway * (deep / Math.max(1, depth)), y + deep);
  }
  return out;
}

export function pouch(pen: Pen, m: Material, x: number, y: number, w = 5, h = 5.5): void {
  pen.shape(m, [x, y, x + w, y, x + w, y + h, x, y + h], { round: 0.9 });
  pen.line(FIGURE_HEX.ink, 0.7, [x + 0.4, y + h * 0.42, x + w - 0.4, y + h * 0.42], 0.6);
}

/** Where something that is carried on the facing side stands, seen from above at three quarters. */
export interface Orbit {
  readonly x: number;
  readonly y: number;
  /** Share of its real width that is visible. */
  readonly open: number;
  /** The holder faces away from the camera: its inner side shows. */
  readonly inside: boolean;
  /** Vertical slope of a side seen in perspective, from -1 to 1. */
  readonly slope: number;
}

export function orbitOf(facing: number, rx: number, ry: number, narrow = 0.5): Orbit {
  const c = Math.cos(facing);
  const s = Math.sin(facing);
  return { x: c * rx, y: s * ry, open: narrow + (1 - narrow) * Math.abs(s), inside: s < -0.3, slope: c * (s < -0.3 ? -1 : 1) * (1 - Math.abs(s) * 0.7) };
}

/** Slab that follows an `Orbit`: corners of an upright board of `w` by `h` whose foot is at y = 0. */
export function slabCorners(o: Orbit, w: number, h: number): Pts {
  const half = (w * o.open) / 2;
  const d = o.slope * 2.6;
  return [-half, -h + d, half, -h - d, half, -d, -half, d];
}
