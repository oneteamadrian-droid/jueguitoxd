import React from 'react';
import type { HudNetReconnect } from '../core/hudTypes';

interface ReconnectBannerProps {
  reconnect?: HudNetReconnect;
}

/** Non-blocking banner shown to a guest while automatically reconnecting via sessionToken. */
export const ReconnectBanner: React.FC<ReconnectBannerProps> = ({ reconnect }) => {
  if (!reconnect) return null;

  return (
    <div
      role="status"
      data-testid="reconnect-banner"
      className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[65] y2k-frame border-[#c9973e] bg-[#17130b]/95 px-4 py-2 text-center text-xs font-mono text-[#e5dfd2] flex items-center gap-2"
    >
      <span className="inline-block w-2 h-2 rounded-full bg-[#c9973e] animate-pulse shrink-0" />
      <span>
        RECONECTANDO A <strong className="text-[#c9973e]">{reconnect.roomCode}</strong> // INTENTO #{reconnect.attempt} ·{' '}
        <span className="font-mono-tabular text-[#c9973e]">{reconnect.remainingSec}s</span>
      </span>
    </div>
  );
};
