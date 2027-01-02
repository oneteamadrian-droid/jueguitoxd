/**
 * Drawing kit of the painted characters: materials with light, shade, worn edges and grain; limbs, plates, cloth and
 * wires; baked occlusion; and the cuts of a damaged recording.
 *
 * A figure is painted twice with the same code. The first pass only widens every shape and leaves the light outer
 * contour; the second one paints the volumes on top. Figures are painted on an empty surface (the bake or
 * `composeFigure`), never straight on the scene: shading and cuts work on the pixels that are already there.
 *
 * Coordinates: world px, feet at y = 0, up is negative, the figure looks to the right.
 */
import { FIGURE_HEX } from '../../data/visualPalette';
import { getGrainPattern, type GrainKind } from './figureGrain';
import { mixHex } from './figureColor';

export type Pts = readonly number[];

export interface Material {
  readonly light: string;
  readonly mid: string;
  readonly dark: string;
  readonly edge: string;
  readonly grain: GrainKind | null;
  readonly grainAlpha: number;
}

const materials = new Map<string, Material>();

/** Light, shade and worn edge of a middle tone. `contrast` 1 is painted steel; cloth wants about 0.7. */
export function material(base: string, grain: GrainKind | null = 'metal', contrast = 1, grainAlpha = 1): Material {
  const key = `${base}|${grain}|${contrast}|${grainAlpha}`;
  let m = materials.get(key);
  if (!m) {
    m = {
      light: mixHex(base, '#ffffff', 0.24 * contrast),
      mid: base,
      dark: mixHex(base, FIGURE_HEX.ink, 0.52 * contrast),
      edge: mixHex(base, '#ffffff', 0.5 * contrast),
      grain,
      grainAlpha,
    };
    materials.set(key, m);
  }
  return m;
}

export interface PenStyle {
  /** Outer contour. */
  readonly rim: string;
  /** Lines between volumes. */
  readonly ink: string;
  readonly rimWidth?: number;
  readonly inkWidth?: number;
  /** How dark the contour gets on the side away from the light, 0 to 1. */
  readonly rimShade?: number;
  /** The same body in other materials: what a recording leaves of somebody who was painted alive. */
  readonly recast?: { readonly material: (m: Material) => Material; readonly color: (hex: string) => string };
}

export interface ShapeOptions {
  /** Corner radius of a polygon. */
  readonly round?: number;
  /** Curve through the points instead of straight sides. */
  readonly soft?: boolean;
  /** Worn light along the sides that look at the light. On by default for polygons. */
  readonly edge?: boolean;
  readonly ink?: number;
}

/** Towards the light: up and to the left, for everybody. */
const LIGHT_X = -0.5;
const LIGHT_Y = -0.866;

export class Pen {
  private rimPass = true;
  /** Rotation and mirror from the current group to the figure, to keep the light still when something turns. */
  private basis: readonly [number, number, number, number] = [1, 0, 0, 1];
  private readonly rimWidth: number;
  private readonly inkWidth: number;

  constructor(readonly ctx: CanvasRenderingContext2D, private readonly style: PenStyle) {
    this.rimWidth = style.rimWidth ?? 1.6;
    this.inkWidth = style.inkWidth ?? 1.1;
  }

  /** Runs `paint` for the contour and again for the volumes. */
  figure(paint: () => void): void {
    this.ctx.lineJoin = 'round';
    this.ctx.lineCap = 'round';
    this.rimPass = true;
    paint();
    this.shadeRim();
    this.rimPass = false;
    paint();
  }

  /** The contour is light on the side of the light and sinks on the other: a rim of light, not a sticker. */
  private shadeRim(): void {
    const { ctx } = this;
    const reach = 40;
    const g = ctx.createLinearGradient(LIGHT_X * reach, -28 + LIGHT_Y * reach, -LIGHT_X * reach, -28 - LIGHT_Y * reach);
    const shade = mixHex(this.style.rim, FIGURE_HEX.ink, this.style.rimShade ?? 0.62);
    g.addColorStop(0, this.style.rim);
    g.addColorStop(0.4, mixHex(this.style.rim, shade, 0.4));
    g.addColorStop(1, shade);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = g;
    ctx.fillRect(-200, -200, 400, 400);
    ctx.restore();
  }

