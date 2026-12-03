import type { BiomeId, ResolvedAesthetic } from '../core/types';

export interface BiomePalette {
  id: BiomeId;
  name: string;
  fusionLabel: string;
  defaultAesthetic: ResolvedAesthetic;
  secondaryAesthetic: ResolvedAesthetic;
  bossName: string;
  bossSubtitle: string;
  voidFill: string;
  floorBase: string;
  floorSubtle: string;
  floorAccent: string;
  wallFill: string;
  wallTop: string;
  wallBorder: string;
  pillarFill: string;
  pillarHighlight: string;
  accent: string;
}

/**
 * Closed 4-color brutalist-gothic mineral palettes per biome:
 * deep comic ink (#060609), muted dark stone/concrete base, bone/steel read tone,
 * and 1-2 aggressive oxidized/signal accents for <100ms figure-ground readability.
 */
export const BIOME_PALETTES: readonly BiomePalette[] = [
  {
    id: 'tech',
    name: 'Catacumbas de Hormigón',
    fusionLabel: 'Brutalismo · Hierro',
    defaultAesthetic: 'brutalism',
    secondaryAesthetic: 'normal',
    bossName: 'CENTINELA DE HIERRO',
    bossSubtitle: 'Verdugo Blindado del Monolito',
    voidFill: '#060609',
    floorBase: '#181a1f',
    floorSubtle: '#22252c',
    floorAccent: 'rgba(194, 108, 56, 0.22)',
    wallFill: '#242830',
    wallTop: '#3a404b',
    wallBorder: '#060609',
    pillarFill: '#2e2c2b',
    pillarHighlight: '#c26c38',
    accent: '#d93829',
  },
  {
    id: 'lava',
    name: 'Fragua de Basalto',
    fusionLabel: 'Industrial · Ceniza',
    defaultAesthetic: 'steampunk',
    secondaryAesthetic: 'brutalism',
    bossName: 'ORÁCULO SIGILISTA',
    bossSubtitle: 'Tejedor de Runas de la Fragua',
    voidFill: '#060506',
    floorBase: '#191414',
    floorSubtle: '#251d1e',
    floorAccent: 'rgba(201, 151, 62, 0.22)',
    wallFill: '#2a1e1c',
    wallTop: '#452e29',
    wallBorder: '#060609',
    pillarFill: '#332421',
    pillarHighlight: '#c9973e',
    accent: '#dc2626',
  },
  {
    id: 'ice',
    name: 'Cripta de Pizarra',
    fusionLabel: 'Glacial · Monolito',
    defaultAesthetic: 'y2k',
    secondaryAesthetic: 'futurism',
    bossName: 'MADRE NECRÓTICA',
    bossSubtitle: 'Colmena Viviente de la Cripta',
    voidFill: '#050709',
    floorBase: '#151c24',
    floorSubtle: '#1e2833',
    floorAccent: 'rgba(46, 168, 147, 0.22)',
    wallFill: '#1e2834',
    wallTop: '#334354',
    wallBorder: '#060609',
    pillarFill: '#26323e',
    pillarHighlight: '#dad5c7',
    accent: '#2ea893',
  },
  {
    id: 'toxic',
    name: 'Fosa de Azufre',
    fusionLabel: 'Bio-Industrial · Voltaje',
    defaultAesthetic: 'nanopunk',
    secondaryAesthetic: 'normal',
    bossName: 'JUEZ VOLTAICO',
    bossSubtitle: 'Tribunal de Alta Tensión',
    voidFill: '#060705',
    floorBase: '#171a13',
    floorSubtle: '#22261b',
    floorAccent: 'rgba(184, 204, 46, 0.2)',
    wallFill: '#272c20',
    wallTop: '#414630',
    wallBorder: '#060609',
    pillarFill: '#303425',
    pillarHighlight: '#b8943a',
    accent: '#b8cc2e',
  },
  {
    id: 'void',
    name: 'Catedral de Obsidiana',
    fusionLabel: 'Abisal · Sigilista',
    defaultAesthetic: 'gothic',
    secondaryAesthetic: 'cyberpunk',
    bossName: 'ARQUITECTO DEL ABISMO',
    bossSubtitle: 'Geómetra Supremo del Vacío',
    voidFill: '#060508',
    floorBase: '#110d15',
    floorSubtle: '#1a1420',
    floorAccent: 'rgba(190, 24, 71, 0.2)',
    wallFill: '#1f1724',
    wallTop: '#34263c',
    wallBorder: '#060609',
    pillarFill: '#281d2f',
    pillarHighlight: '#e0dbd0',
    accent: '#be1847',
  },
];
