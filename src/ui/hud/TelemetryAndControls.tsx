import React from 'react';

export interface TelemetryAndControlsProps {
  gold: number;
  shards?: number;
  securedShards?: number;
  recoveryEchoActive?: boolean;
  chromeOpacity?: number;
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
  shards = 0,
  securedShards = 0,
  recoveryEchoActive = false,
  chromeOpacity = 1,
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
    <div
      data-testid="economy-telemetry-panel"
      className={`y2k-frame crucible-frame flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 py-1.5 ${
        recoveryEchoActive ? 'crucible-echo-active border-[#f5c469]' : 'border-[#c89b54]/65'
      }`}
    >
      <div className="text-right">
        <div className="y2k-label text-[9px] text-[#f5c469]">◆ AU</div>
        <div
          data-testid="hud-gold"
          className="font-mono-tabular font-bold text-xs sm:text-sm text-[#e5dfd2]"
        >
          {gold}
        </div>
      </div>

      {(shards > 0 || securedShards > 0 || recoveryEchoActive) && (
        <div
          data-testid="hud-shards-counter"
          title={
            recoveryEchoActive
              ? 'Eco de Recuperación activo: recupera tus fragmentos caídos'
              : 'Fragmentos portados / asegurados en WorldSaveV2'
          }
          className="text-right border-l border-[#4e5d73]/60 pl-2"
        >
          <div className={`y2k-label text-[9px] ${recoveryEchoActive ? 'text-[#fde047]' : 'text-[#7dd3fc]'}`}>
            {recoveryEchoActive ? '✦ ECO' : '◈ FRG'}
          </div>
          <div className="font-mono-tabular font-bold text-xs sm:text-sm text-[#e0f2fe]">
            {shards}
            <span className="text-[#64748b] text-[10px]">/{securedShards}</span>
          </div>
        </div>
      )}

      {curses > 0 && (
        <div className="text-right border-l border-[#3a3e47] pl-2">
          <div className="y2k-label text-[9px] text-[#d92638]">MLD //</div>
          <div
            data-testid="hud-curses"
            className="font-mono-tabular font-bold text-xs sm:text-sm text-[#d92638]"
          >
            {curses}
          </div>
        </div>
      )}

      <div className="text-right border-l border-[#3a3e47] pl-2">
        <div className="y2k-label text-[9px] text-[#9b968a]">PTS //</div>
        <div className="font-mono-tabular font-bold text-xs sm:text-sm text-[#e5dfd2]">
          {score.toLocaleString()}
        </div>
      </div>

      <div className="text-right border-l border-[#3a3e47] pl-2 hidden sm:block">
        <div className="y2k-label text-[9px] text-[#9b968a]">CMB //</div>
        <div
          className={`font-mono-tabular font-bold text-sm ${
            combo >= 2.5 ? 'text-[#d92638]' : 'text-[#c9973e]'
          }`}
        >
          {combo.toFixed(1)}x
        </div>
      </div>
    </div>

    <div className="flex items-center gap-1 pointer-events-auto crucible-chrome-dim" style={{ opacity: chromeOpacity }}>
      <button
        type="button"
        data-testid="toggle-music-button"
        aria-label={musicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMusicMute();
        }}
        className={`y2k-cut-sm min-w-[44px] min-h-[44px] flex items-center justify-center border transition-colors cursor-pointer ${
          musicMuted
            ? 'bg-[#0e1015]/95 border-[#3a3e47] text-[#6d6a63] hover:bg-[#1a1c22]'
            : 'bg-[#0e1015]/95 border-[#c9973e]/80 text-[#c9973e] hover:bg-[#1a1c22]'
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
        className="y2k-cut-sm min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0e1015]/95 hover:bg-[#1a1c22] border border-[#4a4e59] hover:border-[#e5dfd2] text-[#e5dfd2] transition-colors cursor-pointer"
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
        className="y2k-cut-sm min-w-[44px] min-h-[44px] flex items-center justify-center bg-[#0e1015]/95 hover:bg-[#1a1c22] border border-[#4a4e59] hover:border-[#e5dfd2] text-[#e5dfd2] transition-colors cursor-pointer"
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
