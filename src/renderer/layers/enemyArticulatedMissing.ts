/**
 * Articulated, Procedurally Animated Enemy Renderers for High-Verb & Extended Archetypes:
 * - aegis_lancer, rift_siphon, cinder_mortar, phase_stalker,
 *   null_sentinel, volatile_husk, arc_weaver, chrono_bulwark.
 * Multi-part silhouettes, velocity/attack animation, restrained dark shading,
 * and high-luminance emissive cores (>0.65) that catch PixiJS bloom cleanly.
 */
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import type { BodyPart } from '../atlas/bakedBody';
import { shadeHex } from './enemyArticulatedGear';

const EDGE_DARK = 'rgba(5, 8, 14, 0.78)';
const SPECULAR_RIM = 'rgba(186, 214, 242, 0.34)';

/** Complete registry of every EnemyArchetype guaranteed to resolve to an articulated renderer. */
export const ARTICULATED_ENEMY_ARCHETYPES: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>([
  'feinter', 'swarmer', 'sniper', 'bulwark', 'zigzag', 'blinker', 'mortar', 'censor',
  'lancer', 'aegis_warden', 'rift_weaver', 'harrier', 'aegis_lancer', 'rift_siphon',
  'cinder_mortar', 'phase_stalker', 'null_sentinel', 'volatile_husk', 'arc_weaver',
  'chrono_bulwark', 'resonante_repetidor', 'resonante_portavoz', 'boss',
]);

export function hasArticulatedEnemyRenderer(archetype: EnemyArchetype): boolean {
  return ARTICULATED_ENEMY_ARCHETYPES.has(archetype);
}

function drawEmissiveCore(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, hotCore = '#f8fafc'): void {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hotCore;
  ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, Math.PI * 2); ctx.fill();
}

function computeStride(e: EnemyEntity, clock: number, speedScale = 14): number {
  return Math.sin(clock * speedScale + e.id * 1.9) * Math.min(1, Math.hypot(e.vx, e.vy) / 160);
}

function drawAegisLancer(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -54);
  const mid = isHitFlash ? '#ffffff' : shadeHex(fill, -18);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 34);
  const stride = computeStride(e, clock, 12);
  const windupRecoil = e.attackState === 'windup' ? -5.5 : e.attackState === 'active' ? 6.5 : 0;

  ctx.save();
  ctx.rotate(e.verbState?.shieldFacingAngle ?? e.angle);
  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.4;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#141a26';
  ctx.fillRect(-r * 0.45 + stride * 4.5, -r * 0.62, r * 0.52, r * 0.28);
  ctx.fillRect(-r * 0.45 - stride * 4.5, r * 0.34, r * 0.52, r * 0.28);

  for (const side of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, side * r * 0.36); ctx.lineTo(r * 0.22, side * r * 0.94);
    ctx.lineTo(r * 0.64, side * r * 0.64); ctx.lineTo(-r * 0.26, side * r * 0.24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!isHitFlash) { ctx.fillStyle = SPECULAR_RIM; ctx.fillRect(-r * 0.42, side * r * 0.54, r * 0.58, 1.5); }
  }

  ctx.save();
  ctx.translate(windupRecoil, r * 0.42);
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#263042';
  ctx.fillRect(-r * 0.2, -3.2, r * 1.18, 6.4);
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#fde047';
  ctx.beginPath(); ctx.moveTo(r * 0.92, -3.8); ctx.lineTo(r * 1.66, 0); ctx.lineTo(r * 0.92, 3.8); ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.fillStyle = mid;
  ctx.beginPath();
  ctx.moveTo(-r * 0.62, -r * 0.46); ctx.lineTo(r * 0.44, -r * 0.54); ctx.lineTo(r * 0.74, 0);
  ctx.lineTo(r * 0.44, r * 0.54); ctx.lineTo(-r * 0.62, r * 0.46);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = light; ctx.fillRect(-r * 0.32, -r * 0.28, r * 0.55, r * 0.56);
    ctx.fillStyle = '#7dd3fc'; ctx.fillRect(r * 0.26, -r * 0.28, 3.4, r * 0.56);
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r * 0.29, -r * 0.16, 1.8, r * 0.32);
  }
  ctx.restore();
}

