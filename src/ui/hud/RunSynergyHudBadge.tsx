import React from 'react';
import { SYNERGY_TIER_THRESHOLDS } from '../../data/synergyBalance';
import type { HudRunSynergySnapshot } from '../../systems/synergyEvaluator';

interface RunSynergyHudBadgeProps {
  synergies?: HudRunSynergySnapshot;
  hp: number;
  onOpenInspector?: () => void;
}

const TIER_PIPS = SYNERGY_TIER_THRESHOLDS;

/**
 * Compact combat HUD badge showing active Run Fantasies (with 2/4/6 tier pips),
 * active Cross-Fantasy Catalysts, and Peak Moment bar.
 * Switches to solid-backing high-contrast mode at <= 2 HP so readability never degrades
 * against the low-HP crimson vignette.
 */
export const RunSynergyHudBadge: React.FC<RunSynergyHudBadgeProps> = React.memo(({
  synergies,
  hp,
  onOpenInspector,
}) => {
  if (!synergies) return null;
  const { topFantasies, activeCatalysts, activePeak } = synergies;
  if (topFantasies.length === 0 && activeCatalysts.length === 0 && !activePeak) return null;

  const lowHp = hp <= 2;
  const visibleFantasies = topFantasies.slice(0, 3);
  const peakPct = activePeak
    ? Math.max(0, Math.min(100, (activePeak.remainingSec / Math.max(0.1, activePeak.durationSec)) * 100))
    : 0;

  return (
    <div
      data-testid="run-synergy-hud-badge"
      data-low-hp={lowHp ? 'true' : 'false'}
      onClick={onOpenInspector}
      className={`pointer-events-auto flex flex-col gap-1 max-w-[270px] font-mono select-none ${
        onOpenInspector ? 'cursor-pointer' : ''
      }`}
    >
      {/* Active Peak Moment high-impact bar */}
      {activePeak && (
        <div
          data-testid="hud-peak-moment-bar"
          className="y2k-cut-sm px-2 py-1 border-2 bg-[#060609]/96"
          style={{ borderColor: activePeak.accentColor }}
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-[0.12em]">
            <span style={{ color: lowHp ? '#ffffff' : activePeak.accentColor }}>
              ★ {activePeak.glyph} {activePeak.name}
            </span>
            <span className="tabular-nums text-[#f8fafc]">{activePeak.remainingSec.toFixed(1)}s</span>
          </div>
          <div className="mt-1 h-1.5 w-full bg-[#151720] overflow-hidden">
            <div
              className="h-full transition-[width] duration-75"
              style={{ width: `${peakPct}%`, backgroundColor: activePeak.accentColor }}
            />
          </div>
        </div>
      )}

      {/* Active Fantasy tag chips with 2/4/6 tier pips */}
      <div className="flex flex-wrap items-center gap-1">
        {visibleFantasies.map((f) => {
          const isTierActive = f.tier >= SYNERGY_TIER_THRESHOLDS[0];
          return (
            <div
              key={f.id}
              title={`${f.name} (${f.count} etiquetas · Nivel ${f.tier})`}
              className={`y2k-cut-sm inline-flex items-center gap-1.5 px-1.5 py-0.5 border text-[10px] leading-none ${
                lowHp
                  ? 'bg-[#060609]/98 text-[#f8fafc]'
                  : isTierActive
                    ? 'bg-[#0c0e14]/94 text-[#e5dfd2]'
                    : 'bg-[#0a0b10]/85 text-[#9b968a]'
              }`}
              style={{
                borderColor: lowHp
                  ? isTierActive
                    ? '#f5c469'
                    : '#7d818d'
                  : isTierActive
                    ? f.accentColor
                    : '#4e5d73',
              }}
            >
              <span style={{ color: lowHp ? '#ffffff' : f.accentColor }} className="font-bold">
                {f.glyph}
              </span>
              <span className="font-bold tracking-wider">{f.shortLabel}</span>
              <span className="tabular-nums font-bold text-[9px] text-[#dad5c7]">
                {f.count}
                {f.nextThreshold ? `/${f.nextThreshold}` : '★'}
              </span>
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                {TIER_PIPS.map((pip) => {
                  const filled = f.tier >= pip;
                  const partial = !filled && f.count >= pip - 1;
                  return (
                    <span
                      key={pip}
                      className="w-1.5 h-1.5 border"
                      style={{
                        borderColor: filled ? f.accentColor : partial ? '#c9973e' : '#4a4e59',
                        backgroundColor: filled ? f.accentColor : 'transparent',
                      }}
                    />
                  );
                })}
              </span>
            </div>
          );
        })}
      </div>

      {/* Active Cross-Fantasy Catalysts */}
      {activeCatalysts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {activeCatalysts.slice(0, 3).map((cat) => (
            <div
              key={cat.id}
              data-testid={`hud-catalyst-${cat.id}`}
              title={`${cat.name}: ${cat.ruleSummary}`}
              className={`y2k-cut-sm inline-flex items-center gap-1 px-1.5 py-0.5 border text-[9px] font-extrabold uppercase tracking-[0.1em] ${
                lowHp ? 'bg-[#060609]/98 text-[#ffffff]' : 'bg-[#1a131f]/95 text-[#f8fafc]'
              }`}
              style={{ borderColor: lowHp ? '#fde047' : cat.accentColor }}
            >
              <span style={{ color: lowHp ? '#fde047' : cat.accentColor }}>✦</span>
              <span>{cat.shortLabel}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
