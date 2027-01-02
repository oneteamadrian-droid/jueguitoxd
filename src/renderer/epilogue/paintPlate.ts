/** Paints one plate of the epilogue: the still drawing once, and what moves alone at each frame. */
import type { PlateId } from '../../data/epilogue';
import { FIRST_PLATES, SUGAR_HAND } from './firstPlates';
import { PEOPLE_PLATES } from './peoplePlates';
import { PLATE_H, PLATE_W, put, type PlatePainting } from './plateKit';

export const PLATE_PAINTINGS: Readonly<Record<PlateId, PlatePainting>> = { ...FIRST_PLATES, ...PEOPLE_PLATES };

export interface PlateFrame {
  /** Stops at 0 for whoever asked for less motion. */
  readonly clock: number;
  /** The hand that looks for the sugar: 0 far, 1 there. */
  readonly reach: number;
  readonly found: boolean;
}

export function paintStillPlate(canvas: HTMLCanvasElement, id: PlateId): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = canvas.width / PLATE_W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, PLATE_W, PLATE_H);
  PLATE_PAINTINGS[id].still(ctx);
}

const HAND_FAR = { x: 610, y: 344 } as const;
const HAND_AT_BOWL = { x: 352, y: 262 } as const;
const HAND_AT_MUG = { x: 262, y: 250 } as const;

export function paintLivePlate(ctx: CanvasRenderingContext2D, still: HTMLCanvasElement, id: PlateId, frame: PlateFrame): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(still, 0, 0);
  const scale = still.width / PLATE_W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  PLATE_PAINTINGS[id].live?.(ctx, frame.clock);
  if (id !== 'relief_sugar') return;
  const [from, to] = frame.found ? [HAND_AT_BOWL, HAND_AT_MUG] : [HAND_FAR, HAND_AT_BOWL];
  // It does not know the table: it goes past, comes back and touches.
  const grope = frame.found ? 0 : Math.sin(frame.reach * 9) * 26 * (1 - frame.reach);
  put(ctx, SUGAR_HAND, { closed: frame.found }, from.x + (to.x - from.x) * frame.reach + grope, from.y + (to.y - from.y) * frame.reach, { scale: 2.3 });
}
