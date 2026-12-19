import type { AestheticStyle, ResolvedAesthetic } from '../core/types';

export const LEGACY_AESTHETIC_IDS = [
  'brutalism',
  'gothic',
  'cyberpunk',
  'y2k',
  'steampunk',
  'nanopunk',
  'futurism',
  'normal',
] as const;

export type LegacyAestheticId = (typeof LEGACY_AESTHETIC_IDS)[number];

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
  pattern: 'plano';
}

/** Maps all 8 legacy aesthetics, 'auto', 'plano', or unknown saved values to 'plano'. */
export function migrateAestheticStyle(_raw: unknown): ResolvedAesthetic {
  return 'plano';
}

export const AESTHETIC_OPTIONS: ReadonlyArray<{ id: AestheticStyle; label: string }> = [
  { id: 'plano', label: 'Plano del Arquitecto' },
];

export const AESTHETIC_THEMES: Record<ResolvedAesthetic, AestheticThemeConfig> = {
  plano: {
    id: 'plano',
    label: 'Plano del Arquitecto',
    shortLabel: 'PLANO',
    floorOverlay: 'rgba(207, 214, 224, 0.025)',
    accentOverride: '#f4a8f4',
    secondaryAccent: '#e8b84b',
    trimStroke: '#64748b',
    vignetteTint: 'rgba(6, 8, 12, 0.72)',
    moteColor: 'rgba(207, 214, 224, 0.28)',
    pattern: 'plano',
  },
};
