import React from 'react';
import { CATALYST_CATALOG, RUN_FANTASY_CATALOG, RUN_FANTASY_MAP } from '../data/runFantasies';
import { SYNERGY_TIER_THRESHOLDS } from '../data/synergyBalance';

interface CodexSynergyTabProps {
  discoveredFantasies: ReadonlySet<string>;
  discoveredCatalysts: ReadonlySet<string>;
  discoveredPeaks: ReadonlySet<string>;
}

/**
 * Codex archive tab presenting all 10 Run Fantasies (2/4/6 + Peak Moment badges)
 * and all 8 Cross-Fantasy Catalysts (auto-unlocked when discovered in a run).
 */
export const CodexSynergyTab: React.FC<CodexSynergyTabProps> = ({
  discoveredFantasies,
  discoveredCatalysts,
  discoveredPeaks,
}) => {
  return (
    <>
      {/* 10 Run Fantasies */}
      <div className="col-span-full font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#c9973e] pt-1">
        FANTASÍAS DE RUN ({discoveredFantasies.size}/{RUN_FANTASY_CATALOG.length}) · MOMENTOS CUMBRE ({discoveredPeaks.size}/{RUN_FANTASY_CATALOG.length})
      </div>
      {RUN_FANTASY_CATALOG.map((f) => {
        const seen = discoveredFantasies.has(f.id);
        const peakSeen = discoveredPeaks.has(f.id);
        return (
          <div
            key={f.id}
            data-testid={`codex-fantasy-${f.id}`}
            className="bg-[#0c0d11] border p-3 text-left flex flex-col justify-between"
            style={{ borderColor: seen ? f.accentColor : '#262933', opacity: seen ? 1 : 0.62 }}
          >
            <div>
              <div className="flex items-center justify-between text-[10px] font-mono uppercase mb-1">
                <span style={{ color: f.accentColor }}>
                  {f.glyph} {f.shortLabel} // {SYNERGY_TIER_THRESHOLDS.join('·')}
                </span>
                {peakSeen && (
                  <span className="px-1.5 py-0.5 bg-[#21190c] border border-[#fde047] text-[#fde047] text-[9px] font-bold">
                    ★ CUMBRE
                  </span>
                )}
              </div>
              <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
                {seen ? f.name : 'FANTASÍA OCULTA'}
              </div>
              {seen ? (
                <div className="mt-1.5 space-y-1 text-[10px] leading-snug text-[#c7c2b6]">
                  {f.tiers.map((t) => (
                    <div key={t.tier}>
                      <span className="font-mono font-bold" style={{ color: f.accentColor }}>
                        [{t.tier}] {t.title}:
                      </span>{' '}
                      {t.summary}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-[#9b968a] mt-1">
                  Alcanza Nivel {SYNERGY_TIER_THRESHOLDS[0]} de esta fantasía combinando armas, reliquias, clases o runas.
                </p>
              )}
            </div>
            <div className="mt-2 pt-1.5 border-t border-[#232630] font-mono text-[10px]">
              <span className={peakSeen ? 'text-[#fde047] font-bold' : 'text-[#6d6a63]'}>
                ★ CUMBRE: {peakSeen ? f.peakName : `??? (Alcanza Nivel ${SYNERGY_TIER_THRESHOLDS[2]} y detónalo en combate)`}
              </span>
            </div>
          </div>
        );
      })}

      {/* 8 Cross-Fantasy Catalysts */}
      <div className="col-span-full font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#c084fc] pt-2">
        CATALIZADORES CRUZADOS ({discoveredCatalysts.size}/{CATALYST_CATALOG.length})
      </div>
      {CATALYST_CATALOG.map((cat) => {
        const seen = discoveredCatalysts.has(cat.id);
        const fA = RUN_FANTASY_MAP[cat.pair[0]];
        const fB = RUN_FANTASY_MAP[cat.pair[1]];
        return (
          <div
            key={cat.id}
            data-testid={`codex-catalyst-${cat.id}`}
            className="bg-[#120d16] border p-3 text-left"
            style={{ borderColor: seen ? cat.accentColor : '#2c2235', opacity: seen ? 1 : 0.62 }}
          >
            <div className="flex items-center justify-between text-[10px] font-mono uppercase mb-1">
              <span style={{ color: cat.accentColor }}>
                ✦ {fA.shortLabel} + {fB.shortLabel}
              </span>
              <span className="text-[#9b968a]">2+2</span>
            </div>
            <div className="font-display font-bold text-sm uppercase text-[#e5dfd2]">
              {seen ? cat.name : 'CATALIZADOR OCULTO'}
            </div>
            <p className="text-[11px] text-[#9b968a] mt-1 leading-snug">
              {seen
                ? cat.ruleSummary
                : `Alcanza Nivel 2 en ${fA.name} y ${fB.name} simultáneamente.`}
            </p>
          </div>
        );
      })}
    </>
  );
};
