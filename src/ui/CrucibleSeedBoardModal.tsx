/**
 * Crucible Mutator Selector, Shared Seeds (`CRU-XXXX-XX`), UTC Daily (`DAILY-YYYY-MM-DD`)
 * & Style Score Board Modal.
 * Accessible from Hub, Expedition Portal, and Co-op Lobby.
 */
import React, { useMemo, useState } from 'react';
import type { HudCrucibleEndgameSnapshot } from '../core/crucibleEndgameTypes';
import type { DecisionActionPayload } from '../core/controller/controllerDecisions';
import { deriveDailyCrucibleConfig, getUtcDateString } from '../core/seeds/runSeedManager';
import { CRUCIBLE_MUTATOR_MAP, CRUCIBLE_MUTATORS } from '../data/crucibleMutators';

interface CrucibleSeedBoardModalProps {
  crucible: HudCrucibleEndgameSnapshot;
  isRemoteClient?: boolean;
  onDispatch: (action: DecisionActionPayload) => void;
  onClose: () => void;
}

export const CrucibleSeedBoardModal: React.FC<CrucibleSeedBoardModalProps> = ({
  crucible,
  isRemoteClient = false,
  onDispatch,
  onClose,
}) => {
  const [seedInput, setSeedInput] = useState(crucible.seedCode);
  const [copied, setCopied] = useState(false);

  const todayUtc = getUtcDateString();
  const dailyPreview = useMemo(() => deriveDailyCrucibleConfig(todayUtc), [todayUtc]);
  const dailyBest = crucible.dailyBestScores[todayUtc] ?? crucible.dailyBestScore ?? 0;

  const handleCopySeed = () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(crucible.seedCode);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore clipboard denial */
    }
  };

  return (
    <div
      data-testid="crucible-seed-board-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/80 p-3 select-none"
    >
      <div className="y2k-cut bg-[#080a12] border border-[#c026d3]/85 max-w-4xl w-full max-h-[92vh] overflow-auto p-4 flex flex-col gap-3 text-[#e5dfd2]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-[#e879f9] font-bold">
              CRISIS DE LA GRIETA · CRISOL CUALITATIVO (0% INFLACIÓN DE HP)
            </div>
            <div className="font-display text-lg font-extrabold uppercase text-[#f8fafc] flex flex-wrap items-center gap-2">
              <span>Tablero del Crisol &amp; Semillas</span>
              <span className="px-2 py-0.5 bg-[#2a0a2e] border border-[#e879f9] font-mono text-[10px] text-[#f5d0fe]">
                PRESIÓN {crucible.riftPressure}/5
              </span>
              <span className="px-2 py-0.5 bg-[#121629] border border-[#38bdf8] font-mono text-[10px] text-[#7dd3fc]">
                NIVEL {crucible.crucibleLevel}/{crucible.maxSelectableLevel} · PURIFICADOS {crucible.purifiedSectorsCount}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 font-mono text-xs border border-white/25 hover:border-[#fde047] cursor-pointer"
          >
            ✕ [ESC]
          </button>
        </div>

        {/* Shared Seed CRU-XXXX-XX + Daily Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Shared Seed Box */}
          <div className="bg-[#0d111d] border border-[#38bdf8]/50 p-3 flex flex-col gap-2">
            <div className="font-mono text-[10px] uppercase text-[#38bdf8] font-bold">
              ◎ SEMILLA COMPARTIDA (CRU-XXXX-XX)
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={seedInput}
                disabled={isRemoteClient}
                onChange={(e) => setSeedInput(e.target.value.toUpperCase())}
                placeholder="CRU-XXXX-XX"
                className="flex-1 bg-[#06080f] border border-white/20 px-2.5 py-1.5 font-mono text-xs text-[#f8fafc] tracking-wider uppercase"
              />
              <button
                type="button"
                onClick={handleCopySeed}
                className="px-2.5 py-1.5 bg-[#10202b] border border-[#38bdf8]/80 font-mono text-[11px] font-bold text-[#7dd3fc] cursor-pointer"
              >
                {copied ? '✓ COPIADA' : '⎘ COPIAR'}
              </button>
            </div>
            {!isRemoteClient && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDispatch({ kind: 'crucible_set_seed', seedCode: seedInput })}
                  className="px-2.5 py-1 bg-[#172554] hover:bg-[#1e3a8a] border border-[#38bdf8] font-mono text-[11px] font-bold text-[#e0f2fe] cursor-pointer"
                >
                  ✓ Aplicar Semilla
                </button>
                <button
                  type="button"
                  onClick={() => onDispatch({ kind: 'crucible_reroll_seed' })}
                  className="px-2.5 py-1 bg-[#141724] hover:bg-[#1e2235] border border-white/25 font-mono text-[11px] text-[#cbd5e1] cursor-pointer"
                >
                  ↻ Nueva CRU
                </button>
              </div>
            )}
            <div className="font-mono text-[10px] text-[#94a3b8]">
              Semilla activa: <span className="text-[#fde047] font-bold">{crucible.seedCode}</span> · Sincronizada en Co-op desde el Host.
            </div>
          </div>

          {/* Daily UTC Card + Style Score */}
          <div className="bg-[#180c24] border border-[#e879f9]/70 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[10px] uppercase text-[#f0abfc] font-bold">
                ♛ CRISOL DIARIO (UTC) · {dailyPreview.seedCode}
              </div>
              <span className="font-mono text-[10px] text-[#fde047] font-bold">
                MEJOR ESTILO: {dailyBest}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              <span className="px-1.5 py-0.5 bg-[#2e1065] border border-[#c084fc] text-[#e9d5ff]">
                Presión Fija: 3
              </span>
              <span className="px-1.5 py-0.5 bg-[#2e1065] border border-[#c084fc] text-[#e9d5ff]">
                2 Sectores Corruptos
              </span>
              {dailyPreview.activeMutators.map((mId) => {
                const m = CRUCIBLE_MUTATOR_MAP[mId];
                return (
                  <span key={mId} className="px-1.5 py-0.5 border font-bold" style={{ borderColor: m.accentColor, color: m.accentColor }}>
                    {m.glyph} {m.shortName}
                  </span>
                );
              })}
            </div>
            <div className="font-mono text-[10px] text-[#cbd5e1]">
              Estilo actual: <span className="text-[#fde047] font-bold">{crucible.style.styleScore}</span>{' '}
              (Parries {crucible.style.parries} · T3 {crucible.style.t3Interrupts} · Abismo {crucible.style.envPitKills} · Cat {crucible.style.catalysts})
            </div>
            {!isRemoteClient && (
              <button
                type="button"
                data-testid="crucible-start-daily-button"
                onClick={() => {
                  onDispatch({ kind: 'crucible_start_daily', dateUtc: todayUtc });
                  onClose();
                }}
                className="y2k-cut-sm px-3 py-1.5 bg-[#701a75] hover:bg-[#86198f] border border-[#f0abfc] font-mono text-xs font-bold uppercase text-[#fdf4ff] cursor-pointer"
              >
                ▶ Lanzar Diaria {todayUtc}
              </button>
            )}
          </div>
        </div>

        {/* 6 Combinable Crucible Mutators */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
            <span className="uppercase font-bold text-[#fde047]">
              6 MUTADORES DEL CRISOL ({crucible.crucibleLevel}/{crucible.maxSelectableLevel} ACTIVOS)
            </span>
            {!crucible.endgameUnlocked && (
              <span className="text-[#fb923c]">
                🔒 Niveles 1–2 libres · Niveles 3–6 y Sectores Corruptos al conquistar Región 1 o ≥ 14 entradas del Códice
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {CRUCIBLE_MUTATORS.map((m) => {
              const active = crucible.activeMutators.includes(m.id);
              const relicUnlocked = crucible.unlockedCrucibleRelics.includes(m.relicId);
              const atCap = !active && crucible.crucibleLevel >= crucible.maxSelectableLevel;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={isRemoteClient}
                  onClick={() => onDispatch({ kind: 'crucible_toggle_mutator', mutatorId: m.id })}
                  className={`text-left p-2.5 border font-mono transition-all ${
                    isRemoteClient ? 'cursor-default' : 'cursor-pointer hover:brightness-110'
                  }`}
                  style={{
                    borderColor: active ? m.accentColor : atCap ? '#334155' : 'rgba(255,255,255,0.16)',
                    backgroundColor: active ? 'rgba(30, 18, 46, 0.92)' : 'rgba(11, 14, 22, 0.88)',
                    opacity: atCap && !active ? 0.65 : 1,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold">
                    <span style={{ color: m.accentColor }}>
                      {m.glyph} {m.name}
                    </span>
                    <span className={`px-1.5 py-0.5 text-[9px] border ${active ? 'border-[#fde047] text-[#fde047]' : 'border-white/20 text-[#94a3b8]'}`}>
                      {active ? '✓ ACTIVO' : atCap ? 'LÍMITE' : 'AÑADIR'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#fda4af] mt-1">⚠ {m.hostileRule}</div>
                  <div className="text-[10px] text-[#86efac] mt-0.5">✦ {m.payoff}</div>
                  <div className="text-[9px] mt-1 flex items-center justify-between text-[#c4b5fd]">
                    <span>Trofeo: {m.relicName}</span>
                    <span className={relicUnlocked ? 'text-[#fde047] font-bold' : 'text-[#94a3b8]'}>
                      {relicUnlocked ? '♛ EN POOL + CÓDICE' : '◇ Purifica sector con este mutador'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
