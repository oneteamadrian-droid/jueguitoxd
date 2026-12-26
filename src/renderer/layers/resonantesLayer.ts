/**
 * Resonante renderer shared by both backends (`hybrid` and `?renderer=canvas`):
 * - Repetidor: hunched silhouette around a vibrating chest resonator, plus the expanding rings of its T3 channel.
 * - Portavoz: lean body behind a split mask. While luring it glows allied cyan but glitches to spectral violet (the
 *   learnable tell); once revealed the mask opens and glows with the player-threat colour.
 * Pure presentation: reads replicated enemy state only, so host and guests draw the same thing.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { RESONANTE_PARAMS } from '../../data/resonanteEntities';
import { ELEMENTAL_LIGHT_HEX, HIT_FLASH_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { INK, lerp } from './drawUtils';
import { shadeHex } from './enemyArticulatedGear';

const LURE_ALLY_HEX = ELEMENTAL_LIGHT_HEX.frost;
const LURE_GLITCH_HEX = ELEMENTAL_LIGHT_HEX.void;

function isLuring(e: EnemyEntity): boolean {
  return e.archetype === 'resonante_portavoz' && (e.verbState?.phasedTimer ?? 0) > 0;
}

function isChanneling(e: EnemyEntity): boolean {
  return e.archetype === 'resonante_repetidor' && !e.dying && (e.verbState?.channelTimer ?? 0) > 0;
}

/** Brief violet bursts (~11% of the time), out of phase between enemies, so Portavoz does not give itself away early. */
function isLureGlitching(e: EnemyEntity, clock: number): boolean {
  return Math.sin(clock * 2.7 + e.id * 1.7) + Math.sin(clock * 7.9 + e.id) > 1.38;
}

/** Glow of a Resonante's core, or null for every other enemy. */
export function resolveResonanteGlowHex(e: EnemyEntity, clock: number): string | null {
  if (e.archetype === 'resonante_repetidor') return isChanneling(e) ? PLAYER_THREAT_HEX : LURE_GLITCH_HEX;
  if (e.archetype !== 'resonante_portavoz') return null;
  if (!isLuring(e)) return PLAYER_THREAT_HEX;
  return isLureGlitching(e, clock) ? LURE_GLITCH_HEX : LURE_ALLY_HEX;
}

