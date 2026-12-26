import type { EnemyEntity } from '../../core/types';
import type { BodyPart } from '../atlas/bakedBody';
import { INK } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';

/**
 * Juggernaut Acorazado (`bulwark`):
 * Heavy armored colossus with broad brutalist pauldrons, stomping boots,
 * glowing chest boiler-core furnace, and a notched riveted metal riot shield
 * that rotates smoothly toward the player.
 */
export function drawBulwarkArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
  part?: BodyPart,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 36);
  const steel = isHitFlash ? '#ffffff' : '#3a404f';
  const stomp = Math.sin(clock * 7.5 + e.id) * 3.5;
  const charging = e.attackState === 'windup' || e.attackState === 'active';

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;

  if (part !== 'weapon') {
    // Heavy stomping iron greaves
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1d2029';
    ctx.fillRect(-r * 0.62, r * 0.46 + stomp * 0.5, r * 0.44, r * 0.56);
    ctx.strokeRect(-r * 0.62, r * 0.46 + stomp * 0.5, r * 0.44, r * 0.56);
    ctx.fillRect(r * 0.18, r * 0.46 - stomp * 0.5, r * 0.44, r * 0.56);
    ctx.strokeRect(r * 0.18, r * 0.46 - stomp * 0.5, r * 0.44, r * 0.56);

    // Massive brutalist shoulder pauldrons
    for (const side of [-1, 1]) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(side * (r * 0.5), -r * 0.86);
      ctx.lineTo(side * (r * 1.22), -r * 0.56);
      ctx.lineTo(side * (r * 1.18), r * 0.2);
      ctx.lineTo(side * (r * 0.62), r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (!isHitFlash) {
        ctx.fillStyle = light;
        ctx.fillRect(side > 0 ? r * 0.62 : -r * 1.12, -r * 0.66, r * 0.48, 5);
      }
    }

    // Broad armored chest block
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, -r * 0.82);
    ctx.lineTo(r * 0.78, -r * 0.82);
    ctx.lineTo(r * 0.86, r * 0.62);
    ctx.lineTo(-r * 0.86, r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      // Furnace boiler grate core in chest
      const glow = 0.75 + 0.25 * Math.sin(clock * (charging ? 15 : 7.5));
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.36, -r * 0.14, r * 0.72, r * 0.56);
      ctx.fillStyle = charging ? '#fde047' : '#ea580c';
      ctx.globalAlpha = glow;
      ctx.fillRect(-r * 0.28, -r * 0.06, r * 0.56, r * 0.4);
      ctx.globalAlpha = 1;
      // Iron furnace bars
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.1, -r * 0.12, 2.5, r * 0.52);
      ctx.fillRect(r * 0.1 - 2.5, -r * 0.12, 2.5, r * 0.52);

      // Recessed iron helm visor slit
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.44, -r * 0.68, r * 0.88, 7.5);
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(-r * 0.28, -r * 0.65, 6, 3.2);
      ctx.fillRect(r * 0.28 - 6, -r * 0.65, 6, 3.2);
    }
  }
  if (part === 'body') return;

  // Heavy physical frontal metal shield with notches & rivets rotating toward player
  ctx.save();
  ctx.rotate(lookAng);
  const sx = r * 0.78 + (e.attackState === 'active' ? 5 : 0);
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(sx + 6, -r * 0.86);
  ctx.lineTo(sx + 12, -r * 0.54);
  ctx.lineTo(sx + 8, -r * 0.22); // battle notch
  ctx.lineTo(sx + 12, r * 0.54);
  ctx.lineTo(sx + 6, r * 0.86);
  ctx.lineTo(sx - 4, r * 0.76);
  ctx.lineTo(sx - 4, -r * 0.76);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = '#dad5c7';
    ctx.fillRect(sx + 5, -r * 0.64, 3, r * 1.28);
    // Shield rivets
    ctx.fillStyle = '#c9973e';
    ctx.fillRect(sx - 1, -r * 0.55, 3, 3);
    ctx.fillRect(sx - 1, 0, 3, 3);
    ctx.fillRect(sx - 1, r * 0.55 - 3, 3, 3);
  }
  ctx.restore();
}

/**
 * Acólito de Fase (`blinker`):
 * Floating occult figure with split geometric robe tails, rotating rune-halo collar
 * behind the hooded head, and an extended runic channeling staff aimed at the target.
 */
export function drawBlinkerArticulated(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -56);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 44);
  const floatWave = Math.sin(clock * 7 + e.id) * 3.5;
  const channeling = e.attackState === 'windup';

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;

  // Rotating broken metallic rune-halo behind the head
  ctx.save();
  ctx.translate(0, -r * 0.52);
  ctx.rotate(clock * (channeling ? 4.8 : 1.1) + e.id);
  for (let s = 0; s < 4; s++) {
    const a0 = (s * Math.PI) / 2 + 0.22;
    const a1 = ((s + 1) * Math.PI) / 2 - 0.22;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, a0, a1);
    ctx.stroke();
    ctx.strokeStyle = isHitFlash ? '#ffffff' : channeling ? '#f472b6' : '#c9973e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  // Floating split geometric robe panels
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  for (const side of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(side * (r * 0.14), -r * 0.22);
    ctx.lineTo(side * (r * 0.78), -r * 0.05);
    ctx.lineTo(side * (r * 0.64) + side * floatWave * 0.35, r * 1.02);
    ctx.lineTo(side * (r * 0.14) + side * floatWave * 0.2, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Sculpted upper torso & cowl
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.18);
  ctx.lineTo(r * 0.66, -r * 0.36);
  ctx.lineTo(r * 0.5, r * 0.32);
  ctx.lineTo(0, r * 0.16);
  ctx.lineTo(-r * 0.5, r * 0.32);
  ctx.lineTo(-r * 0.66, -r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.06);
    ctx.lineTo(r * 0.42, -r * 0.42);
    ctx.lineTo(-r * 0.42, -r * 0.42);
    ctx.closePath();
    ctx.fill();

    // Recessed shadow hood face + glowing twin phase eyes
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.lineTo(r * 0.34, -r * 0.18);
    ctx.lineTo(-r * 0.34, -r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = channeling ? '#fef08a' : '#f472b6';
    ctx.fillRect(-5, -r * 0.44, 3.6, 2.8);
    ctx.fillRect(1.4, -r * 0.44, 3.6, 2.8);
  }

  // Channeling runic staff / hand extended toward player
  ctx.save();
  ctx.rotate(lookAng);
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#262936';
  ctx.fillRect(r * 0.25, 3, r * 1.12, 4);
  ctx.strokeRect(r * 0.25, 3, r * 1.12, 4);
  const orbR = channeling ? 5.8 + Math.sin(clock * 24) * 1.4 : 4;
  ctx.fillStyle = isHitFlash ? '#ffffff' : channeling ? '#fef08a' : '#ec4899';
  ctx.beginPath();
  ctx.arc(r * 1.44, 5, orbR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
