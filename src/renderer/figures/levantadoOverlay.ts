/**
 * Visual treatment for risen Levantados (`docs/design/HISTORIA.md`, "Los Levantados"):
 * Preserves the soldier's original faction uniform (`pacto` or `marea`) while showing wrongness:
 * crooked shoulder offset, delayed/stiff knee tilt, stitched seams, double-beat chest swell without breathing,
 * and the hand-to-neck pulse gesture. Zero hardcoded hexes; `glow: []`; deterministic from `motion` + `look`.
 */
import type { InfectionPhase } from '../../data/infection';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX, getPalette } from '../../data/visualPalette';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import { FIGURE_HEAVY_CELL, type Figure, type FigurePart } from '../atlas/figureBodies';
import { mixHex } from './figureColor';
import { material, type Pen } from './figureKit';
import { arm } from './figureParts';
import { paintInfected, SQUAD_CELL } from './infectedBodies';
import type { Motion } from './figurePose';

export type LevantadoOriginFaction = 'pacto' | 'marea';
export type LevantadoGesture = 'none' | 'neck_pulse';

export interface LevantadoFigureLook<K> {
  readonly base: K;
  readonly originFaction: LevantadoOriginFaction;
  readonly gesture: LevantadoGesture;
  /** How badly the Rift put it together. The first when absent. */
  readonly phase?: InfectionPhase;
  /** Reduced violence. */
  readonly covered?: boolean;
}

/** Deterministic atlas cache key encoding origin faction, underlying uniform key, and gesture. */
export function levantadoLookKey(
  originFaction: LevantadoOriginFaction,
  baseLookKey: string,
  gesture: LevantadoGesture = 'none',
  phase: InfectionPhase = 1,
  covered = false,
): string {
  const basePart = baseLookKey.length > 0 ? baseLookKey : 'default';
  return `levantado:${originFaction}:${basePart}${gesture !== 'none' ? `:${gesture}` : ''}${phase > 1 ? `:f${phase}${covered ? 'c' : ''}` : ''}`;
}

const TECH_UI = getPalette('tech').ui;
const PALLOR_TINT = mixHex(FIGURE_HEX.noiseRim, FIGURE_HEX.nameCloth, 0.35);

/** Removes living breathing and adds stiff delayed knee cadence without altering pose identity. */
export function applyLevantadoMotion(m: Motion): Motion {
  return {
    ...m,
    breath: 0,
    step: m.step - Math.sin(m.step) * 0.28,
    bob: m.bob * 0.42,
    lean: m.lean + 0.09,
    twitch: 0,
  };
}

/** Stitched suture seam with perpendicular cross-stitches inside an already painted volume. */
function drawSutureSeam(pen: Pen, x0: number, y0: number, x1: number, y1: number, stitches: number): void {
  pen.line(FIGURE_HEX.ink, 1.35, [x0, y0, x1, y1], 0.88);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 2.1;
  const ny = (dx / len) * 2.1;
  for (let i = 1; i <= stitches; i++) {
    const f = i / (stitches + 1);
    const sx = x0 + dx * f;
    const sy = y0 + dy * f;
    pen.line(FIGURE_HEX.noiseBone, 0.85, [sx - nx, sy - ny, sx + nx, sy + ny], 0.9);
  }
}

/** Figure-space neck-pulse hand gesture (crooked forearm lifting fingers to the carotid). */
function paintNeckPulseArm(pen: Pen, m: Motion, height: number, originFaction: LevantadoOriginFaction): void {
  const sleeveHex = originFaction === 'pacto' ? FIGURE_HEX.reyesCoat : FIGURE_HEX.sahriCloth;
  const handHex = originFaction === 'pacto' ? FIGURE_HEX.skinPale : FIGURE_HEX.sahriSkin;
  const sleeve = material(mixHex(sleeveHex, FIGURE_HEX.noiseRim, 0.32), 'cloth', 0.8);
  const hand = material(mixHex(handHex, FIGURE_HEX.noiseRim, 0.4), null, 0.7);
  const beat = evaluateRiftDoubleBeat(m.t * 2);
  const sy = -height * 0.62;
  const hy = -height * 0.77 - beat * 1.1;
  arm(pen, sleeve, hand, -6.5, sy, 2.2, hy, 1, 5.2);
  pen.line(FIGURE_HEX.ink, 0.85, [1.8, hy - 0.8, 4.4, hy - 1.4], 0.75);
}

