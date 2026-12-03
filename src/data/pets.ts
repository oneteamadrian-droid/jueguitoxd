import type { PetKind } from '../core/types';

export interface PetMeta {
  kind: PetKind;
  name: string;
  abilityLabel: string;
  bodyColor: string;
  accentColor: string;
}

export const PET_CONFIGS: Record<PetKind, PetMeta> = {
  hound: {
    kind: 'hound',
    name: 'Mastín de Acero',
    abilityLabel: 'Desgarra enemigos y recoge Oro',
    bodyColor: '#d97706',
    accentColor: '#fde68a',
  },
  owl: {
    kind: 'owl',
    name: 'Dron Nocturno',
    abilityLabel: 'Dispara haces y restaura Maná',
    bodyColor: '#38bdf8',
    accentColor: '#e0f2fe',
  },
  frost_slime: {
    kind: 'frost_slime',
    name: 'Núcleo Criogénico',
    abilityLabel: 'Congela enemigos y cura 1 Vida',
    bodyColor: '#22d3ee',
    accentColor: '#cffafe',
  },
};
