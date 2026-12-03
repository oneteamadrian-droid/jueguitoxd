import type { AestheticStyle, ResolvedAesthetic } from '../core/types';

export interface AestheticThemeConfig {
  id: ResolvedAesthetic;
  label: string;
  shortLabel: string;
  floorOverlay: string;
  accentOverride: string;
  secondaryAccent: string;
  trimStroke: string;
  vignetteTint: string;
  moteColor: string;
  pattern: 'y2k' | 'gothic' | 'brutalism' | 'cyberpunk' | 'steampunk' | 'nanopunk' | 'futurism' | 'normal';
}

export const AESTHETIC_OPTIONS: ReadonlyArray<{ id: AestheticStyle; label: string }> = [
  { id: 'auto', label: 'Dinámica (Por Bioma)' },
  { id: 'brutalism', label: 'Brutalismo' },
  { id: 'gothic', label: 'Gótico' },
  { id: 'cyberpunk', label: 'Cyberpunk' },
  { id: 'y2k', label: 'Y2K Cromo' },
  { id: 'steampunk', label: 'Steampunk' },
  { id: 'nanopunk', label: 'Nanopunk' },
  { id: 'futurism', label: 'Futurismo' },
  { id: 'normal', label: 'Clásico' },
];

export const AESTHETIC_THEMES: Record<ResolvedAesthetic, AestheticThemeConfig> = {
  brutalism: {
    id: 'brutalism',
    label: 'Brutalismo',
    shortLabel: 'BRUTAL',
    floorOverlay: 'rgba(218, 212, 198, 0.03)',
    accentOverride: '#d93829',
    secondaryAccent: '#c26c38',
    trimStroke: '#8f603f',
    vignetteTint: 'rgba(6, 6, 9, 0.72)',
    moteColor: 'rgba(202, 146, 96, 0.34)',
    pattern: 'brutalism',
  },
  gothic: {
    id: 'gothic',
    label: 'Gótico',
    shortLabel: 'GÓTICO',
    floorOverlay: 'rgba(185, 28, 48, 0.035)',
    accentOverride: '#be183b',
    secondaryAccent: '#c9973e',
    trimStroke: '#7f1d2d',
    vignetteTint: 'rgba(6, 4, 6, 0.76)',
    moteColor: 'rgba(214, 178, 114, 0.34)',
    pattern: 'gothic',
  },
  cyberpunk: {
    id: 'cyberpunk',
    label: 'Cyber-Oculto',
    shortLabel: 'OCULTO',
    floorOverlay: 'rgba(190, 24, 71, 0.03)',
    accentOverride: '#be1847',
    secondaryAccent: '#e0dbd0',
    trimStroke: '#7a2542',
    vignetteTint: 'rgba(6, 5, 8, 0.75)',
    moteColor: 'rgba(216, 206, 194, 0.3)',
    pattern: 'cyberpunk',
  },
  y2k: {
    id: 'y2k',
    label: 'Y2K Acero',
    shortLabel: 'Y2K',
    floorOverlay: 'rgba(216, 212, 198, 0.03)',
    accentOverride: '#2ea893',
    secondaryAccent: '#dad5c7',
    trimStroke: '#6d7c86',
    vignetteTint: 'rgba(5, 7, 10, 0.7)',
    moteColor: 'rgba(208, 214, 210, 0.34)',
    pattern: 'y2k',
  },
  steampunk: {
    id: 'steampunk',
    label: 'Fragua Ritual',
    shortLabel: 'FRAGUA',
    floorOverlay: 'rgba(201, 151, 62, 0.035)',
    accentOverride: '#dc2626',
    secondaryAccent: '#c9973e',
    trimStroke: '#9c6e2b',
    vignetteTint: 'rgba(7, 5, 5, 0.74)',
    moteColor: 'rgba(214, 152, 74, 0.36)',
    pattern: 'steampunk',
  },
  nanopunk: {
    id: 'nanopunk',
    label: 'Voltaje Ácido',
    shortLabel: 'VOLT',
    floorOverlay: 'rgba(184, 204, 46, 0.03)',
    accentOverride: '#b8cc2e',
    secondaryAccent: '#b8943a',
    trimStroke: '#7c8432',
    vignetteTint: 'rgba(6, 7, 5, 0.72)',
    moteColor: 'rgba(184, 204, 46, 0.34)',
    pattern: 'nanopunk',
  },
  futurism: {
    id: 'futurism',
    label: 'Monolito',
    shortLabel: 'ACERO',
    floorOverlay: 'rgba(204, 212, 220, 0.03)',
    accentOverride: '#dad5c7',
    secondaryAccent: '#2ea893',
    trimStroke: '#687684',
    vignetteTint: 'rgba(5, 7, 10, 0.7)',
    moteColor: 'rgba(218, 213, 199, 0.32)',
    pattern: 'futurism',
  },
  normal: {
    id: 'normal',
    label: 'Tinta Cruda',
    shortLabel: 'CRUDO',
    floorOverlay: 'rgba(255, 255, 255, 0.015)',
    accentOverride: '#e0dbd0',
    secondaryAccent: '#c26c38',
    trimStroke: '#575b66',
    vignetteTint: 'rgba(6, 6, 9, 0.72)',
    moteColor: 'rgba(210, 204, 192, 0.25)',
    pattern: 'normal',
  },
};
