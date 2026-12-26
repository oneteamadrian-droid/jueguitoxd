import React from 'react';
import type { HudDecisionSnapshot } from '../../core/types';
import type { HudRunSynergySnapshot } from '../../systems/synergyEvaluator';
import { collectBuildChips, splitBuildChips } from './buildChips';

interface BuildChipRowProps {
  synergies?: HudRunSynergySnapshot;
  decisions?: HudDecisionSnapshot;
  hp: number;
  /** Chips on screen before the rest becomes `+N`. */
  max: number;
  onOpenInspector?: () => void;
}

const CHIP = 'y2k-cut-sm inline-flex items-center gap-1 px-1.5 py-0.5 border font-mono text-[10px] font-bold leading-none whitespace-nowrap';

/**
 * Build state in one row that never wraps: fantasies, catalysts, pacts and whatever is running. The rest hides behind
 * `+N` and in the inspector. At <= 2 HP the plates turn solid so they read over the crimson vignette.
 */
export const BuildChipRow: React.FC<BuildChipRowProps> = React.memo(({ synergies, decisions, hp, max, onOpenInspector }) => {
  const { visible, hidden } = splitBuildChips(collectBuildChips(synergies, decisions), max);
  if (visible.length === 0) return null;
  const lowHp = hp <= 2;
  const plate = lowHp ? 'bg-[#060609] text-[#f8fafc]' : 'bg-[#0c0e14]/92 text-[#e5dfd2]';

  return (
    <div
      data-testid="build-chip-row"
      data-low-hp={lowHp ? 'true' : 'false'}
      onClick={onOpenInspector}
      className={`pointer-events-auto flex flex-nowrap items-center gap-1 select-none ${onOpenInspector ? 'cursor-pointer' : ''}`}
    >
      {visible.map((chip) => (
        <span
          key={chip.id}
          data-testid={`hud-chip-${chip.id}`}
          title={chip.detail}
          className={`${CHIP} ${plate} ${chip.live || lowHp ? '' : 'opacity-70'}`}
          style={{ borderColor: chip.accent }}
        >
          <span style={{ color: lowHp ? undefined : chip.accent }}>{chip.glyph}</span>
          <span className="max-w-[76px] truncate leading-tight">{chip.label}</span>
          {chip.value && <span className="tabular-nums text-[9px]">{chip.value}</span>}
        </span>
      ))}
      {hidden.length > 0 && (
        <span data-testid="hud-chip-overflow" title={hidden.map((chip) => chip.detail).join('\n')} className={`${CHIP} ${plate} border-[#4e5d73]`}>
          +{hidden.length}
        </span>
      )}
    </div>
  );
});
