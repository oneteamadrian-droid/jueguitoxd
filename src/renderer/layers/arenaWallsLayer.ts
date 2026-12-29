import type { AestheticThemeConfig, BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import { drawMonumentalExitGate25D } from '../depth/allBiomesMonumental25D';

/**
 * Imposing sculpted 2.5D exit archway with stepped stanchions, heavy lintel, floor threshold plate,
 * portcullis bars while locked, and bold state-reactive emissive status beacons across all 5 biomes.
 */
export function drawExitGate(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  theme: AestheticThemeConfig,
  pulseClock: number,
): void {
  drawMonumentalExitGate25D(ctx, world.room, palette, theme, pulseClock);
}
