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
    <div className="flex flex-wrap items-center gap-1.5 self-start">
      <button
        type="button"
        data-testid="relic-build-bar"
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleDrawer();
        }}
        aria-expanded={drawerOpen}
        title="Abrir equipo, personaje y habilidades [Tab]"
        className={`pointer-events-auto y2k-cut-sm inline-flex items-center gap-1.5 px-2.5 py-1 border text-[13px] font-medium transition-colors cursor-pointer ${
          drawerOpen
            ? 'bg-[#1a1a1b] border-[#a47c43] text-[#ece3cf]'
            : totalPendingPts > 0
              ? 'bg-[#131416]/95 border-[#a47c43] text-[#c9973e] hover:bg-[#1a1a1b]'
              : 'bg-[#0e0f11]/92 border-[#3a352c] text-[#c7bfae] hover:border-[#a47c43] hover:text-[#ece3cf]'
        }`}
      >
        <span className="text-[#c9973e] font-semibold">[Tab]</span>
        <span className="tabular-nums">Nivel {rpgLevel} · {totalRelicStacks}</span>
        {totalPendingPts > 0 && (
          <span
            data-testid="rpg-points-badge"
            className="px-1.5 py-0.5 bg-[#c9973e] text-[#0e0f11] text-[13px] font-semibold leading-none animate-pulse tabular-nums"
          >
            +{totalPendingPts}
          </span>
        )}
        {totalSynergies > 0 && (
          <span
            data-testid="build-synergy-badge"
            className="text-[#c9973e] text-[13px] font-semibold leading-none tabular-nums"
          >
            · {totalSynergies} {totalSynergies === 1 ? 'sinergia' : 'sinergias'}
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
          title="Abrir mapa de ruta del acto [M]"
          className="pointer-events-auto y2k-cut-sm inline-flex items-center gap-1 px-2.5 py-1 bg-[#0e0f11]/92 border border-[#3a352c] hover:border-[#a47c43] text-[#c7bfae] hover:text-[#ece3cf] text-[13px] font-medium cursor-pointer"
        >
          <span className="text-[#c9973e] font-semibold">[M]</span>
          <span>Ruta</span>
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
          title="Señal táctica [V]"
          className="pointer-events-auto y2k-cut-sm inline-flex items-center gap-1 px-2.5 py-1 bg-[#0e0f11]/92 border border-[#3a352c] hover:border-[#a47c43] text-[#c7bfae] hover:text-[#ece3cf] text-[13px] font-medium cursor-pointer"
        >
          <span className="text-[#c9973e] font-semibold">[V]</span>
          <span>Señal</span>
        </button>
      )}
    </div>
  );
});
