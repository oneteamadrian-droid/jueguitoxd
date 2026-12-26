/** The hero as two atlas bodies: the armoured body, and the held weapon turning on top of it. */
import type { WeaponId } from '../../core/types';
import { WEAPON_META_MAP } from '../../data/weapons';
import { drawCharacterSprite, type CharacterRenderParams } from '../CharacterSprite';
import { drawHeldWeaponSprite, isAnimatedWeapon } from '../weaponSprites';
import { drawBakedBody, type BodyPlacement } from './actorAtlas';
import { queueLiveActor } from './actorFrameQueue';
import { STANDARD_CELL, TURNING_CELL, type BakedBody } from './bakedBody';

/** Every motion of `CharacterSprite` is a multiple of this one (rad/s), so the loop has no seam. */
const HERO_LOOP_RAD = 6.2;
const WEAPON_LOOP_RAD = 14;
/** White over the body on a hit: strong, but the visor still reads. */
const HERO_FLASH = 0.9;

const PLAIN = { hitFlash: false, showWeapon: false, recoilKick: 0 } as const;

function describeHero(p: CharacterRenderParams): BakedBody<CharacterRenderParams> {
  const a = p.appearance;
  const state = `${p.dashing ? 'd' : ''}${p.hyperReflex ? 'h' : ''}`;
  return {
    key: `hero|${a.helmet}|${a.backGear}|${a.shoulderStyle}|${a.armorColor}|${a.visorColor}|${p.classId ?? ''}|${state}`,
    cell: STANDARD_CELL,
    frames: 12,
    loopSec: (Math.PI * 2) / HERO_LOOP_RAD,
    facings: 8,
    glow: p.dashing || a.armorColor === a.visorColor ? [] : [a.visorColor],
    paint: (ctx, params, clock, aimAngle) => drawCharacterSprite(ctx, { ...params, ...PLAIN, clock, aimAngle }),
  };
}

interface WeaponPicture {
  readonly weapon: WeaponId;
  readonly visorGlow: string;
}

function describeWeapon({ weapon, visorGlow }: WeaponPicture): BakedBody<WeaponPicture> {
  return {
    key: `weapon|${weapon}|${visorGlow}`,
    cell: TURNING_CELL,
    frames: isAnimatedWeapon(weapon) ? 8 : 1,
    loopSec: (Math.PI * 2) / WEAPON_LOOP_RAD,
    facings: 12,
    turnsWhole: true,
    glow: [WEAPON_META_MAP[weapon]?.color ?? visorGlow],
    paint: (ctx, picture, clock, aimAngle) => {
      ctx.rotate(aimAngle);
      drawHeldWeaponSprite(ctx, picture.weapon, picture.visorGlow, clock, 0);
    },
  };
}

/** Draws the hero at the origin of `ctx`, which is already squashed. `actor` is the player entity. */
export function drawHeroBody(
  ctx: CanvasRenderingContext2D, params: CharacterRenderParams, actor: object, radius: number,
  place: Omit<BodyPlacement, 'facing' | 'flash' | 'clock'>,
): void {
  const { clock, aimAngle, hitFlash } = params;
  const baked = drawBakedBody(ctx, describeHero(params), params, actor, { ...place, clock, facing: aimAngle, flash: hitFlash ? HERO_FLASH : 0 });
  if (!baked) {
    drawCharacterSprite(ctx, params);
    queueLiveActor(place.x, place.y, radius * 1.65);
    return;
  }
  const kick = Math.max(-4, Math.min(12, params.recoilKick ?? 0));
  const kickX = -Math.cos(aimAngle) * kick;
  const kickY = -Math.sin(aimAngle) * kick;
  const picture: WeaponPicture = { weapon: params.activeWeapon, visorGlow: params.hyperReflex ? '#e5dfd2' : params.appearance.visorColor };
  ctx.save();
  ctx.translate(kickX, kickY);
  const at = { ...place, x: place.x + kickX * place.scaleX, y: place.y + kickY * place.scaleY, clock, facing: aimAngle };
  const weaponBaked = drawBakedBody(ctx, describeWeapon(picture), picture, actor, at);
  ctx.restore();
  if (!weaponBaked) {
    ctx.save();
    ctx.rotate(aimAngle);
    drawHeldWeaponSprite(ctx, params.activeWeapon, picture.visorGlow, clock, params.recoilKick);
    ctx.restore();
  }
}
