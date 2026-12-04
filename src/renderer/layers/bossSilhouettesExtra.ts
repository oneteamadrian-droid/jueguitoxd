/**
 * High-contrast brutalist comic-ink silhouettes for the 6 additional bosses:
 * Obsidian Pendulum, Glass Sovereign, Cinder Seraph, Ashen Tyrant, Mithrix Colossus, Blight Matriarch.
 */
import type { EnemyEntity } from '../../core/types';
import type { BossArchetypeId } from '../../data/bosses';
import { traceRegularPolygon } from './bossSilhouettesLayer';

export function drawExtraBossSilhouette(
  ctx: CanvasRenderingContext2D,
  id: BossArchetypeId,
  e: EnemyEntity,
  accent: string,
  sigil: string,
  ex: number,
  ey: number,
  pulseClock: number,
  isHitFlash: boolean,
): boolean {
  const r = e.radius;

  if (id === 'obsidian_pendulum') {
    const swing = Math.sin(pulseClock * (3.2 + e.bossPhase * 1.4)) * 0.55;
    // Swinging obsidian guillotine crescent blade
    ctx.save();
    ctx.rotate(swing);
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#18181b';
    ctx.beginPath();
    ctx.arc(0, r * 0.4, r * 1.18, 0.25, Math.PI - 0.25);
    ctx.lineTo(0, r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Clockwork bezel chassis
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#27272a';
    traceRegularPolygon(ctx, 8, r * 0.96, pulseClock * 0.6);
    ctx.fill();
    ctx.stroke();

    if (!isHitFlash) {
      ctx.strokeStyle = sigil;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(pulseClock * 3) * r * 0.65, Math.sin(pulseClock * 3) * r * 0.65);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(-pulseClock * 1.2) * r * 0.45, Math.sin(-pulseClock * 1.2) * r * 0.45);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(ex * 0.6, ey * 0.6, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }

  if (id === 'glass_sovereign') {
    // Orbiting shattered prism mirror shards
    for (let i = 0; i < 6; i++) {
      const a = pulseClock * 1.3 + (i * Math.PI * 2) / 6;
      ctx.save();
      ctx.translate(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
      ctx.rotate(a);
      ctx.fillStyle = isHitFlash ? '#ffffff' : i % 2 === 0 ? '#0c4a6e' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -6);
      ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Faceted crystal crown core
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#082f49';
    traceRegularPolygon(ctx, 6, r * 1.0, Math.PI / 6);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.fillStyle = sigil;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.65);
      ctx.lineTo(r * 0.48, 0);
      ctx.lineTo(0, r * 0.65);
      ctx.lineTo(-r * 0.48, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#09090d';
      ctx.fillRect(-10 + ex, -4 + ey * 0.5, 20, 6);
    }
    return true;
  }

  if (id === 'cinder_seraph') {
    const flap = Math.sin(pulseClock * (7 + e.bossPhase * 2)) * 8;
    // Blazing jagged seraph wings
    ctx.fillStyle = isHitFlash ? '#ffffff' : accent;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -10);
      ctx.lineTo(side * (r * 1.55), -r * 0.95 + flap);
      ctx.lineTo(side * (r * 1.25), r * 0.1 + flap * 0.5);
      ctx.lineTo(side * (r * 1.42), r * 0.65);
      ctx.lineTo(side * 14, r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Armored halo body
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#29150b';
    traceRegularPolygon(ctx, 5, r * 0.94, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.strokeStyle = sigil;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = sigil;
      ctx.fillRect(-12 + ex, -10 + ey * 0.5, 24, 5);
    }
    return true;
  }

  if (id === 'ashen_tyrant') {
    // Hades-inspired horned underworld sovereign with crossed bident spear tips
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#2a0a0d';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 12, -r * 0.65);
      ctx.lineTo(side * (r * 1.15), -r * 1.28);
      ctx.lineTo(side * (r * 0.72), -r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1c0b0e';
    traceRegularPolygon(ctx, 6, r * 1.06, Math.PI / 6);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      // Burning laurel crown & crimson eyes
      ctx.strokeStyle = sigil;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -8, r * 0.62, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(-16 + ex, -10 + ey * 0.4, 11, 5);
      ctx.fillRect(5 + ex, -10 + ey * 0.4, 11, 5);
    }
    return true;
  }

  if (id === 'mithrix_colossus') {
    // RoR2-inspired tall horned lunar sentinel with heavy floating hammer crest
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.32);
    ctx.lineTo(r * 0.88, -r * 0.3);
    ctx.lineTo(r * 0.66, r * 1.05);
    ctx.lineTo(-r * 0.66, r * 1.05);
    ctx.lineTo(-r * 0.88, -r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lunar shoulder crescent blades
    ctx.fillStyle = isHitFlash ? '#ffffff' : accent;
    for (const side of [-1, 1]) {
      ctx.fillRect(side * r * 0.72 - 7, -r * 0.52, 14, r * 0.9);
      ctx.strokeRect(side * r * 0.72 - 7, -r * 0.52, 14, r * 0.9);
    }
    if (!isHitFlash) {
      ctx.fillStyle = '#09090d';
      ctx.beginPath();
      ctx.arc(0, -8, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sigil;
      ctx.beginPath();
      ctx.arc(ex * 0.8, -8 + ey * 0.5, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }

  if (id === 'blight_matriarch') {
    // Isaac/Grim Dawn-inspired floating aetherial matriarch w/ pulsing weeping eyes
    const throb = 1 + Math.sin(pulseClock * (5 + e.bossPhase * 3)) * 0.08;
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1a1b26';
    traceRegularPolygon(ctx, 12, r * 1.06 * throb, pulseClock * 0.4, 0.86);
    ctx.fill();
    ctx.stroke();
    if (!isHitFlash) {
      ctx.strokeStyle = sigil;
      ctx.lineWidth = 2.6;
      traceRegularPolygon(ctx, 3, r * 0.76, -pulseClock * 1.2);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(-11 + ex * 0.6, -6 + ey * 0.5, 5.2, 0, Math.PI * 2);
      ctx.arc(11 + ex * 0.6, -6 + ey * 0.5, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sigil;
      ctx.fillRect(-13 + ex * 0.6, 0, 4, 15);
      ctx.fillRect(9 + ex * 0.6, 0, 4, 15);
    }
    return true;
  }

  return false;
}
