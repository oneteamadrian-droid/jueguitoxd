/**
 * Signals of the Resonantes shared by both backends: the glow of their core, the slips of a Portavoz that lures and
 * the rings of the Repetidor channel. Their bodies are in `src/renderer/figures/nameFigures.ts`.
 * Pure presentation: reads replicated enemy state only, so host and guests draw the same thing.
 */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { RESONANTE_PARAMS } from '../../data/resonanteEntities';
import { ELEMENTAL_LIGHT_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { lerp } from './drawUtils';

const LURE_ALLY_HEX = ELEMENTAL_LIGHT_HEX.frost;
const LURE_GLITCH_HEX = ELEMENTAL_LIGHT_HEX.void;

export function isLuring(e: EnemyEntity): boolean {
  return e.archetype === 'resonante_portavoz' && (e.verbState?.phasedTimer ?? 0) > 0;
}

function isChanneling(e: EnemyEntity): boolean {
  return e.archetype === 'resonante_repetidor' && !e.dying && (e.verbState?.channelTimer ?? 0) > 0;
}

/** Brief violet bursts (~11% of the time), out of phase between enemies, so Portavoz does not give itself away early. */
export function isLureGlitching(e: EnemyEntity, clock: number): boolean {
  return Math.sin(clock * 2.7 + e.id * 1.7) + Math.sin(clock * 7.9 + e.id) > 1.38;
}

/** Glow of a Resonante's core, or null for every other enemy. */
export function resolveResonanteGlowHex(e: EnemyEntity, clock: number): string | null {
  if (e.archetype === 'resonante_repetidor') return isChanneling(e) ? PLAYER_THREAT_HEX : LURE_GLITCH_HEX;
  if (e.archetype !== 'resonante_portavoz') return null;
  if (!isLuring(e)) return PLAYER_THREAT_HEX;
  return isLureGlitching(e, clock) ? LURE_GLITCH_HEX : LURE_ALLY_HEX;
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
