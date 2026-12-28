import type { EnemyEntity } from '../../core/types';
import { getBossConfig } from '../../data/bosses';
import { traceRegularPolygon } from './bossSilhouettesLayer';

/** The dome of a boss that changes phase and cannot be hurt. Its attacks are marked by `unifiedTelegraphLayer`. */
export function drawBossPhaseDome(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  drawX: number,
  drawY: number,
  pulseClock: number,
): void {
  if (e.phaseTransitionTimer <= 0) return;
  ctx.save();
  ctx.translate(drawX, drawY);
  ctx.strokeStyle = getBossConfig(e.bossArchetype).sigilColor;
  ctx.lineWidth = 1.8;
  traceRegularPolygon(ctx, 8, e.radius + 26 + Math.sin(pulseClock * 18) * 3.5, pulseClock * 2.2);
  ctx.stroke();
  ctx.restore();
}
