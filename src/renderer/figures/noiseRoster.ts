/** Which figure each archetype of the Noise wears. The next acts add their rows here. */
import type { EnemyArchetype } from '../../core/types';
import type { Figure } from '../atlas/figureBodies';
import { CINDER_MORTAR, NULL_SENTINEL, PHASE_STALKER, RIFT_SIPHON, SWARMER, VOLATILE_HUSK, type StalkerLook } from './noiseMachines';
import { AEGIS_LANCER, BULWARK, FEINTER, LANCER, SNIPER, ZIGZAG } from './noiseSoldiers';

export const NOISE_FIGURES: Partial<Record<EnemyArchetype, Figure<null>>> = {
  feinter: FEINTER,
  sniper: SNIPER,
  lancer: LANCER,
  bulwark: BULWARK,
  swarmer: SWARMER,
  zigzag: ZIGZAG,
  aegis_lancer: AEGIS_LANCER,
  cinder_mortar: CINDER_MORTAR,
  null_sentinel: NULL_SENTINEL,
  rift_siphon: RIFT_SIPHON,
  volatile_husk: VOLATILE_HUSK,
};

export const STALKER_FIGURE: Figure<StalkerLook> = PHASE_STALKER;
