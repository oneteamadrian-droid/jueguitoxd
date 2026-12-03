import React from 'react';
import type { HudRelicEntry, HudTagSynergyEntry } from '../../core/types';

interface RelicBuildBarProps {
  relics: HudRelicEntry[];
  tagSynergies: HudTagSynergyEntry[];
  activeSynergiesCount: number;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
}

/**
 * Compact tactical Y2K chip below vitals: keeps combat edges unobstructed while
 * surfacing relic count, active synergy indicator, and one-click / [TAB] build inspection.
 */
export const RelicBuildBar: React.FC<RelicBuildBarProps> = React.memo(({
  relics,
  tagSynergies,
  activeSynergiesCount,
  drawerOpen,
  onToggleDrawer,
}) => {
  const totalRelicStacks = relics.reduce((sum, r) => sum + r.stacks, 0);
  const totalSynergies = tagSynergies.length + activeSynergiesCount;

  return (
    <button
      type="button"
      data-testid="relic-build-bar"
      onClick={(e) => {
        e.currentTarget.blur();
        onToggleDrawer();
      }}
      aria-expanded={drawerOpen}
      title="Abrir Inspector de Build y Estadísticas [TAB]"
      className={`pointer-events-auto y2k-cut-sm inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono text-[10px] font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer self-start ${
        drawerOpen
          ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
          : 'bg-[#0e1015]/92 border-[#4a4e59] text-[#dad5c7] hover:border-[#e5dfd2] hover:text-[#e5dfd2]'
      }`}
    >
      <span className="px-1 py-0.5 bg-[#1a1c22] border border-[#4a4e59] text-[9px] text-[#c9973e] leading-none">
        TAB
      </span>
      <span className="tabular-nums">BUILD · {totalRelicStacks}</span>
      {totalSynergies > 0 && (
        <span
          data-testid="build-synergy-badge"
          className="px-1 py-0.5 bg-[#c9973e]/20 border border-[#c9973e] text-[#fde047] text-[9px] leading-none tabular-nums"
        >
          ✦{totalSynergies}
        </span>
      )}
    </button>
  );
});
