/** Paints what follows you (`systems/follower.ts`): your boot prints, and you, without breath, light or name. */
import type { WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import { getFollowerWeapon, isFollowerVisible, type FollowerPrint } from '../../systems/follower';
import { drawHeroBody } from '../atlas/heroBody';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';

const PRINT_HEX = '#170f0e';
/** Too clean: the edges of the armour are the only thing that shines on it. */
const GLASS = 0.2;
/** Nobody looks from behind this visor. */
const BLIND_VISOR_HEX = '#23282b';
const STEP_CYCLE_PX = 116;

function drawPrint(ctx: CanvasRenderingContext2D, p: FollowerPrint): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1, 0.72);
  ctx.rotate(p.angle);
  ctx.fillStyle = PRINT_HEX;
  ctx.globalAlpha *= 0.74;
  ctx.beginPath();
  ctx.ellipse(3.5, 0, 6.6, 3.9, 0, 0, Math.PI * 2);
  ctx.ellipse(-6.5, p.left ? 0.5 : -0.5, 3.7, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface DoubleDraw {
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  readonly shown: number;
  readonly walkDistance: number;
  readonly moving: boolean;
  readonly striking: boolean;
  readonly weapon: WeaponId;
  readonly actor: object;
}

/** You, with your own armour and weapon, and nobody inside. */
export function drawDouble(ctx: CanvasRenderingContext2D, world: World, d: DoubleDraw): void {
  const { radius, classId } = world.player;
  const look = {
    appearance: { ...world.appearance, visorColor: BLIND_VISOR_HEX },
    classId: classId ?? world.rpgProfile.selectedClassId,
    weapon: d.weapon,
    dashing: d.striking,
  };
  const pose = d.striking ? 'strike' : d.moving ? 'move' : 'idle';
  const clock = d.moving && !d.striking ? (d.walkDistance / STEP_CYCLE_PX) * 0.5 : 0;
  ctx.save();
  ctx.globalAlpha *= d.shown;
  ctx.translate(d.x, d.y);
  drawAnchoredShadow(ctx, 0, radius * 0.96, radius * 1.18, radius * 0.46, 0, 0.78);
  drawHeroBody(ctx, look, { actor: d.actor, state: { pose, clock }, facing: d.facing, radius, x: d.x, y: d.y, scaleX: 1, scaleY: 1 }, false, GLASS);
  ctx.restore();
}

export function appendFollowerYSortItems(queue: YSortableItem[], world: World): void {
  const st = world.runtime.follower;
  if (!st || st.sectorId !== world.runtime.worldRegion?.activeSectorId) return;
  if (st.prints.length > 0) {
    const { prints } = st;
    queue.push({ footY: -1000, subLayer: SORT_SUBLAYER.rubble, stableId: 790, draw: (ctx) => prints.forEach((p) => drawPrint(ctx, p)) });
  }
  if (!isFollowerVisible(st)) return;
  const { x, y, dashSec } = st;
  const moving = Math.hypot(st.vx, st.vy) > 22;
  const double: DoubleDraw = { x, y, facing: st.facing, shown: st.shown, walkDistance: st.walkDistance, actor: st, moving, striking: dashSec > 0, weapon: getFollowerWeapon(st, world.player.activeWeapon) };
  queue.push({ footY: y + world.player.radius, subLayer: SORT_SUBLAYER.actor, stableId: 791, draw: (ctx) => drawDouble(ctx, world, double) });
}
