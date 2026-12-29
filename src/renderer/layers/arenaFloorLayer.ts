import type { World } from '../../core/World';
import { drawOrganicBiomeTraps } from './biomeTrapsLayer';
import { drawPhysicalFloorDecal } from './combatScarsUtil';

export function drawFloorDecals(ctx: CanvasRenderingContext2D, world: World, pulseClock = 0): void {
  const isTech = world.room.biomeId === 'tech';
  for (let i = 0; i < world.floorDecals.length; i++) {
    drawPhysicalFloorDecal(ctx, world.floorDecals[i], pulseClock, isTech);
  }
}

export function drawBiomeTraps(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock = 0,
): void {
  drawOrganicBiomeTraps(ctx, world, pulseClock);
}
