import React from 'react';

export interface TelemetryAndControlsProps {
  gold: number;
  curses: number;
  score: number;
  combo: number;
  muted: boolean;
  musicMuted: boolean;
  onToggleMute: () => void;
  onToggleMusicMute: () => void;
  onPause: () => void;
}

export const TelemetryAndControls: React.FC<TelemetryAndControlsProps> = React.memo(({
  gold,
  curses,
  score,
  combo,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusicMute,
  onPause,
}) => (
  <div className="flex items-center gap-1.5">
    <div className="flex items-center gap-2 sm:gap-3 bg-[#0c111b]/92 border border-slate-500/75 px-2 sm:px-3 py-1.5 shadow-lg">
      <div className="text-right">
        <div className="text-[9px] font-mono uppercase tracking-wider text-sky-300/90">Oro</div>
        <div
          data-testid="hud-gold"
          className="font-mono font-bold text-xs sm:text-sm text-sky-200 tabular-nums"
        >
          {gold}
        </div>
      </div>

      {curses > 0 && (
        <div className="text-right border-l border-slate-700 pl-2">
          <div className="text-[9px] font-mono uppercase tracking-wider text-violet-400">Mald.</div>
          <div
            data-testid="hud-curses"
            className="font-mono font-bold text-xs sm:text-sm text-violet-300 tabular-nums"
          >
            {curses}
          </div>
        </div>
      )}

      <div className="text-right border-l border-slate-700 pl-2">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">Pts</div>
        <div className="font-mono font-bold text-xs sm:text-sm text-slate-100 tabular-nums">
          {score.toLocaleString()}
        </div>
      </div>

      <div className="text-right border-l border-slate-700 pl-2 hidden sm:block">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-400">Combo</div>
        <div
          className={`font-mono font-bold text-sm tabular-nums ${
            combo >= 2.5 ? 'text-violet-300' : 'text-sky-300'
          }`}
        >
          {combo.toFixed(1)}x
        </div>
      </div>
    </div>

    <div className="flex items-center gap-1 pointer-events-auto">
      <button
        type="button"
        data-testid="toggle-music-button"
        aria-label={musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMusicMute();
        }}
        className={`min-w-[44px] min-h-[44px] flex items-center justify-center border transition-colors cursor-pointer ${
          musicMuted
            ? 'bg-[#0c111b]/92 border-slate-700 text-slate-500 hover:bg-[#1b2438]'
            : 'bg-[#0c111b]/92 border-violet-400/75 text-violet-300 hover:bg-[#1b2438]'
        }`}
        title={musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
          {musicMuted && <line x1="3" y1="3" x2="21" y2="21" />}
        </svg>
      </button>

      <button
        type="button"
        aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMute();
        }}
        className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0c111b]/92 hover:bg-[#1b2438] border border-slate-500/75 text-slate-200 transition-colors cursor-pointer"
        title={muted ? 'Activar sonido (M)' : 'Silenciar (M)'}
      >
        {muted ? (
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            <line x1="23" y1="9" x2="17" y2="15" />
            <line x1="17" y1="9" x2="23" y2="15" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M11 5L6 9H2v6h4l5 4V5z" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        )}
      </button>

      <button
        type="button"
        aria-label="Pausar juego"
        onClick={(e) => {
          e.currentTarget.blur();
          onPause();
        }}
        className="min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0c111b]/92 hover:bg-[#1b2438] border border-slate-500/75 text-slate-200 transition-colors cursor-pointer"
        title="Pausar (Esc)"
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
          <rect x="6" y="4" width="4" height="16" />
          <rect x="14" y="4" width="4" height="16" />
        </svg>
      </button>
    </div>
  </div>
));
