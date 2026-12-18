import React from 'react';
import type { HudSnapshot } from '../core/types';
import { ReconnectBanner } from './ReconnectBanner';

/** Squad health list (desktop side column, ultra-compact translucent top strip on mobile) + modal owner banner. */
export const SquadHud: React.FC<{ hud: HudSnapshot; compactMobile?: boolean }> = ({ hud, compactMobile = false }) => {
  if (hud.squad.length <= 1) return null;
  const upgradeOpen = hud.phase === 'upgrade';
  const iOwn = hud.modalOwnerSlot === hud.localPlayerSlot;
  const owner = hud.squad.find((m) => m.slot === hud.modalOwnerSlot);

  return (
    <>
      {compactMobile ? (
        <div
          data-testid="squad-hud"
          className="pointer-events-none fixed left-0 right-0 z-10 flex items-center justify-center gap-1 px-2 select-none"
          style={{ top: 'calc(max(2px, var(--safe-top)) + 34px)' }}
          aria-label="Escuadrón"
        >
          {hud.squad.map((m) => {
            const ratio = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
            return (
              <div
                key={m.slot}
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-sm border bg-[#08090d]/58 text-[9px] font-mono ${
                  m.isLocal ? 'border-[#e5dfd2]/70' : 'border-[#4a4e59]/60'
                }`}
              >
                <span className="inline-block w-1.5 h-1.5 shrink-0" style={{ backgroundColor: m.accentColor }} />
                <span className="truncate max-w-[44px] text-[#e5dfd2]">{m.name}</span>
                <div className="w-7 h-1 bg-[#1a1c22] overflow-hidden shrink-0">
                  <div
                    className="h-full"
                    style={{
                      width: `${(m.downed ? m.reviveProgress : ratio) * 100}%`,
                      backgroundColor: m.downed ? '#2ea893' : ratio > 0.5 ? '#2ea893' : ratio > 0.25 ? '#c9973e' : '#d92638',
                    }}
                  />
                </div>
              </div>
            );
          })}
          {hud.netTelemetry && (
            <span
              data-testid="net-telemetry"
              className="px-1 py-0.5 bg-[#08090d]/58 border border-[#3a3e47]/60 text-[8px] font-mono-tabular text-[#dad5c7]"
            >
              {hud.netTelemetry.rttMs}ms
            </span>
          )}
        </div>
      ) : (
        <div
          data-testid="squad-hud"
          className="pointer-events-none absolute right-2 sm:right-3.5 top-[64px] sm:top-[68px] z-10 flex flex-col items-end gap-1 w-[132px] sm:w-[190px]"
          aria-label="Escuadrón"
        >
          {hud.squad.map((m) => {
            const ratio = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
            const pipCount = Math.min(8, Math.max(1, m.maxHp));
            const filledPips = Math.round(ratio * pipCount);
            return (
              <div
                key={m.slot}
                className={`y2k-cut-sm crucible-frame w-full border px-2 py-1 bg-[#0b0d13]/92 ${
                  m.isLocal ? 'border-[#c89b54]' : 'border-[#4e5d73]'
                } ${m.downed ? 'border-[#e11d48]' : ''}`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-mono leading-tight">
                  <span className="flex items-center gap-1 min-w-0">
                    <span className="text-[10px] font-bold shrink-0" style={{ color: m.accentColor }} aria-hidden="true">◈</span>
                    <span className="truncate text-[#e5dfd2]">{m.name}</span>
                  </span>
                  <span className={m.downed ? 'text-[#fda4af] font-bold' : 'text-[#9b968a] font-mono-tabular'}>
                    {m.downed ? '✚ CAÍDO' : `${m.hp}/${m.maxHp}`}
                  </span>
                </div>
                {m.downed ? (
                  <div className="mt-1 h-[5px] bg-[#1a1c22] border border-[#4e5d73]/60 overflow-hidden">
                    <div
                      className="h-full bg-[#22d3ee]"
                      style={{ width: `${Math.round(m.reviveProgress * 100)}%` }}
                    />
                  </div>
                ) : (
                  <div className="mt-1 flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: pipCount }, (_, idx) => (
                      <span
                        key={idx}
                        className="flex-1 h-[4px] border border-[#060609]"
                        style={{
                          backgroundColor:
                            idx < filledPips
                              ? ratio > 0.5
                                ? '#2ea893'
                                : ratio > 0.25
                                  ? '#f5c469'
                                  : '#e11d48'
                              : '#1a1e29',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div className="hidden sm:block y2k-label text-[9px] text-[#c9973e] px-1">
            {hud.difficultyLabel}
          </div>
          {hud.netTelemetry && (
            <div
              data-testid="net-telemetry"
              className="flex items-center gap-1.5 px-1.5 py-0.5 bg-[#0c0d11]/88 border border-[#3a3e47] text-[9px] font-mono font-mono-tabular text-[#9b968a]"
              title={`Latencia ${hud.netTelemetry.rttMs} ms · Jitter ${hud.netTelemetry.jitterMs} ms · Buffer ${hud.netTelemetry.interpDelayMs} ms`}
            >
              <span
                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    hud.netTelemetry.quality === 'lan' || hud.netTelemetry.quality === 'good'
                      ? '#2ea893'
                      : hud.netTelemetry.quality === 'fair'
                        ? '#c9973e'
                        : '#d92638',
                }}
              />
              <span className="text-[#e5dfd2]">{hud.netTelemetry.rttMs}ms</span>
              <span className="text-[#6d6a63]">±{hud.netTelemetry.jitterMs}</span>
            </div>
          )}
        </div>
      )}

      {upgradeOpen && (
        <div
          data-testid="modal-owner-banner"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[60] y2k-frame border-[#c9973e] px-4 py-2 text-center text-xs font-mono text-[#e5dfd2]"
        >
          {iOwn ? (
            <>TU TURNO DE ELEGIR // <span className="text-[#c9973e] font-bold">{hud.modalSecondsLeft}s</span></>
          ) : (
            <>
              <span style={{ color: owner?.accentColor }}>{hud.modalOwnerName || owner?.name || 'Un compañero'}</span> está eligiendo //{' '}
              <span className="text-[#c9973e] font-bold">{hud.modalSecondsLeft}s</span>
            </>
          )}
        </div>
      )}

      <ReconnectBanner reconnect={hud.netReconnect} />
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
    className="fixed inset-0 z-[70] flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/80 y2k-scanlines"
  >
    <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
    <div className="y2k-frame y2k-frame-reticle w-full max-w-sm p-5 border-[#5a5f6b] my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll">
      <div className="y2k-label text-[10px] font-bold text-[#c9973e] mb-1">SESIÓN ACTIVA //</div>
      <h2 className="font-display font-bold text-2xl uppercase tracking-[0.06em] text-[#e5dfd2] mb-1">Menú</h2>
      <p className="text-xs font-mono text-[#9b968a] mb-4">La partida sigue en marcha para tus compañeros.</p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onResume}
          className="y2k-btn-primary min-h-[46px] font-display font-bold uppercase tracking-[0.14em] cursor-pointer"
        >
          Volver al juego
        </button>
        {isHost && (
          <button
            type="button"
            onClick={onBackToLobby}
            className="y2k-btn-ghost min-h-[42px] font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer"
          >
            Terminar y volver al lobby (todos)
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="y2k-cut-sm min-h-[42px] bg-[#1a0b0e] hover:bg-[#321218] border border-[#d92638]/80 text-[#e5dfd2] font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer transition-colors"
        >
          {isHost ? 'Salir (termina la partida para todos)' : 'Salir de la partida'}
        </button>
      </div>
    </div>
    </div>
  </div>
);

interface CoopEndProps {
  hud: HudSnapshot;
  isHost: boolean;
  onRetry: () => void;
  onReturnToHub?: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
}

export const CoopEndModal: React.FC<CoopEndProps> = ({ hud, isHost, onRetry, onReturnToHub, onBackToLobby, onLeave }) => (
  <div
    data-testid="coop-gameover"
    className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/90 y2k-scanlines"
  >
    <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
    <div className="y2k-frame y2k-frame-reticle w-full max-w-md border-[#d92638] p-5 sm:p-6 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll">
      <div aria-hidden="true" className="y2k-hatch h-1.5 w-full mb-3 bg-[#d92638]/40 border-b border-[#060609]" />
      <div className="y2k-label text-[10px] font-bold text-[#d92638] mb-1">
        FIN DE LA INCURSIÓN // {hud.playerCount} JUGADORES
      </div>
      <h2 className="font-display font-bold text-3xl uppercase tracking-[0.06em] text-[#e5dfd2] mb-1">
        El escuadrón cayó
      </h2>
      {hud.defeatReason && <p className="text-xs font-mono text-[#d92638] mb-3">{hud.defeatReason}</p>}
      <div className="grid grid-cols-2 gap-2 my-4 text-center">
        <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
          <div className="y2k-label text-[9px] text-[#9b968a]">PTS //</div>
          <div className="font-mono-tabular font-bold text-base text-[#e5dfd2] mt-0.5">{hud.score.toLocaleString()}</div>
        </div>
        <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
          <div className="y2k-label text-[9px] text-[#9b968a]">SEC //</div>
          <div className="font-mono-tabular font-bold text-sm text-[#c9973e] mt-0.5">
            E{hud.floorNumber} · Sala {hud.roomInStage || 1}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {isHost ? (
          <>
            {onReturnToHub && (
              <button
                type="button"
                onClick={onReturnToHub}
                data-testid="coop-return-hub"
                className="y2k-btn-primary min-h-[46px] font-display font-bold uppercase tracking-[0.14em] cursor-pointer"
              >
                Volver a la Ciudad-Hub (escuadra)
              </button>
            )}
            <button
              type="button"
              onClick={onRetry}
              data-testid="coop-retry"
              className="y2k-btn-ghost min-h-[44px] font-display font-bold uppercase tracking-[0.14em] cursor-pointer"
            >
              Intentar de nuevo (misma escuadra)
            </button>
            <button
              type="button"
              onClick={onBackToLobby}
              className="y2k-btn-ghost min-h-[42px] font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer"
            >
              Volver al lobby
            </button>
          </>
        ) : (
          <div className="text-xs font-mono text-[#dad5c7] border border-[#3a3e47] bg-[#08090c] px-3 py-3 text-center">
            Esperando a que el anfitrión decida…
          </div>
        )}
        <button
          type="button"
          onClick={onLeave}
          className="min-h-[42px] bg-transparent hover:bg-[#171920] text-[#9b968a] hover:text-[#e5dfd2] font-mono text-xs font-bold uppercase tracking-[0.14em] cursor-pointer transition-colors"
        >
          Salir de la sala
        </button>
      </div>
    </div>
    </div>
  </div>
);

export const Toast: React.FC<{ text: string | null }> = ({ text }) =>
  text ? (
    <div
      role="status"
      data-testid="toast"
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-[80] max-w-[90vw] y2k-cut-sm border border-[#c9973e] bg-[#0c0d11]/96 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#e5dfd2]"
      style={{ bottom: 'max(16px, calc(var(--safe-bottom) + 8px))' }}
    >
      {text}
    </div>
  ) : null;
