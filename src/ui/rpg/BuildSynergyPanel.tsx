import React from 'react';
import {
  SYNERGY_SOURCE_LABELS,
  type BuildSynergyMatrix,
  type SynergySource,
} from '../../core/rpg/buildSynergyMatrix';

interface BuildSynergyPanelProps {
  matrix?: BuildSynergyMatrix;
}

const SOURCE_COLORS: Readonly<Record<SynergySource, string>> = {
  class: '#c9973e',
  weapon: '#ece3cf',
  relic: '#a58a5c',
  equipment: '#c7bfae',
  rune: '#a39e93',
};

const TIER_ROMAN = ['', 'I', 'II', 'III'] as const;

/**
 * Unified synergy matrix panel: cross-source tags, active doctrines, socketed runes, and nearby synergies.
 */
export const BuildSynergyPanel: React.FC<BuildSynergyPanelProps> = ({ matrix }) => {
  if (!matrix) return null;

  const topTags = matrix.tagBreakdown.filter((t) => t.total > 0).slice(0, 6);

  return (
    <div data-testid="build-synergy-panel" className="flex flex-col gap-2.5">
      <div className="text-sm font-semibold text-[#c9973e]">
        Doctrinas activas ({matrix.activeDoctrines.length})
      </div>

      {matrix.activeDoctrines.length > 0 ? (
        <div className="flex flex-col gap-2">
          {matrix.activeDoctrines.map((doc) => (
            <div
              key={doc.id}
              data-testid={`active-doctrine-${doc.id}`}
              className="y2k-cut-sm bg-[#131416] border px-3 py-2"
              style={{ borderColor: doc.accentColor }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                <span style={{ color: doc.accentColor }}>
                  {doc.name}, nivel {TIER_ROMAN[doc.activeTier]}
                </span>
                <span className="text-[13px] font-normal text-[#c7bfae] font-mono-tabular">
                  {doc.totalTagScore} marcas, {doc.contributingSources.length} fuentes
                </span>
              </div>
              {doc.activeTierInfo && (
                <p className="text-[13px] text-[#c7bfae] mt-1 leading-snug">
                  <strong className="text-[#ece3cf] font-semibold">{doc.activeTierInfo.title}:</strong> {doc.activeTierInfo.ruleSummary}
                </p>
              )}
              <div className="flex flex-wrap gap-x-2 gap-y-1 mt-1.5 text-[13px]">
                {doc.contributingSources.map((src) => (
                  <span key={src} style={{ color: SOURCE_COLORS[src] }}>
                    {SYNERGY_SOURCE_LABELS[src]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="border border-[#2f2d29] bg-[#131416] px-3 py-2 text-[13px] text-[#a39e93]">
          Sin doctrina activa. Reúne 3 o más marcas iguales desde al menos 2 orígenes (oficio, arma, reliquia, equipo o runa).
        </div>
      )}

      {topTags.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {topTags.map((t) => (
            <div
              key={t.tag}
              className="y2k-cut-sm px-2.5 py-1.5 border border-[#2f2d29] bg-[#131416] text-[13px]"
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span style={{ color: t.color }}>{t.label}</span>
                <span className="text-[#ece3cf] font-mono-tabular font-normal">
                  {t.total} ({t.sources.length} {t.sources.length === 1 ? 'fuente' : 'fuentes'})
                </span>
              </div>
              <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-[13px]">
                {t.sources.map((src) => (
                  <span
                    key={src}
                    style={{ color: SOURCE_COLORS[src] }}
                    title={`${SYNERGY_SOURCE_LABELS[src]}: +${t.bySource[src]}`}
                  >
                    {SYNERGY_SOURCE_LABELS[src]}: {t.bySource[src]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {matrix.socketedRunes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {matrix.socketedRunes.map((sr) => (
            <span
              key={sr.sourceUid}
              title={sr.def.ruleSummary}
              className="px-2 py-0.5 border border-[#2f2d29] bg-[#131416] text-[13px] font-semibold"
              style={{ color: sr.def.accentColor }}
            >
              {sr.def.name.replace('Runa de ', '')}
            </span>
          ))}
        </div>
      )}

      {matrix.missingSuggestions.length > 0 && (
        <div className="border-t border-[#2f2d29] pt-2 flex flex-col gap-1 text-[13px]">
          <span className="text-[#a58a5c] font-semibold">Sinergias cercanas</span>
          {matrix.missingSuggestions.slice(0, 2).map((doc) => (
            <div key={doc.id} className="text-[#c7bfae] leading-snug">
              <strong style={{ color: doc.accentColor }} className="font-semibold">
                {doc.shortName}:
              </strong>{' '}
              {doc.missingHint}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
