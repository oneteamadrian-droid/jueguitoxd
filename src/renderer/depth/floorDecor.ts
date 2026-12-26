/** Floor scenery at a lower voice than anything the player has to read: obstacles, pickups, hazards and threats. */
import { FLOOR_DECOR_ALPHA } from '../../data/combatReadability';

/**
 * Bakes decoration at `FLOOR_DECOR_ALPHA`, which pulls its lights and its darks towards the floor under it.
 * It is painted apart and copied once, so marks that overlap do not add up. Only for bakes: it creates a canvas.
 */
export function bakeFloorDecor(ctx: CanvasRenderingContext2D, width: number, height: number, paint: (target: CanvasRenderingContext2D) => void): void {
  const layer = typeof document === 'undefined' ? null : document.createElement('canvas');
  const target = layer?.getContext('2d');
  if (!layer || !target) {
    paint(ctx);
    return;
  }
  layer.width = Math.max(1, Math.round(width));
  layer.height = Math.max(1, Math.round(height));
  paint(target);
  ctx.save();
  ctx.globalAlpha = FLOOR_DECOR_ALPHA;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}
