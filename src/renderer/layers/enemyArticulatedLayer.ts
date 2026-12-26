import type { EnemyEntity } from '../../core/types';
import { drawBlinkerArticulated } from './enemyArticulatedHeavy';
import { drawArcWeaver, drawChronoBulwark } from './enemyArticulatedMissing';
import { drawCensorArticulated, drawMortarArticulated } from './enemyArticulatedSpecials';
import {
  drawAegisWardenArticulated,
  drawHarrierArticulated,
  drawRiftWeaverArticulated,
} from './enemyArticulatedTactical';

/** Live body of the enemies that have no painted figure yet (they belong to later acts), without elite gear. */
export function drawArticulatedBody(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  toPlayerX: number,
  toPlayerY: number,
  pulseClock: number,
  isHitFlash = false,
): void {
  const lookAng = Math.atan2(toPlayerY, toPlayerX);
  switch (e.archetype) {
    case 'blinker': drawBlinkerArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash); return;
    case 'mortar': drawMortarArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash); return;
    case 'censor': drawCensorArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash); return;
    case 'aegis_warden': drawAegisWardenArticulated(ctx, e, fill, pulseClock, isHitFlash); return;
    case 'rift_weaver': drawRiftWeaverArticulated(ctx, e, fill, lookAng, pulseClock, isHitFlash); return;
    case 'harrier': drawHarrierArticulated(ctx, e, fill, pulseClock, isHitFlash); return;
    case 'arc_weaver': drawArcWeaver(ctx, e, fill, lookAng, pulseClock, isHitFlash); return;
    case 'chrono_bulwark': drawChronoBulwark(ctx, e, fill, pulseClock, isHitFlash); return;
    default: return;
  }
}
