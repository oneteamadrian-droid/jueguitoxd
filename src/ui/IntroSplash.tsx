import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

/**
 * Pantalla de entrada atmosférica estilo Halo CE presentando a "oneteamadrian".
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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#080b12] cursor-pointer select-none transition-opacity duration-500 ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Halo CE cold steel blue-purple radial glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(79, 142, 247, 0.16) 0%, rgba(139, 92, 246, 0.08) 32%, rgba(8, 11, 18, 0) 64%)',
        }}
      />

      <div className="relative flex flex-col items-center text-center px-6">
        {/* Emblema táctico angular */}
        <svg viewBox="0 0 80 80" className="w-16 h-16 mb-5 drop-shadow-[0_6px_22px_rgba(56,189,248,0.3)]">
          <circle cx="40" cy="40" r="34" fill="#101726" stroke="#60a5fa" strokeWidth="2.2" />
          <circle cx="40" cy="40" r="27" fill="none" stroke="#8b5cf6" strokeOpacity="0.65" strokeWidth="1.2" />
          <path d="M24 44 L40 19 L56 44 L40 59 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
          <path d="M40 21 L40 59" stroke="#38bdf8" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M31 44 L49 44" stroke="#a855f7" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="31" y="34" width="5" height="3" fill="#e0f2fe" />
          <rect x="44" y="34" width="5" height="3" fill="#e0f2fe" />
        </svg>

        <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.38em] text-sky-300/85 mb-2">
          Un juego creado por
        </span>

        <h1 className="font-display font-bold text-4xl sm:text-6xl tracking-[0.08em] text-transparent bg-clip-text bg-gradient-to-r from-slate-100 via-sky-200 to-violet-300">
          oneteamadrian
        </h1>

        <div className="mt-5 h-[2px] w-36 bg-gradient-to-r from-transparent via-sky-400/85 to-transparent" />

        <p className="mt-6 text-xs font-mono text-slate-400 tracking-wide">
          Haz clic o pulsa Espacio para continuar
        </p>
      </div>
    </div>
  );
};
