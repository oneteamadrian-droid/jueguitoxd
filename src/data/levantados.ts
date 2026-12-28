/**
 * Rules of the bodies that get up (`docs/design/VISION.md`, "La regla central"): where the Rift is present an uncut
 * body beats, and it stands again after 4.11 s, for the four minutes and eleven seconds the protagonist was dead.
 */
import type { EnemyArchetype } from '../core/types';

export const CORPSE_RULES = {
  riseSec: 4.11,
  beatSec: 0.5,
  maxBeating: 6,
  risenHpFraction: 0.6,
  risenSpeedFraction: 0.75,
  /** Rooms 4, 7, 10, 13... carry the Rift by themselves. */
  firstRiftRoom: 4,
  riftRoomPeriod: 3,
} as const;

/**
 * One soldier, one body. Left out on purpose: the swarmer (hands on a wheel), the bulwark (three soldiers behind a
 * shield), the mortar (a battery), the sentinel (an empty gown), the husk (it bursts), the weaver and the chrono
 * bulwark (machines).
 */
const HUMANOID_ARCHETYPES: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>([
  'feinter', 'sniper', 'lancer', 'zigzag', 'aegis_lancer', 'cinder_mortar', 'rift_siphon', 'phase_stalker',
  'censor', 'aegis_warden', 'harrier', 'blinker', 'rift_weaver',
]);

export function isHumanoidArchetype(archetype: EnemyArchetype): boolean {
  return HUMANOID_ARCHETYPES.has(archetype);
}

export interface TacticFlags {
  readonly cover: boolean;
  readonly flank: boolean;
  readonly dodge: boolean;
}

const LIVING_TACTICS: TacticFlags = { cover: true, flank: true, dodge: true };
const RISEN_TACTICS: TacticFlags = { cover: false, flank: false, dodge: false };

/** The living take cover, flank and dodge. A Levantado only repeats: it walks straight at you. */
export function getTacticFlags(enemy: { readonly risenFromCorpseId?: number }): TacticFlags {
  return enemy.risenFromCorpseId === undefined ? LIVING_TACTICS : RISEN_TACTICS;
}
