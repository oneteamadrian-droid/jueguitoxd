import React from 'react';
import type { RoomSummary } from '../core/types';
import type { LanNetworkInfo } from '../engine/MultiplayerClient';
import { LanServerPanel, type ServerConnectionUiStatus } from './LanServerPanel';

export interface LobbyCrucibleSeedHeaderProps {
  seed: string;
}

export const LobbyCrucibleSeedStrip: React.FC<LobbyCrucibleSeedHeaderProps> = ({ seed }) => (
  <div className="font-mono text-[10px] text-[#f0abfc] mt-0.5 flex items-center gap-2">
    <span>
      SEMILLA CRISOL: <strong className="text-[#fde047]">{seed}</strong>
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
      className="px-1.5 py-0.5 border border-[#e879f9]/70 text-[#f5d0fe] hover:border-[#fde047] cursor-pointer"
    >
      ⎘ Copiar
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
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
      <label className="flex flex-col gap-1">
        <span className="y2k-label text-[9px] text-[#9b968a]">TU NOMBRE //</span>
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
        <span className="y2k-label text-[9px] text-[#9b968a]">TIPO DE PARTIDA //</span>
        <div className="grid grid-cols-2 gap-1">
          {(['lan', 'online'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              className={`y2k-cut-sm min-h-[42px] text-xs font-mono font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                mode === m
                  ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                  : 'bg-[#101218] border-[#3a3e47] text-[#9b968a] hover:bg-[#191b21]'
              }`}
            >
              {m === 'lan' ? 'Red local (LAN)' : 'Online'}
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
        className={`${inputClass} flex-1 uppercase tracking-[0.3em] text-center`}
        value={joinCode}
        maxLength={6}
        placeholder="CÓDIGO"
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

    <div className="y2k-label text-[9px] text-[#9b968a] mb-1 flex items-center justify-between">
      <span>SALAS ABIERTAS ({mode === 'lan' ? 'RED LOCAL' : 'ONLINE'})</span>
      <button type="button" className="text-[#c9973e] underline cursor-pointer" onClick={onRefreshRooms}>
        actualizar
      </button>
    </div>
    <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
      {rooms.length === 0 && (
        <div className="text-xs font-mono text-[#7e7a72] border border-dashed border-[#3a3e47] p-3 text-center">
          No hay salas abiertas. Crea una y comparte el código.
        </div>
      )}
      {rooms.map((r) => (
        <div key={r.roomCode} className="flex items-center justify-between gap-2 bg-[#08090c] border border-[#3a3e47] px-3 py-2">
          <div className="min-w-0 text-xs font-mono">
            <div className="text-[#e5dfd2] truncate">
              {r.hostName} // <span className="text-[#c9973e]">{r.roomCode}</span>
            </div>
            <div className="text-[#9b968a]">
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
