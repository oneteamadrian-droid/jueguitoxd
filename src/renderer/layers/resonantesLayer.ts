/**
 * Signals of the Resonantes shared by both backends: the glow of their core and the slips of a Portavoz that
 * lures. The mark of the Repetidor blast is in `unifiedTelegraphLayer`. Their bodies are in `src/renderer/figures/nameFigures.ts`.
 * Pure presentation: reads replicated enemy state only, so host and guests draw the same thing.
 */
import type { EnemyEntity } from '../../core/types';
import { ELEMENTAL_LIGHT_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';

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
