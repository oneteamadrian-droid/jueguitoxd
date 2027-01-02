/**
 * What is left of Nadir and Anhel once they fall, and where whoever was lost comes back on the connected maps
 * (`docs/archive/ENTREGA_ECOS.md`). Ilsa and Teo keep their numbers in `systems/fallenEchoSystem.ts`. Pure data.
 */
import type { RoomClimaxKind } from './roomClimax';

/** The maps where they come back. In Act 1 nobody is missing yet. */
export const ECHO_REGION_IDS: readonly string[] = ['crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];

/** Rooms that are a fight. Where the room is about somebody else, or about running, nobody of yours waits. */
export const ECHO_ROOM_KINDS: readonly RoomClimaxKind[] = ['squad', 'rescue', 'scene', 'siege'];

/** In Act 4 Nadir is always where you left her. */
export const NADIR_LAST_POST = { regionId: 'cenizasAct4', zoneId: 'cz_l6_deposito_front' } as const;
/** In the last act there is one place for whoever swore something. */
export const OATH_ROOM = { regionId: 'tronoAct5', zoneId: 'tr_l2_salon_armies' } as const;

/**
 * Nadir does not leave her post. First a shot that goes past, always: it is her way of saying where she is. Then two
 * that do not. What stops her is a wall, and there is time to reach it because she told you.
 */
export const NADIR_ECHO = {
  /** From one volley to the next, while she sees you. */
  restSec: 2.6,
  /** From the shot that warns to the first one that looks for you. */
  warnSec: 0.55,
  /** How long each true shot is aimed before it leaves. */
  aimSec: [0.5, 0.38],
  /** The aim stops following this long before the shot: whoever moves then is not there. */
  lockSec: 0.16,
  /** How far from your head the first one passes. */
  missPx: 46,
  shotSpeed: 860,
  sightPx: 1150,
  tracerPx: 1400,
} as const;

/** Anhel walks with the lantern and says three names. Each one is a light on the floor that closes. The third is yours. */
export const ANHEL_ECHO = {
  listEverySec: 5.5,
  /** Between one name and the next. */
  betweenSec: 0.7,
  closeSec: 1.5,
  /** Yours takes a little longer, because it follows you. Then it stays where it is. */
  yoursCloseSec: 1.9,
  yoursLockSec: 0.45,
  radius: 76,
  damage: 1 as const,
  /** He goes to where the bodies are: this close to you, a body is a better place for a name than you are. */
  bodyNearPx: 320,
  /** The second falls where you are going. */
  leadSec: 0.55,
  walk: 62,
  nearPx: 200,
  farPx: 260,
  /** The ones he goes on saying. */
  names: ['Sivane', 'Efrén', 'Aurelio', 'Benita', 'Casto', 'Dora', 'Fermín', 'Gala', 'Hilario'],
} as const;

/** His place in the line, for whoever never wrote a name on the plate. */
export const NAMELESS = 'Tres';
