import React from 'react';
import type { HudRelicEntry, HudTagSynergyEntry } from '../../core/types';

interface RelicBuildBarProps {
  relics: HudRelicEntry[];
  tagSynergies: HudTagSynergyEntry[];
  activeSynergiesCount: number;
  rpgLevel?: number;
  unspentPoints?: number;
  skillPointsAvailable?: number;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onToggleRouteMap?: () => void;
  onTacticalPing?: () => void;
}

/**
 * Compact tactical Y2K chip strip below vitals: keeps combat edges unobstructed while
 * surfacing relic count, persistent RPG level / unspent points, [TAB] Build/RPG/Skills, and [M] Route Map.
 */
export const RelicBuildBar: React.FC<RelicBuildBarProps> = React.memo(({
  relics,
  tagSynergies,
  activeSynergiesCount,
  rpgLevel = 1,
  unspentPoints = 0,
  skillPointsAvailable = 0,
  drawerOpen,
  onToggleDrawer,
  onToggleRouteMap,
  onTacticalPing,
}) => {
  const totalRelicStacks = relics.reduce((sum, r) => sum + r.stacks, 0);
  const totalSynergies = tagSynergies.length + activeSynergiesCount;
  const totalPendingPts = unspentPoints + skillPointsAvailable;

  return (
    <div className="flex items-center gap-1.5 self-start">
      <button
        type="button"
        data-testid="relic-build-bar"
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleDrawer();
        }}
        aria-expanded={drawerOpen}
        title="Abrir Inspector de Build, Personaje RPG, Habilidades y Ruta [TAB]"
        className={`pointer-events-auto y2k-cut-sm inline-flex items-center gap-1.5 px-2.5 py-1 border font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
          drawerOpen
            ? 'bg-[#211b10] border-[#c89b54] text-[#e5dfd2]'
            : totalPendingPts > 0
              ? 'bg-[#1a160c]/95 border-[#f5c469] text-[#fde68a] hover:border-[#fde047]'
              : 'bg-[#0b0d13]/92 border-[#4e5d73] text-[#dad5c7] hover:border-[#c89b54] hover:text-[#e5dfd2]'
        }`}
      >
        <span className="px-1 py-0.5 bg-[#1a1c22] border border-[#4a4e59] text-[9px] text-[#c9973e] leading-none">
          TAB
        </span>
        <span className="tabular-nums">NVL {rpgLevel} · {totalRelicStacks}</span>
        {totalPendingPts > 0 && (
          <span
            data-testid="rpg-points-badge"
            className="px-1 py-0.5 bg-[#c9973e] text-[#060609] text-[9px] font-extrabold leading-none animate-pulse"
          >
            +{totalPendingPts}
          </span>
        )}
        {totalSynergies > 0 && (
          <span
            data-testid="build-synergy-badge"
            className="px-1 py-0.5 bg-[#c9973e]/20 border border-[#c9973e] text-[#fde047] text-[9px] leading-none tabular-nums"
          >
            ✦{totalSynergies}
          </span>
        )}
      </button>

      {onToggleRouteMap && (
        <button
          type="button"
          data-testid="route-map-chip"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleRouteMap();
          }}
          title="Abrir Mapa de Ruta del Acto [M]"
          className="pointer-events-auto y2k-cut-sm inline-flex items-center gap-1 px-2 py-1 bg-[#0e1015]/92 border border-[#4a4e59] hover:border-[#c9973e] text-[#dad5c7] hover:text-[#fde047] font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer"
        >
          <span className="text-[#c9973e]">[M]</span>
          <span>RUTA</span>
        </button>
      )}

      {onTacticalPing && (
        <button
          type="button"
          data-testid="quick-tactical-ping-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            onTacticalPing();
          }}
          title="Ping táctico [V]"
          className="pointer-events-auto y2k-cut-sm inline-flex items-center gap-1 px-2 py-1 bg-[#0e1015]/92 border border-[#4a4e59] hover:border-[#c9973e] text-[#dad5c7] hover:text-[#fde047] font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer"
        >
          <span className="text-[#c9973e]">[V]</span>
          <span>PING</span>
        </button>
      )}
    </div>
  );
});
