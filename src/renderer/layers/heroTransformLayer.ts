import type { PlayerEntity } from '../../core/types';
import type { HeroVisualProfile } from '../../data/relics';
import { compactAround, FOOT_RATIO } from '../atlas/compactActor';
import { HERO_GRIP_Y, HERO_HEAD_Y, HERO_SHOULDER_Y } from '../figures/heroFigure';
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
    ctx.lineWidth = 2.4;
    compactAround(ctx, 0, feet);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 8, feet + HERO_SHOULDER_Y + 3);
      ctx.rotate(side * (0.28 + flap));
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
    ctx.translate(0, feet + HERO_HEAD_Y);
    ctx.rotate(clock * 1.4);
    for (let q = 0; q < 4; q++) {
      const a0 = q * Math.PI * 0.5 + 0.25;
      const a1 = (q + 1) * Math.PI * 0.5 - 0.25;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, a0, a1);
      ctx.stroke();
      ctx.strokeStyle = traits.accentColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Draws Relics 2.0 visible hero transformations in front of the hero:
 * - Curved obsidian/crimson demonic horns on the helmet
 * - Held barbed crystalline Aguijoneador Óseo (`stinger`) carbine when active
 */
export function drawHeroTransformFront(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  traits: HeroVisualProfile,
  clock: number,
): void {
  const feet = p.radius * FOOT_RATIO;
  // 1. Curved grimdark horns atop helmet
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

  // 2. Held Stinger Carbine (Aguijoneador Óseo) with glowing crystalline bone spines
  if (p.activeWeapon === 'stinger') {
    const facingLeft = Math.cos(p.aimAngle) < 0;
    const pulse = 0.75 + 0.25 * Math.sin(clock * 12);
    ctx.save();
    compactAround(ctx, 0, feet);
    ctx.translate(0, feet + HERO_GRIP_Y);
    ctx.rotate(p.aimAngle);
    if (facingLeft) ctx.scale(1, -1);
    const kick = -p.recoilKick * 0.7;
    ctx.translate(8 + kick, 0);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    // Curved dark bone-steel receiver
    ctx.fillStyle = '#2b2235';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(15, -5.5);
    ctx.lineTo(22, -1.5);
    ctx.lineTo(19, 4);
    ctx.lineTo(-4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing dorsal crystal needle magazine (3 barbed spikes)
    ctx.fillStyle = '#e879f9';
    ctx.globalAlpha = pulse;
    for (let s = 0; s < 3; s++) {
      const sx = 2 + s * 5;
      ctx.beginPath();
      ctx.moveTo(sx, -4.5);
      ctx.lineTo(sx + 2.5, -11.5);
      ctx.lineTo(sx + 4.5, -4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Bright bone muzzle emitter tip
    ctx.fillStyle = '#f5d0fe';
    ctx.fillRect(19, -2, 4.5, 3.6);
    ctx.restore();
  }
}
