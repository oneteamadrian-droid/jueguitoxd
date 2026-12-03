import React from 'react';
import type { HudRelicEntry, HudTagSynergyEntry } from '../../core/types';
import { RELIC_RARITY_META, RELIC_TAG_LABELS } from '../../data/relics';

interface RelicBuildBarProps {
  relics: HudRelicEntry[];
  tagSynergies: HudTagSynergyEntry[];
}

/**
 * Compact Y2K industrial HUD strip listing acquired relics (glyph + rarity edge + stack count)
 * and active emergent tag synergies with native hover tooltips.
 */
export const RelicBuildBar: React.FC<RelicBuildBarProps> = React.memo(({ relics, tagSynergies }) => {
  if (relics.length === 0 && tagSynergies.length === 0) return null;

  return (
    <div
      data-testid="relic-build-bar"
      className="pointer-events-auto flex flex-col gap-1 max-w-[168px] sm:max-w-[264px]"
    >
      {tagSynergies.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {tagSynergies.map((syn) => (
            <div
              key={syn.id}
              title={`${syn.name} (${syn.requirementLabel}): ${syn.shortDesc}`}
              className="y2k-cut-sm flex items-center gap-1 px-1.5 py-0.5 bg-[#0c0d11]/95 border font-mono text-[10px] font-bold uppercase tracking-[0.12em] cursor-help"
              style={{
                borderColor: syn.accentColor,
                color: syn.accentColor,
              }}
            >
              <span>{syn.glyph}</span>
              <span className="truncate max-w-[125px]">{syn.name}</span>
            </div>
          ))}
        </div>
      )}

      {relics.length > 0 && (
        <div className="y2k-cut-sm flex flex-wrap items-center gap-1 bg-[#0e1015]/92 border border-[#4a4e59] p-1">
          {relics.map((relic) => {
            const rarity = RELIC_RARITY_META[relic.rarity];
            const tagText = relic.tags.map((t) => `[${RELIC_TAG_LABELS[t]}]`).join(' ');
            return (
              <div
                key={relic.id}
                title={`${relic.name} (${rarity.label} · ${tagText})${relic.stacks > 1 ? ` x${relic.stacks}` : ''}\n${relic.shortDesc}`}
                className="relative w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center border text-xs font-bold cursor-help transition-transform hover:scale-110"
                style={{
                  borderColor: rarity.border,
                  color: relic.accentColor,
                  backgroundColor: '#090a0e',
                }}
              >
                <span aria-hidden="true">{relic.glyph}</span>
                {relic.stacks > 1 && (
                  <span className="absolute -bottom-1 -right-1 px-0.5 bg-[#060609] border border-[#7d818d] font-mono text-[8px] leading-none text-[#e5dfd2]">
                    x{relic.stacks}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
