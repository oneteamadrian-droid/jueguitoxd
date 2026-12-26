/**
 * Echo Names presentation shared by both backends (`hybrid` and `?renderer=canvas`):
 * - Name plate on the ground + brief flash of the name on pickup
 * - Wavering signal slices + ring (thin arc = time left, thick arc = recognition progress)
 * - Letter-by-letter name etching beside the progress ring while Interact is held (erased on release)
 * - Rested name lingering briefly and fading out (zero explosion, zero blood)
 * - Harsh glitch snap bars on revive
 * Pure presentation: reads replicated state and per-World visual cues only, using `visualPalette.ts` colors.
 */
import {
  computeEtchedLetterCount,
  getEchoNameVisualCues,
  type EchoNameVisualCue,
} from '../../core/narrative/echoNamesCues';
import type { World } from '../../core/World';
import { ECHO_NAME_RULES, ECHO_NAMES } from '../../data/echoNames';
import {
  ELEMENTAL_LIGHT_HEX,
  getPalette,
  HIT_FLASH_HEX,
  PLAYER_THREAT_HEX,
  type VisualRolePalette,
} from '../../data/visualPalette';
import { isEchoWavering } from '../../systems/echoWavering';
import { drawRestingName, enemyTopPx } from '../atlas/enemyBodies';
import { INK, lerp } from './drawUtils';

const ARC_START = -Math.PI * 0.5;
const LABEL_FONT = '700 10px "JetBrains Mono", ui-monospace, monospace';
const ETCH_FONT = '700 11px "JetBrains Mono", ui-monospace, monospace';

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: CanvasTextAlign = 'center',
  font = LABEL_FONT,
): void {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawArc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ratio: number, width: number, color: string): void {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, ARC_START, ARC_START + Math.PI * 2 * Math.max(0, Math.min(1, ratio)));
  ctx.stroke();
}

function drawPlate(ctx: CanvasRenderingContext2D, world: World, palette: VisualRolePalette): void {
  const plate = world.runtime.echoNames?.plate;
  if (!plate) return;
  const { x, y } = plate;
  ctx.save();
  ctx.fillStyle = palette.pickup;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillRect(x - 11, y - 6, 22, 12);
  ctx.strokeRect(x - 11, y - 6, 22, 12);
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 2);
  ctx.lineTo(x + 7, y - 2);
  ctx.moveTo(x - 6, y + 2);
  ctx.lineTo(x + 3, y + 2);
  ctx.stroke();
  ctx.restore();
}

