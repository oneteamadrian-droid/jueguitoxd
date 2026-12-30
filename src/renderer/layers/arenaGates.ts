/** Doors of the rooms of a run: the same steel gate as the connected maps, set in the wall of the room. */
import { ARENA_CONFIG } from '../../core/config';
import type { ExitGate, RoomLayout } from '../../core/types';
import { GATE, type GateSide } from '../figures/props/gateProps';
import { drawRegionProp } from './regionPropDraw';
import { drawRitualSigil } from './sigilArt';

type DoorBox = Pick<ExitGate, 'x' | 'y' | 'width' | 'height' | 'direction'>;

const SIDE: Readonly<Record<ExitGate['direction'], GateSide>> = { north: 'n', south: 's', west: 'w', east: 'e' };
/** From the inner edge of the bottom wall to the threshold of its door. */
const SOUTH_SILL_PX = 40;
const CLEAR_HEX = { exit: '#e5dfd2', bonus: '#fde047' } as const;

export function drawArenaGate(ctx: CanvasRenderingContext2D, room: RoomLayout, door: DoorBox, open: boolean): void {
  const wall = ARENA_CONFIG.wallThickness;
  const side = SIDE[door.direction];
  const x = side === 'w' ? wall : side === 'e' ? room.width - wall : door.x + door.width / 2;
  const footY = side === 'n' ? wall + 4 : side === 's' ? room.height - wall + SOUTH_SILL_PX : door.y + door.height;
  drawRegionProp(ctx, GATE, { side, shut: !open }, `${side}${open ? 0 : 1}`, x, footY);
}

/** The only way out of a room without a choice of doors: once open, a sign on the floor says so. */
export function drawExitGate(ctx: CanvasRenderingContext2D, room: RoomLayout, pulseClock: number): void {
  const gate = room.exitGate;
  drawArenaGate(ctx, room, gate, gate.unlocked);
  if (!gate.unlocked) return;
  const out = { north: -Math.PI / 2, south: Math.PI / 2, east: 0, west: Math.PI }[gate.direction];
  const back = gate.direction === 'north' || gate.direction === 'south' ? gate.height / 2 + 26 : gate.width / 2 + 26;
  const x = gate.x + gate.width / 2 - Math.cos(out) * back;
  const y = gate.y + gate.height / 2 - Math.sin(out) * back;
  const color = room.isBonusRoom ? CLEAR_HEX.bonus : CLEAR_HEX.exit;
  const bob = Math.sin(pulseClock * 6.5) * 4;
  ctx.save();
  if (room.isBonusRoom || room.isBossRoom) {
    ctx.globalAlpha = 0.6;
    drawRitualSigil(ctx, x, y, 32, pulseClock * 0.9, color, 2);
  }
  ctx.globalAlpha = 0.9;
  ctx.translate(x + Math.cos(out) * bob, y + Math.sin(out) * bob);
  ctx.rotate(out);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
