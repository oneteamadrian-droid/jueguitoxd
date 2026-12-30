/**
 * Squads that belong to one act, on top of those written in the map. They bring back the soldiers that
 * `campaignActs.ts` gives each act (`signatureArchetypes`) and that no connected room was calling.
 */
import type { EncounterCompositionId } from '../systems/encounterDirector';

export const ACT_SQUADS_BY_REGION: Readonly<Record<string, readonly EncounterCompositionId[]>> = {
  bastionAct1: ['muro_de_escudos'],
  crucible_region_1: ['turno_de_colada', 'muro_de_escudos'],
  voltaic_sanctum_2: ['los_mal_recordados', 'retirada_repetida'],
  cenizasAct4: ['los_del_grano', 'turno_de_colada', 'retirada_repetida'],
  tronoAct5: ['los_mal_recordados', 'los_del_grano', 'ultima_guardia'],
};
