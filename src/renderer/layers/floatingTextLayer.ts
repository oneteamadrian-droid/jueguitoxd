import type { FloatingTextEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { getPalette } from '../../data/visualPalette';
import { INK } from './drawUtils';

export interface FloatingTextView {
  readonly dpr: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

interface ScreenRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const EDGE_MARGIN_PX = 10;
const MIN_PLATE_FONT_PX = 10;
const fontOf = (px: number): string => `800 ${px}px "JetBrains Mono", ui-monospace, monospace`;

/**
 * Screen height of the callout lane: low centre, clear of the hero, the top banners and the action
 * dock. On phones it sits above the thumb area.
 */
export function getCalloutLaneY(viewportWidth: number, viewportHeight: number): number {
  const isPhone = viewportWidth <= 820 || viewportHeight <= 500;
  return Math.round(isPhone ? viewportHeight * 0.7 : viewportHeight - 116);
}

/** Damage and reward texts stay in the world, anchored where they happened. */
function drawWorldText(ctx: CanvasRenderingContext2D, ft: FloatingTextEntity): void {
  const ratio = Math.max(0, ft.life / ft.maxLife);
  const popWindow = FEEL.particles.damagePopDurationRatio;
  const age = 1 - ratio;
  let popMult = 1;
  if (ft.category === 'damage' && age < popWindow) {
    const t = age / Math.max(0.01, popWindow);
    const peakBoost = ft.scale >= 1.15 ? 0.42 : 0.22;
    popMult = 1 + peakBoost * (1 - t) * (1 - t);
  }
  ctx.globalAlpha = Math.min(1, ratio * 1.48);
  ctx.font = fontOf(Math.max(10, Math.round(14 * ft.scale * popMult)));
  ctx.strokeStyle = INK;
  ctx.lineWidth = ft.category === 'reward' ? 3.4 : ft.scale >= 1.15 ? 5.2 : 4.4;
  ctx.strokeText(ft.text, ft.x, ft.y);
  ctx.fillStyle = ft.color;
  ctx.fillText(ft.text, ft.x, ft.y);
}

/** Draws a screen-space label on a dark plate, shrinking the font until it fits. */
function drawPlate(
  ctx: CanvasRenderingContext2D,
  ft: FloatingTextEntity,
  plateColor: string,
  place: (width: number, height: number) => ScreenRect,
  baseFontPx: number,
  maxWidth: number,
): void {
  const ratio = Math.max(0, ft.life / ft.maxLife);
  ctx.font = fontOf(baseFontPx);
  const measured = ctx.measureText(ft.text).width;
  const fontPx = Math.max(MIN_PLATE_FONT_PX, Math.floor(baseFontPx * Math.min(1, maxWidth / Math.max(1, measured))));
  const textWidth = Math.min(maxWidth, (measured * fontPx) / baseFontPx);
  const rect = place(textWidth + 18, fontPx + 10);
  const cx = (rect.left + rect.right) * 0.5;

  const fade = Math.min(1, ratio * 3.2, (1 - ratio) * 12 + 0.35);
  ctx.globalAlpha = fade * 0.78;
  ctx.fillStyle = plateColor;
  ctx.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
  ctx.globalAlpha = fade;
  ctx.fillStyle = ft.color;
  ctx.fillRect(rect.left, rect.top, 3, rect.bottom - rect.top);
  ctx.fillRect(rect.right - 3, rect.top, 3, rect.bottom - rect.top);
  ctx.font = fontOf(fontPx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  const baseline = rect.bottom - 5 - fontPx * 0.16;
  ctx.strokeText(ft.text, cx, baseline, maxWidth);
  ctx.fillText(ft.text, cx, baseline, maxWidth);
}

/**
 * Floating texts by category, drawn back to front: rewards, damage, the callout lane, then warnings.
 * Must be called inside the camera transform; the lane and the warnings are laid out in screen
 * space, so a warning raised off-screen is pulled to the nearest visible edge.
 */
export function drawFloatingTexts(ctx: CanvasRenderingContext2D, world: World, view: FloatingTextView): void {
  let callout: FloatingTextEntity | null = null;
  const warnings: FloatingTextEntity[] = [];

  ctx.save();
  ctx.textAlign = 'center';
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'reward') drawWorldText(ctx, ft);
  });
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'damage') drawWorldText(ctx, ft);
    else if (ft.category === 'warning') warnings.push(ft);
    else if (ft.category === 'callout' && !ft.queued) callout = ft;
  });

  if (!callout && warnings.length === 0) {
    ctx.restore();
    return;
  }

  const camera = warnings.length > 0 ? ctx.getTransform() : null;
  const { dpr, viewportWidth: vw, viewportHeight: vh } = view;
  const plateColor = getPalette(world.room.biomeId).world;
  const laneY = getCalloutLaneY(vw, vh);
  const isPortrait = vh > vw;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (callout) {
    // Landscape phones and desktops keep the side HUD (radio, sticks, buttons) free.
    const maxWidth = isPortrait ? vw - EDGE_MARGIN_PX * 4 : vw * 0.46;
    drawPlate(ctx, callout, plateColor, (w, h) => ({
      left: (vw - w) * 0.5, right: (vw + w) * 0.5, top: laneY - h, bottom: laneY,
    }), vw <= 820 ? 13 : 15, maxWidth);
  }

  if (!camera) {
    ctx.restore();
    return;
  }
  const placed: ScreenRect[] = [];
  const topLimit = Math.min(96, vh * 0.16);
  for (const ft of warnings) {
    const sx = (camera.a * ft.x + camera.c * ft.y + camera.e) / dpr;
    const sy = (camera.b * ft.x + camera.d * ft.y + camera.f) / dpr;
    drawPlate(ctx, ft, plateColor, (w, h) => {
      const half = w * 0.5;
      const cx = Math.max(EDGE_MARGIN_PX + half, Math.min(vw - EDGE_MARGIN_PX - half, sx));
      let top = Math.max(topLimit, Math.min(laneY - h * 2 - 8, sy - h));
      for (const other of placed) {
        const overlaps = cx - half < other.right && cx + half > other.left && top < other.bottom && top + h > other.top;
        if (overlaps) top = other.bottom + 3;
      }
      const rect = { left: cx - half, right: cx + half, top, bottom: top + h };
      placed.push(rect);
      return rect;
    }, Math.round((vw <= 820 ? 13 : 15) * Math.max(1, ft.scale)), vw - EDGE_MARGIN_PX * 4);
  }
  ctx.restore();
}