  get painting(): boolean {
    return !this.rimPass;
  }

  /** Group moved to (x, y), turned and optionally mirrored. */
  at(x: number, y: number, rot: number, paint: () => void, mirror = false, scaleY = 1): void {
    const { ctx, basis } = this;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const m = mirror ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (mirror || scaleY !== 1) ctx.scale(m, scaleY);
    const f = Math.sign(scaleY) || 1;
    this.basis = [
      basis[0] * c * m + basis[2] * s * m, basis[1] * c * m + basis[3] * s * m,
      -basis[0] * s * f + basis[2] * c * f, -basis[1] * s * f + basis[3] * c * f,
    ];
    paint();
    this.basis = basis;
    ctx.restore();
  }

  private trace(pts: Pts, round: number, soft: boolean): void {
    const { ctx } = this;
    const n = pts.length / 2;
    const x = (i: number): number => pts[((i + n) % n) * 2];
    const y = (i: number): number => pts[((i + n) % n) * 2 + 1];
    ctx.beginPath();
    ctx.moveTo((x(-1) + x(0)) / 2, (y(-1) + y(0)) / 2);
    for (let i = 0; i < n; i++) {
      const mx = (x(i) + x(i + 1)) / 2;
      const my = (y(i) + y(i + 1)) / 2;
      if (soft) ctx.quadraticCurveTo(x(i), y(i), mx, my);
      else {
        const half = Math.min(Math.hypot(x(i) - x(i - 1), y(i) - y(i - 1)), Math.hypot(x(i + 1) - x(i), y(i + 1) - y(i))) / 2;
        ctx.arcTo(x(i), y(i), mx, my, Math.min(round, half * 0.8));
      }
    }
    ctx.closePath();
  }