function drawRiftSiphon(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -56);
  const hover = Math.sin(clock * 7.8 + e.id) * 2.8;
  const sway = Math.cos(clock * 3.9 + e.id) * 2.2;

  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.68, -r * 0.2); ctx.lineTo(r * 0.68, -r * 0.2); ctx.lineTo(r * 0.86 + sway * 0.5, r * 0.96);
  ctx.lineTo(r * 0.22 + sway, r * 0.74); ctx.lineTo(sway * 0.8, r * 1.12);
  ctx.lineTo(-r * 0.26 + sway * 0.6, r * 0.76); ctx.lineTo(-r * 0.86 + sway * 0.4, r * 0.96);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  const channelExpand = e.attackState === 'windup' || e.attackState === 'active' ? 1.24 : 1.0;
  for (let i = 0; i < 3; i++) {
    const a = clock * 2.6 + (i * Math.PI * 2) / 3 + e.id;
    const px = Math.cos(a) * r * 0.92 * channelExpand;
    const py = Math.sin(a) * r * 0.68 * channelExpand + hover * 0.5;
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#2e1a47';
    ctx.beginPath(); ctx.moveTo(px, py - 6); ctx.lineTo(px + 4.5, py); ctx.lineTo(px, py + 6); ctx.lineTo(px - 4.5, py);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!isHitFlash) { ctx.fillStyle = '#e879f9'; ctx.fillRect(px - 1.2, py - 2.4, 2.4, 4.8); }
  }

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.12 + hover); ctx.lineTo(r * 0.74, -r * 0.16 + hover * 0.4);
  ctx.lineTo(r * 0.48, r * 0.42); ctx.lineTo(-r * 0.48, r * 0.42); ctx.lineTo(-r * 0.74, -r * 0.16 + hover * 0.4);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) {
    drawEmissiveCore(ctx, Math.cos(lookAng) * 3.4, Math.sin(lookAng) * 2.6 + hover * 0.35 - r * 0.14, r * 0.3, '#38bdf8', '#f0f9ff');
  }
}

function drawCinderMortar(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean, part?: BodyPart): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -56);
  const stride = computeStride(e, clock, 9);
  const recoil = e.attackState === 'windup' ? -3.5 : 0;

  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.4;

  if (part !== 'weapon') {
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const lift = stride * (sx * sy) * 3.2;
        ctx.fillStyle = isHitFlash ? '#ffffff' : '#1b2230';
        ctx.beginPath();
        ctx.moveTo(sx * r * 0.42, sy * r * 0.36); ctx.lineTo(sx * r * 1.05, sy * r * 0.64 + lift);
        ctx.lineTo(sx * r * 1.24, sy * r * 0.95 + lift); ctx.lineTo(sx * r * 0.88, sy * r * 0.96 + lift);
        ctx.lineTo(sx * r * 0.34, sy * r * 0.52); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }

    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-r * 0.76, -r * 0.54); ctx.lineTo(0, -r * 0.82); ctx.lineTo(r * 0.76, -r * 0.54);
    ctx.lineTo(r * 0.84, r * 0.46); ctx.lineTo(0, r * 0.78); ctx.lineTo(-r * 0.84, r * 0.46);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (part === 'body') return;

  ctx.save();
  ctx.rotate(lookAng); ctx.translate(recoil, 0);
  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.fillRect(-r * 0.36, -r * 0.42, r * 0.88, r * 0.84); ctx.strokeRect(-r * 0.36, -r * 0.42, r * 0.88, r * 0.84);
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#262d3a';
  ctx.fillRect(r * 0.32, -r * 0.26, r * 0.74, r * 0.52); ctx.strokeRect(r * 0.32, -r * 0.26, r * 0.74, r * 0.52);
  if (!isHitFlash) {
    drawEmissiveCore(ctx, 0, 0, r * 0.28, '#fb923c', '#fef08a');
    ctx.fillStyle = '#fde047'; ctx.fillRect(r * 0.92, -r * 0.16, 3.5, r * 0.32);
  }
  ctx.restore();
}

