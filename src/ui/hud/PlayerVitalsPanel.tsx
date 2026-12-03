import React from 'react';
import type { PetHudInfo } from '../../core/types';

export interface PlayerVitalsPanelProps {
  hp: number;
  maxHp: number;
  trailHp: number;
  mana: number;
  maxMana: number;
  lowManaFlash: boolean;
  dashReadyPct: number;
  abilityReadyPct: number;
  hyperReflexActive: boolean;
  playerFrozen: boolean;
  playerPoisoned: boolean;
  activeSynergies: string[];
  pet: PetHudInfo | null;
}

export const PlayerVitalsPanel: React.FC<PlayerVitalsPanelProps> = React.memo(({
  hp,
  maxHp,
  trailHp,
  mana,
  maxMana,
  lowManaFlash,
  dashReadyPct,
  abilityReadyPct,
  hyperReflexActive,
  playerFrozen,
  playerPoisoned,
  activeSynergies,
  pet,
}) => {
  const hearts = Array.from({ length: maxHp }, (_, idx) => idx);
  const manaPct = maxMana > 0 ? Math.max(0, Math.min(100, (mana / maxMana) * 100)) : 0;
  const abilityReady = abilityReadyPct >= 0.99;

  return (
    <div className="flex flex-col gap-1.5 shrink-0 max-w-[162px] sm:max-w-[252px]">
      <div className="y2k-frame y2k-frame-reticle flex flex-col gap-1.5 px-2.5 sm:px-3 py-2">
        {/* Segmentos de Salud: HP // */}
        <div className="flex items-center gap-1.5">
          <span className="y2k-label text-[9px] font-bold text-[#d92638] w-10 shrink-0">HP //</span>
          <div className="flex items-center flex-wrap gap-0.5 sm:gap-1" aria-label={`Vida ${hp} de ${maxHp}`}>
            {hearts.map((idx) => {
              const filled = idx < hp;
              const trailing = !filled && idx < Math.ceil(trailHp);
              return (
                <svg key={idx} viewBox="0 0 18 18" className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true">
                  <polygon
                    points="9,1.5 16.5,6.5 13.5,16.5 4.5,16.5 1.5,6.5"
                    fill={filled ? '#d92638' : trailing ? '#c9973e' : '#181a20'}
                    stroke={filled ? '#e5dfd2' : trailing ? '#e5dfd2' : '#4a4e59'}
                    strokeWidth="1.4"
                  />
                </svg>
              );
            })}
          </div>
        </div>

        {/* Maná: MP // */}
        <div className="flex items-center gap-1.5">
          <span
            className={`y2k-label text-[9px] font-bold w-10 shrink-0 ${
              lowManaFlash ? 'text-[#d92638]' : 'text-[#e5dfd2]'
            }`}
          >
            MP //
          </span>
          <div
            className={`relative h-2 w-12 sm:w-24 overflow-hidden border shrink-0 ${
              lowManaFlash ? 'bg-[#2a0c12] border-[#d92638]' : 'bg-[#08090c] border-[#4a4e59]'
            }`}
          >
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${manaPct}%`,
                backgroundColor: lowManaFlash ? '#d92638' : '#d6d1c4',
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_11px,rgba(6,6,9,0.75)_11px_12px)]" />
          </div>
          <span className="font-mono-tabular text-[9px] font-bold text-[#e5dfd2] shrink-0">
            <span className="sm:hidden">{mana}</span>
            <span className="hidden sm:inline">
              {mana}/{maxMana}
            </span>
          </span>
        </div>

        {/* Dash: DSH // */}
        <div className="flex items-center gap-1.5">
          <span className="y2k-label text-[9px] font-bold text-[#9b968a] w-10 shrink-0">DSH //</span>
          <div className="relative h-1.5 w-12 sm:w-24 bg-[#08090c] border border-[#32353f] overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.round(dashReadyPct * 100)}%`,
                backgroundColor: dashReadyPct >= 0.99 ? '#c26c38' : '#4a4e59',
              }}
            />
          </div>
          <span className="hidden sm:inline font-mono text-[8px] font-bold uppercase tracking-wider text-[#9b968a]">
            {dashReadyPct >= 0.99 ? 'OK' : '--'}
          </span>
        </div>

        {/* Habilidad Activa: Pulso de Ruptura [C] */}
        <div className="flex items-center gap-1.5">
          <span
            className={`y2k-label text-[9px] font-bold w-10 shrink-0 ${
              hyperReflexActive
                ? 'text-[#e5dfd2]'
                : abilityReady
                  ? 'text-[#c9973e]'
                  : 'text-[#6c6962]'
            }`}
          >
            PLS //
          </span>
          <div className="relative h-1.5 w-12 sm:w-24 bg-[#08090c] border border-[#32353f] overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.round(abilityReadyPct * 100)}%`,
                backgroundColor: hyperReflexActive
                  ? '#e5dfd2'
                  : abilityReady
                    ? '#c9973e'
                    : '#363943',
              }}
            />
          </div>
          <span className="hidden sm:inline font-mono text-[9px] font-bold text-[#c9973e]">
            {hyperReflexActive ? 'ACT' : abilityReady ? '[C]' : '...'}
          </span>
        </div>
      </div>

      {/* Estados elementales */}
      {(playerFrozen || playerPoisoned) && (
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
          {playerFrozen && (
            <span className="y2k-cut-sm bg-[#0f1d1d] border border-[#2ea893] px-2 py-0.5 text-[#e5dfd2]">
              CONGELADO
            </span>
          )}
          {playerPoisoned && (
            <span className="y2k-cut-sm bg-[#1c2010] border border-[#b8cc2e] px-2 py-0.5 text-[#e5dfd2]">
              ENVENENADO
            </span>
          )}
        </div>
      )}

      {/* Sinergias mecánicas activas */}
      {activeSynergies.length > 0 && (
        <div
          data-testid="active-synergies"
          className="hidden sm:block y2k-cut-sm bg-[#0e1015]/95 border border-[#c9973e]/75 px-2.5 py-1 text-[10px] font-mono text-[#e5dfd2] leading-snug tracking-wide"
        >
          {activeSynergies.join(' // ')}
        </div>
      )}

      {/* Mascota compañera */}
      {pet && (
        <div
          data-testid="pet-badge"
          className="y2k-cut-sm bg-[#0e1015]/95 border border-[#4a4e59] border-l-2 border-l-[#c9973e] px-2.5 py-1 max-w-[162px] sm:max-w-[238px]"
        >
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#e5dfd2] leading-tight truncate">
            {pet.name}
          </div>
          <div className="text-[10px] text-[#9b968a] leading-tight mt-0.5 hidden sm:block">
            {pet.abilityLabel}
          </div>
        </div>
      )}
    </div>
  );
});
