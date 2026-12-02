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
  const scaling = COOP_SCALING[Math.min(MAX_PLAYERS, count) as 1 | 2 | 3 | 4 | 5 | 6];
  const me = lobby.players.find((p) => p.slot === lobby.mySlot);
  const allReady = lobby.players.every((p) => p.isHost || p.ready);

  const input =
    'bg-[#0b101a] border border-slate-600/80 px-3 min-h-[42px] text-sm font-mono text-sky-100 focus:outline-none focus:border-sky-300 min-w-0';
  const btnPrimary =
    'min-h-[46px] px-4 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-40 disabled:cursor-not-allowed border border-sky-300/80 text-white font-display font-bold uppercase tracking-wider text-sm transition-colors cursor-pointer';
  const btnGhost =
    'min-h-[42px] px-3 bg-[#161e30] hover:bg-[#222d47] disabled:opacity-40 border border-slate-500/80 text-slate-100 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer';

  return (
    <div
      data-testid="multiplayer-lobby"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 select-none overflow-y-auto"
      style={{ backgroundColor: 'rgba(5, 8, 15, 0.93)' }}
    >
      <div className="w-full max-w-xl bg-[#0e131f] border border-blue-400/60 p-4 sm:p-5 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-violet-300">
              Cooperativo · hasta {MAX_PLAYERS} jugadores
            </div>
            <h2 className="font-display font-bold text-2xl uppercase text-slate-100">Multijugador</h2>
          </div>
          <button type="button" onClick={inRoom ? handleLeave : onClose} className={btnGhost} data-testid="lobby-close">
            {inRoom ? 'Salir de la sala' : 'Volver'}
          </button>
        </div>

        {lobby.error && (
          <div role="alert" className="mb-3 border border-rose-400/70 bg-rose-950/40 text-rose-200 text-xs font-mono px-3 py-2">
            {lobby.error}
          </div>
        )}

        {!inRoom && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Tu nombre</span>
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
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Tipo de partida</span>
                <div className="grid grid-cols-2 gap-1">
                  {(['lan', 'online'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`min-h-[42px] text-xs font-mono font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                        mode === m
                          ? 'bg-violet-600/40 border-sky-300 text-white'
                          : 'bg-[#121a2a] border-slate-600/80 text-slate-300 hover:bg-[#1b2540]'
                      }`}
                    >
                      {m === 'lan' ? 'Red local (LAN)' : 'Online'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Server */}
            <div className="mb-3 border border-slate-700 bg-[#090d16] p-2.5 text-xs font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">
                  Servidor:{' '}
                  {serverStatus === 'checking' && <span className="text-amber-300">comprobando…</span>}
                  {serverStatus === 'ok' && (
                    <span className="text-emerald-300" data-testid="server-ok">
                      conectado ✔ {net.getServer()?.display ?? '(este sitio)'}
                    </span>
                  )}
                  {serverStatus === 'down' && <span className="text-rose-300">sin conexión</span>}
                </span>
                {sameOrigin && (
                  <button type="button" className="text-sky-300 underline cursor-pointer" onClick={() => setUseOther((v) => !v)}>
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
              {serverError && <div className="mt-2 text-rose-300">{serverError}</div>}
              {serverStatus === 'ok' && sameOrigin && !useOther && netInfo && netInfo.lanAddresses.length > 0 && mode === 'lan' && (
                <div className="mt-2 text-slate-400 leading-relaxed">
                  Para que otros dispositivos de tu red se unan, que abran:{' '}
                  {netInfo.lanAddresses.map((a) => (
                    <strong key={a} className="text-sky-300 mr-2">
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

            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1 flex items-center justify-between">
              <span>Salas abiertas ({mode === 'lan' ? 'red local' : 'online'})</span>
              <button type="button" className="text-sky-300 underline cursor-pointer" onClick={() => void refreshRooms()}>
                actualizar
              </button>
            </div>
            <div className="flex flex-col gap-1 max-h-40 overflow-y-auto">
              {rooms.length === 0 && (
                <div className="text-xs font-mono text-slate-500 border border-dashed border-slate-700 p-3 text-center">
                  No hay salas abiertas. Crea una y comparte el código.
                </div>
              )}
              {rooms.map((r) => (
                <div key={r.roomCode} className="flex items-center justify-between gap-2 bg-[#090d16] border border-slate-700 px-3 py-2">
                  <div className="min-w-0 text-xs font-mono">
                    <div className="text-slate-100 truncate">
                      {r.hostName} · <span className="text-sky-300">{r.roomCode}</span>
                    </div>
                    <div className="text-slate-400">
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
            <div className="flex items-center justify-between gap-3 mb-3 bg-[#090d16] border border-slate-700 p-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">Código de sala</div>
                <div className="font-mono font-bold text-3xl tracking-[0.3em] text-sky-200" data-testid="room-code">
                  {lobby.roomCode}
                </div>
              </div>
              <button type="button" className={btnGhost} onClick={() => void copyCode()}>
                {copied ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>

            {lobby.isHost && lobby.mode === 'lan' && netInfo && netInfo.lanAddresses.length > 0 && (
              <div data-testid="lan-address" className="mb-3 border border-sky-400/40 bg-sky-950/20 px-3 py-2 text-xs font-mono text-slate-300 leading-relaxed">
                Otros dispositivos de tu Wi‑Fi: abran{' '}
                {netInfo.lanAddresses.map((a) => (
                  <strong key={a} className="text-sky-300 mr-2 select-all">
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
                      p ? 'bg-[#101828] border-slate-600' : 'bg-transparent border-dashed border-slate-700'
                    }`}
                  >
                    <span className="inline-block w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: PLAYER_SLOT_COLORS[slot] }} />
                    {p ? (
                      <>
                        <span className="text-sm font-mono text-slate-100 truncate flex-1">
                          {p.name}
                          {p.slot === lobby.mySlot ? ' (tú)' : ''}
                        </span>
                        <span className={`text-[10px] font-mono font-bold uppercase ${p.isHost ? 'text-amber-300' : p.ready ? 'text-emerald-300' : 'text-slate-400'}`}>
                          {p.isHost ? 'Anfitrión' : p.ready ? 'Listo' : 'Esperando'}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs font-mono text-slate-500">Plaza libre</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mb-3 text-xs font-mono text-slate-300 border border-slate-700 bg-[#090d16] px-3 py-2">
              Dificultad adaptada a {count} {count === 1 ? 'jugador' : 'jugadores'}:{' '}
              <span className="text-violet-300 font-bold">{scaling.label}</span>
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
              <p className="mt-2 text-[11px] font-mono text-slate-500 leading-relaxed">
                Tú eres el anfitrión: la partida se calcula en tu dispositivo. Si sales, termina para todos. Usa un PC o un
                móvil potente con buena conexión.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