/** Wraps a base uniform body renderer with Levantado physical wrongness while preserving faction uniform. */
export function paintLevantadoBody<K>(
  pen: Pen, m: Motion, look: LevantadoFigureLook<K>, back: boolean, height: number,
  baseBody: (pen: Pen, m: Motion, look: K, back: boolean) => void,
): void {
  const lm = applyLevantadoMotion(m);
  const beat = m.pose === 'fall' ? 0 : evaluateRiftDoubleBeat(m.t * 2);

  pen.ctx.save();
  if (m.pose !== 'fall') {
    const crooked = 0.085;
    pen.ctx.transform(1 + beat * 0.055, crooked, -crooked * 0.6, 1, 1.8, 0);
  }
  paintInfected(pen, lm, {
    phase: look.phase ?? 1,
    covered: Boolean(look.covered),
    sleeve: look.originFaction === 'pacto' ? FIGURE_HEX.reyesCoat : FIGURE_HEX.sahriCloth,
    skin: look.originFaction === 'pacto' ? FIGURE_HEX.skinPale : FIGURE_HEX.sahriSkin,
  }, height, (p, motion) => baseBody(p, motion, look.base, back));
  pen.ctx.restore();

  if (!pen.painting) return;
  pen.tint(PALLOR_TINT, 0.22);

  if (m.pose === 'fall') {
    drawSutureSeam(pen, 2, -6, 16, -9, 3);
    return;
  }

  const down = lm.crouch - lm.bob;
  const shoulderY = -height * 0.66 + down;
  const chestY = -height * 0.54 + down;
  const kneeY = -height * 0.22 + down * 0.5;

  // Crooked misassembled shoulder ridge + suture seam
  pen.occlude(-6.5, shoulderY + 1.5, 6.5, 4.2, 0.52);
  drawSutureSeam(pen, -9.5, shoulderY - 2.5, -2.5, shoulderY + 4.5, 3);

  // Double-beat chest swell seam (no breathing) + cross-stitches
  const seamHalf = 3.2 + beat * 2.4;
  pen.line(FIGURE_HEX.hollow, 1.5 + beat * 1.1, [0.5 - seamHalf, chestY, 0.5 + seamHalf, chestY + 2.2], 0.78);
  pen.line(ELEMENTAL_LIGHT_HEX.void, 0.8 + beat * 0.7, [0.5 - seamHalf * 0.8, chestY, 0.5 + seamHalf * 0.8, chestY + 2.0], 0.45 + beat * 0.4);
  drawSutureSeam(pen, -4.5, chestY - 2, 6.5, chestY + 4.5, 4);

  // Stiff delayed knee tilt suture
  drawSutureSeam(pen, 2.5, kneeY - 4.5, 5.5, kneeY + 4.5, 3);
  pen.line(TECH_UI, 0.6, [3.2, kneeY - 3, 5.2, kneeY + 3], 0.3);

  if (look.gesture === 'neck_pulse') paintNeckPulseArm(pen, m, height, look.originFaction);
}

const wrappedCache = new WeakMap<Figure<never>, Partial<Record<string, Figure<LevantadoFigureLook<never>>>>>();

function wrapPart<K>(part: FigurePart<K>): FigurePart<LevantadoFigureLook<K>> {
  return {
    id: part.id,
    facings: part.facings,
    turns: part.turns,
    cell: part.cell,
    key: part.key ? (look) => part.key!(look.base) : undefined,
    glow: () => [],
    loop: part.loop ? (look) => part.loop!(look.base) : undefined,
    at: (m, facing, look) => part.at(applyLevantadoMotion(m), facing, look.base),
    behind: part.behind,
    paint: (pen, m, look, facing) => part.paint(pen, applyLevantadoMotion(m), look.base, facing),
  };
}

/** Wraps any painted figure into a cached Levantado variant with zero glow in fills and `clipped === 0`. */
export function wrapLevantadoFigure<K>(
  base: Figure<K>,
  originFaction: LevantadoOriginFaction,
  phase: InfectionPhase = 1,
): Figure<LevantadoFigureLook<K>> {
  const keyTarget = base as unknown as Figure<never>;
  let byOrigin = wrappedCache.get(keyTarget);
  if (!byOrigin) {
    byOrigin = {};
    wrappedCache.set(keyTarget, byOrigin);
  }
  const slot = phase === 1 ? originFaction : `${originFaction}_f${phase}`;
  const existing = byOrigin[slot] as Figure<LevantadoFigureLook<K>> | undefined;
  if (existing) return existing;

  const wrapped: Figure<LevantadoFigureLook<K>> = {
    id: `${base.id}_levantado_${slot}`,
    height: base.height,
    radius: base.radius,
    size: base.size,
    pen: { ...base.pen, rim: FIGURE_HEX.noiseRim, rimShade: 0.48 },
    glow: [],
    cell: phase === 4 ? SQUAD_CELL : phase === 1 ? base.cell ?? FIGURE_HEAVY_CELL : FIGURE_HEAVY_CELL,
    hasBack: base.hasBack,
    body: (pen, m, look, back) => paintLevantadoBody(pen, m, look, back, base.height, base.body),
    parts: base.parts?.map(wrapPart),
  };
  byOrigin[slot] = wrapped as unknown as Figure<LevantadoFigureLook<never>>;
  return wrapped;
}

export interface RisingPulseGestureParams {
  readonly radius: number;
  readonly progress: number;
  readonly beat: number;
  readonly sleeveColor: string;
  readonly handColor: string;
}

/**
 * Subtle hand-to-neck pulse gesture drawn in the corpse's local frame (+X toward head).
 * Shared by `corpseRisingLayer.ts` for ALL rising corpses during the 4.11 s rise window.
 */
export function drawLevantadoNeckPulseGesture(ctx: CanvasRenderingContext2D, p: RisingPulseGestureParams): void {
  const lift = Math.max(0, Math.min(1, (p.progress - 0.1) / 0.55));
  if (lift <= 0.01) return;
  const r = p.radius;
  const shoulderX = r * 0.22;
  const shoulderY = r * 0.26;
  const hx = r * (0.04 + 0.44 * lift) + p.beat * 0.9;
  const hy = r * (0.36 - 0.41 * lift) - p.beat * 0.8;
  const ex = (shoulderX + hx) * 0.5 - r * 0.08;
  const ey = Math.max(shoulderY, hy) + r * (0.24 - 0.08 * lift);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.55 + lift * 0.38;
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.quadraticCurveTo(ex, ey, hx, hy);
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = Math.max(3.6, r * 0.28);
  ctx.stroke();
  ctx.strokeStyle = p.sleeveColor;
  ctx.lineWidth = Math.max(2.1, r * 0.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy, Math.max(1.8, r * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = p.handColor;
  ctx.fill();
  ctx.strokeStyle = FIGURE_HEX.ink;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}
