import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import { COOP_SCALING, MAX_PLAYERS, PLAYER_SLOT_COLORS } from '../core/config';
import type { CharacterAppearance, NetworkInfo, RoomSummary } from '../core/types';
import {
  loadSavedServerAddress,
  parseServerAddress,
  saveServerAddress,
  type MultiplayerLobbyState,
} from '../engine/MultiplayerClient';

const NAME_KEY = 'jueguitoxd.playerName';

interface MultiplayerLobbyProps {
  controller: GameController;
  appearance: CharacterAppearance;
  seed: string;
  onClose: () => void;
}

type ServerStatus = 'checking' | 'ok' | 'down';

function loadName(): string {
  try {
    return window.localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({ controller, appearance, seed, onClose }) => {
  const net = controller.net;
  const [lobby, setLobby] = useState<MultiplayerLobbyState>(net.getState());
  const [name, setName] = useState<string>(() => loadName());
  const [mode, setMode] = useState<'lan' | 'online'>('lan');
  const [serverText, setServerText] = useState<string>(() => loadSavedServerAddress());
  const [serverStatus, setServerStatus] = useState<ServerStatus>('checking');
  const [sameOrigin, setSameOrigin] = useState<boolean>(false);
  const [useOther, setUseOther] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string>('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [netInfo, setNetInfo] = useState<NetworkInfo | null>(null);
  const [joinCode, setJoinCode] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    const unsub = controller.subscribeLobby(setLobby);
    return () => {
      aliveRef.current = false;
      unsub();
    };
  }, [controller]);

  const effectiveName = (name.trim() || 'Jugador').slice(0, 16);

  const checkServer = useCallback(
    async (text: string | null) => {
      setServerStatus('checking');
      setServerError('');
      if (text === null) {
        net.setServer(null);
      } else {
        const parsed = parseServerAddress(text);
        if (!parsed) {
          setServerStatus('down');
          setServerError('Dirección no válida. Ejemplo: 192.168.1.20:3000');
          return false;
        }
        net.setServer(parsed);
      }
      const res = await net.pingServer();
      if (!aliveRef.current) return false;
      if (res.ok) {
        setServerStatus('ok');
        if (text !== null) saveServerAddress(text);
        net.fetchNetworkInfo().then((info) => aliveRef.current && setNetInfo(info));
        return true;
      }
      setServerStatus('down');
      setServerError(
        text === null
          ? 'Este sitio no incluye el servidor multijugador. Escribe la dirección del PC anfitrión.'
          : 'No pude conectar. Revisa la dirección, que el servidor esté encendido y que estén en la misma red.',
      );
      return false;
    },
    [net],
  );

  // On open: try the server that served this page; otherwise fall back to the last typed address.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const same = await checkServer(null);
      if (cancelled) return;
      if (same) {
        setSameOrigin(true);
        return;
      }
      setSameOrigin(false);
      setUseOther(true);
      const saved = loadSavedServerAddress();
      if (saved) await checkServer(saved);
    })();
    return () => {
      cancelled = true;
    };
  }, [checkServer]);

  const refreshRooms = useCallback(async () => {
    if (serverStatus !== 'ok') return;
    const list = await net.fetchRooms(mode);
    if (aliveRef.current) setRooms(list.filter((r) => !r.inProgress));
  }, [net, mode, serverStatus]);

  useEffect(() => {
    if (lobby.roomCode) return;
    void refreshRooms();
    const id = window.setInterval(() => void refreshRooms(), 4000);
    return () => window.clearInterval(id);
  }, [refreshRooms, lobby.roomCode]);

  const rememberName = () => {
    try {
      window.localStorage.setItem(NAME_KEY, effectiveName);
    } catch {
      /* private mode: name just will not be remembered */
    }
  };

  const handleCreate = async () => {
    rememberName();
    setBusy(true);
    try {
      await net.createRoom({ mode, playerName: effectiveName, seed, appearance });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (code: string) => {
    if (!code.trim()) return;
    rememberName();
    setBusy(true);
    try {
      await net.joinRoom({ roomCode: code, playerName: effectiveName, appearance });
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = () => {
    net.leaveRoom();
  };

  const copyCode = async () => {
    if (!lobby.roomCode) return;
    try {
      await navigator.clipboard.writeText(lobby.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked: the code is on screen anyway */
    }
  };

  const inRoom = Boolean(lobby.roomCode);
  const count = Math.max(1, lobby.players.length);
  const scaling = COOP_SCALING[Math.min(MAX_PLAYERS, count) as 1 | 2 | 3 | 4];
  const me = lobby.players.find((p) => p.slot === lobby.mySlot);
  const allReady = lobby.players.every((p) => p.isHost || p.ready);

  const input =
    'bg-[#08090c] border border-[#4a4e59] px-3 min-h-[42px] text-sm font-mono text-[#e5dfd2] focus:outline-none focus:border-[#c9973e] min-w-0';
  const btnPrimary =
    'y2k-btn-primary min-h-[46px] px-4 disabled:opacity-40 disabled:cursor-not-allowed font-display font-bold uppercase tracking-[0.14em] text-sm cursor-pointer';
  const btnGhost =
    'y2k-btn-ghost min-h-[42px] px-3 disabled:opacity-40 font-mono text-xs font-bold uppercase tracking-[0.12em] cursor-pointer';

  return (
    <div
      data-testid="multiplayer-lobby"
      className="fixed inset-0 z-40 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/94 y2k-scanlines"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div className="y2k-frame y2k-frame-reticle w-full max-w-xl border-[#5a5f6b] p-4 sm:p-5 my-auto shrink-0 modal-card-compact modal-pad-tight flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 mb-3 shrink-0">
          <div>
            <div className="y2k-label text-[10px] font-bold text-[#c9973e]">
              COOPERATIVO // HASTA {MAX_PLAYERS} JUGADORES
            </div>
            <h2 className="font-display font-bold text-2xl uppercase tracking-[0.06em] text-[#e5dfd2]">Multijugador</h2>
          </div>
          <button type="button" onClick={inRoom ? handleLeave : onClose} className={btnGhost} data-testid="lobby-close">
            {inRoom ? 'Salir de la sala' : 'Volver'}
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto safe-overlay-scroll pr-0.5">

        {lobby.error && (
          <div role="alert" className="mb-3 border border-[#d92638] bg-[#210b10] text-[#e5dfd2] text-xs font-mono px-3 py-2">
            {lobby.error}
          </div>
        )}

        {!inRoom && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <label className="flex flex-col gap-1">
                <span className="y2k-label text-[9px] text-[#9b968a]">TU NOMBRE //</span>
                <input
                  className={input}
                  value={name}
                  maxLength={16}
                  placeholder="Jugador"
                  onChange={(e) => setName(e.target.value)}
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
                      onClick={() => setMode(m)}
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

            {/* Server */}
            <div className="mb-3 border border-[#3a3e47] bg-[#08090c] p-2.5 text-xs font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#dad5c7]">
                  SERVIDOR //{' '}
                  {serverStatus === 'checking' && <span className="text-[#c9973e]">comprobando…</span>}
                  {serverStatus === 'ok' && (
                    <span className="text-[#2ea893]" data-testid="server-ok">
                      conectado ✔ {net.getServer()?.display ?? '(este sitio)'}
                    </span>
                  )}
                  {serverStatus === 'down' && <span className="text-[#d92638]">sin conexión</span>}
                </span>
                {sameOrigin && (
                  <button type="button" className="text-[#c9973e] underline cursor-pointer" onClick={() => setUseOther((v) => !v)}>
                    {useOther ? 'usar este sitio' : 'usar otro servidor'}
                  </button>
                )}
              </div>

              {(useOther || !sameOrigin) && (
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void checkServer(serverText);
                  }}
                >
                  <input
                    className={`${input} flex-1`}
                    value={serverText}
                    placeholder="192.168.1.20:3000  o  mi-juego.onrender.com"
                    onChange={(e) => setServerText(e.target.value)}
                    aria-label="Dirección del servidor"
                    data-testid="server-address-input"
                    autoCapitalize="off"
                    autoCorrect="off"
                  />
                  <button type="submit" className={btnGhost} data-testid="server-connect">
                    Conectar
                  </button>
                </form>
              )}
              {serverError && <div className="mt-2 text-[#d92638]">{serverError}</div>}
              {serverStatus === 'ok' && sameOrigin && !useOther && netInfo && netInfo.lanAddresses.length > 0 && mode === 'lan' && (
                <div className="mt-2 text-[#9b968a] leading-relaxed">
                  Para que otros dispositivos de tu red se unan, que abran:{' '}
                  {netInfo.lanAddresses.map((a) => (
                    <strong key={a} className="text-[#c9973e] mr-2">
                      http://{a}:{netInfo.port}
                    </strong>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`${btnPrimary} w-full mb-3`}
              disabled={serverStatus !== 'ok' || busy}
              onClick={() => void handleCreate()}
              data-testid="create-room"
            >
              Crear sala nueva
            </button>

            <div className="flex gap-2 mb-3">
              <input
                className={`${input} flex-1 uppercase tracking-[0.3em] text-center`}
                value={joinCode}
                maxLength={6}
                placeholder="CÓDIGO"
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                aria-label="Código de sala"
                data-testid="join-code-input"
              />
              <button
                type="button"
                className={btnGhost}
                disabled={serverStatus !== 'ok' || busy || joinCode.trim().length < 4}
                onClick={() => void handleJoin(joinCode)}
                data-testid="join-by-code"
              >
                Unirse
              </button>
            </div>

            <div className="y2k-label text-[9px] text-[#9b968a] mb-1 flex items-center justify-between">
              <span>SALAS ABIERTAS ({mode === 'lan' ? 'RED LOCAL' : 'ONLINE'})</span>
              <button type="button" className="text-[#c9973e] underline cursor-pointer" onClick={() => void refreshRooms()}>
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
                    className={btnGhost}
                    disabled={busy || r.playerCount >= r.maxPlayers}
                    onClick={() => void handleJoin(r.roomCode)}
                  >
                    Unirse
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {inRoom && (
          <>
            <div className="flex items-center justify-between gap-3 mb-3 bg-[#08090c] border border-[#3a3e47] p-3">
              <div>
                <div className="y2k-label text-[9px] text-[#9b968a]">CÓDIGO DE SALA //</div>
                <div className="font-mono font-bold text-3xl tracking-[0.3em] text-[#c9973e]" data-testid="room-code">
                  {lobby.roomCode}
                </div>
              </div>
              <button type="button" className={btnGhost} onClick={() => void copyCode()}>
                {copied ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>

            {lobby.isHost && lobby.mode === 'lan' && netInfo && netInfo.lanAddresses.length > 0 && (
              <div data-testid="lan-address" className="mb-3 border border-[#c9973e]/50 bg-[#17130b] px-3 py-2 text-xs font-mono text-[#dad5c7] leading-relaxed">
                Otros dispositivos de tu Wi‑Fi: abran{' '}
                {netInfo.lanAddresses.map((a) => (
                  <strong key={a} className="text-[#c9973e] mr-2 select-all">
                    http://{a}:{netInfo.port}
                  </strong>
                ))}
                y escriban el código.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-3" data-testid="lobby-slots">
              {Array.from({ length: MAX_PLAYERS }, (_, slot) => {
                const p = lobby.players.find((x) => x.slot === slot);
                return (
                  <div
                    key={slot}
                    className={`flex items-center gap-2 px-3 py-2 border ${
                      p ? 'bg-[#12141a] border-[#4a4e59]' : 'bg-transparent border-dashed border-[#32353f]'
                    }`}
                  >
                    <span className="inline-block w-3 h-3 shrink-0" style={{ backgroundColor: PLAYER_SLOT_COLORS[slot] }} />
                    {p ? (
                      <>
                        <span className="text-sm font-mono text-[#e5dfd2] truncate flex-1">
                          {p.name}
                          {p.slot === lobby.mySlot ? ' (tú)' : ''}
                        </span>
                        <span className={`text-[10px] font-mono font-bold uppercase ${p.isHost ? 'text-[#c9973e]' : p.ready ? 'text-[#2ea893]' : 'text-[#9b968a]'}`}>
                          {p.isHost ? 'Anfitrión' : p.ready ? 'Listo' : 'Esperando'}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-mono text-[#6d6a63]">Plaza libre</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mb-3 text-xs font-mono text-[#dad5c7] border border-[#3a3e47] bg-[#08090c] px-3 py-2">
              Dificultad adaptada a {count} {count === 1 ? 'jugador' : 'jugadores'}:{' '}
              <span className="text-[#c9973e] font-bold">{scaling.label}</span>
            </div>

            {lobby.isHost ? (
              <button
                type="button"
                className={`${btnPrimary} w-full`}
                disabled={!allReady}
                onClick={() => net.startGame()}
                data-testid="start-coop"
              >
                {allReady ? `Iniciar partida (${count})` : 'Esperando a que todos estén listos…'}
              </button>
            ) : (
              <button
                type="button"
                className={`${btnPrimary} w-full`}
                onClick={() => net.setReady(!me?.ready)}
                data-testid="toggle-ready"
              >
                {me?.ready ? '✔ Listo (toca para cancelar)' : 'Marcar como listo'}
              </button>
            )}
            {lobby.isHost && (
              <p className="mt-2 text-[11px] font-mono text-[#7e7a72] leading-relaxed">
                Tú eres el anfitrión: la partida se calcula en tu dispositivo. Si sales, termina para todos. Usa un PC o un
                móvil potente con buena conexión.
              </p>
            )}
          </>
        )}
        </div>
      </div>
      </div>
    </div>
  );
};