function drawPhaseStalker(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const phased = (e.verbState?.phasedTimer ?? 0) > 0;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 40);
  const stride = computeStride(e, clock, 18);
  const wingSpread = e.attackState === 'windup' ? 0.28 : 0.08 * Math.sin(clock * 12 + e.id);

  ctx.save();
  if (phased) ctx.globalAlpha = 0.32;
  ctx.rotate(e.angle);
  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;

  for (const side of [-1, 1]) {
    ctx.save(); ctx.rotate(side * wingSpread);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(r * 0.18, side * r * 0.24); ctx.lineTo(-r * 0.88, side * r * 1.12);
    ctx.lineTo(-r * 0.38, side * r * 0.52); ctx.lineTo(r * 0.92, side * r * 0.44);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!isHitFlash) { ctx.fillStyle = '#38bdf8'; ctx.fillRect(r * 0.24, side * r * 0.34 - 1, r * 0.54, 2); }
    ctx.restore();
  }

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.beginPath();
  ctx.moveTo(r * 1.24, 0); ctx.lineTo(r * 0.26, -r * 0.48); ctx.lineTo(-r * 0.78 + stride * 3, -r * 0.3);
  ctx.lineTo(-r * 0.52, 0); ctx.lineTo(-r * 0.78 - stride * 3, r * 0.3); ctx.lineTo(r * 0.26, r * 0.48);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) {
    ctx.fillStyle = light; ctx.fillRect(-r * 0.15, -2.4, r * 0.78, 4.8);
    ctx.fillStyle = '#f43f5e'; ctx.fillRect(r * 0.62, -r * 0.2, 3.6, r * 0.4);
    ctx.fillStyle = '#fff1f2'; ctx.fillRect(r * 0.68, -1.6, 2.2, 3.2);
  }
  ctx.restore();
}

function drawNullSentinel(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -54);
  const spin = clock * 2.1 + e.id;
  const hover = Math.sin(clock * 4.2 + e.id) * 2.6;

  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.translate(0, hover * 0.5); ctx.rotate(spin + (i * Math.PI) / 2);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(r * 0.52, -4.2); ctx.lineTo(r * 1.18, -2.4); ctx.lineTo(r * 1.18, 2.4); ctx.lineTo(r * 0.52, 4.2);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!isHitFlash) { ctx.fillStyle = '#38bdf8'; ctx.fillRect(r * 0.72, -1.2, r * 0.36, 2.4); }
    ctx.restore();
  }

  ctx.fillStyle = isHitFlash ? '#ffffff' : '#182030';
  ctx.beginPath(); ctx.arc(0, hover * 0.4, r * 0.68, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (!isHitFlash) {
    ctx.strokeStyle = SPECULAR_RIM; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, hover * 0.4, r * 0.62, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke();
    drawEmissiveCore(ctx, Math.cos(lookAng) * 3.2, Math.sin(lookAng) * 3.2 + hover * 0.4, r * 0.32, '#22d3ee', '#f0f9ff');
  }
}

function drawVolatileHusk(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const primed = (e.verbState?.primedBlastTimer ?? 0) > 0;
  const pulse = primed ? 1 + Math.sin(clock * 32) * 0.12 : 1 + Math.sin(clock * 8 + e.id) * 0.04;
  const stride = computeStride(e, clock, 16);
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);

  ctx.save(); ctx.scale(pulse, pulse);
  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#1c202c';
  for (const side of [-1, 1]) {
    const reach = stride * side * 5;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.48, -r * 0.15); ctx.lineTo(side * r * 1.05, r * 0.2 + reach);
    ctx.lineTo(side * r * 0.88, r * 0.72 + reach); ctx.lineTo(side * r * 0.42, r * 0.38);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  ctx.fillStyle = primed ? '#7f1d1d' : dark;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.96); ctx.lineTo(r * 0.84, -r * 0.36); ctx.lineTo(r * 0.74, r * 0.68);
  ctx.lineTo(0, r * 0.92); ctx.lineTo(-r * 0.74, r * 0.68); ctx.lineTo(-r * 0.84, -r * 0.36);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) {
    drawEmissiveCore(ctx, 0, r * 0.08, r * 0.42, primed ? '#ef4444' : '#f59e0b', '#fef08a');
    ctx.fillStyle = '#181c26';
    ctx.fillRect(-r * 0.56, -r * 0.06, r * 1.12, 2.5); ctx.fillRect(-r * 0.48, r * 0.24, r * 0.96, 2.5);
    const ex = Math.cos(lookAng) * 2.4;
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-r * 0.26 + ex, -r * 0.54, 4, 2.6); ctx.fillRect(r * 0.26 - 4 + ex, -r * 0.54, 4, 2.6);
  }
  ctx.restore();
}

