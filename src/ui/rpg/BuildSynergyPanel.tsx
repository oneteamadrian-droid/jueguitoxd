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
  class: '#a855f7',
  weapon: '#fb923c',
  relic: '#c9973e',
  equipment: '#2ea893',
  rune: '#38bdf8',
};

const TIER_ROMAN = ['', 'I', 'II', 'III'] as const;

/**
 * Compact Unified Build Synergy Matrix Panel:
 * Displays cross-source tags (Class + Weapon + Relics + Equipment + Runes),
 * active Multi-Source Doctrines, socketed runes, and nearest missing synergies.
 */
export const BuildSynergyPanel: React.FC<BuildSynergyPanelProps> = ({ matrix }) => {
  if (!matrix) return null;

  const topTags = matrix.tagBreakdown.filter((t) => t.total > 0).slice(0, 6);

  return (
    <div data-testid="build-synergy-panel" className="flex flex-col gap-2">
      {/* Active Build Doctrines */}
      <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[#38bdf8]">
        DOCTRINAS MULTI-FUENTE ({matrix.activeDoctrines.length})
      </div>

      {matrix.activeDoctrines.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {matrix.activeDoctrines.map((doc) => (
            <div
              key={doc.id}
              data-testid={`active-doctrine-${doc.id}`}
              className="y2k-cut-sm bg-[#10131c] border px-2.5 py-2"
              style={{ borderColor: doc.accentColor }}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase">
                <span style={{ color: doc.accentColor }}>
                  {doc.glyph} {doc.name} · NIV {TIER_ROMAN[doc.activeTier]}
                </span>
                <span className="text-[#c7c2b6] tabular-nums">
                  {doc.totalTagScore} TAGS · {doc.contributingSources.length} FUENTES
                </span>
              </div>
              {doc.activeTierInfo && (
                <p className="text-[10px] font-mono text-[#d6d1c4] mt-0.5 leading-snug">
                  <strong className="text-[#e5dfd2]">{doc.activeTierInfo.title}:</strong> {doc.activeTierInfo.ruleSummary}
                </p>
              )}
              <div className="flex flex-wrap gap-1 mt-1">
                {doc.contributingSources.map((src) => (
                  <span
                    key={src}
                    className="px-1 py-0.2 bg-[#090b10] border font-mono text-[8px] font-bold uppercase"
                    style={{ borderColor: `${SOURCE_COLORS[src]}88`, color: SOURCE_COLORS[src] }}
                  >
                    {SYNERGY_SOURCE_LABELS[src]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="y2k-cut-sm border border-dashed border-[#343843] bg-[#0e1015] px-2.5 py-2 text-[10px] font-mono text-[#8d887d]">
          Sin Doctrina activa. Combina ≥3 tags compartidos desde ≥2 fuentes (Clase, Arma, Reliquia, Equipo o Runa).
        </div>
      )}

      {/* Cross-Source Tag Breakdown */}
      {topTags.length > 0 && (
        <div className="grid grid-cols-2 gap-1">
          {topTags.map((t) => (
            <div
              key={t.tag}
              className="y2k-cut-sm px-2 py-1 border border-[#2c303a] bg-[#0e1015] font-mono text-[9px]"
            >
              <div className="flex items-center justify-between font-bold">
                <span style={{ color: t.color }}>#{t.label}</span>
                <span className="text-[#e5dfd2] tabular-nums">
                  {t.total} ({t.sources.length}F)
                </span>
              </div>
              <div className="flex flex-wrap gap-0.5 mt-0.5">
                {t.sources.map((src) => (
                  <span
                    key={src}
                    className="text-[8px] uppercase"
                    style={{ color: SOURCE_COLORS[src] }}
                    title={`${SYNERGY_SOURCE_LABELS[src]}: +${t.bySource[src]}`}
                  >
                    {SYNERGY_SOURCE_LABELS[src].slice(0, 3)}:{t.bySource[src]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Socketed Active Runes */}
      {matrix.socketedRunes.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {matrix.socketedRunes.map((sr) => (
            <span
              key={sr.sourceUid}
              title={sr.def.ruleSummary}
              className="px-1.5 py-0.5 border bg-[#0c0e14] font-mono text-[9px] font-bold"
              style={{ borderColor: `${sr.def.accentColor}88`, color: sr.def.accentColor }}
            >
              {sr.def.glyph} {sr.def.name.replace('Runa de ', '')}
            </span>
          ))}
        </div>
      )}

      {/* Missing / Next Synergies */}
      {matrix.missingSuggestions.length > 0 && (
        <div className="y2k-cut-sm border border-[#282c38] bg-[#0c0e13] px-2.5 py-1.5 flex flex-col gap-1 font-mono text-[9px]">
          <span className="text-[#8d887d] font-bold uppercase">SINERGIAS CERCANAS</span>
          {matrix.missingSuggestions.slice(0, 2).map((doc) => (
            <div key={doc.id} className="text-[#b5b0a4] leading-snug">
              <strong style={{ color: doc.accentColor }}>
                {doc.glyph} {doc.shortName}:
              </strong>{' '}
              {doc.missingHint}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