function tracePolygon(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawRepetidor(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const channeling = isChanneling(e);
  const tremor = Math.sin(clock * (channeling ? 60 : 24) + e.id) * (channeling ? 2.1 : 0.7);
  const stride = Math.sin(clock * 6 + e.id * 1.9) * Math.min(1, Math.hypot(e.vx, e.vy) / 80) * 2.6;
  const dark = isHitFlash ? HIT_FLASH_HEX : shadeHex(fill, -62);
  const mid = isHitFlash ? HIT_FLASH_HEX : fill;
  const lean = Math.cos(lookAng) >= 0 ? 1 : -1;

  ctx.save();
  ctx.scale(lean, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  // Knuckle-dragging arms and short legs
  ctx.fillStyle = dark;
  tracePolygon(ctx, [[r * 0.34, -r * 0.32], [r * 1.06, r * 0.34], [r * 1.0 + stride, r * 1.08], [r * 0.66 + stride, r * 1.08], [r * 0.48, r * 0.3]]);
  tracePolygon(ctx, [[-r * 0.64, -r * 0.22], [-r * 1.08, r * 0.48], [-r * 0.88 - stride, r * 1.08], [-r * 0.54 - stride, r * 1.04], [-r * 0.42, r * 0.3]]);

  // Asymmetric acoustic hump + dorsal resonator ribs for instant silhouette distinction from afar
  ctx.fillStyle = dark;
  tracePolygon(ctx, [[-r * 0.72, -r * 0.84], [-r * 1.02, -r * 1.24], [-r * 0.48, -r * 1.12]]);
  tracePolygon(ctx, [[-r * 0.18, -r * 1.02], [-r * 0.3, -r * 1.34], [r * 0.14, -r * 1.08]]);

  ctx.fillStyle = mid;
  tracePolygon(ctx, [
    [-r * 0.92, r * 0.45], [-r * 1.02, -r * 0.3], [-r * 0.56, -r * 1.18], [r * 0.18, -r * 1.06],
    [r * 0.68, -r * 0.44], [r * 0.54, r * 0.54], [-r * 0.12, r * 0.82],
  ]);

  // Head sunk below the hump
  ctx.fillStyle = dark;
  tracePolygon(ctx, [[r * 0.38, -r * 0.62], [r * 1.04, -r * 0.4], [r * 0.94, r * 0.04], [r * 0.44, r * 0.04]]);

  // Enlarged vibrating chest resonator: nested diaphragm rings readable at combat distance
  if (!isHitFlash) {
    const glow = channeling ? PLAYER_THREAT_HEX : LURE_GLITCH_HEX;
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(tremor, r * 0.12, r * 0.54, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = glow;
    ctx.lineWidth = channeling ? 2.4 : 2.0;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath(); ctx.arc(tremor * (1 - i * 0.55), r * 0.12, r * 0.22 * i + Math.abs(tremor) * 0.45, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(tremor, r * 0.12, channeling ? r * 0.15 : r * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(r * 0.64, -r * 0.3, r * 0.26, 2.4);
  }
  ctx.restore();
}

function drawPortavoz(ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, lookAng: number, clock: number, isHitFlash: boolean): void {
  const r = e.radius;
  const luring = isLuring(e);
  const glitching = luring && isLureGlitching(e, clock);
  const glow = resolveResonanteGlowHex(e, clock) ?? PLAYER_THREAT_HEX;
  const sway = Math.sin(clock * 3.4 + e.id) * 1.6;
  const dark = isHitFlash ? HIT_FLASH_HEX : shadeHex(fill, -58);
  const maskFill = isHitFlash ? HIT_FLASH_HEX : shadeHex(fill, luring ? 58 : 14);
  /** Closed seam while luring (reads as a whole ally visor until a brief glitch jerks it apart), wide open once revealed. */
  const gap = luring ? (glitching ? 2.1 : 0) : r * 0.24;

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;

  // Lean coat, narrow at the waist, flared collar once revealed
  ctx.fillStyle = dark;
  tracePolygon(ctx, [
    [-r * (luring ? 0.44 : 0.56), -r * 0.38], [r * (luring ? 0.44 : 0.56), -r * 0.38], [r * 0.26, r * 0.24], [r * 0.56 + sway, r * 1.18],
    [sway * 0.6, r * 0.92], [-r * 0.56 + sway, r * 1.18], [-r * 0.26, r * 0.24],
  ]);

  // One arm raised asking for help while luring; both swept back as long jagged blades once revealed
  for (const side of [-1, 1]) {
    const raised = luring && side === 1;
    tracePolygon(ctx, raised
      ? [[r * 0.34, -r * 0.3], [r * 0.84, -r * 0.98 + sway], [r * 1.0, -r * 0.9 + sway], [r * 0.46, -r * 0.08]]
      : [[side * r * 0.36, -r * 0.32], [side * r * (luring ? 0.6 : 1.32), r * (luring ? 0.4 : 0.26)], [side * r * 0.4, r * 0.06]]);
  }

  // Split mask (closed seamless visor when luring without glitch; splits open on glitch or reveal)
  ctx.translate(Math.cos(lookAng) * 2, -r * 0.64 + Math.sin(lookAng) * 1.4);
  if (!isHitFlash && gap > 0) {
    ctx.fillStyle = glow;
    ctx.fillRect(-gap, -r * 0.5, gap * 2, r * 0.98);
  }
  if (luring && !glitching) {
    ctx.fillStyle = maskFill;
    tracePolygon(ctx, [
      [0, -r * 0.58], [r * 0.42, -r * 0.34], [r * 0.34, r * 0.24], [0, r * 0.52],
      [-r * 0.34, r * 0.24], [-r * 0.42, -r * 0.34],
    ]);
    if (!isHitFlash) {
      ctx.fillStyle = glow;
      ctx.fillRect(-r * 0.28, -r * 0.14, r * 0.56, 2.2);
    }
  } else {
    for (const side of [-1, 1]) {
      const drop = glitching ? side * 1.8 : 0;
      ctx.fillStyle = maskFill;
      tracePolygon(ctx, [[side * gap, -r * 0.58 + drop], [side * (gap + r * 0.42), -r * 0.34 + drop], [side * (gap + r * 0.34), r * 0.24 + drop], [side * gap, r * 0.52 + drop]]);
      if (!isHitFlash) {
        ctx.fillStyle = glow;
        ctx.fillRect(side * (gap + r * 0.2) - r * 0.11, -r * 0.14 + drop, r * 0.22, luring ? 2.2 : 3.6);
      }
    }
  }
  ctx.restore();
}

/** Draws a Resonante body around the origin; returns false for every other archetype. */
export function drawResonanteEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  fill: string,
  lookAng: number,
  clock: number,
  isHitFlash: boolean,
): boolean {
  if (e.archetype === 'resonante_repetidor') drawRepetidor(ctx, e, fill, lookAng, clock, isHitFlash);
  else if (e.archetype === 'resonante_portavoz') drawPortavoz(ctx, e, fill, lookAng, clock, isHitFlash);
  else return false;
  return true;
}

/** Repetidor channel: a faint rim at the real blast radius and concentric rings that reach it as the blast lands. */
export function drawResonanteChannelRings(ctx: CanvasRenderingContext2D, world: World, alpha: number): void {
  const blastRadius = RESONANTE_PARAMS.repetidor.blastRadiusPx;
  for (const e of world.enemies) {
    if (!isChanneling(e)) continue;
    const duration = Math.max(0.01, e.verbState?.channelDuration ?? RESONANTE_PARAMS.repetidor.channelSec);
    const progress = Math.max(0, Math.min(1, 1 - (e.verbState?.channelTimer ?? 0) / duration));
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    ctx.save();
    ctx.strokeStyle = PLAYER_THREAT_HEX;
    // Crisp escalating perimeter at the true 125px blast radius: dashed early, locking solid for the final 0.3s.
    ctx.lineWidth = 1.8 + progress * 1.4;
    ctx.globalAlpha = 0.54 + progress * 0.4;
    if (progress < 0.8) ctx.setLineDash([10, 6]);
    ctx.beginPath(); ctx.arc(x, y, blastRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = (2.6 + progress * 0.9) - i * 0.65;
      ctx.globalAlpha = (0.58 + progress * 0.38) * (1 - i * 0.24);
      ctx.beginPath(); ctx.arc(x, y, lerp(e.radius, blastRadius, progress * (1 - i * 0.28)), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
}
