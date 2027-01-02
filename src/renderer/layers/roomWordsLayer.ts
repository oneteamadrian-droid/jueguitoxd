/**
 * What can be read in a room: where a door leads, the name of a thing and what a scene asks for. It goes over the dark,
 * and the hybrid lighting keeps it too (`hybrid/combatMaskPass.ts`).
 */
import type { World } from '../../core/World';
import { drawEndingWords } from './endingsLayer';
import { isStageFreezing } from '../../core/narrative/sceneDirector';
import { drawDoorNames, drawRegionNames } from './regionObjectsLayer';
import { drawLanternReading } from './companionLayer';
import { drawStoryLabels } from './storyMarkerLayer';

export function drawRoomWords(ctx: CanvasRenderingContext2D, world: World): void {
  // During a cinematic the only thing to read is what they say.
  if (!world.runtime.worldRegion || world.runtime.cityHub || isStageFreezing(world)) return;
  drawDoorNames(ctx, world);
  drawRegionNames(ctx, world);
  drawLanternReading(ctx, world);
  drawStoryLabels(ctx, world);
  drawEndingWords(ctx, world);
}
