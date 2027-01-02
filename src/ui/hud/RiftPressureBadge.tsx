import React from 'react';
import { describeRiftPressure } from '../../data/riftPressureRules';

/** Rift indicator of the room header: pressure tier with its name. */
export const RiftPressureBadge: React.FC<{ pressure: number }> = React.memo(({ pressure }) => {
  const view = describeRiftPressure(pressure);
  return (
    <span
      data-testid="sector-rift-pressure-badge"
      title={view.rules.join(' · ')}
      className="y2k-cut-sm px-2 py-0.5 text-[13px] font-semibold border border-[#d9776c]/70 bg-[#131416] text-[#d9776c]"
    >
      Grieta {view.level}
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
          className="px-2 py-0.5 text-[13px] font-medium border border-[#3a352c] bg-[#131416]/90 text-[#c7bfae]"
        >
          {rule}
        </span>
      ))}
    </div>
  );
});

RiftPressureRules.displayName = 'RiftPressureRules';
