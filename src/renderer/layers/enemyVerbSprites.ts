/**
 * Articulated Comic-Ink Silhouettes for the 6 High-Verb Enemy Archetypes:
 * - aegis_lancer (Baluarte), rift_siphon (Canalizador), cinder_mortar (Artillero),
 *   phase_stalker (Cazador), null_sentinel (Supresor), volatile_husk (Disruptor).
 */
import type { EnemyEntity } from '../../core/types';
import { INK } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';

export function drawNewVerbArchetypeSprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): boolean {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -48);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 42);

  if (e.archetype === 'aegis_lancer') {
    ctx.save();
    ctx.rotate(e.verbState?.shieldFacingAngle ?? e.angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    // Heavy phalanx shoulders + forward charging lance
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.72);
    ctx.lineTo(r * 0.62, -r * 0.88);
    ctx.lineTo(r * 0.92, 0);
    ctx.lineTo(r * 0.62, r * 0.88);
    ctx.lineTo(-r * 0.85, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forward pneumatic lance spear
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(r * 0.4, -4);
    ctx.lineTo(r * 1.55, 0);
    ctx.lineTo(r * 0.4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.fillRect(-r * 0.48, -r * 0.48, r * 0.88, r * 0.96);
    ctx.strokeRect(-r * 0.48, -r * 0.48, r * 0.88, r * 0.96);
    ctx.restore();
    return true;
  }

  if (e.archetype === 'rift_siphon') {
    const bob = Math.sin(clock * 8 + e.id) * 2.5;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.2 + bob);
    ctx.lineTo(r * 0.86, 0);
    ctx.lineTo(0, r * 1.15);
    ctx.lineTo(-r * 0.86, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isHitFlash ? '#ffffff' : '#a855f7';
    ctx.beginPath();
    ctx.arc(0, bob * 0.4, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(Math.cos(lookAng) * 3, Math.sin(lookAng) * 3, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }

  if (e.archetype === 'cinder_mortar') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = dark;
    ctx.fillRect(-r * 0.82, -r * 0.68, r * 1.64, r * 1.36);
    ctx.strokeRect(-r * 0.82, -r * 0.68, r * 1.64, r * 1.36);
    ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return true;
  }

  if (e.archetype === 'phase_stalker') {
    const phased = (e.verbState?.phasedTimer ?? 0) > 0;
    ctx.save();
    if (phased) ctx.globalAlpha = 0.28;
    ctx.rotate(e.angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(r * 1.3, 0);
    ctx.lineTo(-r * 0.72, -r * 0.92);
    ctx.lineTo(-r * 0.32, 0);
    ctx.lineTo(-r * 0.72, r * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHitFlash ? '#ffffff' : light;
    ctx.fillRect(r * 0.1, -2.5, r * 0.72, 5);
    ctx.restore();
    return true;
  }

  if (e.archetype === 'null_sentinel') {
    const spin = clock * 2.2 + e.id;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillStyle = dark;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = spin + (k * Math.PI) / 3;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return true;
  }

  if (e.archetype === 'volatile_husk') {
    const primed = (e.verbState?.primedBlastTimer ?? 0) > 0;
    const pulse = primed ? 1 + Math.sin(clock * 32) * 0.16 : 1;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.fillStyle = primed ? '#d92638' : isHitFlash ? '#ffffff' : fill;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = primed ? '#fef08a' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return true;
  }

  return false;
}
