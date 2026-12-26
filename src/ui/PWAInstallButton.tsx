import React, { useState } from 'react';
import { GAME_TITLE } from '../data/gameIdentity';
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
        className="y2k-btn-ghost inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 border-[#c9973e]/80 text-[#c9973e] font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer whitespace-nowrap shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 10l5 5 5-5M12 15V4" />
        </svg>
        Instalar App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="y2k-btn-ghost inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer whitespace-nowrap shrink-0"
        >
          Instalar en iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-start pointer-events-auto modal-backdrop-scroll bg-[#060609]/92 y2k-scanlines"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
            <div className="y2k-frame y2k-frame-reticle w-full max-w-sm p-6 my-auto shrink-0 modal-card-compact modal-pad-tight border-[#c9973e] overflow-y-auto safe-overlay-scroll">
              <h3 id="ios-install-title" className="font-display font-bold text-xl uppercase tracking-wider text-[#e5dfd2]">
                Instalar en iPhone / iPad
              </h3>
              <p className="mt-3 text-sm text-[#c7c2b6] leading-relaxed">
                1. Pulsa el icono de <strong className="text-[#e5dfd2]">Compartir</strong> en Safari.
                <br />
                2. Baja y elige <strong className="text-[#e5dfd2]">Añadir a pantalla de inicio</strong>.
                <br />
                3. Juega <strong className="text-[#c9973e]">{GAME_TITLE}</strong> a pantalla completa incluso sin internet.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="y2k-btn-primary mt-5 w-full min-h-[44px] font-display font-bold uppercase tracking-[0.14em] text-sm cursor-pointer"
              >
                Entendido
              </button>
            </div>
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
      className="fixed z-40 y2k-cut-sm bg-[#0e1015]/92 border border-[#c9973e] px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[#e5dfd2] pointer-events-none"
      style={{
        top: 'calc(max(6px, var(--safe-top)) + 36px)',
        right: 'max(10px, var(--safe-right))',
      }}
    >
      MODO OFFLINE // CACHÉ LOCAL
    </div>
  );
};
