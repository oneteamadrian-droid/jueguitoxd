import React from 'react';
import type { HudSnapshot } from '../core/types';

/** Left-side list with every squad member's health, plus the "who is choosing" banner. */
export const SquadHud: React.FC<{ hud: HudSnapshot }> = ({ hud }) => {
  if (hud.squad.length <= 1) return null;
  const upgradeOpen = hud.phase === 'upgrade';
  const iOwn = hud.modalOwnerSlot === hud.localPlayerSlot;
  const owner = hud.squad.find((m) => m.slot === hud.modalOwnerSlot);

  return (
    <>
      <div
        data-testid="squad-hud"
        className="pointer-events-none absolute left-2 top-[96px] sm:top-[118px] z-10 flex flex-col gap-0.5 sm:gap-1 w-[118px] sm:w-[176px]"
        aria-label="Escuadrón"
      >
        {hud.squad.map((m) => {
          const ratio = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
          return (
            <div
              key={m.slot}
              className={`border px-1.5 sm:px-2 py-0.5 sm:py-1 bg-[#0b101a]/80 ${m.isLocal ? 'border-sky-300/80' : 'border-slate-700'} ${m.downed ? 'opacity-90' : ''}`}
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono leading-tight">
                <span className="flex items-center gap-1 min-w-0">
                  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.accentColor }} />
                  <span className="truncate text-slate-100">{m.name}</span>
                </span>
                <span className={m.downed ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                  {m.downed ? 'CAÍDO' : `${m.hp}/${m.maxHp}`}
                </span>
              </div>
              <div className="mt-0.5 sm:mt-1 h-[4px] sm:h-[5px] bg-slate-800">
                <div
                  className="h-full"
                  style={{
                    width: `${(m.downed ? m.reviveProgress : ratio) * 100}%`,
                    backgroundColor: m.downed ? '#34d399' : ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e',
                  }}
                />
              </div>
            </div>
          );
        })}
        <div className="hidden sm:block text-[9px] font-mono uppercase tracking-wider text-violet-300/90 px-1">
          {hud.difficultyLabel}
        </div>
      </div>

      {upgradeOpen && (
        <div
          data-testid="modal-owner-banner"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[60] border border-violet-400/80 bg-[#0e131f]/95 px-4 py-2 text-center text-xs font-mono text-slate-100"
        >
          {iOwn ? (
            <>Tu turno de elegir · <span className="text-amber-300 font-bold">{hud.modalSecondsLeft}s</span></>
          ) : (
            <>
              <span style={{ color: owner?.accentColor }}>{hud.modalOwnerName || owner?.name || 'Un compañero'}</span> está eligiendo ·{' '}
              <span className="text-amber-300 font-bold">{hud.modalSecondsLeft}s</span>
            </>
          )}
        </div>
      )}
    </>
  );
};

interface CoopMenuProps {
  isHost: boolean;
  onResume: () => void;
  onLeave: () => void;
  onBackToLobby: () => void;
}

/** Squad runs never freeze for everyone, so "pause" is just a personal menu over the live game. */
export const CoopMenu: React.FC<CoopMenuProps> = ({ isHost, onResume, onLeave, onBackToLobby }) => (
  <div
    data-testid="coop-menu"
    className="fixed inset-0 z-[70] flex items-center justify-center p-4 select-none"
    style={{ backgroundColor: 'rgba(7, 10, 17, 0.72)' }}
  >
    <div className="w-full max-w-sm bg-[#0e131f] border border-blue-400/60 p-5 shadow-2xl">
      <h2 className="font-display font-bold text-2xl uppercase text-slate-100 mb-1">Menú</h2>
      <p className="text-xs font-mono text-slate-400 mb-4">La partida sigue en marcha para tus compañeros.</p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onResume}
          className="min-h-[46px] bg-gradient-to-r from-blue-600 to-violet-600 border border-sky-300/80 text-white font-display font-bold uppercase tracking-wider cursor-pointer"
        >
          Volver al juego
        </button>
        {isHost && (
          <button
            type="button"
            onClick={onBackToLobby}
            className="min-h-[42px] bg-[#161e30] hover:bg-[#222d47] border border-slate-500/80 text-slate-100 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Terminar y volver al lobby (todos)
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="min-h-[42px] bg-transparent hover:bg-rose-950/40 border border-rose-400/60 text-rose-200 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          {isHost ? 'Salir (termina la partida para todos)' : 'Salir de la partida'}
        </button>
      </div>
    </div>
  </div>
);

interface CoopEndProps {
  hud: HudSnapshot;
  isHost: boolean;
  onRetry: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
}

export const CoopEndModal: React.FC<CoopEndProps> = ({ hud, isHost, onRetry, onBackToLobby, onLeave }) => (
  <div
    data-testid="coop-gameover"
    className="fixed inset-0 z-30 flex items-center justify-center p-4 select-none overflow-y-auto"
    style={{ backgroundColor: 'rgba(7, 10, 17, 0.88)' }}
  >
    <div className="w-full max-w-md bg-[#0e131f] border border-blue-400/60 p-5 sm:p-6 shadow-2xl my-auto">
      <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-violet-300 mb-1">
        Fin de la incursión · {hud.playerCount} jugadores
      </div>
      <h2 className="font-display font-bold text-3xl uppercase text-slate-100 mb-1">El escuadrón cayó</h2>
      {hud.defeatReason && <p className="text-sm text-fuchsia-300 mb-3">{hud.defeatReason}</p>}
      <div className="grid grid-cols-2 gap-2 my-4 text-center">
        <div className="bg-[#090d16] border border-slate-700 p-2.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Puntos</div>
          <div className="font-mono font-bold text-base text-slate-100 tabular-nums">{hud.score.toLocaleString()}</div>
        </div>
        <div className="bg-[#090d16] border border-slate-700 p-2.5">
          <div className="text-[10px] font-mono uppercase text-slate-400">Progreso</div>
          <div className="font-mono font-bold text-sm text-violet-300 tabular-nums">
            E{hud.floorNumber} · Sala {hud.roomInStage || 1}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {isHost ? (
          <>
            <button
              type="button"
              onClick={onRetry}
              data-testid="coop-retry"
              className="min-h-[46px] bg-gradient-to-r from-blue-600 to-violet-600 border border-sky-300/80 text-white font-display font-bold uppercase tracking-wider cursor-pointer"
            >
              Intentar de nuevo (misma escuadra)
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="min-h-[42px] bg-[#161e30] hover:bg-[#222d47] border border-slate-500/80 text-slate-100 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Volver al lobby
            </button>
          </>
        ) : (
          <div className="text-xs font-mono text-slate-300 border border-slate-700 bg-[#090d16] px-3 py-3 text-center">
            Esperando a que el anfitrión decida…
          </div>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="min-h-[42px] bg-transparent hover:bg-[#172034] text-slate-400 hover:text-slate-100 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          Salir de la sala
        </button>
      </div>
    </div>
  </div>
);

export const Toast: React.FC<{ text: string | null }> = ({ text }) =>
  text ? (
    <div
      role="status"
      data-testid="toast"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] max-w-[90vw] border border-amber-300/70 bg-[#0e131f]/95 px-4 py-2 text-xs font-mono text-amber-100 shadow-xl"
    >
      {text}
    </div>
  ) : null;
