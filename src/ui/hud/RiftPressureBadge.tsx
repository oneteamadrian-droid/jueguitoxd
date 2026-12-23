import React from 'react';
import { describeRiftPressure } from '../../data/riftPressureRules';

/** Rift indicator of the room header: pressure tier with its name. */
export const RiftPressureBadge: React.FC<{ pressure: number }> = React.memo(({ pressure }) => {
  const view = describeRiftPressure(pressure);
  return (
    <span
      data-testid="sector-rift-pressure-badge"
      title={view.rules.join(' · ')}
      className="y2k-cut-sm px-1.5 py-0.5 text-[9px] font-mono font-extrabold uppercase tracking-[0.12em] border border-[#a855f7] bg-[#210d30] text-[#e9d5ff]"
    >
      ◈ GRIETA P{view.level}
      {view.name ? ` · ${view.name}` : ''}
    </span>
  );
});

RiftPressureBadge.displayName = 'RiftPressureBadge';

/** Every combat rule active at the current pressure, one chip per rule. */
export const RiftPressureRules: React.FC<{ pressure: number }> = React.memo(({ pressure }) => {
  const { rules } = describeRiftPressure(pressure);
  if (rules.length === 0) return null;
  return (
    <div data-testid="rift-pressure-rules" className="flex flex-wrap justify-center gap-1 mt-1">
      {rules.map((rule) => (
        <span
          key={rule}
          className="px-1.5 py-px text-[9px] font-mono font-bold border border-[#a855f7]/50 bg-[#210d30]/80 text-[#e9d5ff]"
        >
          {rule}
        </span>
      ))}
    </div>
  );
});

RiftPressureRules.displayName = 'RiftPressureRules';
