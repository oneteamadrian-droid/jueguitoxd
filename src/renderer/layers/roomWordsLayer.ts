/**
 * What can be read in a room: where a door leads, the name of a thing and what a scene asks for. It goes over the dark,
 * and the hybrid lighting keeps it too (`hybrid/combatMaskPass.ts`).
 */
import type { World } from '../../core/World';
import { drawEndingWords } from './endingsLayer';
import { drawDoorNames, drawRegionNames } from './regionObjectsLayer';
import { drawStoryLabels } from './storyMarkerLayer';

export function drawRoomWords(ctx: CanvasRenderingContext2D, world: World): void {
  if (!world.runtime.worldRegion || world.runtime.cityHub) return;
  drawDoorNames(ctx, world);
  drawRegionNames(ctx, world);
  drawStoryLabels(ctx, world);
  drawEndingWords(ctx, world);
}
