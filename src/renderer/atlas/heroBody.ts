/** The hero on the actor atlas: which pose the player is in and how the menu previews the same figure. */
import type { PlayerEntity } from '../../core/types';
import { heroFigure, heroLookKey } from '../figures/heroFigure';
import type { HeroLook } from '../figures/heroGear';
import { HURT_HP_RATIO, walkPose, type PoseState } from '../figures/figurePose';
import { composeFigure, drawFigure, type FigureDraw } from './figureBodies';

/** Seen this close, the contour that separates the hero from a dark room would look like a sticker. */
const MENU_RIM = { rimWidth: 0.7, rimShade: 0.7 } as const;
/** White over the body on a hit: strong, but the visor still reads. */
const HERO_FLASH = 0.9;
/** World px of one step cycle. */
const STEP_CYCLE_PX = 116;
const STEP_CYCLE_SEC = 0.5;
export const HERO_FALL_SEC = 0.7;

/** When each hero was first seen at 0 HP. Only the picture needs it, so the simulation does not store it. */
const fallenAt = new WeakMap<PlayerEntity, number>();

/** What the body of the hero is doing, from its own timers. */
export function resolveHeroPose(p: PlayerEntity, clock: number): PoseState {
  if (p.hp <= 0) {
    let since = fallenAt.get(p);
    if (since === undefined || since > clock) fallenAt.set(p, since = clock);
    return { pose: 'fall', clock: Math.min(0.999, (clock - since) / HERO_FALL_SEC) };
  }
  fallenAt.delete(p);
  if (p.dashTimer > 0) return { pose: 'strike', clock: 0 };
  if (p.hitFlashTimer > 0) return { pose: 'hit', clock: 0.2 };
  if (p.weaponCharging) return { pose: 'charge', clock: Math.min(0.999, p.weaponCharge ?? 0) };
  const moving = Math.hypot(p.vx, p.vy) > 22;
  const pose = walkPose(moving, p.hp <= p.maxHp * HURT_HP_RATIO);
  return { pose, clock: moving ? (p.walkDistance / STEP_CYCLE_PX) * STEP_CYCLE_SEC : clock };
}

type HeroPlace = Pick<FigureDraw<HeroLook>, 'actor' | 'state' | 'facing' | 'radius' | 'x' | 'y' | 'scaleX' | 'scaleY' | 'kick'>;

function describe(look: HeroLook, place: HeroPlace, flash: number): FigureDraw<HeroLook> {
  return { ...place, figure: heroFigure(look), look, lookKey: heroLookKey(look, place.state.pose === 'fall'), flash };
}

/** Draws the hero at the origin of `ctx`, which is already squashed. `actor` is the player entity; `pale` washes the body. */
export function drawHeroBody(ctx: CanvasRenderingContext2D, look: HeroLook, place: HeroPlace, hit: boolean, pale = 0): void {
  drawFigure(ctx, describe(look, place, hit ? HERO_FLASH : pale));
}

/** The same hero for a menu: painted on `sheet`, without the atlas. `bare` leaves the hands empty, to see the clothes. */
export function composeHero(ctx: CanvasRenderingContext2D, sheet: HTMLCanvasElement, look: HeroLook, facing: number, clock: number, pixelsPerPx: number, bare = false): void {
  const place: HeroPlace = { actor: look, state: { pose: 'idle', clock }, facing, radius: 16, x: 0, y: 0, scaleX: 1, scaleY: 1 };
  const drawn = describe(look, place, 0);
  composeFigure(ctx, sheet, { ...drawn, bare, figure: { ...drawn.figure, pen: { ...drawn.figure.pen, ...MENU_RIM } } }, pixelsPerPx);
}
