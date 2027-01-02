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
        className="y2k-btn-ghost inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 border-[#a47c43] text-[#c9973e] text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 10l5 5 5-5M12 15V4" />
        </svg>
        Instalar aplicación
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="y2k-btn-ghost inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
        >
          Instalar en iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex flex-col items-center justify-start pointer-events-auto modal-backdrop-scroll bg-[#05060b]/88"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
              <div className="crucible-modal-shell w-full max-w-sm p-6 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll">
                <h3 id="ios-install-title" className="m-0 font-display font-semibold text-xl text-[#ece3cf]">
                  Instalar en iPhone o iPad
                </h3>
                <p className="mt-3 text-sm text-[#c7bfae] leading-relaxed">
                  1. Pulsa el icono de <strong className="text-[#ece3cf]">Compartir</strong> en Safari.
                  <br />
                  2. Baja y elige <strong className="text-[#ece3cf]">Añadir a pantalla de inicio</strong>.
                  <br />
                  3. Juega a <strong className="text-[#c9973e]">{GAME_TITLE}</strong> a pantalla completa incluso sin internet.
                </p>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="y2k-btn-primary mt-5 w-full min-h-[44px] font-display font-semibold text-sm cursor-pointer"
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
      className="fixed z-40 y2k-cut-sm bg-[#0e0f11]/94 border border-[#a47c43] px-3 py-1 text-[13px] text-[#ece3cf] pointer-events-none"
      style={{
        top: 'calc(max(6px, var(--safe-top)) + 36px)',
        right: 'max(10px, var(--safe-right))',
      }}
    >
      Sin conexión · copia local
    </div>
  );
};
