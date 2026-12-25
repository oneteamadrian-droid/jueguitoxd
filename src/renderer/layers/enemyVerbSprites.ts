/**
 * Articulated, Animated Silhouettes for High-Verb & Extended Enemy Archetypes.
 * Delegates to `resonantesLayer.ts` and `enemyArticulatedMissing.ts` so zero archetypes fall back to static polygons.
 */
import type { EnemyEntity } from '../../core/types';
import { drawMissingArticulatedEnemy } from './enemyArticulatedMissing';
import { drawResonanteEnemy } from './resonantesLayer';

export function drawNewVerbArchetypeSprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): boolean {
  if (drawResonanteEnemy(ctx, e, fill, lookAng, clock, isHitFlash)) return true;
  return drawMissingArticulatedEnemy(ctx, e, fill, lookAng, clock, isHitFlash);
}
