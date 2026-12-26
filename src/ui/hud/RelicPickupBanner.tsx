import React from 'react';
import type { HudRelicBanner } from '../../core/types';

interface RelicPickupBannerProps {
  banner: HudRelicBanner | null;
}

/**
 * Non-blocking 2.4s one-line Y2K notification plate rendered when acquiring a relic or activating a tag synergy.
 */
export const RelicPickupBanner: React.FC<RelicPickupBannerProps> = React.memo(({ banner }) => {
  if (!banner) return null;
  const isSynergy = banner.kind === 'synergy';

  return (
    <div
      data-testid="relic-pickup-banner"
      className="pointer-events-none y2k-frame max-w-full px-3 py-1 font-mono text-[10px] text-[#dad5c7] truncate"
      style={{
        borderColor: banner.accentColor,
        borderLeftWidth: isSynergy ? '3px' : '1px',
        borderRightWidth: isSynergy ? '3px' : '1px',
      }}
    >
      <span className="font-bold text-[11px] uppercase tracking-[0.12em]" style={{ color: banner.accentColor }}>
        {banner.title}
      </span>{' '}
      {banner.subtitle}
    </div>
  );
});
