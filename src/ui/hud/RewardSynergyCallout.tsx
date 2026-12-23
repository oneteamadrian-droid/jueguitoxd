import React from 'react';
import { RUN_FANTASY_MAP } from '../../data/runFantasies';
import { SYNERGY_TIER_THRESHOLDS } from '../../data/synergyBalance';
import type { RewardSynergyCallout as RewardSynergyCalloutData } from '../../systems/synergyEvaluator';

interface RewardSynergyCalloutProps {
  callout?: RewardSynergyCalloutData;
  compact?: boolean;
}

/**
 * Build-direction callout block rendered directly on relic, weapon, and swap reward cards
 * so the player immediately spots Tier 2/4/6 unlocks and Cross-Fantasy Catalysts mid-run.
 */
export const RewardSynergyCallout: React.FC<RewardSynergyCalloutProps> = ({ callout, compact = false }) => {
  if (!callout) return null;
  const hasContent =
    callout.unlocksCatalysts.length > 0 ||
    callout.unlocksTiers.length > 0 ||
    callout.advancesFantasies.length > 0 ||
    callout.addedTags.length > 0;
  if (!hasContent) return null;

  return (
    <div data-testid="reward-synergy-callout" className={`${compact ? 'mt-2 space-y-1' : 'mb-3 space-y-1.5'} font-mono`}>
      {/* Highest-priority alert: unlocks a Cross-Fantasy Catalyst (Tier 2+2) */}
      {callout.unlocksCatalysts.map((cat) => (
        <div
          key={cat.catalystId}
          data-testid="callout-catalyst-unlock"
          className="y2k-cut-sm px-2 py-1 bg-[#1e1024] border border-l-4 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#fde68a]"
          style={{ borderColor: cat.color }}
        >
          ✦ ACTIVA CATALIZADOR: {cat.name}
        </div>
      ))}

      {/* Tier 2 / 4 / 6 Run Fantasy unlock */}
      {callout.unlocksTiers.map((u) => (
        <div
          key={`${u.fantasyId}-${u.tier}`}
          data-testid="callout-fantasy-tier-unlock"
          className="px-2 py-1 bg-[#18140b] border border-l-4 text-[10px] font-bold uppercase tracking-[0.12em] text-[#f8fafc]"
          style={{ borderColor: u.color }}
        >
          ▲ {u.glyph} NIVEL {u.tier}: {u.name}
          {u.tier === SYNERGY_TIER_THRESHOLDS[2] ? ' ★ CUMBRE' : ''}
        </div>
      ))}

      {/* Fantasy tag chips & progress toward next threshold */}
      <div className="flex flex-wrap items-center gap-1">
        {callout.addedTags.map((tagId) => {
          const def = RUN_FANTASY_MAP[tagId];
          const prog = callout.advancesFantasies.find((a) => a.fantasyId === tagId);
          const isBuildMatch = Boolean(prog && prog.nextCount >= SYNERGY_TIER_THRESHOLDS[0]);
          return (
            <span
              key={tagId}
              data-testid={isBuildMatch ? 'callout-fantasy-match' : undefined}
              className={`px-1.5 py-0.5 border text-[9px] font-bold uppercase tracking-[0.1em] ${
                isBuildMatch ? 'bg-[#171a24]' : 'bg-[#08090c]'
              }`}
              style={{ borderColor: isBuildMatch ? def.accentColor : `${def.accentColor}99`, color: def.accentColor }}
            >
              {def.glyph} {def.shortLabel}
              {prog ? ` ${prog.nextCount}/${prog.nextThreshold}` : ''}
              {isBuildMatch ? ' · AFÍN' : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
};
