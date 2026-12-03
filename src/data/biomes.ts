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
    secondaryAesthetic: 'gothic',
    bossName: 'CENTINELA DE HIERRO',
    bossSubtitle: 'Verdugo Blindado del Monolito',
    voidFill: '#060609',
    floorBase: '#15161a',
    floorSubtle: '#1e2025',
    floorAccent: 'rgba(194, 108, 56, 0.2)',
    wallFill: '#22252b',
    wallTop: '#363b44',
    wallBorder: '#060609',
    pillarFill: '#2b2928',
    pillarHighlight: '#c26c38',
    accent: '#d93829',
  },
  {
    id: 'lava',
    name: 'Fragua de Basalto',
    fusionLabel: 'Gótico · Ceniza',
    defaultAesthetic: 'steampunk',
    secondaryAesthetic: 'brutalism',
    bossName: 'ORÁCULO SIGILISTA',
    bossSubtitle: 'Tejedor de Runas de la Fragua',
    voidFill: '#060506',
    floorBase: '#161213',
    floorSubtle: '#211a1b',
    floorAccent: 'rgba(201, 151, 62, 0.2)',
    wallFill: '#261b1a',
    wallTop: '#402a26',
    wallBorder: '#060609',
    pillarFill: '#302220',
    pillarHighlight: '#c9973e',
    accent: '#dc2626',
  },
  {
    id: 'ice',
    name: 'Cripta de Pizarra',
    fusionLabel: 'Osario · Necrótica',
    defaultAesthetic: 'y2k',
    secondaryAesthetic: 'futurism',
    bossName: 'MADRE NECRÓTICA',
    bossSubtitle: 'Colmena Viviente de la Cripta',
    voidFill: '#050709',
    floorBase: '#10151b',
    floorSubtle: '#182029',
    floorAccent: 'rgba(46, 168, 147, 0.2)',
    wallFill: '#1a232d',
    wallTop: '#2d3b49',
    wallBorder: '#060609',
    pillarFill: '#222c35',
    pillarHighlight: '#dad5c7',
    accent: '#2ea893',
  },
  {
    id: 'toxic',
    name: 'Fosa de Azufre',
    fusionLabel: 'Industrial · Voltaje',
    defaultAesthetic: 'nanopunk',
    secondaryAesthetic: 'cyberpunk',
    bossName: 'JUEZ VOLTAICO',
    bossSubtitle: 'Tribunal de Alta Tensión',
    voidFill: '#060705',
    floorBase: '#151711',
    floorSubtle: '#1f2219',
    floorAccent: 'rgba(184, 204, 46, 0.19)',
    wallFill: '#24281d',
    wallTop: '#3c402c',
    wallBorder: '#060609',
    pillarFill: '#2d3022',
    pillarHighlight: '#b8943a',
    accent: '#b8cc2e',
  },
  {
    id: 'void',
    name: 'Catedral de Obsidiana',
    fusionLabel: 'Abisal · Sigilista',
    defaultAesthetic: 'cyberpunk',
    secondaryAesthetic: 'gothic',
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
