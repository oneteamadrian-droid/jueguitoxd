import React from 'react';
import type { HudSnapshot } from '../core/types';
import { isOnlineMode } from '../systems/localCoop';
import { ReconnectBanner } from './ReconnectBanner';
import { useModalNav } from './useGamepadUi';

/** Squad health list (desktop side column, ultra-compact translucent top strip on mobile) + modal owner banner. */
export const SquadHud: React.FC<{ hud: HudSnapshot; compactMobile?: boolean }> = ({ hud, compactMobile = false }) => {
  if (hud.squad.length <= 1 || !isOnlineMode(hud.multiplayerMode)) return null;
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
                className={`flex items-center gap-1 px-1.5 py-0.5 rounded-sm border bg-[#0e0f11]/75 text-[13px] ${
                  m.isLocal ? 'border-[#a47c43]' : 'border-[#2f2d29]'
                }`}
              >
                <span className="inline-block w-1.5 h-1.5 shrink-0" style={{ backgroundColor: m.accentColor }} />
                <span className="truncate max-w-[54px] text-[#ece3cf]">{m.name}</span>
                <div className="w-7 h-1 bg-[#1a1a1b] overflow-hidden shrink-0">
                  <div
                    className="h-full"
                    style={{
                      width: `${(m.downed ? m.reviveProgress : ratio) * 100}%`,
                      backgroundColor: m.downed ? '#c9973e' : ratio > 0.5 ? '#2ea893' : ratio > 0.25 ? '#c9973e' : '#d9776c',
                    }}
                  />
                </div>
              </div>
            );
          })}
          {hud.netTelemetry && (
            <span
              data-testid="net-telemetry"
              className="px-1.5 py-0.5 bg-[#0e0f11]/75 border border-[#2f2d29] text-[13px] font-mono-tabular text-[#c7bfae]"
            >
              {hud.netTelemetry.rttMs} ms
            </span>
          )}
        </div>
      ) : (
        <div
          data-testid="squad-hud"
          className="pointer-events-none absolute right-2 sm:right-3.5 top-[64px] sm:top-[68px] z-10 flex flex-col items-end gap-1 w-[156px] sm:w-[200px]"
          aria-label="Escuadrón"
        >
          {hud.squad.map((m) => {
            const ratio = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
            const pipCount = Math.min(8, Math.max(1, m.maxHp));
            const filledPips = Math.round(ratio * pipCount);
            return (
              <div
                key={m.slot}
                className={`y2k-cut-sm crucible-frame w-full border px-2 py-1 bg-[#0e0f11]/92 ${
                  m.downed ? 'border-[#d9776c]' : m.isLocal ? 'border-[#a47c43]' : 'border-[#2f2d29]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[13px] leading-tight">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-block w-2 h-2 shrink-0" style={{ backgroundColor: m.accentColor }} />
                    <span className="truncate text-[#ece3cf]">{m.name}</span>
                  </span>
                  <span className={m.downed ? 'text-[#d9776c] font-semibold' : 'text-[#a39e93] font-mono-tabular'}>
                    {m.downed ? 'Caído' : `${m.hp}/${m.maxHp}`}
                  </span>
                </div>
                {m.downed ? (
                  <div className="mt-1 h-[5px] bg-[#1a1a1b] border border-[#3a352c] overflow-hidden">
                    <div
                      className="h-full bg-[#c9973e]"
                      style={{ width: `${Math.round(m.reviveProgress * 100)}%` }}
                    />
                  </div>
                ) : (
                  <div className="mt-1 flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: pipCount }, (_, idx) => (
                      <span
                        key={idx}
                        className="flex-1 h-[4px] border border-[#0e0f11]"
                        style={{
                          backgroundColor:
                            idx < filledPips
                              ? ratio > 0.5
                                ? '#2ea893'
                                : ratio > 0.25
                                  ? '#c9973e'
                                  : '#d9776c'
                              : '#1a1a1b',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <div className="hidden sm:block text-[13px] text-[#a58a5c] px-1">
            {hud.difficultyLabel}
          </div>
          {hud.netTelemetry && (
            <div
              data-testid="net-telemetry"
              className="flex items-center gap-1.5 px-2 py-0.5 bg-[#0e0f11]/88 border border-[#2f2d29] text-[13px] font-mono-tabular text-[#a39e93]"
              title={`Latencia ${hud.netTelemetry.rttMs} ms, variación ${hud.netTelemetry.jitterMs} ms, margen ${hud.netTelemetry.interpDelayMs} ms`}
            >
              <span
                className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    hud.netTelemetry.quality === 'lan' || hud.netTelemetry.quality === 'good'
                      ? '#2ea893'
                      : hud.netTelemetry.quality === 'fair'
                        ? '#c9973e'
                        : '#d9776c',
                }}
              />
              <span className="text-[#ece3cf]">{hud.netTelemetry.rttMs} ms</span>
              <span className="text-[#a39e93]">±{hud.netTelemetry.jitterMs}</span>
            </div>
          )}
        </div>
      )}

      {upgradeOpen && (
        <div
          data-testid="modal-owner-banner"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[60] y2k-frame border-[#a47c43] px-4 py-2 text-center text-[13px] text-[#ece3cf]"
        >
          {iOwn ? (
            <>Tu turno de elegir: <span className="text-[#c9973e] font-semibold font-mono-tabular">{hud.modalSecondsLeft} s</span></>
          ) : (
            <>
              <span style={{ color: owner?.accentColor }}>{hud.modalOwnerName || owner?.name || 'Otra persona'}</span> está eligiendo:{' '}
              <span className="text-[#c9973e] font-semibold font-mono-tabular">{hud.modalSecondsLeft} s</span>
            </>
          )}
        </div>
      )}

      <ReconnectBanner reconnect={hud.netReconnect} />
    </>
  );
};

/**
 * The second player on this screen: what they have left, in one line that stays even in a clean fight.
 * It hangs from the corner by itself; `docked`, it takes its turn in the column of the full HUD, under the map.
 */
export const PartnerChip: React.FC<{ hud: HudSnapshot; docked?: boolean }> = ({ hud, docked = false }) => {
  const partner = hud.multiplayerMode === 'local' ? hud.squad.find((m) => !m.isLocal) : undefined;
  if (!partner) return null;
  const low = partner.downed || partner.hp / Math.max(1, partner.maxHp) <= 0.25;
  return (
    <div
      data-testid="partner-chip"
      aria-label={`Estado de ${partner.name}`}
      className={`pointer-events-none ${docked ? '' : 'fixed z-10'} flex items-center gap-2 px-2 py-1 bg-[#0e0f11]/85 border border-[#2f2d29] text-[13px] font-mono-tabular text-[#ece3cf] select-none`}
      style={docked ? undefined : { top: 'calc(var(--safe-top) + 68px)', right: 'calc(var(--safe-right) + 12px)' }}
    >
      <span className="inline-block w-2 h-2 shrink-0" style={{ backgroundColor: partner.accentColor }} />
      <span>{partner.name}</span>
      <span className={low ? 'text-[#d9776c]' : ''}>{partner.downed ? 'Caído' : `${partner.hp}/${partner.maxHp}`}</span>
      {!partner.downed && partner.ammo && <span className="text-[#c9973e]">{partner.ammo.rounds} · {partner.ammo.reserve}</span>}
      {!partner.downed && Boolean(partner.medkits) && (
        <span className="text-[#34d399]" aria-label={`Botiquines: ${partner.medkits}`}>+{partner.medkits}</span>
      )}
    </div>
  );
};

interface CoopMenuProps {
  isHost: boolean;
  onResume: () => void;
  onLeave: () => void;
  onBackToLobby: () => void;
}

/** Squad runs never freeze for everyone, so "pause" is just a personal menu over the live game. */
export const CoopMenu: React.FC<CoopMenuProps> = ({ isHost, onResume, onLeave, onBackToLobby }) => {
  const navRef = useModalNav('coop-menu', onResume);
  return (
  <div
    data-testid="coop-menu"
    className="fixed inset-0 z-[70] flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/84"
  >
    <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div ref={navRef} className="crucible-modal-shell w-full max-w-sm p-5 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll text-[#ece3cf]">
        <div className="text-[13px] text-[#c9973e] mb-1">Sesión activa</div>
        <h2 className="m-0 font-display font-semibold text-2xl text-[#ece3cf] mb-1">Menú</h2>
        <p className="m-0 text-sm text-[#c7bfae] mb-4">La partida sigue en marcha para tus compañeros.</p>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="y2k-btn-primary min-h-[46px] px-4 font-display font-semibold text-sm cursor-pointer"
          >
            Volver al juego
          </button>
          {isHost && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer"
            >
              Terminar y volver a la sala de espera (todos)
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="y2k-cut-sm min-h-[44px] px-4 bg-[#1a1212] hover:border-[#d9776c] border border-[#d9776c]/70 text-[#d9776c] hover:text-[#ece3cf] text-sm font-semibold cursor-pointer transition-colors"
          >
            {isHost ? 'Salir (termina la partida para todos)' : 'Salir de la partida'}
          </button>
        </div>
      </div>
    </div>
  </div>
  );
};

interface CoopEndProps {
  hud: HudSnapshot;
  isHost: boolean;
  onRetry: () => void;
  onReturnToHub?: () => void;
  onBackToLobby: () => void;
  onLeave: () => void;
}

export const CoopEndModal: React.FC<CoopEndProps> = ({ hud, isHost, onRetry, onReturnToHub, onBackToLobby, onLeave }) => {
  const navRef = useModalNav('coop-gameover', () => undefined);
  return (
  <div
    data-testid="coop-gameover"
    className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/88"
  >
    <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div ref={navRef} className="crucible-modal-shell w-full max-w-md border-[#d9776c]/70 p-5 sm:p-6 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll text-[#ece3cf]">
        <div className="text-[13px] text-[#d9776c] mb-1">
          Fin de la salida, {hud.playerCount} jugadores
        </div>
        <h2 className="m-0 font-display font-semibold text-3xl text-[#ece3cf] mb-1">
          El escuadrón cayó
        </h2>
        {hud.defeatReason && <p className="m-0 text-sm text-[#d9776c] mb-3">{hud.defeatReason}</p>}
        <div className="grid grid-cols-2 gap-3 my-4 py-3 border-y border-[#2f2d29] text-center">
          <div>
            <div className="text-[13px] text-[#a39e93]">Puntos</div>
            <div className="font-mono-tabular font-semibold text-base text-[#ece3cf] mt-0.5">{hud.score.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[13px] text-[#a39e93]">Sector</div>
            <div className="font-mono-tabular font-semibold text-sm text-[#c9973e] mt-0.5">
              Etapa {hud.floorNumber}, sala {hud.roomInStage || 1}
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
                  className="y2k-btn-primary min-h-[46px] px-4 font-display font-semibold text-sm cursor-pointer"
                >
                  Volver a Amarra (escuadra)
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                data-testid="coop-retry"
                className="y2k-btn-ghost min-h-[44px] px-4 font-display font-semibold text-sm cursor-pointer"
              >
                Intentar de nuevo (misma escuadra)
              </button>
              <button
                type="button"
                onClick={onBackToLobby}
                className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer"
              >
                Volver a la sala de espera
              </button>
            </>
          ) : (
            <div className="text-sm text-[#c7bfae] border border-[#2f2d29] bg-[#131416] px-3 py-3 text-center">
              Esperando a que el anfitrión decida…
            </div>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="min-h-[44px] bg-transparent hover:bg-[#1a1a1b] text-[#a39e93] hover:text-[#ece3cf] text-sm font-semibold cursor-pointer transition-colors"
          >
            Salir de la sala
          </button>
        </div>
      </div>
    </div>
  </div>
  );
};

export const Toast: React.FC<{ text: string | null }> = ({ text }) =>
  text ? (
    <div
      role="status"
      data-testid="toast"
      className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-[80] max-w-[90vw] y2k-cut-sm border border-[#a47c43] bg-[#0e0f11]/95 px-4 py-2 text-sm text-[#ece3cf]"
      style={{ bottom: 'max(16px, calc(var(--safe-bottom) + 8px))' }}
    >
      {text}
    </div>
  ) : null;
