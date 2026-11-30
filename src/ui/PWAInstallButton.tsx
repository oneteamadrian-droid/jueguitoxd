import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#101827] hover:bg-[#19263d] border border-cyan-500/40 text-cyan-300 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 10l5 5 5-5M12 15V4" />
        </svg>
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#101827] hover:bg-[#19263d] border border-slate-700 text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Install on iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-5 pointer-events-auto"
            style={{ backgroundColor: 'rgba(7, 11, 19, 0.86)' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl bg-[#0f1728] border border-slate-700 p-6 shadow-2xl">
              <h3 id="ios-install-title" className="font-display font-bold text-xl text-slate-50">
                Install on iPhone / iPad
              </h3>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong className="text-slate-100">Share</strong> icon in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-slate-100">Add to Home Screen</strong>.
                <br />
                3. Launch <strong className="text-cyan-300">NEURO-DRIFT</strong> full-screen anytime, even offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[#070b13] font-display font-bold text-sm transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-40 rounded-lg bg-[#1c1917] border border-amber-500/60 px-3.5 py-2 text-xs font-medium text-amber-300 shadow-lg pointer-events-none"
    >
      Offline Mode · Playing from local cache
    </div>
  );
};
