/**
 * Subtle diegetic markers for living Marea ranks and surrendered Orilleros.
 * Plain Canvas2D primitives using `visualPalette.ts` tokens only — zero HUD bars, zero atlas duplication,
 * identical across `hybrid`, `?renderer=gpu`, and `?renderer=canvas`.
 */
import type { EnemyEntity } from '../../core/types';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, HIT_FLASH_HEX } from '../../data/visualPalette';
import { isEnemySurrendered } from '../../systems/mareaMorale';
import { isTruceHeld } from '../../systems/truceState';
import { INK } from './drawUtils';

const SURRENDER_KNEEL_SCALE_Y = 0.72;

/** Lowers a surrendered Orillero toward the floor from its feet, returning the vertical scale applied. */
export function bendForSurrender(ctx: CanvasRenderingContext2D, e: EnemyEntity, footPx: number): number {
  if (!isEnemySurrendered(e) || isTruceHeld(e)) return 1;
  ctx.translate(0, footPx * (1 - SURRENDER_KNEEL_SCALE_Y));
  ctx.scale(1, SURRENDER_KNEEL_SCALE_Y);
  return SURRENDER_KNEEL_SCALE_Y;
}

function drawAcompasadorPennant(ctx: CanvasRenderingContext2D, topPx: number, footPx: number, side: number, clock: number, seedId: number): void {
  const h = topPx + footPx;
  const sx = -side * Math.max(4, h * 0.16);
  const sy = footPx - h * 0.68;
  const wave = Math.sin(clock * 4.2 + seedId * 0.7) * 1.4;
  const tipX = sx - side * 8.5;
  const tipY = sy - 3.5 + wave;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Shoulder band
  ctx.fillStyle = ACT1_LAMP_AMBER_HEX;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(sx - 2.4, sy - 1.5, 4.8, 3.2);
  ctx.strokeRect(sx - 2.4, sy - 1.5, 4.8, 3.2);

  // Small fluttering shoulder pennant
  ctx.beginPath();
  ctx.moveTo(sx, sy - 1);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(tipX + side * 2.2, sy + 2.8 + wave * 0.6);
  ctx.lineTo(sx, sy + 2.2);
  ctx.closePath();
  ctx.fillStyle = FIGURE_HEX.sahriCord;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Warm accent hem along pennant edge
  ctx.beginPath();
  ctx.moveTo(sx, sy - 0.5);
  ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = ACT1_LAMP_AMBER_HEX;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

function drawAnudadoKnots(ctx: CanvasRenderingContext2D, topPx: number, footPx: number, side: number, clock: number, seedId: number): void {
  const h = topPx + footPx;
  const sway = Math.sin(clock * 3.4 + seedId * 1.1) * 1.3;
  const anchors: readonly (readonly [number, number])[] = [
    [-side * Math.max(4.5, h * 0.17), footPx - h * 0.64],
    [side * Math.max(3.5, h * 0.13), footPx - h * 0.42],
  ];

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < anchors.length; i++) {
    const [ax, ay] = anchors[i];
    const tailX = ax - side * (4.5 + i * 1.2) + sway * (i === 0 ? 1 : -0.7);
    const tailY = ay + 6.5 + i * 1.4;

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tailX, tailY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = i === 0 ? FIGURE_HEX.sahriFreckle : FIGURE_HEX.sahriCape;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ax, ay, 2.0, 0, Math.PI * 2);
    ctx.fillStyle = FIGURE_HEX.sahriFreckle;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMudoFaceplate(
  ctx: CanvasRenderingContext2D,
  topPx: number,
  footPx: number,
  side: number,
  silenceTimer: number,
  isHitFlash: boolean,
): void {
  const h = topPx + footPx;
  const headY = footPx - h * 0.82;
  const fx = side * Math.max(1.5, h * 0.05);

  ctx.save();
  // Dark muted faceplate/band across the face
  ctx.fillStyle = isHitFlash ? HIT_FLASH_HEX : FIGURE_HEX.hollow;
  ctx.strokeStyle = FIGURE_HEX.noiseSteelDark;
  ctx.lineWidth = 1.2;
  ctx.fillRect(fx - 4.8, headY - 2.2, 9.6, 4.4);
  ctx.strokeRect(fx - 4.8, headY - 2.2, 9.6, 4.4);

  // Sharp brief pre-lunge contrast flash while Mudo holds its breath (0.35s)
  if (silenceTimer > 0 && !isHitFlash) {
    const pulse = 0.55 + 0.45 * Math.min(1, silenceTimer / 0.35);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = HIT_FLASH_HEX;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(fx - 6.5, headY);
    ctx.lineTo(fx + 6.5, headY);
    ctx.stroke();

    ctx.strokeStyle = FIGURE_HEX.sahriFreckle;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(fx, headY, 6.2, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSurrenderedCues(ctx: CanvasRenderingContext2D, topPx: number, footPx: number, side: number): void {
  const h = topPx + footPx;
  const shoulderY = footPx - h * 0.62;
  const handY = footPx - h * 0.96;
  const spreadX = Math.max(5.5, h * 0.2);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Two raised arms & open hands
  for (const dir of [-1, 1] as const) {
    const sx = dir * spreadX * 0.65;
    const ex = dir * (spreadX + 2.2);
    const ey = (shoulderY + handY) * 0.52;
    const hx = dir * (spreadX + 0.8);

    ctx.beginPath();
    ctx.moveTo(sx, shoulderY);
    ctx.lineTo(ex, ey);
    ctx.lineTo(hx, handY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = FIGURE_HEX.noiseCoat;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hx, handY, 2.1, 0, Math.PI * 2);
    ctx.fillStyle = FIGURE_HEX.sahriSkin;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Dropped weapon resting on the ground beside the kneeling Orillero
  ctx.translate(side * Math.max(8, h * 0.28), footPx + 1.5);
  ctx.rotate(side * 0.22);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-7, -1.6, 14, 3.2);
  ctx.strokeRect(-7, -1.6, 14, 3.2);
  ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
  ctx.fillRect(-6, -1.2, 11, 1);
  ctx.restore();
}

/** Draws subtle rank markers and surrendered posture cues over a living Marea soldier's painted or live body. */
export function drawMareaRankOverlay(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  topPx: number,
  footPx: number,
  clock: number,
  isHitFlash: boolean,
): void {
  if (e.dying || !e.mareaRank || isTruceHeld(e)) return;
  const side = Math.cos(e.angle) < 0 ? -1 : 1;

  if (isEnemySurrendered(e)) {
    drawSurrenderedCues(ctx, topPx, footPx, side);
    return;
  }

  if (e.mareaRank === 'acompasador') {
    drawAcompasadorPennant(ctx, topPx, footPx, side, clock, e.id);
  } else if (e.mareaRank === 'anudado') {
    drawAnudadoKnots(ctx, topPx, footPx, side, clock, e.id);
  } else if (e.mareaRank === 'mudo') {
    drawMudoFaceplate(ctx, topPx, footPx, side, e.mareaMorale?.mudoSilenceTimer ?? 0, isHitFlash);
  }
}
