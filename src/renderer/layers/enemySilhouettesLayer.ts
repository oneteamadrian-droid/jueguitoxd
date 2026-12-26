import type { EnemyEntity } from '../../core/types';
import { drawBossSilhouette } from './bossSilhouettesLayer';
import { drawElitePhysicalGear } from './enemyArticulatedGear';
import { drawArticulatedBody } from './enemyArticulatedLayer';

/**
 * Live heavy-ink enemy renderer, for bosses and for whatever the actor atlas does not hold (Darkest Dungeon / Hades / Hyper Light Drifter fusion).
 * Delegates stage bosses to `bossSilhouettesLayer` and all 9 normal archetypes to
 * multi-plane articulated sprites in `enemyArticulatedLayer` (zero flat single-color polygons).
 */
export function drawAggressiveEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
): void {
  if (e.archetype === 'boss') {
    drawBossSilhouette(ctx, e, fill, toPlayerX, toPlayerY, pulseClock, isHitFlash);
    return;
  }
  drawArticulatedBody(ctx, e, fill, toPlayerX, toPlayerY, pulseClock, isHitFlash);
  drawElitePhysicalGear(ctx, e, e.radius, pulseClock, isHitFlash);
}
