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
 * Distinct high-contrast aggressive dungeon palettes, each fused with
 * signature aesthetic movements (Brutalism, Gothic, Steampunk, Y2K/Futurism, Nanopunk, Cyberpunk).
 */
export const BIOME_PALETTES: readonly BiomePalette[] = [
  {
    id: 'tech',
    name: 'Catacumbas de Hormigón',
    fusionLabel: 'Brutalismo · Gótico',
    defaultAesthetic: 'brutalism',
    secondaryAesthetic: 'gothic',
    bossName: 'VERDUGO DEL MONOLITO',
    bossSubtitle: 'Centinela de Hierro y Ceniza',
    voidFill: '#0b0c10',
    floorBase: '#1b1d24',
    floorSubtle: '#232630',
    floorAccent: 'rgba(245, 158, 11, 0.16)',
    wallFill: '#2b2f3c',
    wallTop: '#41475a',
    wallBorder: '#090a0e',
    pillarFill: '#333846',
    pillarHighlight: '#f59e0b',
    accent: '#f59e0b',
  },
  {
    id: 'lava',
    name: 'Fragua de Escoria',
    fusionLabel: 'Steampunk · Volcánico',
    defaultAesthetic: 'steampunk',
    secondaryAesthetic: 'brutalism',
    bossName: 'COLOSO DE LA CALDERA',
    bossSubtitle: 'Señor del Vapor y Magma',
    voidFill: '#110705',
    floorBase: '#231310',
    floorSubtle: '#2d1814',
    floorAccent: 'rgba(249, 115, 22, 0.24)',
    wallFill: '#3a1d17',
    wallTop: '#592d22',
    wallBorder: '#120604',
    pillarFill: '#45221a',
    pillarHighlight: '#f97316',
    accent: '#fb923c',
  },
  {
    id: 'ice',
    name: 'Cripta de Titanio',
    fusionLabel: 'Futurismo · Y2K Cromo',
    defaultAesthetic: 'y2k',
    secondaryAesthetic: 'futurism',
    bossName: 'ARCONTE CERO ABSOLUTO',
    bossSubtitle: 'Príncipe de Cromo y Escarcha',
    voidFill: '#070d16',
    floorBase: '#132030',
    floorSubtle: '#1a2c42',
    floorAccent: 'rgba(56, 189, 248, 0.22)',
    wallFill: '#203752',
    wallTop: '#33577d',
    wallBorder: '#070f1a',
    pillarFill: '#294666',
    pillarHighlight: '#7dd3fc',
    accent: '#38bdf8',
  },
  {
    id: 'toxic',
    name: 'Cloaca Bio-Sintética',
    fusionLabel: 'Nanopunk · Corrosivo',
    defaultAesthetic: 'nanopunk',
    secondaryAesthetic: 'cyberpunk',
    bossName: 'ENJAMBRE MATRIARCA',
    bossSubtitle: 'Plaga de Nanomáquinas Ácidas',
    voidFill: '#060f09',
    floorBase: '#132117',
    floorSubtle: '#1a2d1f',
    floorAccent: 'rgba(52, 211, 153, 0.22)',
    wallFill: '#1e3525',
    wallTop: '#2f523a',
    wallBorder: '#071009',
    pillarFill: '#26422f',
    pillarHighlight: '#34d399',
    accent: '#34d399',
  },
  {
    id: 'void',
    name: 'Catedral Neón del Abismo',
    fusionLabel: 'Cyberpunk · Gótico',
    defaultAesthetic: 'cyberpunk',
    secondaryAesthetic: 'gothic',
    bossName: 'ÁRBITRO DEL ABISMO',
    bossSubtitle: 'Ejecutor de Neón y Sangre',
    voidFill: '#0a0612',
    floorBase: '#191129',
    floorSubtle: '#221738',
    floorAccent: 'rgba(236, 72, 153, 0.22)',
    wallFill: '#2c1e4a',
    wallTop: '#452e73',
    wallBorder: '#0b0617',
    pillarFill: '#362459',
    pillarHighlight: '#ec4899',
    accent: '#f43f5e',
  },
];
