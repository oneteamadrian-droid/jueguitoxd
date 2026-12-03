import type { WeaponId } from '../core/types';

export interface WeaponMeta {
  id: WeaponId;
  keyHint: string;
  label: string;
  shortLabel: string;
  manaCost: number;
  manaRefund: number;
  color: string;
  tagline: string;
}

export const WEAPON_LIST: readonly WeaponMeta[] = [
  {
    id: 'flick',
    keyHint: '1',
    label: 'Pulso Táctico',
    shortLabel: 'Pulso',
    manaCost: 8,
    manaRefund: 11,
    color: '#38bdf8',
    tagline: 'Rápido · 8 Maná (+11 al acertar)',
  },
  {
    id: 'shotgun',
    keyHint: '2',
    label: 'Escopeta de Metralla',
    shortLabel: 'Escopeta',
    manaCost: 16,
    manaRefund: 5,
    color: '#fb923c',
    tagline: '5 perdigones · 16 Maná (+5/impacto)',
  },
  {
    id: 'sniper',
    keyHint: '3',
    label: 'Rifle Riel',
    shortLabel: 'Riel',
    manaCost: 22,
    manaRefund: 26,
    color: '#fbbf24',
    tagline: 'Instantáneo al cursor · 22 Maná (+26)',
  },
  {
    id: 'plasma',
    keyHint: '4',
    label: 'Arco Voltaico',
    shortLabel: 'Volta',
    manaCost: 18,
    manaRefund: 14,
    color: '#a855f7',
    tagline: 'Salta rayos en cadena · Reacciona con Hielo/Veneno',
  },
  {
    id: 'rocket',
    keyHint: '5',
    label: 'Lanzacohetes de Escoria',
    shortLabel: 'Cohete',
    manaCost: 28,
    manaRefund: 16,
    color: '#f43f5e',
    tagline: 'Explosión área (daño propio) · 28 Maná',
  },
  {
    id: 'stinger',
    keyHint: '6',
    label: 'Aguijoneador Óseo',
    shortLabel: 'Aguijón',
    manaCost: 11,
    manaRefund: 7,
    color: '#e879f9',
    tagline: 'Clava aguijones (5 = detonación) · Detona Hielo/Veneno',
  },
];

export const WEAPON_META_MAP: Record<WeaponId, WeaponMeta> = {
  flick: WEAPON_LIST[0],
  shotgun: WEAPON_LIST[1],
  sniper: WEAPON_LIST[2],
  plasma: WEAPON_LIST[3],
  rocket: WEAPON_LIST[4],
  stinger: WEAPON_LIST[5],
};
