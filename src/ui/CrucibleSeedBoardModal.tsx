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
import { CruciblePanelShell } from './CruciblePanelShell';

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
    <CruciblePanelShell
      testId="crucible-seed-board-modal"
      accent="gold"
      maxWidthClass="max-w-4xl"
      eyebrow="Crisis de la Grieta"
      title={
        <>
          <span>Ensayos del Crisol</span>
          <span className="text-[13px] font-normal text-[#c7bfae] font-mono-tabular">
            Presión {crucible.riftPressure}/5 · Nivel {crucible.crucibleLevel}/{crucible.maxSelectableLevel} · Purificados {crucible.purifiedSectorsCount}
          </span>
        </>
      }
      onClose={onClose}
    >
      {/* Shared Seed + Daily Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Shared Seed Box */}
        <div className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-2">
          <div className="text-sm font-semibold text-[#c9973e]">
            Semilla compartida
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={seedInput}
              disabled={isRemoteClient}
              onChange={(e) => setSeedInput(e.target.value.toUpperCase())}
              placeholder="CRU-XXXX-XX"
              className="flex-1 min-h-[44px] bg-[#0e0f11] border border-[#3a352c] focus:border-[#a47c43] px-3 py-1.5 font-mono-tabular text-sm text-[#ece3cf] outline-none"
            />
            <button
              type="button"
              onClick={handleCopySeed}
              className="y2k-btn-ghost min-h-[44px] px-3 text-sm font-medium cursor-pointer shrink-0"
            >
              {copied ? 'Copiada' : 'Copiar'}
            </button>
          </div>
          {!isRemoteClient && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onDispatch({ kind: 'crucible_set_seed', seedCode: seedInput })}
                className="y2k-btn-primary min-h-[44px] px-3 text-sm font-medium cursor-pointer"
              >
                Aplicar semilla
              </button>
              <button
                type="button"
                onClick={() => onDispatch({ kind: 'crucible_reroll_seed' })}
                className="y2k-btn-ghost min-h-[44px] px-3 text-sm cursor-pointer"
              >
                Otra semilla
              </button>
            </div>
          )}
          <div className="text-[13px] text-[#a39e93]">
            Semilla activa: <span className="font-mono-tabular text-[#c9973e] font-semibold">{crucible.seedCode}</span> · Sincronizada en cooperativo desde quien hospeda.
          </div>
        </div>

        {/* Daily Card + Style Score */}
        <div className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#c9973e]">
              Prueba diaria · <span className="font-mono-tabular">{dailyPreview.seedCode}</span>
            </div>
            <span className="text-[13px] text-[#a58a5c]">
              Mejor marca: <span className="font-mono-tabular text-[#ece3cf] font-semibold">{dailyBest}</span>
            </span>
          </div>
          <div className="text-[13px] text-[#c7bfae] leading-snug">
            Presión fija 3 · 2 sectores corruptos
            {dailyPreview.activeMutators.length > 0 && (
              <> · {dailyPreview.activeMutators.map((mId) => CRUCIBLE_MUTATOR_MAP[mId].shortName).join(' · ')}</>
            )}
          </div>
          <div className="text-[13px] text-[#a39e93] leading-snug">
            Estilo actual: <span className="font-mono-tabular text-[#ece3cf] font-semibold">{crucible.style.styleScore}</span>{' '}
            (Paradas <span className="font-mono-tabular">{crucible.style.parries}</span> · Interrupciones <span className="font-mono-tabular">{crucible.style.t3Interrupts}</span> · Abismo <span className="font-mono-tabular">{crucible.style.envPitKills}</span> · Catalizadores <span className="font-mono-tabular">{crucible.style.catalysts}</span>)
          </div>
          {!isRemoteClient && (
            <button
              type="button"
              data-testid="crucible-start-daily-button"
              onClick={() => {
                onDispatch({ kind: 'crucible_start_daily', dateUtc: todayUtc });
                onClose();
              }}
              className="y2k-btn-primary mt-auto min-h-[44px] px-3 py-1.5 text-sm font-semibold cursor-pointer"
            >
              Empezar diaria ({todayUtc})
            </button>
          )}
        </div>
      </div>

      {/* 6 Combinable Crucible Mutators */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <span className="font-semibold text-[#c9973e]">
            Mutadores del Crisol (<span className="font-mono-tabular">{crucible.crucibleLevel}/{crucible.maxSelectableLevel}</span> activos)
          </span>
          {!crucible.endgameUnlocked && (
            <span className="text-[#a39e93]">
              Niveles 1 y 2 abiertos · Niveles 3 a 6 y sectores corruptos al conquistar la región 1 o reunir 14 entradas del códice.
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
                className={`text-left p-3 border transition-colors ${
                  isRemoteClient ? 'cursor-default' : 'cursor-pointer'
                } ${
                  active
                    ? 'bg-[#211b10] border-[#a47c43]'
                    : 'bg-[#131416] border-[#2f2d29] hover:border-[#3a352c]'
                }`}
                style={{ opacity: atCap && !active ? 0.65 : 1 }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#ece3cf]">{m.name}</span>
                  <span className={`text-[13px] ${active ? 'text-[#c9973e] font-medium' : 'text-[#a39e93]'}`}>
                    {active ? 'Activo' : atCap ? 'Límite' : 'Añadir'}
                  </span>
                </div>
                <div className="text-[13px] text-[#d9776c] border-l-2 border-[#d9776c] pl-2 mt-1.5 leading-snug">
                  {m.hostileRule}
                </div>
                <div className="text-[13px] text-[#c9973e] border-l-2 border-[#a47c43] pl-2 mt-1 leading-snug">
                  {m.payoff}
                </div>
                <div className="text-[13px] mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[#a39e93]">
                  <span>Trofeo: {m.relicName}</span>
                  <span className={relicUnlocked ? 'text-[#c9973e] font-medium' : 'text-[#a39e93]'}>
                    {relicUnlocked ? 'Anotado en el códice' : 'Purifica un sector con este mutador'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </CruciblePanelShell>
  );
};
