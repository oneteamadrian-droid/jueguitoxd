import type { EncounterCompositionDef } from './encounterDirector';

/** Squads of one act only (`src/data/actSquads.ts`): the castes of `docs/lore/BESTIARY.md`. */
export const ACT_ENCOUNTER_COMPOSITIONS: readonly EncounterCompositionDef[] = [
  {
    id: 'muro_de_escudos',
    name: 'Muro de Escudos',
    description: 'Tres soldados se turnan un escudo y un tirador dispara desde detrás: hay que rodear.',
    coreArchetypes: ['bulwark', 'sniper'],
    fillerArchetypes: ['feinter', 'lancer', 'bulwark', 'swarmer'],
    minStage: 1,
  },
  {
    id: 'turno_de_colada',
    name: 'Turno de Colada',
    description: 'El Jefe de Turno cubre a los suyos mientras el Capataz marca el suelo y la batería lo cierra.',
    coreArchetypes: ['aegis_warden', 'censor', 'mortar'],
    fillerArchetypes: ['feinter', 'censor', 'bulwark', 'swarmer'],
    minStage: 1,
  },
  {
    id: 'los_mal_recordados',
    name: 'Los Mal Recordados',
    description: 'Copias con errores: aparecen por donde no diste el paso y cortan la sala con su hilo.',
    coreArchetypes: ['blinker', 'rift_weaver'],
    fillerArchetypes: ['blinker', 'feinter', 'sniper', 'zigzag'],
    minStage: 1,
  },
  {
    id: 'retirada_repetida',
    name: 'La Retirada Repetida',
    description: 'Hostigadores que castigan retroceder y un tirador que espera donde siempre te cubres.',
    coreArchetypes: ['harrier', 'sniper', 'rift_weaver'],
    fillerArchetypes: ['harrier', 'feinter', 'blinker'],
    minStage: 1,
  },
  {
    id: 'los_del_grano',
    name: 'Los del Grano',
    description: 'Soldados de tres ejércitos en el maíz: unos empujan, otro cubre y algo a punto de reventar.',
    coreArchetypes: ['harrier', 'aegis_warden', 'volatile_husk'],
    fillerArchetypes: ['harrier', 'censor', 'feinter', 'swarmer'],
    minStage: 1,
  },
  {
    id: 'ultima_guardia',
    name: 'La Última Guardia',
    description: 'Lo que queda de cada acto, en una sola línea.',
    coreArchetypes: ['aegis_warden', 'blinker', 'mortar', 'lancer'],
    fillerArchetypes: ['harrier', 'lancer', 'feinter', 'bulwark'],
    minStage: 1,
  },
] as const;
