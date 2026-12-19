import type { BiomeId, EnemyEntity } from '../../core/types';
import { drawBlueprintConstructBody } from './blueprintStylePrimitives';

/**
 * Architect Blueprint enemy renderer: delegates all normal & boss archetypes to
 * translucent-core geometric constructs with internal drafting lines and hit-flash snap.
 */
export function drawAggressiveEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
  biomeId: BiomeId = 'tech',
): void {
  drawBlueprintConstructBody(
    ctx,
    e,
    biomeId,
    fill || null,
    Math.atan2(toPlayerY, toPlayerX),
    pulseClock,
    isHitFlash,
  );
}
