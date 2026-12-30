/**
 * The flashlight always works. It fails only here: once or twice per act, in a room that asks for it, after the fight,
 * with a sound first (`docs/design/DIRECCION.md`, "La linterna"). Nothing attacks while it is off.
 */
export interface FlashlightBeat {
  readonly sectorId: string;
  /** Seconds in the quiet room before the warning. */
  readonly afterSec: number;
  /** Seconds in the dark. */
  readonly darkSec: number;
  /** What is heard in the dark: your own steps, late; a knock on the floor; somebody breathing next to you. */
  readonly heard: 'steps' | 'knock' | 'breath';
}

export const FLASHLIGHT_WARNING_SEC = 1.3;
export const FLASHLIGHT_RETURN_SEC = 0.5;

export const FLASHLIGHT_BEATS: readonly FlashlightBeat[] = [
  { sectorId: 'bastion_s2_conducto_aceite', afterSec: 3, darkSec: 2.6, heard: 'knock' },
  { sectorId: 'sunken_aqueduct', afterSec: 3, darkSec: 3.2, heard: 'steps' },
  { sectorId: 'phase_cloister', afterSec: 2.5, darkSec: 3.4, heard: 'steps' },
  { sectorId: 'cenizas_l1_trinchera_caidos', afterSec: 3, darkSec: 3, heard: 'breath' },
  { sectorId: 'trono_l2_salon_juramentos', afterSec: 3, darkSec: 3.8, heard: 'steps' },
  // The well: nobody fights down there, so the dark comes to whoever is walking.
  { sectorId: 'pozo_l1_galeria', afterSec: 5, darkSec: 3.6, heard: 'knock' },
  { sectorId: 'pozo_l2_osario', afterSec: 9, darkSec: 4.4, heard: 'breath' },
];
