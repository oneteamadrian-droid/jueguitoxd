/**
 * Combat door sign: what the player reads from across the room to choose between two doors.
 * Reward text sits next to the medallion; a mutated room adds a warning plate on the medallion's
 * corner plus its danger tag. Always visible, never gated behind the proximity tooltip.
 */
import type { BiomeId } from '../../core/types';
import type { PhysicalRouteDoor } from '../../core/world/runDoors';
import { ROOM_MUTATOR_MAP } from '../../data/encounters';
import { getPalette } from '../../data/visualPalette';

export const COMBAT_DOOR_MEDALLION_RADIUS = 20;
const TAG_HEIGHT = 19;

function drawTag(
  ctx: CanvasRenderingContext2D,
  door: PhysicalRouteDoor,
  text: string,
  mx: number,
  y: number,
  colors: { text: string; border: string; background: string },
): void {
  ctx.font = 'bold 13px monospace';
  const w = ctx.measureText(text).width + 14;
  // Side doors grow inward so the text never runs into the wall.
  const x =
    door.direction === 'east'
      ? mx + COMBAT_DOOR_MEDALLION_RADIUS - w
      : door.direction === 'west'
        ? mx - COMBAT_DOOR_MEDALLION_RADIUS
        : mx - w * 0.5;
  ctx.fillStyle = colors.background;
  ctx.fillRect(x, y - TAG_HEIGHT * 0.5, w, TAG_HEIGHT);
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x, y - TAG_HEIGHT * 0.5, w, TAG_HEIGHT);
  ctx.fillStyle = colors.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w * 0.5, y + 0.5);
}

/** Draws the reward tag and, for mutated rooms, the warning plate and danger tag around a medallion at (mx, my). */
export function drawCombatDoorSign(
  ctx: CanvasRenderingContext2D,
  door: PhysicalRouteDoor,
  biomeId: BiomeId,
  mx: number,
  my: number,
): void {
  if (!door.rewardLabel) return;
  const palette = getPalette(biomeId);
  const r = COMBAT_DOOR_MEDALLION_RADIUS;
  const stackDir = door.direction === 'south' ? -1 : 1;
  const firstY = my + (stackDir > 0 ? r + 24 : -(r + 18));

  ctx.save();
  // Light text on dark / dark text on solid color: both stay readable once the hybrid lighting darkens the wall.
  drawTag(ctx, door, door.rewardLabel, mx, firstY, {
    text: palette.danger,
    border: door.accentColor,
    background: palette.world,
  });

  if (door.mutatorId) {
    const mutator = ROOM_MUTATOR_MAP[door.mutatorId];
    drawTag(ctx, door, `⚠ ${mutator.doorTag}`, mx, firstY + stackDir * (TAG_HEIGHT + 3), {
      text: palette.world,
      border: mutator.accentColor,
      background: mutator.accentColor,
    });

    const bx = mx + r * 0.85;
    const by = my - r * 0.7;
    ctx.beginPath();
    ctx.moveTo(bx, by - 14);
    ctx.lineTo(bx + 14, by + 10);
    ctx.lineTo(bx - 14, by + 10);
    ctx.closePath();
    ctx.fillStyle = mutator.accentColor;
    ctx.fill();
    ctx.strokeStyle = palette.world;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.world;
    ctx.fillText(mutator.icon, bx, by + 2.5);
  }
  ctx.restore();
}
