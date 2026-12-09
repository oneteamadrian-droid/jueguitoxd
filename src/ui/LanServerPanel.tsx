import React, { useState } from 'react';
import type { LanNetworkInfo } from '../engine/MultiplayerClient';

export type ServerConnectionUiStatus = 'checking' | 'ok' | 'down';

interface LanServerPanelProps {
  mode: 'lan' | 'online';
  serverStatus: ServerConnectionUiStatus;
  connectedDisplay: string | null;
  sameOrigin: boolean;
  useOther: boolean;
  serverText: string;
  serverError: string;
  netInfo: LanNetworkInfo | null;
  lanToggleBusy: boolean;
  inputClass: string;
  btnGhostClass: string;
  onToggleUseOther: () => void;
  onServerTextChange: (value: string) => void;
  onConnectServer: (address: string) => void;
  onToggleLanHost: (enabled: boolean) => void;
}

export const LanServerPanel: React.FC<LanServerPanelProps> = ({
  mode,
  serverStatus,
  connectedDisplay,
  sameOrigin,
  useOther,
  serverText,
  serverError,
  netInfo,
  lanToggleBusy,
  inputClass,
  btnGhostClass,
  onToggleUseOther,
  onServerTextChange,
  onConnectServer,
  onToggleLanHost,
}) => {
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);

  const copyAddress = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedAddr(url);
      window.setTimeout(() => setCopiedAddr((cur) => (cur === url ? null : cur)), 1400);
    } catch {
      /* clipboard blocked: address remains selectable on screen */
    }
  };

  const canToggleLan = Boolean(sameOrigin && !useOther && netInfo?.canToggleLan);
  const lanActive = Boolean(netInfo?.lanEnabled ?? !canToggleLan);
  const showLanAddresses =
    serverStatus === 'ok' &&
    sameOrigin &&
    !useOther &&
    mode === 'lan' &&
    lanActive &&
    netInfo &&
    netInfo.lanAddresses.length > 0;

  return (
    <div className="mb-3 border border-[#3a3e47] bg-[#08090c] p-2.5 text-xs font-mono">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#dad5c7]">
          SERVIDOR //{' '}
          {serverStatus === 'checking' && <span className="text-[#c9973e]">comprobando…</span>}
          {serverStatus === 'ok' && (
            <span className="text-[#2ea893]" data-testid="server-ok">
              conectado ✔ {connectedDisplay ?? '(este equipo)'}
            </span>
          )}
          {serverStatus === 'down' && <span className="text-[#d92638]">sin conexión</span>}
        </span>
        {sameOrigin && (
          <button
            type="button"
            className="text-[#c9973e] underline cursor-pointer"
            onClick={onToggleUseOther}
            data-testid="toggle-other-server"
          >
            {useOther ? 'usar este equipo' : 'unirse a IP LAN / otro servidor'}
          </button>
        )}
      </div>

      {canToggleLan && mode === 'lan' && (
        <div
          data-testid="lan-host-toggle"
          className="mt-2 flex items-center justify-between gap-2 border border-[#3a3e47] bg-[#101218] px-2.5 py-2"
        >
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-[#9b968a]">SERVIDOR LOCAL ELECTRON</div>
            <div className={lanActive ? 'text-[#2ea893] font-bold' : 'text-[#c9973e]'}>
              {lanActive ? 'HOST LAN ACTIVO (0.0.0.0)' : 'SOLO LOCAL (127.0.0.1)'}
            </div>
          </div>
          <button
            type="button"
            disabled={lanToggleBusy}
            onClick={() => onToggleLanHost(!lanActive)}
            className={btnGhostClass}
            data-testid="lan-host-switch"
          >
            {lanToggleBusy ? 'Aplicando…' : lanActive ? 'Volver a solo local' : 'Activar host LAN'}
          </button>
        </div>
      )}

      {(useOther || !sameOrigin) && (
        <>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              onConnectServer(serverText);
            }}
          >
            <input
              className={`${inputClass} flex-1`}
              value={serverText}
              placeholder="192.168.1.20:3000  o  mi-juego.onrender.com"
              onChange={(e) => onServerTextChange(e.target.value)}
              aria-label="Dirección del servidor"
              data-testid="server-address-input"
              autoCapitalize="off"
              autoCorrect="off"
            />
            <button type="submit" className={btnGhostClass} data-testid="server-connect">
              Conectar
            </button>
          </form>
          <div className="mt-1.5 text-[11px] text-[#9b968a]">
            Sin internet (LAN): escribe la IP:puerto privada que muestra el anfitrión (ej.{' '}
            <span className="text-[#c9973e]">192.168.1.20:3000</span>).
          </div>
        </>
      )}

      {serverError && <div className="mt-2 text-[#d92638]">{serverError}</div>}

      {showLanAddresses && (
        <div className="mt-2 text-[#9b968a] leading-relaxed" data-testid="lan-host-addresses">
          Dirección LAN para invitados (sin internet):
          <div className="mt-1 flex flex-wrap gap-1.5">
            {netInfo.lanAddresses.map((addr) => {
              const url = `http://${addr}:${netInfo.port}`;
              return (
                <button
                  key={addr}
                  type="button"
                  onClick={() => void copyAddress(url)}
                  className="inline-flex items-center gap-1.5 border border-[#c9973e]/60 bg-[#17130b] px-2 py-1 text-[#c9973e] hover:bg-[#231d10] cursor-pointer"
                  title="Copiar dirección LAN"
                >
                  <span className="select-all font-bold">{url}</span>
                  <span className="text-[10px] text-[#dad5c7]">{copiedAddr === url ? '✔' : 'copiar'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
