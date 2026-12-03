import React from 'react';
import type { HudRelicBanner } from '../../core/types';

interface RelicPickupBannerProps {
  banner: HudRelicBanner | null;
}

/**
 * Non-blocking 2.4s Y2K notification plate rendered when acquiring a relic or activating a tag synergy.
 */
export const RelicPickupBanner: React.FC<RelicPickupBannerProps> = React.memo(({ banner }) => {
  if (!banner) return null;
  const isSynergy = banner.kind === 'synergy';

  return (
    <div
      data-testid="relic-pickup-banner"
      className="pointer-events-none y2k-frame px-3.5 py-2 text-center max-w-[360px]"
      style={{
        borderColor: banner.accentColor,
        borderLeftWidth: isSynergy ? '3px' : '1px',
        borderRightWidth: isSynergy ? '3px' : '1px',
      }}
    >
      <div
        className="font-mono font-bold text-[11px] sm:text-xs uppercase tracking-[0.16em]"
        style={{ color: banner.accentColor }}
      >
        {banner.title}
      </div>
      <div className="text-[10px] sm:text-[11px] font-mono text-[#dad5c7] leading-snug mt-0.5 line-clamp-2">
        {banner.subtitle}
      </div>
    </div>
  );
});
