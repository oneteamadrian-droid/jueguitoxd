import { ARENA_CONFIG, type AestheticThemeConfig, type BiomePalette } from '../../core/config';
import type { World } from '../../core/World';
import {
  drawMonumentalExitGate25D,
  drawMonumentalPerimeterWalls25D,
  drawMonumentalWallBlock25D,
} from '../depth/allBiomesMonumental25D';
import { getRoomArchitectureDescriptor } from '../depth/biomeArchitectureBake';

/**
 * Renders 3-plane monumental 2.5D perimeter walls & non-square cutout blocks across all 5 biomes
 * with stepped buttresses, chamfered pilasters, specular cornices, and zero flat INK box borders.
 */
export function drawWallsAndBlocks(
  ctx: CanvasRenderingContext2D,
  world: World,
  palette: BiomePalette,
  _theme: AestheticThemeConfig,
): void {
  const { width, height, wallBlocks, biomeId } = world.room;
  const w = ARENA_CONFIG.wallThickness;
  const parapetH = Math.max(18, w - 18);
  const frontWallH = w - parapetH;
  const desc = getRoomArchitectureDescriptor(world.room);
  const techAccent =
    biomeId === 'tech' && (desc.theme === 'tech_maintenance_bay' || desc.theme === 'tech_outskirts_gate')
      ? '#fbbf24'
      : '#67e8f9';

  drawMonumentalPerimeterWalls25D(ctx, world.room, desc, parapetH, frontWallH);
  for (let i = 0; i < wallBlocks.length; i++) {
    drawMonumentalWallBlock25D(ctx, wallBlocks[i], width, height, w, biomeId, palette, techAccent);
  }
}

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
