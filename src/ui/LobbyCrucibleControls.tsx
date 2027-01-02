import React from 'react';
import type { RoomSummary } from '../core/types';
import type { LanNetworkInfo } from '../engine/MultiplayerClient';
import { LanServerPanel, type ServerConnectionUiStatus } from './LanServerPanel';

export interface LobbyCrucibleSeedHeaderProps {
  seed: string;
}

export const LobbyCrucibleSeedStrip: React.FC<LobbyCrucibleSeedHeaderProps> = ({ seed }) => (
  <div className="text-[13px] text-[#a39e93] mt-1 flex flex-wrap items-center gap-2">
    <span>
      Semilla: <strong className="font-mono-tabular text-[#c9973e] font-semibold">{seed}</strong>
    </span>
    <button
      type="button"
      onClick={() => {
        try {
          void navigator.clipboard?.writeText(seed);
        } catch {
          /* ignore */
        }
      }}
      className="y2k-btn-ghost min-h-[44px] px-2.5 text-[13px] text-[#c7bfae] hover:text-[#ece3cf] cursor-pointer"
    >
      Copiar
    </button>
  </div>
);

export interface LobbyCrucibleControlsProps {
  name: string;
  mode: 'lan' | 'online';
  serverStatus: ServerConnectionUiStatus;
  connectedDisplay: string | null;
  sameOrigin: boolean;
  useOther: boolean;
  serverText: string;
  serverError: string;
  netInfo: LanNetworkInfo | null;
  lanToggleBusy: boolean;
  busy: boolean;
  joinCode: string;
  rooms: RoomSummary[];
  inputClass: string;
  btnPrimaryClass: string;
  btnGhostClass: string;
  onNameChange: (name: string) => void;
  onModeChange: (mode: 'lan' | 'online') => void;
  onToggleUseOther: () => void;
  onServerTextChange: (text: string) => void;
  onConnectServer: (addr: string) => void;
  onToggleLanHost: (enabled: boolean) => void;
  onCreateRoom: () => void;
  onJoinCodeChange: (code: string) => void;
  onJoinRoom: (code: string) => void;
  onRefreshRooms: () => void;
}

export const LobbyCrucibleControls: React.FC<LobbyCrucibleControlsProps> = ({
  name,
  mode,
  serverStatus,
  connectedDisplay,
  sameOrigin,
  useOther,
  serverText,
  serverError,
  netInfo,
  lanToggleBusy,
  busy,
  joinCode,
  rooms,
  inputClass,
  btnPrimaryClass,
  btnGhostClass,
  onNameChange,
  onModeChange,
  onToggleUseOther,
  onServerTextChange,
  onConnectServer,
  onToggleLanHost,
  onCreateRoom,
  onJoinCodeChange,
  onJoinRoom,
  onRefreshRooms,
}) => (
  <>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
      <label className="flex flex-col gap-1">
        <span className="text-[13px] text-[#a39e93]">Tu nombre</span>
        <input
          className={inputClass}
          value={name}
          maxLength={16}
          placeholder="Jugador"
          onChange={(e) => onNameChange(e.target.value)}
          data-testid="player-name-input"
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-[#a39e93]">Tipo de partida</span>
        <div className="grid grid-cols-2 gap-1.5">
          {(['lan', 'online'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              className={`y2k-cut-sm min-h-[44px] text-sm font-semibold border cursor-pointer transition-colors ${
                mode === m
                  ? 'bg-[#1a1a1b] border-[#a47c43] text-[#ece3cf]'
                  : 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'
              }`}
            >
              {m === 'lan' ? 'Red local (LAN)' : 'En línea'}
            </button>
          ))}
        </div>
      </div>
    </div>

    <LanServerPanel
      mode={mode}
      serverStatus={serverStatus}
      connectedDisplay={connectedDisplay}
      sameOrigin={sameOrigin}
      useOther={useOther}
      serverText={serverText}
      serverError={serverError}
      netInfo={netInfo}
      lanToggleBusy={lanToggleBusy}
      inputClass={inputClass}
      btnGhostClass={btnGhostClass}
      onToggleUseOther={onToggleUseOther}
      onServerTextChange={onServerTextChange}
      onConnectServer={onConnectServer}
      onToggleLanHost={onToggleLanHost}
    />

    <button
      type="button"
      className={`${btnPrimaryClass} w-full mb-3`}
      disabled={serverStatus !== 'ok' || busy}
      onClick={onCreateRoom}
      data-testid="create-room"
    >
      Crear sala nueva
    </button>

    <div className="flex gap-2 mb-3">
      <input
        className={`${inputClass} flex-1 font-mono-tabular text-center`}
        value={joinCode}
        maxLength={6}
        placeholder="Código"
        onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
        aria-label="Código de sala"
        data-testid="join-code-input"
      />
      <button
        type="button"
        className={btnGhostClass}
        disabled={serverStatus !== 'ok' || busy || joinCode.trim().length < 4}
        onClick={() => onJoinRoom(joinCode)}
        data-testid="join-by-code"
      >
        Unirse
      </button>
    </div>

    <div className="text-[13px] text-[#a39e93] mb-1.5 flex items-center justify-between gap-2">
      <span>Salas abiertas ({mode === 'lan' ? 'red local' : 'en línea'})</span>
      <button type="button" className="min-h-[44px] px-1 text-[13px] text-[#c9973e] underline cursor-pointer" onClick={onRefreshRooms}>
        Actualizar
      </button>
    </div>
    <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
      {rooms.length === 0 && (
        <div className="text-[13px] text-[#a39e93] border border-[#2f2d29] bg-[#131416] p-3 text-center">
          No hay salas abiertas. Crea una y comparte el código.
        </div>
      )}
      {rooms.map((r) => (
        <div key={r.roomCode} className="flex items-center justify-between gap-2 bg-[#131416] border border-[#2f2d29] px-3 py-2">
          <div className="min-w-0 text-[13px]">
            <div className="text-[#ece3cf] truncate">
              {r.hostName} — <span className="font-mono-tabular text-[#c9973e] font-semibold">{r.roomCode}</span>
            </div>
            <div className="text-[#a39e93] font-mono-tabular">
              {r.playerCount}/{r.maxPlayers} jugadores
            </div>
          </div>
          <button
            type="button"
            className={btnGhostClass}
            disabled={busy || r.playerCount >= r.maxPlayers}
            onClick={() => onJoinRoom(r.roomCode)}
          >
            Unirse
          </button>
        </div>
      ))}
    </div>
  </>
);
