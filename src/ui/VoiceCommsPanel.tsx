import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Radio, X } from 'lucide-react';
import { WEAPON_META_MAP } from '../core/config';
import type { HudSnapshot } from '../core/types';
import { LiveVoiceClient, type VoiceSessionStatus } from '../engine/LiveVoiceClient';

interface VoiceCommsPanelProps {
  hud: HudSnapshot | null;
  hideOnTouchPlaying?: boolean;
  onSpeakingChange: (speaking: boolean) => void;
}

function buildTelemetrySummary(hud: HudSnapshot | null): string {
  if (!hud) return 'Telemetría: Pantalla inicial.';
  if (hud.phase === 'title') {
    return `Telemetría: En menú principal. Semilla ${hud.seed}. Mejor puntuación ${hud.bestScore}.`;
  }
  const weapons = hud.unlockedWeapons.map((w) => WEAPON_META_MAP[w].label).join(' y ');
  const bossText = hud.boss ? ` JEFE ACTIVO: ${hud.boss.name} (Fase ${hud.boss.phase}, HP ${hud.boss.hp}/${hud.boss.maxHp}).` : '';
  return `Telemetría táctica: Etapa ${hud.floorNumber}, Sala ${hud.roomInStage}/${hud.roomsInCurrentStage} (${hud.biomeName} · ${hud.activeAestheticLabel}). Vida ${hud.hp}/${hud.maxHp}, Maná ${hud.mana}/${hud.maxMana}, Oro ${hud.gold}. Armas: ${weapons}.${bossText}`;
}

/**
 * Halo CE-styled real-time tactical voice radio powered by Gemini Live API (gemini-3.8-live).
 * Stays ultra-compact as a corner toggle button until activated so the arena stays completely unobstructed.
 */
