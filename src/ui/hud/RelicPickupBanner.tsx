import React from 'react';
import type { HudRelicBanner } from '../../core/types';

interface RelicPickupBannerProps {
  banner: HudRelicBanner | null;
}

/**
 * Non-blocking 2.4s notification banner rendered when acquiring a relic or activating a tag synergy.
 */
export const RelicPickupBanner: React.FC<RelicPickupBannerProps> = React.memo(({ banner }) => {
  if (!banner) return null;
  const isSynergy = banner.kind === 'synergy';

  return (
    <div
      data-testid="relic-pickup-banner"
      className="pointer-events-none px-3.5 py-2 bg-[#0b101d]/95 border shadow-xl text-center max-w-[360px]"
      style={{
        borderColor: banner.accentColor,
        boxShadow: isSynergy ? `0 0 22px ${banner.accentColor}44` : `0 0 12px ${banner.accentColor}26`,
      }}
    >
      <div
        className="font-mono font-bold text-[11px] sm:text-xs uppercase tracking-wider"
        style={{ color: banner.accentColor }}
      >
        {banner.title}
      </div>
      <div className="text-[10px] sm:text-[11px] text-slate-300 leading-snug mt-0.5 line-clamp-2">
        {banner.subtitle}
      </div>
    </div>
  );
});
