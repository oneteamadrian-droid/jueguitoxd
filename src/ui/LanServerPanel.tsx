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
    <div className="mb-3 border border-[#2f2d29] bg-[#131416] p-3 text-[13px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[#c7bfae]">
          Servidor:{' '}
          {serverStatus === 'checking' && <span className="text-[#a58a5c]">comprobando…</span>}
          {serverStatus === 'ok' && (
            <span className="text-[#c9973e] font-semibold" data-testid="server-ok">
              conectado {connectedDisplay ?? '(este equipo)'}
            </span>
          )}
          {serverStatus === 'down' && <span className="text-[#d9776c] font-semibold">sin conexión</span>}
        </span>
        {sameOrigin && (
          <button
            type="button"
            className="min-h-[44px] px-1 text-[13px] text-[#c9973e] underline cursor-pointer"
            onClick={onToggleUseOther}
            data-testid="toggle-other-server"
          >
            {useOther ? 'usar este equipo' : 'unirse a IP LAN u otro servidor'}
          </button>
        )}
      </div>

      {canToggleLan && mode === 'lan' && (
        <div
          data-testid="lan-host-toggle"
          className="mt-2.5 pt-2.5 border-t border-[#2f2d29] flex flex-wrap items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <div className="text-[13px] text-[#a39e93]">Servidor local</div>
            <div className={lanActive ? 'text-[#c9973e] font-semibold' : 'text-[#a58a5c]'}>
              {lanActive ? 'Anfitrión LAN activo (0.0.0.0)' : 'Solo en este equipo (127.0.0.1)'}
            </div>
          </div>
          <button
            type="button"
            disabled={lanToggleBusy}
            onClick={() => onToggleLanHost(!lanActive)}
            className={btnGhostClass}
            data-testid="lan-host-switch"
          >
            {lanToggleBusy ? 'Aplicando…' : lanActive ? 'Volver a solo local' : 'Activar anfitrión LAN'}
          </button>
        </div>
      )}

      {(useOther || !sameOrigin) && (
        <>
          <form
            className="mt-2.5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              onConnectServer(serverText);
            }}
          >
            <input
              className={`${inputClass} flex-1`}
              value={serverText}
              placeholder="192.168.1.20:3000 o mi-juego.onrender.com"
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
          <div className="mt-1.5 text-[13px] text-[#a39e93]">
            Sin internet (LAN): escribe la IP y el puerto que muestra el anfitrión (por ejemplo,{' '}
            <span className="font-mono-tabular text-[#c9973e]">192.168.1.20:3000</span>).
          </div>
        </>
      )}

      {serverError && <div className="mt-2 text-[#d9776c]">{serverError}</div>}

      {showLanAddresses && (
        <div className="mt-2.5 pt-2.5 border-t border-[#2f2d29] text-[#a39e93] leading-relaxed" data-testid="lan-host-addresses">
          Dirección LAN para invitados (sin internet):
          <div className="mt-1.5 flex flex-wrap gap-2">
            {netInfo.lanAddresses.map((addr) => {
              const url = `http://${addr}:${netInfo.port}`;
              return (
                <button
                  key={addr}
                  type="button"
                  onClick={() => void copyAddress(url)}
                  className="inline-flex items-center gap-2 min-h-[44px] border border-[#a47c43]/70 bg-[#1a1a1b] px-3 py-1 text-[#c9973e] hover:border-[#a47c43] cursor-pointer"
                  title="Copiar dirección LAN"
                >
                  <span className="select-all font-mono-tabular font-semibold">{url}</span>
                  <span className="text-[13px] text-[#c7bfae]">{copiedAddr === url ? 'Copiado' : 'Copiar'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
