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
    floorOverlay: 'rgba(226, 232, 240, 0.045)',
    accentOverride: '#f59e0b',
    secondaryAccent: '#ef4444',
    trimStroke: '#fbbf24',
    vignetteTint: 'rgba(6, 7, 10, 0.56)',
    moteColor: 'rgba(245, 158, 11, 0.35)',
    pattern: 'brutalism',
  },
  gothic: {
    id: 'gothic',
    label: 'Gótico',
    shortLabel: 'GÓTICO',
    floorOverlay: 'rgba(220, 38, 38, 0.05)',
    accentOverride: '#e11d48',
    secondaryAccent: '#d4af37',
    trimStroke: '#9f1239',
    vignetteTint: 'rgba(12, 4, 8, 0.64)',
    moteColor: 'rgba(244, 63, 94, 0.38)',
    pattern: 'gothic',
  },
  cyberpunk: {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    shortLabel: 'CYBER',
    floorOverlay: 'rgba(6, 182, 212, 0.06)',
    accentOverride: '#00f0ff',
    secondaryAccent: '#ff2a85',
    trimStroke: '#06b6d4',
    vignetteTint: 'rgba(6, 5, 18, 0.58)',
    moteColor: 'rgba(0, 240, 255, 0.45)',
    pattern: 'cyberpunk',
  },
  y2k: {
    id: 'y2k',
    label: 'Y2K Cromo',
    shortLabel: 'Y2K',
    floorOverlay: 'rgba(163, 230, 53, 0.05)',
    accentOverride: '#a3e635',
    secondaryAccent: '#38bdf8',
    trimStroke: '#e2e8f0',
    vignetteTint: 'rgba(5, 11, 20, 0.52)',
    moteColor: 'rgba(226, 232, 240, 0.42)',
    pattern: 'y2k',
  },
  steampunk: {
    id: 'steampunk',
    label: 'Steampunk',
    shortLabel: 'STEAM',
    floorOverlay: 'rgba(217, 119, 6, 0.06)',
    accentOverride: '#f59e0b',
    secondaryAccent: '#b45309',
    trimStroke: '#d97706',
    vignetteTint: 'rgba(16, 9, 4, 0.6)',
    moteColor: 'rgba(251, 191, 36, 0.38)',
    pattern: 'steampunk',
  },
  nanopunk: {
    id: 'nanopunk',
    label: 'Nanopunk',
    shortLabel: 'NANO',
    floorOverlay: 'rgba(52, 211, 153, 0.06)',
    accentOverride: '#10b981',
    secondaryAccent: '#a3e635',
    trimStroke: '#34d399',
    vignetteTint: 'rgba(4, 14, 10, 0.58)',
    moteColor: 'rgba(52, 211, 153, 0.42)',
    pattern: 'nanopunk',
  },
  futurism: {
    id: 'futurism',
    label: 'Futurismo',
    shortLabel: 'FUTURO',
    floorOverlay: 'rgba(148, 163, 184, 0.06)',
    accentOverride: '#38bdf8',
    secondaryAccent: '#f8fafc',
    trimStroke: '#7dd3fc',
    vignetteTint: 'rgba(6, 12, 22, 0.5)',
    moteColor: 'rgba(186, 230, 253, 0.42)',
    pattern: 'futurism',
  },
  normal: {
    id: 'normal',
    label: 'Clásico Oscuro',
    shortLabel: 'CLÁSICO',
    floorOverlay: 'rgba(255, 255, 255, 0.02)',
    accentOverride: '#e2e8f0',
    secondaryAccent: '#f59e0b',
    trimStroke: '#64748b',
    vignetteTint: 'rgba(8, 8, 12, 0.55)',
    moteColor: 'rgba(226, 232, 240, 0.25)',
    pattern: 'normal',
  },
};
