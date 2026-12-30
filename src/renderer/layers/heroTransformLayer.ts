import type { PlayerEntity } from '../../core/types';
import type { HeroVisualProfile } from '../../data/relics';
import { compactAround, FOOT_RATIO } from '../atlas/compactActor';
import { HERO_HEAD_Y, HERO_SHOULDER_Y } from '../figures/heroFigure';
import { INK } from './drawUtils';

/**
 * Draws Relics 2.0 visible hero transformations behind the hero:
 * - Trail ribbon when moving (elemental / void / blood)
 * - Articulated gothic wings (feathered/mechanical blades behind shoulders)
 * - Rotating broken runic halo behind helmet
 */
export function drawHeroTransformBack(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  traits: HeroVisualProfile,
  clock: number,
): void {
  const feet = p.radius * FOOT_RATIO;
  // 1. Kinetic relic ribbon trail behind moving hero
  if (traits.trail) {
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 45) {
      const ang = Math.atan2(p.vy, p.vx) + Math.PI;
      const len = Math.min(28, speed * 0.08);
      ctx.save();
      ctx.rotate(ang);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = traits.bulletTint ?? traits.accentColor;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // 2. Articulated gothic/cybernetic wings
  if (traits.wings) {
    const flap = Math.sin(clock * 9) * 0.16;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    compactAround(ctx, 0, feet);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 8, feet + HERO_SHOULDER_Y + 3);
      ctx.rotate(side * (flap - 0.12));
      // Past the widest shoulders and the tallest pack: what a relic does to the body is never under the clothes.
      ctx.scale(1.85, 1.85);
      ctx.fillStyle = traits.accentColor;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * 22, -14);
      ctx.lineTo(side * 16, -2);
      ctx.lineTo(side * 20, 4);
      ctx.lineTo(side * 11, 6);
      ctx.lineTo(0, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Rotating broken runic halo behind helmet
  if (traits.halo) {
    ctx.save();
    compactAround(ctx, 0, feet);
    ctx.translate(0, feet + HERO_HEAD_Y - 4);
    ctx.rotate(clock * 1.4);
    for (let q = 0; q < 4; q++) {
      const a0 = q * Math.PI * 0.5 + 0.25;
      const a1 = (q + 1) * Math.PI * 0.5 - 0.25;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(0, 0, 26, a0, a1);
      ctx.stroke();
      ctx.strokeStyle = traits.accentColor;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Draws Relics 2.0 visible hero transformations in front of the hero:
 * - Curved obsidian/crimson demonic horns on the helmet
 */
export function drawHeroTransformFront(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  traits: HeroVisualProfile,
): void {
  const feet = p.radius * FOOT_RATIO;
  // Curved grimdark horns atop helmet
  if (traits.horns) {
    ctx.save();
    ctx.fillStyle = traits.accentColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    compactAround(ctx, 0, feet);
    ctx.translate(1.5, feet + HERO_HEAD_Y + 9);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 5, -16);
      ctx.quadraticCurveTo(side * 14, -22, side * 12, -30);
      ctx.quadraticCurveTo(side * 9, -23, side * 2, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
