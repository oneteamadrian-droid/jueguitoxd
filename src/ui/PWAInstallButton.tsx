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
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#141b2a] hover:bg-[#1e2940] border border-violet-400/70 text-violet-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-[#141b2a] hover:bg-[#1e2940] border border-slate-600 text-slate-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Instalar en iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-5 pointer-events-auto"
            style={{ backgroundColor: 'rgba(8, 11, 18, 0.9)' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm bg-[#0f1523] border border-blue-400/70 p-6 shadow-2xl">
              <h3 id="ios-install-title" className="font-display font-bold text-xl text-slate-100">
                Instalar en iPhone / iPad
              </h3>
              <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                1. Pulsa el icono de <strong className="text-slate-100">Compartir</strong> en Safari.
                <br />
                2. Baja y elige <strong className="text-slate-100">Añadir a pantalla de inicio</strong>.
                <br />
                3. Juega <strong className="text-sky-300">Solo un Roguelike Normal</strong> a pantalla completa incluso sin internet.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-display font-bold text-sm transition-colors cursor-pointer"
              >
                Entendido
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
      className="fixed bottom-4 right-4 z-40 bg-[#0e131f] border border-sky-400/70 px-3.5 py-2 text-xs font-medium text-sky-200 shadow-lg pointer-events-none"
    >
      Modo sin conexión · Jugando desde caché local
    </div>
  );
};
