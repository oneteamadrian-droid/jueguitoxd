/**
 * Articulated, Animated Silhouettes for High-Verb & Extended Enemy Archetypes.
 * Delegates to `enemyArticulatedMissing.ts` so zero archetypes fall back to static polygons.
 */
import type { EnemyEntity } from '../../core/types';
import { drawMissingArticulatedEnemy } from './enemyArticulatedMissing';

export function drawNewVerbArchetypeSprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): boolean {
  return drawMissingArticulatedEnemy(ctx, e, fill, lookAng, clock, isHitFlash);
}