  /** Lit gradient across a box, in the light of the figure and not of the group. */
  private lit(m: Material, pts: Pts): CanvasGradient {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      minX = Math.min(minX, pts[i]);
      maxX = Math.max(maxX, pts[i]);
      minY = Math.min(minY, pts[i + 1]);
      maxY = Math.max(maxY, pts[i + 1]);
    }
    const [lx, ly] = this.localLight();
    const reach = (Math.abs(lx) * (maxX - minX) + Math.abs(ly) * (maxY - minY)) / 2;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const g = this.ctx.createLinearGradient(cx + lx * reach, cy + ly * reach, cx - lx * reach, cy - ly * reach);
    g.addColorStop(0, m.light);
    g.addColorStop(0.38, m.mid);
    g.addColorStop(1, m.dark);
    return g;
  }

  private localLight(): readonly [number, number] {
    const [a, b, c, d] = this.basis;
    return [a * LIGHT_X + b * LIGHT_Y, c * LIGHT_X + d * LIGHT_Y];
  }

  /** A volume: gradient, grain, ink line and worn edge. */
  shape(m: Material, pts: Pts, o: ShapeOptions = {}): void {
    const { ctx } = this;
    this.trace(pts, o.round ?? 1.2, o.soft ?? false);
    const ink = o.ink ?? this.inkWidth;
    if (this.rimPass) {
      ctx.strokeStyle = this.style.rim;
      ctx.lineWidth = ink + this.rimWidth * 2;
      ctx.stroke();
      return;
    }
    const { recast } = this.style;
    if (recast) m = recast.material(m);
    ctx.fillStyle = this.lit(m, pts);
    ctx.fill();
    const grain = m.grain && getGrainPattern(ctx, m.grain);
    if (grain) {
      ctx.globalAlpha = m.grainAlpha;
      ctx.fillStyle = grain;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (ink > 0) {
      ctx.strokeStyle = this.style.ink;
      ctx.lineWidth = ink;
      ctx.stroke();
    }
    if (o.edge ?? !o.soft) this.wornEdges(m, pts, ink);
  }

  private wornEdges(m: Material, pts: Pts, ink: number): void {
    const { ctx } = this;
    const n = pts.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
    }
    const turn = area > 0 ? 1 : -1;
    const [lx, ly] = this.localLight();
    ctx.strokeStyle = m.edge;
    ctx.lineWidth = 0.75;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const dx = pts[j * 2] - pts[i * 2];
      const dy = pts[j * 2 + 1] - pts[i * 2 + 1];
      const len = Math.hypot(dx, dy);
      if (len < 2.5) continue;
      const nx = (dy / len) * turn;
      const ny = (-dx / len) * turn;
      const facing = nx * lx + ny * ly;
      if (facing < 0.3) continue;
      const inset = ink / 2 + 0.45;
      ctx.globalAlpha = Math.min(0.9, facing);
      ctx.beginPath();
      ctx.moveTo(pts[i * 2] - nx * inset + dx * 0.14, pts[i * 2 + 1] - ny * inset + dy * 0.14);
      ctx.lineTo(pts[j * 2] - nx * inset - dx * 0.14, pts[j * 2 + 1] - ny * inset - dy * 0.14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Soft closed volume: cloth, hair, skin. */
  soft(m: Material, pts: Pts, ink?: number): void {
    this.shape(m, pts, { soft: true, ink });
  }

  oval(m: Material, x: number, y: number, rx: number, ry: number, ink?: number): void {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push(x + Math.cos(a) * rx * 1.05, y + Math.sin(a) * ry * 1.05);
    }
    this.soft(m, pts, ink);
  }

  /** Paint or damage that never leaves a plate: `paint` is cut by the outline and the ink goes back on top. */
  inside(pts: Pts, round: number, paint: () => void): void {
    if (this.rimPass) return;
    const { ctx } = this;
    ctx.save();
    this.trace(pts, round, false);
    ctx.clip();
    paint();
    ctx.restore();
    this.trace(pts, round, false);
    ctx.strokeStyle = this.style.ink;
    ctx.lineWidth = this.inkWidth;
    ctx.stroke();
  }

  /** Tapered sleeve through its joints: [x0, y0, x1, y1, ...]. */
  limb(m: Material, joints: Pts, from: number, to: number, ink?: number): void {
    const n = joints.length / 2;
    if (n === 3) {
      const [ax, ay, bx, by, cx, cy] = joints;
      // Folded further than a right angle: two pieces, or the sleeve would turn inside out.
      if ((bx - ax) * (cx - bx) + (by - ay) * (cy - by) < 0) {
        const mid = (from + to) / 2;
        this.limb(m, [ax, ay, bx, by], from, mid, ink);
        this.limb(m, [bx, by, cx, cy], mid, to, ink);
        return;
      }
    }
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(n - 1, i + 1) * 2;
      const dx = joints[b] - joints[a];
      const dy = joints[b + 1] - joints[a + 1];
      const len = Math.hypot(dx, dy) || 1;
      const half = (from + ((to - from) * i) / Math.max(1, n - 1)) / 2;
      const nx = (-dy / len) * half;
      const ny = (dx / len) * half;
      const cap = i === 0 ? -half * 0.55 : i === n - 1 ? half * 0.55 : 0;
      const px = joints[i * 2] + (dx / len) * cap;
      const py = joints[i * 2 + 1] + (dy / len) * cap;
      left.push(px + nx, py + ny);
      right.unshift(px - nx, py - ny);
    }
    this.shape(m, [...left, ...right], { round: Math.min(from, to) * 0.45, ink });
  }

  /** Detail inside a volume: no contour and no ink. */
  flat(color: string, pts: Pts, alpha = 1): void {
    if (this.rimPass) return;
    this.trace(pts, 0.4, false);
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = this.cast(color);
    this.ctx.fill();
    this.ctx.globalAlpha = 1;
  }

  /** Round or oval detail inside a volume. */
  dot(color: string, x: number, y: number, rx: number, ry = rx, alpha = 1): void {
    if (this.rimPass) return;
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.cast(color);
    this.ellipsePath(x, y, rx, ry);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private cast(hex: string): string {
    return this.style.recast?.color(hex) ?? hex;
  }

  private ellipsePath(x: number, y: number, rx: number, ry: number): void {
    const k = 0.5523;
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x + rx, y);
    ctx.bezierCurveTo(x + rx, y + ry * k, x + rx * k, y + ry, x, y + ry);
    ctx.bezierCurveTo(x - rx * k, y + ry, x - rx, y + ry * k, x - rx, y);
    ctx.bezierCurveTo(x - rx, y - ry * k, x - rx * k, y - ry, x, y - ry);
    ctx.bezierCurveTo(x + rx * k, y - ry, x + rx, y - ry * k, x + rx, y);
    ctx.closePath();
  }

  /** Line inside a volume: seam, fold, crack. */
  line(color: string, width: number, pts: Pts, alpha = 1): void {
    if (this.rimPass) return;
    this.strokePath(this.cast(color), width, pts, alpha);
  }

  /** Thin thing that sticks out: antenna, cable, thread. It keeps its contour. */
  wire(color: string, width: number, pts: Pts): void {
    if (this.rimPass) this.strokePath(this.style.rim, width + 2, pts, 1);
    else {
      this.strokePath(this.style.ink, width + 0.9, pts, 1);
      this.strokePath(this.cast(color), width, pts, 1);
    }
  }

  private strokePath(color: string, width: number, pts: Pts, alpha: number): void {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Belt or strap: a band with its dark border and a lit side. */
  strap(color: string, width: number, pts: Pts): void {
    this.line(this.style.ink, width + 1.1, pts, 0.85);
    this.line(color, width, pts);
    this.line(mixHex(color, '#ffffff', 0.3), width * 0.28, pts.map((v, i) => (i % 2 ? v - width * 0.26 : v)), 0.7);
  }

  rivets(color: string, pts: Pts, r = 0.75): void {
    for (let i = 0; i < pts.length; i += 2) {
      this.dot(this.style.ink, pts[i] + 0.25, pts[i + 1] + 0.35, r + 0.35);
      this.dot(color, pts[i], pts[i + 1], r);
    }
  }

  /** Art that knows nothing about this kit, such as a weapon sprite. Its contour is made of displaced copies. */
  foreign(paint: () => void): void {
    const { ctx } = this;
    const once = (): void => {
      ctx.save();
      paint();
      ctx.restore();
    };
    if (!this.rimPass) {
      once();
      return;
    }
    const t = ctx.getTransform?.();
    const far = this.rimWidth * (t ? Math.hypot(t.a, t.b) : 1);
    ctx.save();
    ctx.shadowColor = this.style.rim;
    ctx.shadowBlur = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]] as const) {
      ctx.shadowOffsetX = dx * far;
      ctx.shadowOffsetY = dy * far;
      once();
    }
    ctx.restore();
  }

  /** Occlusion where two volumes meet: only darkens what is already painted. */
  occlude(x: number, y: number, rx: number, ry: number, alpha = 0.55): void {
    if (this.rimPass) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, FIGURE_HEX.ink);
    g.addColorStop(1, `${FIGURE_HEX.ink}00`);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  /** Colour over the whole painted figure, for states such as frozen or poisoned. */
  tint(color: string, alpha: number): void {
    if (this.rimPass) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(-200, -200, 400, 400);
    ctx.restore();
  }

  /** The feet sink into the shade of the floor. */
  ground(alpha = 0.42, height = 20): void {
    if (this.rimPass) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const g = ctx.createLinearGradient(0, -height, 0, 2);
    g.addColorStop(0, `${FIGURE_HEX.ink}00`);
    g.addColorStop(1, FIGURE_HEX.ink);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(-200, -height, 400, height + 60);
    ctx.restore();
  }
}
