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
      className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[65] y2k-frame border-[#a47c43] bg-[#0e0f11]/95 px-4 py-2 text-center text-[13px] text-[#ece3cf]"
    >
      <span>
        Reconectando a <strong className="font-mono-tabular text-[#c9973e] font-semibold">{reconnect.roomCode}</strong>, intento{' '}
        <span className="font-mono-tabular">{reconnect.attempt}</span> (
        <span className="font-mono-tabular text-[#c9973e]">{reconnect.remainingSec} s</span>)
      </span>
    </div>
  );
};
