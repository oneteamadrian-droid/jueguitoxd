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
    <div className="flex flex-col gap-1.5 shrink-0 max-w-[155px] sm:max-w-[238px]">
      <div className="flex flex-col gap-1 bg-[#0c111b]/92 border border-slate-500/75 px-2 sm:px-2.5 py-1.5 shadow-lg">
        {/* Segmentos de Salud */}
        <div className="flex items-center flex-wrap gap-0.5 sm:gap-1" aria-label={`Vida ${hp} de ${maxHp}`}>
          {hearts.map((idx) => {
            const filled = idx < hp;
            const trailing = !filled && idx < Math.ceil(trailHp);
            return (
              <svg key={idx} viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-[17px] sm:h-[17px]" aria-hidden="true">
                <path
                  d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                  fill={filled ? '#60a5fa' : trailing ? '#a855f7' : '#1e2536'}
                  stroke={filled ? '#e0f2fe' : '#475569'}
                  strokeWidth="1.5"
                />
              </svg>
            );
          })}
        </div>

        {/* Maná (Azul Halo CE) */}
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[9px] font-mono font-bold uppercase w-9 shrink-0 ${
              lowManaFlash ? 'text-fuchsia-400' : 'text-sky-300'
            }`}
          >
            MANÁ
          </span>
          <div
            className={`h-2 w-12 sm:w-24 overflow-hidden border shrink-0 ${
              lowManaFlash ? 'bg-fuchsia-950 border-fuchsia-400' : 'bg-[#141b2a] border-slate-600'
            }`}
          >
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${manaPct}%`,
                backgroundColor: lowManaFlash ? '#e879f9' : '#38bdf8',
              }}
            />
          </div>
          <span className="font-mono text-[9px] font-bold text-sky-200 tabular-nums shrink-0">
            <span className="sm:hidden">{mana}</span>
            <span className="hidden sm:inline">
              {mana}/{maxMana}
            </span>
          </span>
        </div>

        {/* Dash */}
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-mono font-bold uppercase text-slate-400 w-9 shrink-0">
            DASH
          </span>
          <div className="h-1.5 w-12 sm:w-24 bg-[#141b2a] overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.round(dashReadyPct * 100)}%`,
                backgroundColor: dashReadyPct >= 0.99 ? '#93c5fd' : '#475569',
              }}
            />
          </div>
        </div>

        {/* Habilidad Activa: Pulso de Ruptura [C] */}
        <div className="flex items-center gap-1.5">
          <span
            className={`text-[9px] font-mono font-bold uppercase w-9 shrink-0 ${
              hyperReflexActive
                ? 'text-sky-300'
                : abilityReady
                  ? 'text-violet-300'
                  : 'text-slate-500'
            }`}
          >
            PULSO
          </span>
          <div className="h-1.5 w-12 sm:w-24 bg-[#141b2a] overflow-hidden shrink-0">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.round(abilityReadyPct * 100)}%`,
                backgroundColor: hyperReflexActive
                  ? '#38bdf8'
                  : abilityReady
                    ? '#a855f7'
                    : '#334155',
              }}
            />
          </div>
          <span className="hidden sm:inline font-mono text-[9px] font-bold text-slate-400">
            {hyperReflexActive ? 'ACTIVO' : abilityReady ? '[C]' : '...'}
          </span>
        </div>
      </div>

      {/* Estados elementales */}
      {(playerFrozen || playerPoisoned) && (
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase">
          {playerFrozen && (
            <span className="bg-sky-950/95 border border-sky-400 px-1.5 py-0.5 text-sky-200">
              CONGELADO
            </span>
          )}
          {playerPoisoned && (
            <span className="bg-violet-950/95 border border-fuchsia-400 px-1.5 py-0.5 text-fuchsia-200">
              ENVENENADO
            </span>
          )}
        </div>
      )}

      {/* Sinergias mecánicas activas */}
      {activeSynergies.length > 0 && (
        <div
          data-testid="active-synergies"
          className="hidden sm:block bg-[#0c111b]/90 border border-blue-400/50 px-2 py-1 text-[10px] font-mono text-sky-200 leading-snug"
        >
          {activeSynergies.join(' · ')}
        </div>
      )}

      {/* Mascota compañera */}
      {pet && (
        <div
          data-testid="pet-badge"
          className="bg-[#0c111b]/90 border border-violet-400/55 px-2 py-1 max-w-[155px] sm:max-w-[225px]"
        >
          <div className="text-[10px] font-mono font-bold text-violet-300 leading-tight truncate">
            {pet.name}
          </div>
          <div className="text-[10px] text-slate-400 leading-tight mt-0.5 hidden sm:block">
            {pet.abilityLabel}
          </div>
        </div>
      )}
    </div>
  );
});