function drawArcWeaver(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const hover = Math.sin(clock * 7 + e.id) * 2.6;

  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.3;
  ctx.save(); ctx.rotate(lookAng);
  for (const side of [-1, 1]) {
    ctx.fillStyle = isHitFlash ? '#ffffff' : '#1e293b';
    ctx.fillRect(-r * 0.35, side * r * 0.56 - 3, r * 1.15, 6);
    ctx.strokeRect(-r * 0.35, side * r * 0.56 - 3, r * 1.15, 6);
    if (!isHitFlash) drawEmissiveCore(ctx, r * 0.82, side * r * 0.56, 3.6, '#38bdf8', '#f0f9ff');
  }
  ctx.restore();

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.04 + hover); ctx.lineTo(r * 0.78, -r * 0.2); ctx.lineTo(r * 0.58, r * 0.84);
  ctx.lineTo(0, r * 0.64); ctx.lineTo(-r * 0.58, r * 0.84); ctx.lineTo(-r * 0.78, -r * 0.2);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  if (!isHitFlash) drawEmissiveCore(ctx, Math.cos(lookAng) * 3, Math.sin(lookAng) * 2.4 + hover * 0.4, r * 0.3, '#67e8f9', '#ffffff');
}

function drawChronoBulwark(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const dark = isHitFlash ? '#ffffff' : shadeHex(fill, -52);
  const light = isHitFlash ? '#ffffff' : shadeHex(fill, 34);
  const stride = computeStride(e, clock, 8);
  const orbitAng = clock * 2.4 + e.id;

  ctx.save(); ctx.rotate(e.angle);
  ctx.strokeStyle = EDGE_DARK; ctx.lineWidth = 1.4;
  ctx.fillStyle = isHitFlash ? '#ffffff' : '#141a26';
  ctx.fillRect(-r * 0.58 + stride * 3.5, -r * 0.74, r * 0.66, r * 0.32);
  ctx.fillRect(-r * 0.58 - stride * 3.5, r * 0.42, r * 0.66, r * 0.32);

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.82, -r * 0.72); ctx.lineTo(r * 0.48, -r * 0.88); ctx.lineTo(r * 0.86, -r * 0.42);
  ctx.lineTo(r * 0.86, r * 0.42); ctx.lineTo(r * 0.48, r * 0.88); ctx.lineTo(-r * 0.82, r * 0.72);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = isHitFlash ? '#ffffff' : fill;
  ctx.fillRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96); ctx.strokeRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96);

  if (!isHitFlash) {
    ctx.fillStyle = light; ctx.fillRect(-r * 0.4, -r * 0.4, r * 0.42, r * 0.8);
    drawEmissiveCore(ctx, 0, 0, r * 0.28, '#a855f7', '#f5d0fe');
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(orbitAng) * r * 0.42, Math.sin(orbitAng) * r * 0.42); ctx.stroke();
    ctx.fillStyle = '#e0f2fe'; ctx.fillRect(r * 0.56, -r * 0.26, 3.2, r * 0.52);
  }
  ctx.restore();
}

/** Dispatches all 8 high-verb & extended archetypes to articulated, animated renderers. */
export function drawMissingArticulatedEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
  part?: BodyPart,
): boolean {
  switch (e.archetype) {
    case 'aegis_lancer': drawAegisLancer(ctx, e, fill, clock, isHitFlash); return true;
    case 'rift_siphon': drawRiftSiphon(ctx, e, fill, lookAng, clock, isHitFlash); return true;
    case 'cinder_mortar': drawCinderMortar(ctx, e, fill, lookAng, clock, isHitFlash, part); return true;
    case 'phase_stalker': drawPhaseStalker(ctx, e, fill, clock, isHitFlash); return true;
    case 'null_sentinel': drawNullSentinel(ctx, e, fill, lookAng, clock, isHitFlash); return true;
    case 'volatile_husk': drawVolatileHusk(ctx, e, fill, lookAng, clock, isHitFlash); return true;
    case 'arc_weaver': drawArcWeaver(ctx, e, fill, lookAng, clock, isHitFlash); return true;
    case 'chrono_bulwark': drawChronoBulwark(ctx, e, fill, clock, isHitFlash); return true;
    default: return false;
  }
}
