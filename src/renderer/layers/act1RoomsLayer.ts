/**
 * Act 1 recorded room props (Lía's door, battery switches, Ilsa's letter, Brun's storeroom), drawn once the room
 * is clear in both `hybrid` and `canvas`. Hold progress shows as a ring. Colors come from `visualPalette.ts`.
 */
import type { World } from '../../core/World';
import { ACT1_ROOM_RULES, ACT1_TEXTS } from '../../data/act1Rooms';
import { getPalette } from '../../data/visualPalette';
import type { Act1Prop } from '../../systems/act1RoomsSystem';
import { INK } from './drawUtils';

function holdSec(p: Act1Prop): number {
  if (p.kind === 'lia_door') return ACT1_ROOM_RULES.doorOpenSec;
  if (p.kind === 'battery_switch') return ACT1_ROOM_RULES.batterySwitchSec;
  return ACT1_ROOM_RULES.storeroomSec;
}

function drawHoldRing(ctx: CanvasRenderingContext2D, p: Act1Prop, color: string): void {
  if (p.hold <= 0 || p.done) return;
  const t = Math.min(1, p.hold / holdSec(p));
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, ACT1_ROOM_RULES.propReachPx - 8, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
  ctx.stroke();
}

function drawProp(ctx: CanvasRenderingContext2D, world: World, p: Act1Prop, clock: number): void {
  const pal = getPalette(world.room.biomeId);
  ctx.save();
  ctx.lineWidth = 2;
  if (p.kind === 'lia_door') {
    // A sealed side door; it stands ajar once opened.
    ctx.fillStyle = INK;
    ctx.strokeStyle = p.done ? pal.world : pal.ui;
    ctx.fillRect(p.x - 18, p.y - 30, 36, 52);
    ctx.strokeRect(p.x - 18, p.y - 30, 36, 52);
    if (!p.done) {
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(clock * 3);
      ctx.fillStyle = pal.ui;
      ctx.fillRect(p.x - 14, p.y + 18, 28, 3);
    }
  } else if (p.kind === 'battery_switch') {
    ctx.fillStyle = INK;
    ctx.strokeStyle = p.done ? pal.world : pal.danger;
    ctx.fillRect(p.x - 14, p.y - 16, 28, 32);
    ctx.strokeRect(p.x - 14, p.y - 16, 28, 32);
    ctx.strokeStyle = p.done ? pal.world : pal.ui;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 8);
    ctx.lineTo(p.x + (p.done ? -9 : 9), p.y - 10);
    ctx.stroke();
  } else if (p.kind === 'ilsa_letter') {
    if (!p.done) {
      ctx.fillStyle = pal.ui;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(p.x - 8, p.y - 5, 16, 10);
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(p.x - 8, p.y - 5);
      ctx.lineTo(p.x, p.y + 1);
      ctx.lineTo(p.x + 8, p.y - 5);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = INK;
    ctx.strokeStyle = pal.construct;
    ctx.fillRect(p.x - 22, p.y - 22, 44, 44);
    ctx.strokeRect(p.x - 22, p.y - 22, 44, 44);
    ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.ui;
    ctx.fillText(ACT1_TEXTS.storeroom, p.x, p.y - 28);
  }
  ctx.globalAlpha = 1;
  drawHoldRing(ctx, p, pal.ui);
  ctx.restore();
}

/** Draws the current room's revealed props. */
export function drawAct1RoomProps(ctx: CanvasRenderingContext2D, world: World, clock: number): void {
  const st = world.runtime.act1Rooms;
  if (!st || !st.propsRevealed) return;
  for (let i = 0; i < st.props.length; i++) drawProp(ctx, world, st.props[i], clock);
}
