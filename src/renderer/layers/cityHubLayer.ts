/**
 * Thin facade for the Navigable City-Hub 2.5D Renderer.
 * Delegates monumental 2.5D architecture baking, volumetric lighting, stations,
 * and footY Y-sorting to `src/renderer/depth/cityHubDepth25D.ts`.
 */
import type { World } from '../../core/World';
import { drawCityHubWorld25D } from '../depth/cityHubDepth25D';

export function drawCityHubWorld(
  ctx: CanvasRenderingContext2D,
  world: World,
  clock: number,
  alpha = 1,
): void {
  drawCityHubWorld25D(ctx, world, alpha, clock);
}