function drawWaverSignalSlices(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  enemyId: number,
  clock: number,
  palette: VisualRolePalette,
): void {
  ctx.save();
  ctx.strokeStyle = palette.ui;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const phase = (clock * (1.7 + i * 0.6) + enemyId * 0.73 + i * 0.37) % 1;
    const sy = y - radius * 0.9 + phase * radius * 1.8;
    const jitter = Math.sin(clock * 27 + enemyId + i * 4.1) * 4;
    const halfW = radius * (0.65 + (i % 2) * 0.25);
    ctx.globalAlpha = 0.22 + 0.36 * Math.abs(Math.sin(clock * 13 + i * 2.1 + enemyId));
    ctx.beginPath();
    ctx.moveTo(x - halfW + jitter, sy);
    ctx.lineTo(x + halfW + jitter, sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEtchedNameBesideRing(
  ctx: CanvasRenderingContext2D,
  fullName: string,
  recognizeSec: number,
  x: number,
  y: number,
  ringRadius: number,
  roomWidth: number,
  clock: number,
  palette: VisualRolePalette,
): void {
  const count = computeEtchedLetterCount(fullName, recognizeSec);
  if (count <= 0) return;
  const etched = fullName.slice(0, count);
  const flipLeft = x + ringRadius + 115 > roomWidth;
  const anchorX = flipLeft ? x - ringRadius - 10 : x + ringRadius + 10;
  const align: CanvasTextAlign = flipLeft ? 'right' : 'left';

  ctx.save();
  drawLabel(ctx, etched, anchorX, y, palette.pickup, align, ETCH_FONT);

  // Small active chisel glint at the tip of the newest letter
  const width = ctx.measureText(etched).width;
  const tipX = flipLeft ? anchorX - width - 3 : anchorX + width + 3;
  const pulse = 0.55 + 0.45 * Math.sin(clock * 28);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = HIT_FLASH_HEX;
  ctx.fillRect(tipX - 1, y - 5, 2, 10);
  ctx.restore();
}

function drawVisualCue(ctx: CanvasRenderingContext2D, cue: EchoNameVisualCue, palette: VisualRolePalette): void {
  const t = Math.max(0, Math.min(1, cue.elapsed / Math.max(0.01, cue.duration)));
  ctx.save();
  if (cue.kind === 'plate_flash') {
    const fadeIn = Math.min(1, t / 0.1);
    const fadeOut = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    ctx.globalAlpha = fadeIn * fadeOut;
    const lift = t * 8;
    const color = t < 0.14 ? HIT_FLASH_HEX : palette.pickup;
    drawLabel(ctx, cue.name, cue.x, cue.y - lift, color, 'center', ETCH_FONT);
    if (t < 0.35) {
      const glintW = 28 * (1 - t / 0.35);
      ctx.strokeStyle = HIT_FLASH_HEX;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cue.x - glintW, cue.y - lift + 9);
      ctx.lineTo(cue.x + glintW, cue.y - lift + 9);
      ctx.stroke();
    }
  } else if (cue.kind === 'rested_name') {
    drawRestingName(ctx, cue, cue.name, cue.x, cue.y, t);
    // Holds quietly, then fades away with a gentle upward drift (zero impact, zero flash).
    const fadeIn = Math.min(1, t / 0.12);
    const fadeOut = t < 0.48 ? 1 : Math.max(0, 1 - (t - 0.48) / 0.52);
    const driftY = t < 0.48 ? 0 : ((t - 0.48) / 0.52) * 12;
    ctx.globalAlpha = fadeIn * fadeOut * 0.94;
    drawLabel(ctx, cue.name, cue.x, cue.y - 62 - driftY, palette.ui, 'center', ETCH_FONT);
  } else if (cue.kind === 'revive_snap') {
    const fade = Math.max(0, 1 - t);
    ctx.globalAlpha = fade * 0.9;
    const spread = cue.radius * (1.5 - t * 0.6);
    for (let i = -1; i <= 1; i++) {
      ctx.strokeStyle = i === 0 ? PLAYER_THREAT_HEX : ELEMENTAL_LIGHT_HEX.void;
      ctx.lineWidth = i === 0 ? 2.4 : 1.5;
      const offset = (i % 2 === 0 ? 1 : -1) * (1 - t) * 7;
      ctx.beginPath();
      ctx.moveTo(cue.x - spread + offset, cue.y + i * 7);
      ctx.lineTo(cue.x + spread + offset, cue.y + i * 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawEchoNamesLayer(ctx: CanvasRenderingContext2D, world: World, alpha: number, pulseClock = 0): void {
  const palette = getPalette(world.room.biomeId);
  drawPlate(ctx, world, palette);
  for (const e of world.enemies) {
    const st = e.echoName;
    if (!st || e.dying) continue;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    ctx.save();
    // Fallen Echoes already show their nameplate; a luring Portavoz keeps its disguise.
    const luring = (e.verbState?.phasedTimer ?? 0) > 0;
    const wavering = isEchoWavering(e);
    if (!e.fallenEchoAllyId && !luring) {
      drawLabel(ctx, ECHO_NAMES[st.nameId].name, x, y - enemyTopPx(e) - 22, palette.ui);
    }
    if (wavering) {
      drawWaverSignalSlices(ctx, x, y, e.radius, e.id, pulseClock, palette);
      const r = e.radius + 16;
      drawArc(ctx, x, y, r, 1, 5, INK);
      drawArc(ctx, x, y, r, st.waverRemaining / ECHO_NAME_RULES.waverSec, 1.6, palette.ui);
      if (st.recognizeSec > 0) {
        drawArc(ctx, x, y, r, st.recognizeSec / ECHO_NAME_RULES.recognizeSec, 4, palette.pickup);
        drawEtchedNameBesideRing(
          ctx,
          ECHO_NAMES[st.nameId].name,
          st.recognizeSec,
          x,
          y,
          r,
          world.room.width,
          pulseClock,
          palette,
        );
      }
    }
    ctx.restore();
  }
  const cues = getEchoNameVisualCues(world);
  for (let i = 0; i < cues.length; i++) {
    drawVisualCue(ctx, cues[i], palette);
  }
}
