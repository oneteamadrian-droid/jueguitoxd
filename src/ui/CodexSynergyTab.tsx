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
      <div className="col-span-full text-sm font-semibold text-[#c9973e] pt-1">
        Fantasías (<span className="font-mono-tabular">{discoveredFantasies.size}/{RUN_FANTASY_CATALOG.length}</span>) · Momentos cumbre (<span className="font-mono-tabular">{discoveredPeaks.size}/{RUN_FANTASY_CATALOG.length}</span>)
      </div>
      {RUN_FANTASY_CATALOG.map((f) => {
        const seen = discoveredFantasies.has(f.id);
        const peakSeen = discoveredPeaks.has(f.id);
        return (
          <div
            key={f.id}
            data-testid={`codex-fantasy-${f.id}`}
            className={`bg-[#131416] border p-3 text-left flex flex-col justify-between ${
              peakSeen ? 'border-[#a47c43]' : 'border-[#2f2d29]'
            }`}
            style={{ opacity: seen ? 1 : 0.65 }}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] mb-0.5">
                <span className="text-[#a58a5c]">
                  {f.shortLabel} · {SYNERGY_TIER_THRESHOLDS.join(' / ')}
                </span>
                {peakSeen && (
                  <span className="text-[#c9973e] font-medium">
                    Cumbre
                  </span>
                )}
              </div>
              <div className="font-display font-semibold text-base text-[#ece3cf]">
                {seen ? f.name : 'Fantasía oculta'}
              </div>
              {seen ? (
                <div className="mt-1.5 space-y-1 text-[13px] leading-snug text-[#c7bfae]">
                  {f.tiers.map((t) => (
                    <div key={t.tier}>
                      <span className="font-semibold text-[#ece3cf]">
                        Nivel {t.tier} · {t.title}:
                      </span>{' '}
                      {t.summary}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 text-[13px] text-[#a39e93] mt-1 leading-snug">
                  Alcanza nivel {SYNERGY_TIER_THRESHOLDS[0]} combinando armas, reliquias, oficios o runas.
                </p>
              )}
            </div>
            <div className="mt-2 pt-2 border-t border-[#2f2d29] text-[13px]">
              <span className={peakSeen ? 'text-[#c9973e] font-medium' : 'text-[#a39e93]'}>
                Cumbre: {peakSeen ? f.peakName : `Sin descubrir (alcanza nivel ${SYNERGY_TIER_THRESHOLDS[2]} y actívalo en combate)`}
              </span>
            </div>
          </div>
        );
      })}

      {/* 8 Cross-Fantasy Catalysts */}
      <div className="col-span-full text-sm font-semibold text-[#a58a5c] pt-2">
        Catalizadores cruzados (<span className="font-mono-tabular">{discoveredCatalysts.size}/{CATALYST_CATALOG.length}</span>)
      </div>
      {CATALYST_CATALOG.map((cat) => {
        const seen = discoveredCatalysts.has(cat.id);
        const fA = RUN_FANTASY_MAP[cat.pair[0]];
        const fB = RUN_FANTASY_MAP[cat.pair[1]];
        return (
          <div
            key={cat.id}
            data-testid={`codex-catalyst-${cat.id}`}
            className="bg-[#131416] border border-[#2f2d29] p-3 text-left"
            style={{ opacity: seen ? 1 : 0.65 }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] mb-0.5">
              <span className="text-[#c9973e]">
                {fA.shortLabel} + {fB.shortLabel}
              </span>
              <span className="text-[#a39e93] font-mono-tabular">2 + 2</span>
            </div>
            <div className="font-display font-semibold text-base text-[#ece3cf]">
              {seen ? cat.name : 'Catalizador oculto'}
            </div>
            <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
              {seen
                ? cat.ruleSummary
                : `Alcanza nivel 2 en ${fA.name} y ${fB.name} a la vez.`}
            </p>
          </div>
        );
      })}
    </>
  );
};
