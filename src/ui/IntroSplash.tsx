import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

/**
 * Pantalla brutalista de entrada presentando a "oneteamadrian".
 * Avanza automáticamente al menú principal tras ~2.1s o al pulsar clic / Espacio / Enter.
 */
export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1750);
    const doneTimer = window.setTimeout(() => onFinish(), 2250);

    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        onFinish();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onFinish]);

  return (
    <div
      data-testid="intro-splash"
      onClick={onFinish}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060609] y2k-scanlines cursor-pointer select-none transition-opacity duration-500 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center text-center px-6">
        {/* Sigilo geométrico de autor */}
        <svg viewBox="0 0 80 80" className="w-16 h-16 mb-5" aria-hidden="true">
          <polygon points="14,6 66,6 74,14 74,66 66,74 14,74 6,66 6,14" fill="#101116" stroke="#c9973e" strokeWidth="2.2" />
          <circle cx="40" cy="40" r="24" fill="none" stroke="#4a4e59" strokeWidth="1.2" />
          <polygon points="40,17 57,44 40,62 23,44" fill="#191b21" stroke="#e5dfd2" strokeWidth="2" />
          <line x1="40" y1="18" x2="40" y2="62" stroke="#d92638" strokeWidth="2.6" />
          <line x1="29" y1="44" x2="51" y2="44" stroke="#c9973e" strokeWidth="2.2" />
          <rect x="31" y="34" width="5" height="3" fill="#e5dfd2" />
          <rect x="44" y="34" width="5" height="3" fill="#e5dfd2" />
        </svg>

        <span className="y2k-label text-[10px] font-bold text-[#c9973e] mb-2">
          UN JUEGO CREADO POR //
        </span>

        <h1
          className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-[0.1em] text-[#e5dfd2]"
          style={{ textShadow: '3px 3px 0 #060609' }}
        >
          oneteamadrian
        </h1>

        <div className="mt-5 flex items-center gap-2 w-44">
          <span className="h-[2px] w-8 bg-[#d92638]" />
          <span className="h-px flex-1 bg-[#4a4e59]" />
          <span className="h-[2px] w-8 bg-[#d92638]" />
        </div>

        <p className="mt-6 text-[11px] font-mono uppercase tracking-[0.2em] text-[#9b968a]">
          CLIC O [ESPACIO] PARA CONTINUAR
        </p>
      </div>
    </div>
  );
};