export const VoiceCommsPanel: React.FC<VoiceCommsPanelProps> = ({
  hud,
  hideOnTouchPlaying = false,
  onSpeakingChange,
}) => {
  const clientRef = useRef<LiveVoiceClient | null>(null);
  const hudRef = useRef<HudSnapshot | null>(hud);
  const lastTelemetryKeyRef = useRef<string>('');
  const [status, setStatus] = useState<VoiceSessionStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [lastLine, setLastLine] = useState<{ speaker: 'user' | 'orion'; text: string } | null>(null);

  hudRef.current = hud;

  useEffect(() => {
    const client = new LiveVoiceClient({
      onStatusChange: (nextStatus, err) => {
        setStatus(nextStatus);
        setErrorMsg(err ?? null);
        if (nextStatus !== 'connected') {
          setSpeaking(false);
          onSpeakingChange(false);
        }
      },
      onSpeakingChange: (isSpk) => {
        setSpeaking(isSpk);
        onSpeakingChange(isSpk);
      },
      onTranscript: (speaker, text) => {
        const clean = text.trim();
        if (!clean) return;
        setLastLine((prev) =>
          prev && prev.speaker === speaker && prev.text.length < 140
            ? { speaker, text: `${prev.text} ${clean}`.trim() }
            : { speaker, text: clean },
        );
      },
      onMicLevel: (lvl) => {
        setMicLevel(lvl);
      },
    });
    clientRef.current = client;

    return () => {
      client.disconnect();
      onSpeakingChange(false);
      clientRef.current = null;
    };
  }, [onSpeakingChange]);

  // Forward key combat milestones (stage, boss, low HP) to active voice session
  useEffect(() => {
    if (status !== 'connected' || !hud || !clientRef.current) return;
    const key = `${hud.phase}|${hud.floorNumber}|${hud.roomNumber}|${hud.boss?.phase ?? 0}|${hud.hp <= 2 ? 'low' : 'ok'}`;
    if (key !== lastTelemetryKeyRef.current) {
      lastTelemetryKeyRef.current = key;
      clientRef.current.sendContext(buildTelemetrySummary(hud));
    }
  }, [hud, status]);

  if (hideOnTouchPlaying) return null;

  const handleToggleConnection = () => {
    const client = clientRef.current;
    if (!client) return;
    if (status === 'connected' || status === 'connecting') {
      client.disconnect();
      setLastLine(null);
      setErrorMsg(null);
    } else {
      setErrorMsg(null);
      setLastLine(null);
      client.connect(buildTelemetrySummary(hudRef.current));
    }
  };

  const handleToggleMic = () => {
    const client = clientRef.current;
    if (!client) return;
    const next = !micMuted;
    setMicMuted(next);
    client.setMicMuted(next);
  };

  const isActive = status === 'connected' || status === 'connecting';

  return (
    <div
      data-testid="voice-comms-panel"
      className="fixed bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 flex flex-col items-end gap-2 pointer-events-none"
    >
      {/* Expanded live transmission card only when active or showing an error */}
      {(isActive || errorMsg) && (
        <div
          data-testid="voice-comms-drawer"
          className="pointer-events-auto w-72 sm:w-80 bg-[#0b101b]/95 border border-slate-500/80 shadow-[0_14px_32px_rgba(0,0,0,0.72)] p-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700/80">
            <div className="flex items-center gap-2 min-w-0">
              <Radio
                className={`w-4 h-4 shrink-0 ${
                  status === 'connected'
                    ? speaking
                      ? 'text-violet-400'
                      : 'text-sky-400'
                    : status === 'connecting'
                      ? 'text-sky-300'
                      : 'text-rose-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-mono font-black uppercase tracking-[0.14em] text-slate-100 truncate">
                  RADIO TÁCTICA · ORION
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  {status === 'connecting'
                    ? 'Enlazando canal de voz...'
                    : status === 'connected'
                      ? speaking
                        ? 'ORION transmitiendo...'
                        : micMuted
                          ? 'Micrófono silenciado'
                          : 'Escuchando tu voz en vivo'
                      : 'Canal desconectado'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {status === 'connected' && (
                <button
                  type="button"
                  data-testid="voice-mute-mic-button"
                  onClick={handleToggleMic}
                  aria-label={micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                  className={`min-w-[34px] min-h-[34px] flex items-center justify-center border transition-colors cursor-pointer ${
                    micMuted
                      ? 'bg-rose-950/60 border-rose-400/70 text-rose-300'
                      : 'bg-[#12192b] border-slate-500/70 text-sky-300 hover:border-sky-400'
                  }`}
                >
                  {micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                data-testid="voice-close-button"
                onClick={() => {
                  clientRef.current?.disconnect();
                  setErrorMsg(null);
                  setLastLine(null);
                }}
                aria-label="Cerrar radio táctica"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center bg-[#12192b] hover:bg-[#1c2640] border border-slate-500/70 text-slate-300 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live voice level bars */}
          {status === 'connected' && (
            <div className="mt-2.5 flex items-center gap-1 h-4">
              {[0.25, 0.55, 0.85, 1.0, 0.75, 0.45, 0.65, 0.9, 0.5, 0.3].map((weight, idx) => {
                const activity = speaking ? 0.45 + ((idx * 37) % 55) / 100 : micLevel * weight;
                const heightPct = Math.max(16, Math.min(100, Math.round(activity * 100)));
                return (
                  <div
                    key={idx}
                    className={`flex-1 transition-[height] duration-75 ${
                      speaking ? 'bg-violet-400' : 'bg-sky-400'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                );
              })}
            </div>
          )}

          {/* Transcript or Error */}
          {errorMsg ? (
            <p className="mt-2 text-[11px] font-mono text-rose-300 leading-snug">{errorMsg}</p>
          ) : lastLine ? (
            <p className="mt-2 text-[11px] leading-snug text-slate-200 line-clamp-3">
              <span
                className={`font-mono font-bold uppercase mr-1.5 ${
                  lastLine.speaker === 'orion' ? 'text-violet-300' : 'text-sky-300'
                }`}
              >
                {lastLine.speaker === 'orion' ? 'ORION:' : 'TÚ:'}
              </span>
              {lastLine.text}
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-slate-400 leading-snug">
              Habla en tiempo real con ORION para pedir consejos tácticos de armas, sinergias o jefes.
            </p>
          )}
        </div>
      )}

      {/* Compact Halo CE Radio Toggle Button */}
      <button
        type="button"
        data-testid="voice-comms-toggle"
        onClick={(e) => {
          e.currentTarget.blur();
          handleToggleConnection();
        }}
        className={`pointer-events-auto min-h-[44px] px-3 py-2 flex items-center gap-2 border font-mono text-[11px] font-bold uppercase tracking-[0.12em] shadow-lg transition-colors cursor-pointer ${
          status === 'connected'
            ? speaking
              ? 'bg-violet-950/90 border-violet-400 text-violet-100'
              : 'bg-sky-950/90 border-sky-400 text-sky-100'
            : status === 'connecting'
              ? 'bg-[#12192b]/95 border-sky-400/70 text-sky-200'
              : 'bg-[#0c111b]/92 hover:bg-[#172033] border-slate-500/80 hover:border-violet-400/80 text-slate-200'
        }`}
        title="Conversación de voz en tiempo real con ORION"
      >
        <Radio className={`w-4 h-4 ${status === 'connected' ? 'text-sky-300' : 'text-violet-400'}`} />
        <span>
          {status === 'connected'
            ? 'RADIO ACTIVA'
            : status === 'connecting'
              ? 'CONECTANDO...'
              : 'RADIO VOZ'}
        </span>
      </button>
    </div>
  );
};
