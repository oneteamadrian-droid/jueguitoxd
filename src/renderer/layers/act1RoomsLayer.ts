/**
 * Act 1 recorded room props (Lía's door, battery switches, Ilsa's letter, Brun's storeroom), drawn once the room
 * is clear in both `hybrid` and `canvas`. Hold progress shows as a ring. Colors come from `visualPalette.ts`.
 */
import type { World } from '../../core/World';
import { ACT1_ROOM_RULES, ACT1_TEXTS } from '../../data/act1Rooms';
import { getPalette } from '../../data/visualPalette';
import { getActiveAct1RoomProps, type Act1Prop } from '../../systems/act1RoomsSystem';
import { figureTopPx, drawFigure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { BRUN, STOREROOM } from '../figures/brunFigure';
import type { PoseState } from '../figures/figurePose';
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

const STOREROOM_RADIUS = 14;

/** Closed, the door says nothing about who is behind it. Open, Brun is there or nobody has ever been. */
function drawStoreroom(ctx: CanvasRenderingContext2D, world: World, p: Act1Prop, labelColor: string, clock: number): void {
  const alive = Boolean(world.runtime.act1Rooms?.brunIsReal);
  const state = !p.done ? 'closed' : alive ? 'lived' : 'empty';
  const place = { state: { pose: 'idle', clock }, facing: 0, radius: STOREROOM_RADIUS, x: p.x, scaleX: 1, scaleY: 1, flash: 0 } as const;
  ctx.save();
  ctx.translate(p.x, p.y);
  drawAnchoredShadow(ctx, 0, 13, 50, 9, 0, 0.7);
  drawFigure(ctx, { ...place, y: p.y, figure: STOREROOM, look: { state }, lookKey: state, actor: STOREROOM });
  ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = labelColor;
  ctx.fillText(ACT1_TEXTS.storeroom, 0, -figureTopPx(STOREROOM, STOREROOM_RADIUS) - 6);
  ctx.restore();
  if (p.done && alive) drawBrun(ctx, p.x + 4, p.y + 9, false, clock);
}

/** Brun where he sits: against his crates in the storeroom, or at home with the ledger. */
export function drawBrun(ctx: CanvasRenderingContext2D, x: number, y: number, home: boolean, clock: number, pose: PoseState = { pose: 'idle', clock }): void {
  ctx.save();
  ctx.translate(x, y);
  drawAnchoredShadow(ctx, -2, BRUN.radius * 0.9, 31, 8, 0, 0.72);
  drawFigure(ctx, {
    figure: BRUN,
    look: { home },
    lookKey: home ? 'home' : '',
    actor: BRUN,
    state: pose,
    facing: 0,
    radius: BRUN.radius,
    x,
    y,
    scaleX: 1,
    scaleY: 1,
    flash: pose.pose === 'hit' && pose.clock < 0.5 ? 1 : 0,
  });
  ctx.restore();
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
  } else drawStoreroom(ctx, world, p, pal.ui, clock);
  ctx.globalAlpha = 1;
  drawHoldRing(ctx, p, pal.ui);
  ctx.restore();
}

/** One revealed prop of the current room. */
export function drawAct1RoomProp(ctx: CanvasRenderingContext2D, world: World, index: number, clock: number): void {
  const prop = getActiveAct1RoomProps(world)[index];
  if (prop) drawProp(ctx, world, prop, clock);
}
